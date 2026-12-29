const spells=['','vonk','ijs','stroop','schild','turbo']
const components=['x','y','z','yaw','u','v','r','st','vy','pitch','roll','pv','rv','sp','da','wheel','off','near','thr','brk']
export function decodeSnapshot(bytes){
    const view=new DataView(bytes)
    const count=view.getUint8(1),crystals=view.getUint8(2),shots=view.getUint8(3)
    const length=32+count*(crystals?144:128)+crystals*4+shots*32
    if(view.getUint8(0)!==2||count>24||bytes.byteLength!==length)throw Error('Onbekend snapshotformaat')
    const hex=Array.from(new Uint8Array(bytes,4,16),byte=>byte.toString(16).padStart(2,'0')).join('')
    const race=hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20)
    const cars=[]
    for(let start=32;start<32+128*count;start+=128){
        const finish=view.getFloat64(start+24)
        const car={id:view.getUint32(start),ack:view.getUint32(start+4),applied:view.getUint32(start+8),
            respawnTick:view.getUint32(start+12),ghostUntil:view.getUint32(start+16),until:view.getUint32(start+20),
            finish:finish<0?null:finish,distance:view.getFloat32(start+32),lastLap:view.getFloat32(start+36),
            i:view.getUint16(start+40),lap:view.getUint8(start+42),checkpoint:view.getUint8(start+43),
            item:spells[view.getUint8(start+44)],effect:spells[view.getUint8(start+45)],driftTicks:view.getUint8(start+46),
            air:!!view.getUint8(start+47)}
        components.forEach((name,index)=>car[name]=view.getFloat32(start+48+index*4))
        cars.push(car)
    }
    const pickups=[],projectiles=[]
    let cursor=32+128*count
    function readInt(){cursor+=4;return view.getUint32(cursor-4)}
    function readFloat(){cursor+=4;return view.getFloat32(cursor-4)}
    if(crystals){
        for(const car of cars){
            car.shieldUntil=readInt();car.immuneUntil=readInt();car.drawAt=readInt();car.shots=readInt()
        }
        for(let i=0;i<crystals;i++)pickups.push(readInt())
        for(let i=0;i<shots;i++)projectiles.push({id:readInt(),owner:readInt(),begin:readInt(),end:readInt(),
            distance:readFloat(),offset:readFloat(),speed:readFloat(),spell:spells[readInt()]})
    }
    return {pickups,projectiles,type:'world',version:2,race,tick:view.getUint32(20),now:Number(view.getBigInt64(24)),cars}
}
