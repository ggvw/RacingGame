package racing

import kotlin.test.*

class DriveTest{
    @Test fun driveWithAssist(){
        val settings=Settings("Rit",pace="rust")
        val car=Car(1,-3.61,1.35)
        for(tick in 1L..18000L){
            car.acceptInput(Drive("race",tick,tick,1.0,0.0,0.0))
            car.advance(tick,settings)
            if(tick%600==0L)println("$tick: ${car.distance}, ${car.speed}, ${car.motion.near}")
            if(car.finish!=null)break
        }
        assertNotNull(car.finish)
    }
}
