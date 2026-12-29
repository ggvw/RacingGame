package racing

import kotlinx.serialization.*
import kotlinx.serialization.json.*
import kotlinx.serialization.encodeToString
import java.util.UUID
import kotlin.math.*

private val wireJson=Json { encodeDefaults=true }
fun newToken()=UUID.randomUUID().toString()
fun nowMillis()=System.nanoTime()/1000000
fun encodeEvent(type:String,fields:JsonObjectBuilder.()->Unit={})=buildJsonObject {
    put("type",type);put("version",Limits.version);put("now",nowMillis());fields()
}.toString()

interface Transport {
    fun enqueue(message:String)
    fun enqueueSnapshot(message:ByteArray)
    fun disconnectTransport()
}
class Player(val id:Int,var profile:Profile,var connection:Transport?) {
    var token=newToken()
    var room:Lobby?=null
    var ready=false
    var expires=0L
    var car:Car?=null
}
enum class Phase { LOBBY,COUNTDOWN,RACING,RESTARTING,FINISHED,CLOSED }
class Lobby(var settings:Settings,val password:String?,val id:String) {
    val members=mutableListOf<Player>()
    var host:Player?=null
    var phase=Phase.LOBBY
    var race=""
    var deadline=0L
    var tick=0L
    var ballot:Ballot?=null
    var cooldown=0L
    var pending=false
    var magic:MagicRace?=null
    fun describe()=buildJsonObject {
        put("id",id);put("settings",wireJson.encodeToJsonElement(settings));put("locked",password!=null)
        put("host",host?.id);put("phase",phase.name);put("race",race);put("deadline",deadline)
        putJsonArray("players"){for(p in members) addJsonObject {
            put("id",p.id);put("name",p.profile.name);put("color",p.profile.color)
            put("online",p.connection!=null);put("ready",p.ready);put("racer",p.car!=null)
        }}
        ballot?.let { b->putJsonObject("vote"){
            put("id",b.id);put("deadline",b.deadline);put("yes",b.votes.values.count{it})
            put("no",b.votes.values.count{!it});put("remaining",wireJson.encodeToJsonElement(b.eligible-b.votes.keys))
        }}
    }
    fun broadcast(message:String) {
        members.forEach { it.connection?.enqueue(message) }
    }
    fun publishState()=broadcast(encodeEvent("room"){put("room",describe())})
    fun announce(text:String)=broadcast(encodeEvent("notice"){put("text",text)})
    fun publishWorld(){
        val bytes=encodeSnapshot(race,tick,members.mapNotNull{it.car},magic)
        members.forEach{it.connection?.enqueueSnapshot(bytes)}
    }
    fun assignHost() {
        if(host!=null)return
        val connected=members.filter{it.connection!=null}
        host=connected.firstOrNull{it.car!=null}?:connected.firstOrNull()
        host?.let { announce("Host is nu "+it.profile.name) }
    }
    fun join(player:Player,now:Long) {
        require(player.room==null && phase!=Phase.CLOSED)
        require(members.size<settings.capacity){"Race is vol"}
        members.add(player);player.room=this;assignHost()
        if(phase==Phase.COUNTDOWN) pending=true
        if(phase==Phase.RACING) proposeRestart(now)
        publishState()
        if(phase!=Phase.LOBBY)publishWorld()
    }
    fun remove(player:Player) {
        members.remove(player);player.room=null;player.ready=false;player.car=null;player.token=newToken()
        player.connection?.enqueue(encodeEvent("left"){put("token",player.token)})
        if(host==player){host=null;assignHost()}
        if(members.none{it.car==null}){ballot=null;pending=false}
        if(members.isEmpty())phase=Phase.CLOSED
        else if(members.none{it.car!=null} && phase!=Phase.LOBBY) resetLobby()
        publishState()
    }
    fun resetLobby() {
        phase=Phase.LOBBY;magic=null;race="";ballot=null;pending=false
        members.forEach{it.ready=false;it.car=null}
    }
    fun start(now:Long) {
        val drivers=members.filter{it.connection!=null}
        require(drivers.size>=2){"Minimaal twee spelers nodig"}
        if(phase==Phase.RACING){phase=Phase.RESTARTING;ballot=null;publishState()}
        resetLobby()
        val vehicle=course.vehicles.getValue(settings.vehicle)
        drivers.forEachIndexed{i,p->
            p.car=Car(p.id,-vehicle.nose-1.24-vehicle.gap*i,if(i%2==0)vehicle.lane else -vehicle.lane)
        }
        magic=if(settings.mode=="magic")MagicRace() else null;tick=0;cooldown=0;race=newToken();phase=Phase.COUNTDOWN;deadline=now+4000
        publishState();publishWorld()
    }
    fun proposeRestart(now:Long) {
        if(ballot==null && now>=cooldown && members.any{it.car==null && it.connection!=null})
            ballot=Ballot(newToken(),now+15000,members.filter{it.connection!=null && it.car?.finish==null && it.car!=null}.map{it.id}.toSet())
    }
    fun decide(now:Long,veto:Boolean) {
        val votes=ballot!!.votes.values
        ballot=null
        if(acceptsRestart(votes.count{it},votes.count{!it},veto) && members.count{it.connection!=null}>=2){
            announce("Herstart aangenomen");start(now)
        }else{
            cooldown=now+Limits.cooldown;announce(if(veto)"Veto van de host" else "Herstart afgewezen");publishState()
        }
    }
    fun manage(player:Player,command:Manage,now:Long) {
        require(command.lobby==id && command.race==race)
        if(command.action !in listOf("leave","ready","vote","reset"))require(player==host){"Alleen voor de host"}
        when(command.action){
            "reset"->{
                require(phase==Phase.RACING)
                val car=requireNotNull(player.car)
                if(car.finish==null && tick>=car.ghostUntil)car.resetOnTrack(tick)
                return
            }
            "leave"->return remove(player)
            "close"->return members.toList().forEach{remove(it)}
            "kick"->return remove(members.first{it.id==command.target && it!=player})
            "ready"->{require(phase==Phase.LOBBY);player.ready=command.value}
            "settings"->{
                require(phase==Phase.LOBBY)
                val next=requireNotNull(command.settings)
                next.validate();require(next.capacity>=members.size)
                settings=next;members.forEach{it.ready=false}
            }
            "start","restart"->{
                require(phase==if(command.action=="start")Phase.LOBBY else Phase.RACING)
                return start(now)
            }
            "propose"->{require(phase==Phase.RACING);proposeRestart(now)}
            "vote","veto"->{
                val current=requireNotNull(ballot)
                require(command.proposal==current.id && now<current.deadline)
                if(command.action=="veto")return decide(now,true)
                current.cast(player.id,command.value,now)
            }
            else->error("Ongeldig")
        }
        publishState()
    }
    fun useItem(car:Car,action:Long) {
        magic?.activate(car,tick,action)
    }
    fun advanceWorld(now:Long) {
        tick++
        val cars=members.mapNotNull{it.car}
        for(car in cars)car.advance(tick,settings)
        magic?.advance(members.filter{it.connection!=null}.mapNotNull{it.car},tick)
        val vehicle=course.vehicles.getValue(settings.vehicle)
        if(settings.mode!="time"){
            val solid=members.filter{it.connection!=null}.mapNotNull{it.car}.filter{it.finish==null && it.ghostUntil<=tick}
            for(i in solid.indices)for(j in i+1 until solid.size)
                resolveVehicleContact(solid[i].motion,solid[j].motion,vehicle)
        }
        if(cars.all{it.finish!=null}){
            phase=Phase.FINISHED;ballot=null;deadline=now+8000
            publishWorld();publishState()
        }else if(tick*Limits.snapshotHz/Limits.physicsHz!=(tick-1)*Limits.snapshotHz/Limits.physicsHz)publishWorld()
    }
    fun step(now:Long) {
        members.filter{it.connection==null && now>=it.expires}.forEach{remove(it)}
        when(phase){
            Phase.COUNTDOWN->if(now>=deadline){
                if(members.count{it.car!=null && it.connection!=null}<2)resetLobby()
                else {phase=Phase.RACING;if(pending)proposeRestart(now)}
                publishState()
            }
            Phase.RACING->{
                advanceWorld(now)
                if(ballot?.let{now>=it.deadline}==true)decide(now,false)
            }
            Phase.FINISHED->if(now>=deadline){resetLobby();publishState()}
            else->Unit
        }
    }
}
