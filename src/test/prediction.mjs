import {replayInputs,interpolateCar,shortestAngle} from '../../prediction.js'
import assert from 'node:assert/strict'
const start={x:0,y:0,z:0,u:10,v:0,st:0,pitch:0,roll:0,yaw:0,distance:0,ack:0,applied:0,wheel:0,da:0,r:0}
const car={...start,distance:10,z:10}
assert.equal(replayInputs(start,[{seq:1},{seq:2}],state=>state.distance++,0,0).distance,4)
for(const fps of [30,60,120,144]){
    for(let i=0;i<=fps;i++){
        const sample=interpolateCar(start,car,0,1000,i*1000/fps)
        assert(Math.abs(sample.z-i*10/fps)<1e-6)
    }
}
assert.equal(interpolateCar(start,car,0,50,1000).z,11.2)
assert(Math.abs(shortestAngle(2*Math.PI-.01)+.01)<1e-8)
