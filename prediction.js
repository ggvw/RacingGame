const clamp=(value,min,max)=>Math.max(min,Math.min(max,value))
export function shortestAngle(angle){
    return angle-Math.round(angle/(2*Math.PI))*2*Math.PI
}
export function replayInputs(car,history,advance,elapsed,tick,inputHz=30,record=()=>{}){
    const predicted={...car,bump:0,hit:0}
    const pending=history.filter(input=>input.seq>car.ack)
    const previous=history.find(input=>input.seq===car.ack)
    const steps=clamp(Math.round(elapsed*.06)+Math.round(pending.length*60/inputHz),0,30)
    for(let i=0;i<steps;i++){
        const input=pending[Math.floor(i*inputHz/60)]||pending.at(-1)||previous
        if(!input)break
        advance(predicted,input,tick+1+i)
        record(tick+1+i,predicted)
    }
    return predicted
}
export function interpolateCar(a,b,from,to,target){
    if(a.respawnTick!==b.respawnTick||Math.hypot(a.x-b.x,a.z-b.z)>10)return b
    const part=from===to?0:clamp((target-from)/(to-from),0,1)
    const elapsed=clamp(target-to,0,120)/1000
    const result={...b}
    for(const key of ['x','y','z','u','v','pitch','roll','st','distance','wheel','da'])
        result[key]=a[key]+(b[key]-a[key])*part
    result.yaw=a.yaw+shortestAngle(b.yaw-a.yaw)*part
    if(elapsed){
        result.x+=(Math.sin(b.yaw)*b.u-Math.cos(b.yaw)*b.v)*elapsed
        result.z+=(Math.cos(b.yaw)*b.u+Math.sin(b.yaw)*b.v)*elapsed
        result.yaw-=b.r*elapsed
    }
    return result
}
