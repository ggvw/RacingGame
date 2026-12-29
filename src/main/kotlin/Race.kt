package racing

import kotlinx.serialization.*
import kotlinx.serialization.json.Json
import kotlin.math.*

@Serializable data class Course(val length:Double,val vehicles:Map<String,Vehicle>)
val course = assetJson.decodeFromString<Course>(Course::class.java.getResource("/course.json")!!.readText())
@Serializable data class Settings(val title:String,val capacity:Int=8,val vehicle:String="auto",val laps:Int=1,val mode:String="race",val pace:String="sport",val wet:Int=0) {
    fun validate() {
        require(pace in listOf("rust","sport") && wet in 0..2)
        require(title.isNotBlank() && title.codePointCount(0,title.length)<=40 && capacity in 2..24)
        require(vehicle in course.vehicles && laps in 1..10 && mode in listOf("race","time","free","magic"))
        require(mode!="magic" || vehicle=="kart")
    }
}
@Serializable data class Profile(val name:String,val color:String)
fun normalizeProfile(profile:Profile):Profile {
    val name=profile.name.replace(Regex("(?U)\\s+")," ").trim()
    require(name.codePointCount(0,name.length) in 2..24 && name.none { it.isISOControl() })
    require(profile.color.matches(Regex("#[a-fA-F0-9]{6}")))
    return profile.copy(name=name)
}
@Serializable sealed interface Command
@Serializable @SerialName("connect") data class Connect(val profile:Profile,val version:Int):Command
@Serializable @SerialName("profile") data class ChangeProfile(val profile:Profile):Command
@Serializable @SerialName("resume") data class Resume(val token:String,val version:Int):Command
@Serializable @SerialName("create") data class Create(val settings:Settings,val password:String=""):Command
@Serializable @SerialName("join") data class Join(val lobby:String,val password:String=""):Command
@Serializable @SerialName("ping") data class Ping(val time:Double):Command
@Serializable @SerialName("list") data object ListRooms:Command
@Serializable @SerialName("manage") data class Manage(val lobby:String,val race:String,val action:String,val target:Int=0,val proposal:String="",val settings:Settings?=null,val value:Boolean=false):Command
@Serializable @SerialName("input") data class Drive(val race:String,val seq:Long,val tick:Long,val gas:Double,val brake:Double,val steer:Double,val drift:Boolean=false):Command {
    fun validate() {
        require(gas in 0.0..1.0 && brake in 0.0..1.0 && steer in -1.0..1.0 && seq in 1..4294967295L && tick>=0)
    }
}
@Serializable @SerialName("use") data class Use(val race:String,val action:Long):Command
class Car(val id:Int,var distance:Double,offset:Double,speed:Double=0.0) {
    var motion=Motion().also{it.place(distance,offset);it.u=speed}
    val speed get()=motion.u
    val offset get()=motion.off
    var ack=0L
    var applied=0L
    var finish:Double?=null
    var item=""
    var shots=0
    var drawAt=0L
    var shieldUntil=0L
    var immuneUntil=120L
    var pad=0.0
    fun boost(tick:Long,duration:Int,impulse:Double){
        until=if(effect=="turbo" && until>tick+18 && impulse>2)min(tick+174,max(tick+duration,until+48))
              else max(tick+duration,if(effect=="turbo")until else 0)
        effect="turbo"
        if(motion.u>1)motion.u+=impulse
    }
    var effect=""
    var until=0L
    var input:Drive?=null
    var lastAction=0L
    var respawnTick=0L
    var ghostUntil=0L
    var driftTicks=0
    var checkpoint=0
    var lap=0
    var previousLapTick=0.0
    var lastLap=0.0
    private var stoppedTicks=0
    private var lastDistance=distance
    fun acceptInput(update:Drive) {
        update.validate()
        if(update.seq>(input?.seq?:ack)) input=update
    }
    fun resetOnTrack(tick:Long){
        motion=Motion().also{it.place(distance,0.0)}
        respawnTick=tick;ghostUntil=tick+180;stoppedTicks=0
    }
    fun advance(tick:Long,settings:Settings) {
        if(finish!=null) return
        if(tick>=until) effect=""
        val update=input
        if(update!=null && update.seq>ack){ack=update.seq;applied=tick}
        val active=update?.takeIf{tick-applied<15}
        val vehicle=course.vehicles.getValue(settings.vehicle)
        val tune=if(settings.pace=="sport")vehicle.sport else vehicle.rust
        val controls=active?:if(speed>1)slowDown else neutral
        if(vehicle.kd==1 && controls.drift && abs(controls.steer)>.25 && speed>6 && !motion.air){
            driftTicks=min(132,driftTicks+1)
        }else if(driftTicks>0){
            if(driftTicks>42 && effect.isEmpty())boost(tick,if(driftTicks>90)75 else 39,1.4)
            driftTicks=0
        }
        repeat(2){motion.integrate(vehicle,tune,controls,effect,settings.pace=="rust")}
        motion.updateProjection()
        if(settings.mode=="free")return
        if(motion.near>15){resetOnTrack(tick);return}
        if(abs(distance-lastDistance)>1||controls.gas<=0){
            stoppedTicks=0;lastDistance=distance
        }else if(++stoppedTicks>168){resetOnTrack(tick);return}
        val delta=motion.projectedDistance()-distance
        val advance=delta-round(delta/course.length)*course.length
        if(abs(advance)>max(2.0,hypot(speed,motion.v)/30)){
            resetOnTrack(tick);return
        }
        recordPassages(distance+advance,tick,settings.laps)
    }
    fun recordPassages(next:Double,tick:Long,laps:Int){
        val previous=distance
        distance=next
        while(lap<laps){
            val gate=(lap+(checkpoint+1)/16.0)*course.length
            if(previous>=gate || distance<gate)break
            checkpoint++
            if(checkpoint==16){
                val time=tick-1+(gate-previous)/(distance-previous)
                lap++;checkpoint=0
                lastLap=time-previousLapTick;previousLapTick=time
                if(lap==laps){
                    finish=time;distance=gate;motion.u=0.0;motion.v=0.0
                }
            }
        }
    }
    companion object{
        val neutral=Drive("",0,0,0.0,0.0,0.0)
        val slowDown=neutral.copy(brake=.7)
    }
}
fun resolveVehicleContact(first:Motion,second:Motion,vehicle:Vehicle){
    if(squaredDistance(first.x-second.x,first.z-second.z)>vehicle.gap*vehicle.gap)return
    val fx=sin(first.yaw);val fz=cos(first.yaw)
    val sx=sin(second.yaw);val sz=cos(second.yaw)
    var closest=vehicle.cr*vehicle.cr
    var dx=0.0;var dz=0.0;var armA=0.0;var armB=0.0
    for(a in vehicle.co)for(b in vehicle.co){
        val x=first.x+fx*a-second.x-sx*b
        val z=first.z+fz*a-second.z-sz*b
        val distance=squaredDistance(x,z)
        if(distance<closest){closest=distance;dx=x;dz=z;armA=a;armB=b}
    }
    if(closest>=vehicle.cr*vehicle.cr)return
    val length=sqrt(closest)
    val nx=if(length>1e-6)dx/length else 1.0
    val nz=if(length>1e-6)dz/length else 0.0
    val overlap=(vehicle.cr-length)/2
    val speedA=(fx*first.u-fz*first.v)*nx+(fz*first.u+fx*first.v)*nz
    val speedB=(sx*second.u-sz*second.v)*nx+(sz*second.u+sx*second.v)*nz
    first.resolveContact(vehicle,armA,nx,nz,overlap,speedB,.5)
    second.resolveContact(vehicle,armB,-nx,-nz,overlap,-speedA,.5)
}
fun acceptsRestart(yes:Int,no:Int,veto:Boolean)= !veto && yes>0 && yes>=no
class Ballot(val id:String,val deadline:Long,val eligible:Set<Int>) {
    val votes=mutableMapOf<Int,Boolean>()
    fun cast(id:Int,value:Boolean,now:Long) {
        require(now<deadline && id in eligible && id !in votes)
        votes[id]=value
    }
}
