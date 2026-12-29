package racing

import kotlin.test.*

class LobbyTest {
    private val transport=object:Transport {
        override fun enqueue(message:String){}
        override fun enqueueSnapshot(message:ByteArray){}
        override fun disconnectTransport(){}
    }
    private val room=Lobby(Settings("Zuilen",24),null,"room")
    private fun joinPlayer(number:Int,now:Long=0):Player {
        val player=Player(number,Profile("Racer $number","#aabbcc"),transport)
        room.join(player,now)
        return player
    }
    private fun startRace(count:Int){
        repeat(count){joinPlayer(it)}
        room.start(0)
        room.step(4000)
        assertEquals(Phase.RACING,room.phase)
    }
    @Test fun startFullRace(){
        startRace(24)
        assertEquals(24,room.members.map{it.car!!.distance}.toSet().size)
        assertFails{joinPlayer(24)}
        val host=room.host!!
        host.connection=null;host.expires=34000
        room.step(33999)
        assertEquals(host,room.host)
        assertFails{joinPlayer(25)}
        room.step(34000)
        assertEquals(1,room.host!!.id)
        assertNull(joinPlayer(26,34000).car)
    }
    @Test fun mergeWaitingPlayersAndRestart(){
        repeat(22){joinPlayer(it)}
        room.start(0)
        val old=room.race
        val late=joinPlayer(22,3999)
        assertNull(late.car)
        room.step(3999)
        assertEquals(0,room.tick)
        room.step(4000)
        val ballot=room.ballot!!
        joinPlayer(23,4100)
        assertSame(ballot,room.ballot)
        repeat(22){ballot.cast(it,it<11,5000)}
        room.step(18999)
        assertEquals(old,room.race)
        room.step(19000)
        assertNotEquals(old,room.race)
        assertEquals(24,room.members.count{it.car!=null})
        assertFails{room.manage(room.host!!,Manage(room.id,old,"close"),19001)}
    }
    @Test fun rejectLateVetoAndDoubleVote(){
        startRace(2)
        joinPlayer(2,4500)
        val vote=room.ballot!!
        val veto=Manage(room.id,room.race,"veto",proposal=vote.id)
        assertFails{room.manage(room.members[1],veto,5000)}
        assertFails{room.manage(room.host!!,veto,vote.deadline)}
        vote.cast(0,true,5000)
        assertFails{vote.cast(0,true,5001)}
        room.manage(room.host!!,veto,vote.deadline-1)
        assertNull(room.ballot)
        joinPlayer(3,20000)
        room.step(80000)
        assertNull(room.ballot)
        joinPlayer(4,80000)
        assertNotNull(room.ballot)
    }
    @Test fun cancelWhenSpectatorLeaves(){
        startRace(2)
        val spectator=joinPlayer(2,5000)
        assertNotNull(room.ballot)
        room.remove(spectator)
        assertNull(room.ballot)
        room.members.toList().forEach(room::remove)
        assertEquals(Phase.CLOSED,room.phase)
    }
    @Test fun avoidNegativePickupsAndDuplicateActions(){
        room.settings=Settings("Magic",24,"kart",1,"magic")
        startRace(24)
        val car=room.members.last().car!!
        car.distance=-100.01;car.motion.place(car.distance,0.0);car.motion.u=10.0
        room.step(4017)
        assertEquals("",car.item)
        car.distance=150-circuit.start;car.motion.place(car.distance,0.0)
        room.step(4034)
        assertTrue(car.drawAt>0)
        car.item="turbo";car.shots=1
        room.useItem(car,1)
        car.item="schild"
        room.useItem(car,1)
        assertEquals("turbo",car.effect)
        assertEquals("schild",car.item)
    }
}
