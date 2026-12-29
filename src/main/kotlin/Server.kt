package racing

import io.ktor.server.application.*
import io.ktor.server.response.*
import io.ktor.server.routing.*
import jakarta.websocket.*
import jakarta.websocket.server.*
import jakarta.servlet.*
import jakarta.servlet.annotation.WebListener
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.Channel
import kotlinx.serialization.json.*
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.lang.management.ManagementFactory

fun Application.configureApi() {
    routing { get("{path...}") { call.respondText("Zuilen v"+Limits.version) } }
}

private val rooms=mutableMapOf<String,Lobby>()
private val connections=ConcurrentHashMap.newKeySet<Connection>()
private val events=Channel<()->Unit>(4096)
private val scheduler=Executors.newScheduledThreadPool(3){work->Thread(work,"RacingGame-io")}.asCoroutineDispatcher()
private val scope=CoroutineScope(SupervisorJob()+scheduler)
private val durations=mutableListOf<Long>()
private val receivedBytes=java.util.concurrent.atomic.AtomicLong()
private val replaced=java.util.concurrent.atomic.AtomicLong()
private val bytes=java.util.concurrent.atomic.AtomicLong()
@WebListener class Lifecycle:ServletContextListener {
    override fun contextInitialized(event:ServletContextEvent){
        loadCircuit(event.servletContext.getResourceAsStream("/world.json")!!)
        scope.launch {
            var next=System.nanoTime()
            var report=nowMillis()
            var overruns=0
            while(isActive){
                for(index in 0..511){
                    val task=events.tryReceive().getOrNull()?:break
                    runCatching{task()}
                }
                var steps=0
                while(System.nanoTime()>=next && steps++<Limits.maxCatchUp){
                    val begin=System.nanoTime()
                    rooms.values.forEach { room ->
                        try {
                            room.step(nowMillis())
                        } catch (failure:Exception) {
                            System.err.println(encodeEvent("simulationError"){put("reason",failure.javaClass.simpleName)})
                            room.resetLobby()
                            room.announce("Race gestopt door een simulatiefout")
                            room.publishState()
                        }
                    }
                    rooms.values.removeIf{it.phase==Phase.CLOSED}
                    durations.add(System.nanoTime()-begin)
                    next+=1_000_000_000L/Limits.physicsHz
                }
                if(steps>Limits.maxCatchUp){overruns++;next=System.nanoTime()}
                if(nowMillis()-report>=10000){
                    durations.sort()
                    val runtime=Runtime.getRuntime()
                    val system=ManagementFactory.getOperatingSystemMXBean() as? com.sun.management.OperatingSystemMXBean
                    val peers=connections.toList()
                    println(buildJsonObject {
                        put("rooms",rooms.size);put("clients",connections.size);put("ticks",durations.size)
                        put("p95us",durations[durations.size*95/100]/1000)
                        put("p99us",durations[durations.size*99/100]/1000)
                        put("overruns",overruns);put("bytes",bytes.getAndSet(0))
                        put("heap",runtime.totalMemory()-runtime.freeMemory())
                        put("cpu",system?.processCpuLoad)
                        put("maxQueue",peers.maxOfOrNull{it.queueDepth()}?:0)
                        put("maxSnapshot",peers.maxOfOrNull{it.lastSize}?:0)
                        put("throttled",peers.count{it.isThrottled()})
                        put("inputBytes",receivedBytes.getAndSet(0))
                        put("replacements",replaced.getAndSet(0))
                    })
                    durations.clear();report=nowMillis()
                }
                delay(2)
            }
        }
    }
    @OptIn(DelicateCoroutinesApi::class)
    override fun contextDestroyed(event:ServletContextEvent){
        runBlocking { scope.coroutineContext.job.cancelAndJoin() }
        connections.forEach{runCatching{it.session.close()}}
        scheduler.close()
        // The WAR owns its coroutine runtime. Never shut down a shared Tomcat runtime.
        val loader=javaClass.classLoader
        if(Dispatchers::class.java.classLoader==loader){
            Dispatchers.shutdown()
            // DefaultExecutor may still be parked until its idle timeout when the web application stops.
            Thread.getAllStackTraces().keys.filter {
                it.contextClassLoader===loader && it.name=="kotlinx.coroutines.DefaultExecutor"
            }.forEach { timer ->
                java.util.concurrent.locks.LockSupport.unpark(timer)
                timer.join(2000)
            }
        }
    }
}
private fun hashPassword(password:String,salt:String):String? {
    if(password.isEmpty())return null
    require(password.length<=128)
    val key=PBEKeySpec(password.toCharArray(),salt.toByteArray(),600000,256)
    return java.util.Base64.getEncoder().encodeToString(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(key).encoded)
}
class OriginCheck:ServerEndpointConfig.Configurator(){
    override fun checkOrigin(origin:String?)=origin!=null && origin!="null"
    override fun modifyHandshake(config:ServerEndpointConfig,request:HandshakeRequest,response:HandshakeResponse){
        val uri=request.requestURI
        val expected=System.getProperty("racing.origin")?:((if(uri.scheme=="wss")"https" else "http")+"://"+uri.rawAuthority)
        config.userProperties["valid"]=request.headers.entries.firstOrNull{it.key.equals("origin",true)}?.value?.singleOrNull()==expected
    }
}
@ServerEndpoint(value="/live",configurator=OriginCheck::class)
class Connection:Transport {
    lateinit var session:Session
    private var player:Player?=null
    private val reliable=ArrayDeque<String>()
    private var snapshot:ByteArray?=null
    private var sending=false
    @Volatile var lastSize=0
        private set
    @Synchronized fun queueDepth()=reliable.size+if(snapshot==null)0 else 1
    @Synchronized fun isThrottled()=reduced
    private var pressure=0
    private var reduced=false
    private var skip=false
    private var window=0L
    private var count=0
    private var attempt=0L
    @OnOpen fun open(socket:Session,config:EndpointConfig){
        session=socket
        if(config.userProperties["valid"]!=true || connections.size>=Limits.connections){socket.close();return}
        connections.add(this)
        socket.maxIdleTimeout=Limits.idleMillis
        socket.maxTextMessageBufferSize=Limits.maxPayload
        socket.asyncRemote.sendTimeout=Limits.sendMillis
    }
    override fun disconnectTransport(){player=null;scope.launch{session.close()}}
    @Synchronized override fun enqueueSnapshot(message:ByteArray){
        if(!session.isOpen)return
        lastSize=message.size
        if(snapshot!=null)replaced.incrementAndGet()
        if(reduced){skip=!skip;if(skip)return}
        pressure=(pressure+if(snapshot!=null)10 else -1).coerceIn(0,100)
        if(pressure>=60)reduced=true
        if(pressure==0)reduced=false
        snapshot=message
        if(!sending)sendNext()
    }
    @Synchronized override fun enqueue(message:String){
        if(!session.isOpen)return
        if(reliable.size>=Limits.queueSize){scope.launch{session.close()};return}
        reliable.add(message)
        if(!sending)sendNext()
    }
    @Synchronized private fun sendNext(){
        val text=reliable.removeFirstOrNull()
        val binary=if(text==null)snapshot?.also{snapshot=null}?:return else null
        sending=true
        bytes.addAndGet((binary?.size?:text!!.toByteArray().size).toLong())
        scope.launch {
            val completion=SendHandler{result->
                if(result.isOK)synchronized(this@Connection){sending=false;sendNext()}
                else scope.launch{session.close()}
            }
            try {
                if(binary!=null)session.asyncRemote.sendBinary(java.nio.ByteBuffer.wrap(binary),completion)
                else session.asyncRemote.sendText(text,completion)
            }catch(_:Exception){session.close()}
        }
    }
    @OnClose fun disconnect(){
        connections.remove(this)
        events.trySend {
            player?.takeIf{it.connection==this}?.let{
                it.connection=null;it.expires=nowMillis()+Limits.reconnectMillis;it.car?.input=null;it.room?.publishState()
            }
        }
    }
    @OnMessage fun receive(message:String){
        if(this !in connections)return
        receivedBytes.addAndGet(message.toByteArray().size.toLong())
        val now=nowMillis()
        if(now-window>=1000){window=now;count=0}
        if(++count>80){
            if(count<=400 && message.startsWith("{\"type\":\"input\""))return
            session.close();return
        }
        try{
            val command=Json.decodeFromString<Command>(message)
            val id=if(command is Join)command.lobby else if(command is Create)newToken() else ""
            val hash=if(command is Create || command is Join){
                require(now-attempt>=750 && id.length==36)
                attempt=now
                hashPassword(if(command is Create)command.password else (command as Join).password,id)
            }else null
            if(events.trySend{
                if(this in connections)try{handle(command,id,hash)}catch(e:Exception){
                    val reason=e.message?.takeIf{it in listOf("Race is vol","Race verdwenen","Onjuist wachtwoord","Alleen voor de host","Minimaal twee spelers nodig","Sessie verlopen")}
                    enqueue(encodeEvent("error"){put("text",reason?:"Ongeldige actie of gegevens")})
                }
            }.isFailure)session.close()
        }catch(_:Exception){enqueue(encodeEvent("error"){put("text","Ongeldig bericht of te veel pogingen")})}
    }
    private fun handle(command:Command,id:String,hash:String?){
        val now=nowMillis()
        if(command is Connect || command is Resume){
            require(player==null)
            val current=if(command is Connect){
                require(command.version==Limits.version)
                Player(++nextId,normalizeProfile(command.profile),this)
            }else{
                require(command is Resume && command.version==Limits.version)
                val found=rooms.values.flatMap{it.members}.firstOrNull{it.token==command.token && (it.connection!=null || it.expires>now)}
                requireNotNull(found){"Sessie verlopen"}
                found.connection?.disconnectTransport()
                found.connection=this;found.token=newToken();found.car?.input=null
                found
            }
            player=current
            enqueue(encodeEvent("connected"){put("id",current.id);put("token",current.token);put("session",newToken());put("snapshotHz",Limits.snapshotHz);put("inputHz",Limits.inputHz)})
            current.room?.apply{assignHost();publishState();if(phase!=Phase.LOBBY)publishWorld()}
            return
        }
        val current=requireNotNull(player)
        require(current.connection==this)
        val room=current.room
        when(command){
            is ChangeProfile->{
                require(room==null||room.phase==Phase.LOBBY)
                current.profile=normalizeProfile(command.profile)
                room?.publishState()
            }
            is Ping->enqueue(encodeEvent("pong"){put("time",command.time)})
            ListRooms->enqueue(encodeEvent("list"){putJsonArray("rooms"){rooms.values.filter{it.phase!=Phase.CLOSED}.forEach{add(it.describe())}}})
            is Create->{
                require(room==null && rooms.size<Limits.rooms);command.settings.validate()
                val created=Lobby(command.settings,hash,id)
                rooms[id]=created;created.join(current,now)
            }
            is Join->{
                val target=requireNotNull(rooms[id]){"Race verdwenen"}
                require(target.password==hash){"Onjuist wachtwoord"}
                target.join(current,now)
            }
            is Manage->requireNotNull(room).manage(current,command,now)
            is Drive->if(room?.phase==Phase.RACING && room.race==command.race)current.car?.acceptInput(command)
            is Use->if(room?.phase==Phase.RACING && room.race==command.race)current.car?.let{room.useItem(it,command.action)}

        }
    }
    companion object {private var nextId=0}
}
