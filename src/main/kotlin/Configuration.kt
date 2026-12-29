package racing

private fun setting(name:String,default:Int,min:Int,max:Int)=
    (System.getProperty("racing.$name")?.toIntOrNull()?:default).coerceIn(min,max)

object Limits {
    const val physicsHz=60
    const val version=2
    val inputHz=setting("inputHz",30,10,60)
    val snapshotHz=setting("snapshotHz",20,5,60)
    val cooldown=setting("cooldownSeconds",60,0,600)*1000L
    val idleMillis=setting("idleMillis",15000,5000,60000).toLong()
    val sendMillis=setting("sendMillis",3000,500,15000).toLong()
    val rooms=setting("rooms",64,1,512)
    val connections=setting("connections",256,24,4096)
    val maxPayload=setting("messageBytes",2048,1024,8192)
    val queueSize=setting("queue",64,8,256)
    val maxCatchUp=setting("catchUp",5,1,10)
    val reconnectMillis=setting("reserveSeconds",30,1,30)*1000L
}
