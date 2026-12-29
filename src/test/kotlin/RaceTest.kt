package racing

import kotlin.test.*
import kotlinx.serialization.json.Json

class RaceTest {
    private val lobby=Lobby(Settings("Zuilen",24),null,"id")
    @Test fun loadCircuitGeometry(){ assertEquals(1218,circuit.line.size);assertTrue(circuit.start in 90.0..110.0) }
    @Test fun validateProfile(){
        assertEquals("Jo de Boer",normalizeProfile(Profile(" Jo   de Boer ","#123abC")).name)
        for(name in listOf(" ", "a","b".repeat(25)))assertFails{normalizeProfile(Profile(name,"#ffffff"))}
        assertFails{normalizeProfile(Profile("Jo","red"))}
    }
    @Test fun countVotes(){
        for((yes,no) in listOf(5 to 3,4 to 4,2 to 2,1 to 0,12 to 12,11 to 11))assertTrue(acceptsRestart(yes,no,false))
        assertFalse(acceptsRestart(2,3,false));assertFalse(acceptsRestart(0,0,false));assertFalse(acceptsRestart(8,0,true))
    }
    @Test fun enforceDeadline(){
        val ballot=Ballot("id",15000,setOf(1,2))
        ballot.cast(1,true,14999)
        assertFails{ballot.cast(1,false,14999)}
        assertFails{ballot.cast(2,true,15000)}
        assertFails{ballot.cast(3,true,1)}
    }
    @Test fun preventPositionInjection(){
        val input=Drive("race",1,1,1.0,0.0,0.0)
        assertEquals(input,Json.decodeFromString<Command>(Json.encodeToString<Command>(input)))
        assertFails{Json.decodeFromString<Command>("""{"type":"input","distance":300}""")}
        for(value in listOf(-1.0,1.01,Double.NaN,Double.POSITIVE_INFINITY))assertFails{input.copy(gas=value).validate()}
    }
    @Test fun advanceOncePerTick(){
        val car=Car(1,0.0,0.0)
        val other=Car(1,0.0,0.0)
        for(i in 1L..60L){
            val update=Drive("race",i*10,i,1.0,0.0,0.0)
            car.acceptInput(update)
            repeat(10){other.acceptInput(update.copy(seq=i*10-it,gas=if(it==0)1.0 else 0.0))}
            car.advance(i,lobby.settings);other.advance(i,lobby.settings)
        }
        assertEquals(car.distance,other.distance);assertEquals(600L,car.ack);assertEquals(60L,car.applied)
        assertTrue(car.speed>0)
    }
    @Test fun orderFinishes(){
        val first=Car(2,course.length-.1,0.0,30.0)
        val second=Car(1,course.length-.3,0.0,30.0)
        listOf(first,second).forEach{it.checkpoint=15;it.recordPassages(it.distance+.5,40,1)}
        assertTrue(first.finish!!<second.finish!!)
    }
}
