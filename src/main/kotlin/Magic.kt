package racing

import kotlinx.serialization.Serializable
import kotlin.math.*
import kotlin.random.Random

@Serializable data class MagicRules(val rows:List<Double>,val pads:List<List<Double>>,val weights:List<Map<String,Int>>)
val magicRules=assetJson.decodeFromString<MagicRules>(MagicRules::class.java.getResource("/magic.json")!!.readText())
class Projectile(val id:Int,val owner:Int,val spell:String,val begin:Long,var end:Long,
    var distance:Double,var offset:Double,var speed:Double,var lateral:Double,var bounces:Int=0)
private fun wrapDistance(value:Double)=value-round(value/course.length)*course.length
class MagicRace(private val random:Random=Random.Default) {
    val crystals=LongArray(magicRules.rows.size*3)
    val projectiles=mutableListOf<Projectile>()
    private var nextId=0
    private fun drawSpell(car:Car,cars:List<Car>):String {
        val rank=1+cars.count{it.distance>car.distance}
        val table=magicRules.weights[when{rank==1->0;rank>cars.size-2->2;else->1}]
        var chance=random.nextInt(table.values.sum())
        for((spell,weight) in table){chance-=weight;if(chance<0)return spell}
        return table.keys.first()
    }
    fun activate(car:Car,tick:Long,action:Long){
        if(action<=car.lastAction)return
        car.lastAction=action
        val spell=car.item
        if(spell.isEmpty() || car.finish!=null || car.effect=="vonk")return
        when(spell){
            "schild"->car.shieldUntil=tick+540
            "turbo"->car.boost(tick,126,3.2)
            else->{
                val sticky=spell=="stroop"
                if(sticky && projectiles.count{it.spell=="stroop"}>=12)projectiles.remove(projectiles.first{it.spell=="stroop"})
                val life=when(spell){"vonk"->420;"ijs"->192;else->1920}
                val speed=if(sticky)0.0 else max(car.speed,6.0)+if(spell=="ijs")24 else 15
                val point=circuit.line[car.motion.i]
                val angle=shortestAngle(atan2(point.tx,point.tz)-car.motion.yaw).coerceIn(-.12,.12)
                projectiles.add(Projectile(++nextId,car.id,spell,tick,tick+life,
                    car.distance+(if(sticky)-1.7 else 1.2),car.offset,speed,if(spell=="ijs")angle*speed else 0.0))
            }
        }
        if(--car.shots<=0){car.item="";car.shots=0}
    }
    fun advance(cars:List<Car>,tick:Long){
        for(car in cars){
            if(car.finish!=null)continue
            if(car.drawAt in 1..tick){
                car.drawAt=0
                car.item=drawSpell(car,cars)
                car.shots=if(car.item=="ijs")3 else 1
            }
            val position=car.distance+circuit.start
            val pad=magicRules.pads.firstOrNull{(s,o,w)->abs(wrapDistance(position-s))<4.2&&abs(car.offset-o)<w+.74}
            val direction=circuit.line[car.motion.i]
            val forward=sin(car.motion.yaw)*direction.tx+cos(car.motion.yaw)*direction.tz
            if(pad==null)car.pad=0.0
            else if(pad[0]!=car.pad && car.effect!="vonk" && forward>.2){
                car.pad=pad[0];car.boost(tick,90,3.2)
            }
            for(i in crystals.indices){
                if(crystals[i]>tick || abs(wrapDistance(position-magicRules.rows[i/3]))>=1.15 || abs(car.offset-(i%3-1)*1.55)>=1.0)continue
                crystals[i]=tick+192
                if(car.item.isEmpty() && car.drawAt==0L)car.drawAt=tick+57
            }
        }
        for(shot in projectiles){
            if(shot.end<=tick)continue
            val sticky=shot.spell=="stroop"
            if(!sticky)moveProjectile(shot,cars,tick)
            for(car in cars){
                if(car.finish!=null || car.id==shot.owner && (!sticky||tick-shot.begin<96))continue
                val distance=car.distance-shot.distance
                if(sticky){
                    if(abs(wrapDistance(distance))>=1.15||abs(car.offset-shot.offset)>=1.25)continue
                }else if(abs(distance)>=1.1||abs(car.offset-shot.offset)>=.92)continue
                if(car.immuneUntil>tick||car.effect=="vonk")continue
                if(car.shieldUntil>tick){
                    car.shieldUntil=0;car.immuneUntil=tick+48
                }else{
                    car.effect=shot.spell
                    car.until=tick+if(shot.spell=="vonk")69 else 102
                    car.immuneUntil=tick+when(shot.spell){"vonk"->204;"ijs"->192;else->168}
                    car.motion.u*=when(shot.spell){"vonk"->.38;"ijs"->.72;else->.62}
                    car.motion.v*=.4
                }
                shot.end=if(sticky)min(shot.end,tick+15) else tick
                if(!sticky)break
            }
        }
        projectiles.removeIf{it.end<=tick}
    }
    private fun moveProjectile(shot:Projectile,cars:List<Car>,tick:Long){
        shot.distance+=shot.speed/60
        val spark=shot.spell=="vonk"
        val target=cars.filter{it.id!=shot.owner && it.finish==null && it.distance-shot.distance in -1.0..(if(spark)95.0 else 26.0)}.minByOrNull{it.distance}
        if(spark){
            if(target==null)shot.offset+=(-shot.offset).coerceIn(-1.0/60,1.0/60)*.5
            else{
                shot.speed=max(shot.speed,target.speed+12)
                shot.offset+=(target.offset-shot.offset).coerceIn(-.075,.075)*(if(target.distance-shot.distance<30)1.0 else .35)
            }
        }else{
            if(target!=null && abs(target.offset-shot.offset)<2.1)shot.offset+=(target.offset-shot.offset).coerceIn(-1.1/60,1.1/60)
            shot.offset+=shot.lateral/60
            if(abs(shot.offset)>3.3){
                shot.offset=sign(shot.offset)*3.3;shot.lateral*= -.9
                if(++shot.bounces>2)shot.end=tick
            }
        }
    }
}
