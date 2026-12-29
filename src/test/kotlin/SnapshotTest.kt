package racing

import java.io.File
import kotlin.test.*

class SnapshotTest {
    @Test fun shareClientFixtures(){
        val directory=File("build/fixtures").apply{mkdirs()}
        for(vehicle in course.vehicles.keys){
            val settings=Settings("test",vehicle=vehicle)
            val car=Car(1,-3.61,0.0)
            val race="8d2a84dd-d721-494c-b4b2-b2406dc14eee"
            val magic=MagicRace()
            magic.crystals[2]=214
            magic.projectiles.add(Projectile(42,1,"ijs",1,100,2.0,.2,21.0,0.0))
            fun save(tick:Long){
                val data=encodeSnapshot(race,tick,listOf(car),magic,now=100000+tick)
                assertEquals(32+144+42*4+32,data.size)
                File(directory,"$vehicle-$tick.bin").writeBytes(data)
            }
            save(0)
            for(tick in 1L..180){
                car.acceptInput(Drive(race,tick,tick,1.0,0.0,if(tick in 90L..105L).3 else 0.0))
                car.advance(tick,settings)
            }
            save(180)
        }
    }
    @Test fun placeTwentyFourVehicles(){
        for((name,vehicle) in course.vehicles){
            val grid=(0..23).map{index->Motion().also{
                it.place(-vehicle.nose-1.24-index*vehicle.gap,if(index%2==0)vehicle.lane else -vehicle.lane)
            }}
            for((index,car) in grid.withIndex()){
                val x=car.x;val z=car.z
                car.integrate(vehicle,vehicle.sport,Car.neutral,"",false)
                val movement=kotlin.math.hypot(car.x-x,car.z-z)
                assertTrue(movement<.001,"$name $index raakt obstakel ($movement)")
                for(other in grid.take(index)){
                    assertTrue(kotlin.math.hypot(other.x-car.x,other.z-car.z)>vehicle.nose*2,"$name $index overlapt")
                }
            }
        }
    }
    @Test fun rejectReplayedSteering(){
        val car=Car(42,0.0,0.0)
        val input=Drive("a",10,0,1.0,0.0,0.0)
        car.acceptInput(input);car.advance(1,Settings("test"))
        car.acceptInput(input.copy(seq=9,gas=0.0))
        assertEquals(input,car.input)
        assertFails{car.acceptInput(input.copy(seq=Long.MAX_VALUE))}
    }
}
