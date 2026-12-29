package racing

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID

val spells=listOf("","vonk","ijs","stroop","schild","turbo")
const val headerBytes=32
const val carBytes=128

fun encodeSnapshot(race:String,tick:Long,cars:List<Car>,magic:MagicRace?=null,now:Long=nowMillis()):ByteArray {
    val raceId=UUID.fromString(race)
    val crystalCount=magic?.crystals?.size?:0
    val shotCount=magic?.projectiles?.size?:0
    val extra=if(magic==null)0 else cars.size*16+crystalCount*4+shotCount*32
    val buffer=ByteBuffer.allocate(headerBytes+carBytes*cars.size+extra).order(ByteOrder.BIG_ENDIAN)
    with(buffer){
        put(2);put(cars.size.toByte());put(crystalCount.toByte());put(shotCount.toByte())
        putLong(raceId.mostSignificantBits);putLong(raceId.leastSignificantBits)
        putInt(tick.toInt());putLong(now)
        for(car in cars){
            val start=position()
            val m=car.motion
            putInt(car.id);putInt(car.ack.toInt());putInt(car.applied.toInt());putInt(car.respawnTick.toInt())
            putInt(car.ghostUntil.toInt());putInt(car.until.toInt())
            putDouble(car.finish?:-1.0);putFloat(car.distance.toFloat());putFloat(car.lastLap.toFloat())
            putShort(m.i.toShort());put(car.lap.toByte());put(car.checkpoint.toByte())
            put(spells.indexOf(car.item).toByte());put(spells.indexOf(car.effect).toByte())
            put(car.driftTicks.toByte());put(if(m.air)1 else 0)
            putFloat(m.x.toFloat());putFloat(m.y.toFloat());putFloat(m.z.toFloat());putFloat(m.yaw.toFloat())
            putFloat(m.u.toFloat());putFloat(m.v.toFloat());putFloat(m.r.toFloat());putFloat(m.st.toFloat())
            putFloat(m.vy.toFloat());putFloat(m.pitch.toFloat());putFloat(m.roll.toFloat())
            putFloat(m.pv.toFloat());putFloat(m.rv.toFloat());putFloat(m.sp.toFloat())
            putFloat(m.da.toFloat());putFloat(m.wheel.toFloat());putFloat(m.off.toFloat());putFloat(m.near.toFloat())
            putFloat((car.input?.gas?:0.0).toFloat());putFloat((car.input?.brake?:0.0).toFloat())
            check(position()==start+carBytes)
        }
        if(magic!=null){
            for(car in cars){
                putInt(car.shieldUntil.toInt());putInt(car.immuneUntil.toInt());putInt(car.drawAt.toInt());putInt(car.shots)
            }
            for(end in magic.crystals)putInt(end.toInt())
            for(shot in magic.projectiles){
                putInt(shot.id);putInt(shot.owner);putInt(shot.begin.toInt());putInt(shot.end.toInt())
                putFloat(shot.distance.toFloat());putFloat(shot.offset.toFloat());putFloat(shot.speed.toFloat())
                putInt(spells.indexOf(shot.spell))
            }
        }
    }
    return buffer.array()
}
