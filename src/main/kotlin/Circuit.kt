package racing

import kotlinx.serialization.*
import kotlinx.serialization.json.*
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Base64
import java.util.zip.Inflater
import java.util.zip.InflaterInputStream
import kotlin.math.*

@Serializable data class Tune(val F:Double,val P:Double,val vm:Double,val cap:Double,val rate:Double,val lat:Double,val bd:Double,val es:Double?=null)
@Serializable data class Vehicle(
    val sport:Tune,val rust:Tune,@SerialName("ns")val nose:Double,@SerialName("w2")val width:Double,
    val gap:Double,@SerialName("so")val lane:Double,val M:Double,val I:Double,val a:Double,val b:Double,
    val t:Double,val r:Double,val cd:Double,val ro:List<Double>,val eb:Double,val br:Double,val rv:Double,
    val vr:Double,val sm:Double,@SerialName("R")val radius:Double,val of:List<Double>,val pt:Double,val rl:Double,val ls:List<Double>,
    val kin:Int=0,val kd:Int=0,val mu:List<Double> = listOf(1.02,.66,.98,.97,.4),val la:List<Double>,val oc:Double,
    val co:List<Double>,val cr:Double
)
@Serializable data class Raster(val o:List<Int>,val w:Int,val h:Int,val x:Double,val y:Double,val s:Double)
@Serializable data class Layout(
    val H:Raster,val S:Raster,val lap:List<Int>,val route:List<Int>,val segs:List<Int>,val trees:List<Int>,
    val hump:List<List<Double>>,val lamps:JsonArray,val bol:JsonArray,val bins:JsonArray,val bench:JsonArray,
    val cars:JsonArray,val cs:List<Double>,val cw:List<Double>
)
val assetJson=Json{ignoreUnknownKeys=true}
data class Point(val x:Double,val z:Double,var tx:Double=0.0,var tz:Double=0.0,var distance:Double=0.0)
class Segment(val x:Double,val z:Double,val endX:Double,val endZ:Double,val radius:Double)
private fun decodeWorld(stream:InputStream):ByteBuffer {
    val chunks=stream.bufferedReader().use{Json.decodeFromString<List<String>>(it.readText())}
    val packed=java.io.ByteArrayOutputStream()
    for(chunk in chunks)packed.write(Base64.getDecoder().decode(chunk))
    val inflater=Inflater(true)
    return try{
        val bytes=InflaterInputStream(packed.toByteArray().inputStream(),inflater).use{it.readBytes()}
        ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    }finally{inflater.end()}
}
fun squaredDistance(x:Double,z:Double)=x*x+z*z
class Circuit(stream:InputStream){
    private val terrain:Raster
    private val surface:Raster
    private val heights:ShortArray
    private val surfaces:ByteArray
    val line:List<Point>
    val start:Double
    private val grid=HashMap<Int,MutableList<Segment>>()
    private val bumps=HashMap<Int,Double>()
    private val maximumSpeeds=mutableMapOf<Tune,DoubleArray>()
    init {
        val bytes=decodeWorld(stream)
        val header=ByteArray(bytes.int)
        bytes.get(header)
        val layout=assetJson.decodeFromString<Layout>(header.decodeToString())
        val base=bytes.position()
        terrain=layout.H;surface=layout.S
        heights=ShortArray(terrain.o[1])
        bytes.position(base+terrain.o[0]).asShortBuffer().get(heights)
        surfaces=ByteArray(surface.o[1])
        bytes.position(base+surface.o[0]).get(surfaces)
        fun readFloats(range:List<Int>):List<Double>{
            bytes.position(base+range[0])
            return List(range[1]){bytes.float.toDouble()}
        }
        line=readFloats(layout.lap).chunked(2){Point(it[0],-it[1])}
        for((i,p) in line.withIndex()){
            val previous=line[wrap(i-1)]
            val next=line[wrap(i+1)]
            val length=hypot(next.x-previous.x,next.z-previous.z)
            p.tx=(next.x-previous.x)/length;p.tz=(next.z-previous.z)/length
            if(i>0)p.distance=previous.distance+hypot(p.x-previous.x,p.z-previous.z)
        }
        val route=readFloats(layout.route).chunked(2){Point(it[0],-it[1])}
        val spacing=route.zipWithNext{a,b->hypot(b.x-a.x,b.z-a.z)}.sum()/(route.size-1)
        fun locate(distance:Double,offset:Double):Point {
            val i=floor(distance/spacing).toInt().coerceIn(0,route.size-2)
            val a=route[i];val b=route[i+1];val fraction=distance/spacing-i
            val dx=b.x-a.x;val dz=b.z-a.z;val length=hypot(dx,dz)
            return Point(a.x+dx*fraction-dz/length*offset,a.z+dz*fraction+dx/length*offset)
        }
        val arch=locate(104.0,0.0)
        val origin=line.minBy{squaredDistance(it.x-arch.x,it.z-arch.z)}
        start=origin.distance+(arch.x-origin.x)*origin.tx+(arch.z-origin.z)*origin.tz
        for((a,b) in layout.hump){
            var distance=a
            while(distance<b){
                var offset=-3.8
                while(offset<3.8){
                    val p=locate(distance,offset)
                    val key=bumpKey(p.x,p.z)
                    val height=.1*min(1.0,min(distance-a,b-distance)/min(1.1,(b-a)/2))
                    bumps[key]=max(height,bumps[key]?:0.0)
                    offset+=.15
                }
                distance+=.12
            }
        }
        readFloats(layout.segs).chunked(4).forEach{addSegment(Segment(it[0],-it[1],it[2],-it[3],0.0))}
        readFloats(layout.trees).chunked(7).forEach{if(it[6]!=0.0)addPost(it[0],-it[1],.14+it[3]*.016)}
        for(objects in listOf(layout.lamps,layout.bol,layout.bins,layout.bench)){
            for(entry in objects){
                val data=entry.jsonArray
                addPost(data[0].jsonPrimitive.double,-data[1].jsonPrimitive.double,if(objects===layout.lamps||objects===layout.bol).12 else .6)
            }
        }
        for(entry in layout.cars){
            val data=entry.jsonArray
            val angle=data[3].jsonPrimitive.double
            for(i in -1..1){
                val length=if(data[4].jsonPrimitive.double==2.0)1.5 else 1.25
                addPost(data[0].jsonPrimitive.double+cos(angle)*i*length,-data[1].jsonPrimitive.double-sin(angle)*i*length,.9)
            }
        }
        addPost(layout.cs[0],-layout.cs[1],9.6);addPost(layout.cw[0],-layout.cw[1],.1)
        for(offset in listOf(-4.6,4.6))locate(104.0,offset).let{addPost(it.x,it.z,.35)}
        for(vehicle in course.vehicles.values)for(tune in listOf(vehicle.sport,vehicle.rust)){
            val limits=DoubleArray(line.size){index->
                var bend=0.0
                for(i in index-2..index+2){
                    val a=line[wrap(i)];val b=line[wrap(i+1)]
                    bend+=abs(a.tx*b.tz-a.tz*b.tx)/10
                }
                min(tune.vm,sqrt(tune.lat/max(bend,.0001)))
            }
            for(i in line.size*2 downTo 0){
                val next=limits[wrap(i+1)]
                limits[wrap(i)]=min(limits[wrap(i)],sqrt(next*next+4*tune.bd))
            }
            maximumSpeeds[tune]=limits
        }
    }
    fun speedLimit(tune:Tune,index:Int):Double{
        val speeds=maximumSpeeds.getValue(tune)
        return min(speeds[wrap(index+2)],speeds[wrap(index+4)])
    }
    fun wrap(index:Int)=Math.floorMod(index,line.size)
    fun indexAt(distance:Double):Int{
        val position=distance-floor(distance/course.length)*course.length
        val found=line.binarySearchBy(position){it.distance}
        return if(found>=0)found else max(0,-found-2)
    }
    fun nearestIndex(x:Double,z:Double,index:Int):Int{
        var best=Double.POSITIVE_INFINITY
        var nearest=index
        for(i in index-14..index+14){
            val point=line[wrap(i)]
            val distance=squaredDistance(point.x-x,point.z-z)
            if(distance<best){best=distance;nearest=wrap(i)}
        }
        return nearest
    }
    private fun addPost(x:Double,z:Double,radius:Double)=addSegment(Segment(x,z,x,z,radius))
    private fun addSegment(segment:Segment){
        val x0=floor(min(segment.x,segment.endX)/8).toInt()
        val x1=floor(max(segment.x,segment.endX)/8).toInt()
        val z0=floor(min(segment.z,segment.endZ)/8).toInt()
        val z1=floor(max(segment.z,segment.endZ)/8).toInt()
        for(i in x0..x1)for(j in z0..z1)grid.getOrPut(i*4096+j){mutableListOf()}.add(segment)
    }
    fun obstacles(x:Int,z:Int):List<Segment> = grid[x*4096+z]?:emptyList()
    fun surfaceAt(x:Double,z:Double):Int{
        val i=((x-surface.x)/surface.s).toInt()
        val j=((-z-surface.y)/surface.s).toInt()
        return if(i in 0 until surface.w && j in 0 until surface.h)surfaces[j*surface.w+i].toInt() and 7 else 1
    }
    private fun bumpKey(x:Double,z:Double)=floor(x*4).toInt()*8192+floor(z*4).toInt()
    private fun sample(raster:Raster,x:Double,z:Double):Double{
        val shift=if(raster===terrain)0.0 else .5
        val u=((x-raster.x)/raster.s-shift).coerceIn(0.0,raster.w-1.001)
        val v=((-z-raster.y)/raster.s-shift).coerceIn(0.0,raster.h-1.001)
        val i=u.toInt();val j=v.toInt();val a=u-i;val b=v-j
        val k=j*raster.w+i
        fun value(index:Int)=if(raster===terrain)(heights[index].toInt() and 65535)/500.0-10 else if(surfaces[index].toInt() and 8!=0).11 else 0.0
        return (value(k)*(1-a)+value(k+1)*a)*(1-b)+(value(k+raster.w)*(1-a)+value(k+raster.w+1)*a)*b
    }
    fun groundAt(x:Double,z:Double)=sample(terrain,x,z)+sample(surface,x,z)+(bumps[bumpKey(x,z)]?:0.0)
}
private var loadedCircuit:Circuit?=null
val circuit:Circuit get()=loadedCircuit?:Circuit(Circuit::class.java.getResourceAsStream("/world.json")!!).also{loadedCircuit=it}
fun loadCircuit(stream:InputStream){loadedCircuit=Circuit(stream)}
