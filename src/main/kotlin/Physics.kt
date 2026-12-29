package racing

import kotlin.math.*
import kotlinx.serialization.Serializable

private const val gravity=9.81
private const val step=1.0/120
private fun unit(value:Double)=value.coerceIn(0.0,1.0)
private fun tireForce(angle:Double,load:Double)=-load*sin(1.38*atan(angle*10.5))
fun shortestAngle(angle:Double)=angle-round(angle/(2*PI))*2*PI

// game.js uses metres, +Y up, forward (sin(yaw),cos(yaw)), positive steering to the right.
@Serializable
class Motion {
    var x=0.0;var y=0.0;var z=0.0;var yaw=0.0
    var u=0.0;var v=0.0;var r=0.0;var st=0.0;var vy=0.0
    var pitch=0.0;var roll=0.0;var pv=0.0;var rv=0.0;var sp=0.0
    var air=false;var da=0.0;var wheel=0.0
    var i=0;var off=0.0;var near=0.0

    fun place(distance:Double,offset:Double){
        i=circuit.indexAt(circuit.start+distance)
        val point=circuit.line[i]
        val remainder=circuit.start+distance-point.distance
        val along=remainder-round(remainder/course.length)*course.length
        x=point.x-point.tz*offset+along*point.tx
        z=point.z+point.tx*offset+along*point.tz
        y=circuit.groundAt(x,z)
        yaw=atan2(point.tx,point.tz)
        off=offset;near=abs(offset)
    }
    fun updateProjection(){
        i=circuit.nearestIndex(x,z,i)
        val point=circuit.line[i]
        near=hypot(point.x-x,point.z-z)
        off=(z-point.z)*point.tx-(x-point.x)*point.tz
    }
    fun projectedDistance():Double{
        val point=circuit.line[i]
        return point.distance+(x-point.x)*point.tx+(z-point.z)*point.tz-circuit.start
    }
    fun assistSteering(steer:Double,vehicle:Vehicle):Double{
        val ahead=circuit.line[circuit.wrap(i+round((vehicle.la[0]+u*vehicle.la[1])/2).toInt())]
        val target=off.coerceIn(-1.5,1.5)*vehicle.oc
        val turn=shortestAngle(yaw-atan2(ahead.x-ahead.tz*target-x,ahead.z+ahead.tx*target-z))
        val correction=(turn*(1+u*.12)*2.6-r*.30).coerceIn(-1.0,1.0)
        return (steer*.85+correction*(.72-.5*abs(steer))).coerceIn(-1.0,1.0)
    }
    fun integrate(vehicle:Vehicle,tune:Tune,input:Drive,effect:String,assist:Boolean){
        val forwardX=sin(yaw);val forwardZ=cos(yaw)
        var gas=input.gas;var brake=input.brake;var steer=input.steer
        val handbrake=input.drift && vehicle.kd==0
        val speed=abs(u)
        val drifting=input.drift && vehicle.kd!=0 && speed>5
        val point=circuit.line[i]
        if(assist && !handbrake && near<=7 && u>=2 && forwardX*point.tx+forwardZ*point.tz>=.45){
            steer=assistSteering(steer,vehicle)
            val limit=circuit.speedLimit(tune,i)
            if(brake==0.0 && u>limit*1.10){
                gas=0.0;brake=((u-limit*1.06)*.12).coerceIn(0.0,.5)
            }
        }
        val turbo=effect=="turbo"
        when(effect){
            "vonk"->{gas=0.0;steer=0.0;brake=if(u>3).5 else 0.0}
            "ijs","stroop"->{
                val limit=tune.vm*if(effect=="ijs").5 else .42
                if(effect=="ijs")steer*=.65
                if(u>limit)gas=0.0
                if(u>limit*1.4)brake=max(brake,.3)
            }
        }
        val surface=circuit.surfaceAt(x,z)
        val grip=(vehicle.mu.getOrNull(surface)?:.6)*if(effect=="ijs").55 else 1.0
        val wheelbase=vehicle.a+vehicle.b
        val cap=(if(drifting)1.25 else 1.0)*min(vehicle.sm,atan2(wheelbase*grip*gravity*tune.cap,max(u*u,if(vehicle.kin==1)5.0 else 14.0)))
        val steeringStep=step*(2.4-min(1.5,speed*.045))*tune.rate
        st+=(steer*cap-st).coerceIn(-steeringStep,steeringStep)
        val load=if(air)0.0 else (1+sp*1.2).coerceIn(.2,1.6)
        var force=0.0
        if(gas>0||turbo && brake<=0){
            val torque=tune.F*(if(turbo)2.9 else 1.0)*(.55+.45*min(1.0,speed/5))
            val power=tune.P*(if(turbo)3.6 else 1.0)/max(speed,4.0)
            force=min(torque,power)*(if(turbo)1.0 else gas)*unit((tune.vm*(if(turbo)1.42 else 1.02)-u)*.6)
        }
        if(!turbo && u>tune.vm*1.05 && vehicle.kd!=0)force-=vehicle.M*1.5
        if(brake>0)force-=brake*when{u>.6->vehicle.M*vehicle.br;u> -vehicle.vr->vehicle.rv;else->0.0}
        if(gas<=0 && brake<=0 && u>.5)force-=vehicle.M*vehicle.eb
        val maximum=grip*vehicle.M*gravity*load
        force=force.coerceIn(-maximum,maximum)
        val drag=.61*vehicle.cd*u*speed+vehicle.ro[if(surface==1)1 else 0]*sign(u)*min(1.0,speed)+(if(surface==1)vehicle.ro[2]*u else 0.0)
        if(vehicle.kin==1){
            if(!air){
                val limit=grip*gravity*1.05/max(speed,1.0)
                val target=(u*tan(st)/wheelbase).coerceIn(-limit,limit)
                u+=step*(force-drag)/vehicle.M
                r+=(target-r)*step*10
                v*=exp(-step*7)
            }
        }else{
            val ratio=if(maximum==0.0)0.0 else force/maximum
            val lateral=sqrt(max(.12,1-ratio*ratio*.72))
            val velocity=v+vehicle.a*r
            val c=cos(st);val s=sin(st)
            val frontSlip=atan2(velocity*c-u*s,max(abs(u*c+velocity*s),2.5))
            val rearSlip=atan2(v-vehicle.b*r,max(speed,2.5))
            val front=tireForce(frontSlip,maximum*.5*lateral)
            val rear=tireForce(rearSlip,maximum*.5*(if(gas>.5 && ratio>0).3+.7*lateral else lateral)*(if(handbrake&&speed>3).42 else 1.0)*1.04)
            if(handbrake && speed>1)force-=vehicle.M*2.2*sign(u)
            if(drifting)force-=vehicle.M*.5
            if(!air){
                u+=step*((force-drag-front*s)/vehicle.M+r*v)
                v+=step*((front*c+rear)/vehicle.M-r*u)
                r+=step*((vehicle.a*front*c-vehicle.b*rear)/vehicle.I)
                val damping=if(handbrake).25 else tune.es?:if(assist)2.9 else 1.7
                r-=r*damping*step*if(abs(rearSlip)>.09)2.2 else .45
                if(speed<2.5){
                    v*=exp(-step*9*(1-speed/2.5))
                    r+=(u*tan(st)/wheelbase-r)*step*14*(1-speed/2.5)
                }
            }
        }
        if(!air && gas<=0 && speed<.25 && brake<=0)u*=.9
        yaw-=r*step
        x+=(forwardX*u-forwardZ*v)*step
        z+=(forwardZ*u+forwardX*v)*step
        updateSuspension(vehicle,(force-drag)/vehicle.M)
        wheel+=step*u/vehicle.r
        da+=((if(drifting&&!air)(steer*1.5).coerceIn(-1.0,1.0)*.42 else 0.0)-da)*step*6
        resolveWorldContacts(vehicle)
    }
    private fun updateSuspension(vehicle:Vehicle,acceleration:Double){
        val sx=sin(yaw);val sz=cos(yaw)
        fun height(a:Double,b:Double)=circuit.groundAt(x+sx*a-sz*b,z+sz*a+sx*b)
        val h0=height(vehicle.a,vehicle.t);val h1=height(vehicle.a,-vehicle.t)
        val h2=height(-vehicle.b,vehicle.t);val h3=height(-vehicle.b,-vehicle.t)
        val ground=(h0+h1+h2+h3)/4
        val delta=ground-y
        air=delta<-.13
        vy+=(if(air)-gravity else delta*vehicle.ls[0]-vy*vehicle.ls[1])*step
        y+=vy*step
        if(y<ground-.12){y=ground-.12;if(vy<0)vy*= -.05}
        sp=(delta*6).coerceIn(-1.0,1.0)
        val targetPitch=atan2((h2+h3-h0-h1)/2,vehicle.a+vehicle.b)-(if(air)0.0 else acceleration.coerceIn(-10.0,10.0)*vehicle.pt)
        val targetRoll=if(vehicle.kin==1)atan2(u*r,gravity) else atan2(h1+h3-h0-h2,4*vehicle.t)+(r*u).coerceIn(-11.0,11.0)*vehicle.rl
        pv+=((targetPitch-pitch)*150-pv*15)*step;pitch+=pv*step
        rv+=((targetRoll-roll)*(if(vehicle.kin==1)95 else 130)-rv*(if(vehicle.kin==1)15 else 13))*step
        roll+=rv*step
    }
    private fun resolveWorldContacts(vehicle:Vehicle){
        val i=floor(x/8).toInt();val j=floor(z/8).toInt()
        val sx=sin(yaw);val sz=cos(yaw)
        for(a in i-1..i+1)for(b in j-1..j+1)for(segment in circuit.obstacles(a,b)){
            val dx=segment.endX-segment.x;val dz=segment.endZ-segment.z
            val length=dx*dx+dz*dz
            val radius=vehicle.radius+segment.radius
            for(offset in vehicle.of){
                val cx=x+sx*offset-segment.x;val cz=z+sz*offset-segment.z
                val fraction=if(length>0)unit((cx*dx+cz*dz)/length) else 0.0
                val nx=cx-dx*fraction;val nz=cz-dz*fraction
                val squared=nx*nx+nz*nz
                if(squared>=radius*radius || squared<1e-10)continue
                val distance=sqrt(squared)
                resolveContact(vehicle,offset,nx/distance,nz/distance,radius-distance)
            }
        }
    }
    fun resolveContact(vehicle:Vehicle,offset:Double,nx:Double,nz:Double,depth:Double,otherVelocity:Double=0.0,scale:Double=1.0){
        x+=nx*depth;z+=nz*depth
        val sx=sin(yaw);val sz=cos(yaw)
        var vx=sx*u-sz*v;var vz=sz*u+sx*v
        val px=vx-sz*r*offset;val pz=vz+sx*r*offset
        val normal=px*nx+pz*nz-otherVelocity
        if(normal>=0)return
        val arm=(sx*nz-sz*nx)*offset
        val impulse= -1.18*normal*scale/(1+arm*arm*vehicle.M/vehicle.I)
        val tangent=(pz*nx-px*nz)*.06*scale
        vx+=nx*impulse+nz*tangent;vz+=nz*impulse-nx*tangent
        r=(r+arm*impulse*vehicle.M/vehicle.I).coerceIn(-3.2,3.2)
        u=vx*sx+vz*sz;v=vz*sx-vx*sz
    }
}
