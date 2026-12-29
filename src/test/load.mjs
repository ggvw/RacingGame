import {decodeSnapshot} from '../../snapshot.js'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const url=new URL('live',process.argv[2])
const count=Number(process.argv[3]||2),duration=Number(process.argv[4]||85)
const clients=[]
let activations=0,shots=0,start,received=0,sent=0,snapshots=0
async function connect(index,token){
    const socket=new WebSocket(url,{headers:{Origin:url.origin}})
    socket.binaryType="arraybuffer"
    const client={socket,seq:0,send(type,data={}){
        const body=JSON.stringify({type,...data})
        if(start)sent+=Buffer.byteLength(body)
        socket.send(body)
    },manage(action,data={}){
        this.send('manage',{lobby:this.room.id,race:this.room.race,action,...data})
    }}
    socket.onmessage=({data})=>{
        const message=typeof data==="string"?JSON.parse(data):decodeSnapshot(data)
        if(start)received+=Buffer.byteLength(data)
        if(message.type==='error')throw Error(message.text)
        if(message.type==='connected')Object.assign(client,message)
        if(message.type==='room')client.room=message.room
        if(message.type==='world'){
            client.world=message;shots=Math.max(shots,message.projectiles.length)
            if(start)snapshots++
        }
    }
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;socket.onclose=()=>reject(Error('Gesloten'))})
    if(token)client.send('resume',{version:2,token})
    else client.send('connect',{version:2,profile:{name:'Racer '+index,color:'#1245ab'}})
    await awaitCondition(()=>client.token)
    return client
}
async function awaitCondition(check){
    for(let i=0;i<1100;i++){if(check())return;await wait(20)}
    throw Error('Timeout '+check)
}
for(let i=0;i<count;i++)clients.push(await connect(i))
const host=clients[0]
const mode=process.env.MODE||'race'
host.send('create',{settings:{title:'Test',vehicle:mode==='magic'?'kart':'auto',capacity:24,mode,pace:'rust'}})
await awaitCondition(()=>host.room)
for(const client of clients.slice(1))client.send('join',{lobby:host.room.id})
await awaitCondition(()=>host.room.players.length===count)
host.manage('start')
await awaitCondition(()=>host.room.phase==='RACING')
assert.equal(host.world.cars.length,count)
start=performance.now()
function drive(client){
    const car=client.world?.cars.find(car=>car.id===client.id)
    if(!car)return {gas:0,brake:0,steer:0}
    return {gas:1,brake:0,steer:process.env.WEAVE?Math.cos(client.seq/30)*.02:0}
}
const timer=setInterval(()=>{
    for(const client of clients){
        if(client.socket.readyState!==1 || client.room?.phase!=='RACING')continue
        const seq=++client.seq,race=client.room.race
        client.send('input',{race,seq,tick:seq*2,...drive(client)})
        if(mode==='magic' && seq%15===0 && client.world?.cars.find(car=>car.id===client.id)?.item){activations++;client.send('use',{race,action:seq})}
    }
},1000/30)
if(process.env.LATE){
    const spectator=await connect(100)
    spectator.send('join',{lobby:host.room.id})
    await awaitCondition(()=>host.room.vote)
    host.manage('vote',{proposal:host.room.vote.id,value:true})
    const last=clients.at(-1)
    last.socket.close()
    await wait(500)
    clients[clients.length-1]=await connect(99,last.token)
    await awaitCondition(()=>spectator.room.phase==='COUNTDOWN')
    assert(spectator.room.players.every(p=>p.racer))
    clients.push(spectator)
}
while(performance.now()-start<duration*1000 && host.room.phase!=='FINISHED')await wait(100)
clearInterval(timer)
assert(host.world.tick>0);const seconds=(performance.now()-start)/1000
console.log({count,activations,shots,positions:host.world.cars.map(car=>Math.round(car.distance)),seconds,phase:host.room.phase,tick:host.world.tick,finished:host.world.cars.filter(c=>c.finish).length,Hz:snapshots/count/seconds,down:received/count/seconds,up:sent/count/seconds})
host.manage('close')
await wait(150)
clients.forEach(c=>c.socket.close())
