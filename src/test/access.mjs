import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const url=new URL('live',process.argv[2])
const clients=[]
async function open(name){
    const socket=new WebSocket(url,{headers:{Origin:url.origin}})
    const queue=[]
    const client={
        send(type,data={}){socket.send(JSON.stringify({type,...data}))},
        async receive(type,predicate=()=>true){
            for(let attempt=0;attempt<400;attempt++){
                const index=queue.findIndex(m=>m.type===type&&predicate(m))
                if(index>=0)return queue.splice(index,1)[0]
                await wait(20)
            }
            throw Error(name+' mist '+type+' '+queue.map(m=>m.type))
        },socket
    }
    clients.push(client)
    socket.onmessage=event=>{if(typeof event.data==='string')queue.push(JSON.parse(event.data))}
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
    client.send('connect',{version:2,profile:{name,color:'#334455'}})
    Object.assign(client,await client.receive('connected'))
    return client
}
try{
    const [host,a,b,wrong]=await Promise.all(['Host','A1','B2','Fout'].map(open))
    const settings={title:'Besloten',capacity:2}
    const password=crypto.randomUUID()
    host.send('create',{settings,password})
    const {room}=await host.receive('room')
    assert.equal(room.settings.vehicle,'auto')
    const lobby=room.id
    wrong.send('list')
    assert(!JSON.stringify(await wrong.receive('list')).includes(password))
    wrong.send('join',{lobby,password:'fout'})
    assert.equal((await wrong.receive('error')).text,'Onjuist wachtwoord')
    for(const c of [a,b])c.send('join',{lobby,password})
    const {room:full}=await host.receive('room',m=>m.room.players.length===2)
    const [winner,other]=full.players.some(p=>p.id===a.id)?[a,b]:[b,a]
    assert.equal((await other.receive('error')).text,'Race is vol')
    const change={action:'settings',settings:{...settings,vehicle:'quad'},lobby,race:''}
    winner.send('manage',change)
    assert.equal((await winner.receive('error')).text,'Alleen voor de host')
    host.send('manage',change)
    await winner.receive('room',m=>m.room.settings.vehicle==='quad')
    winner.send('manage',{lobby,race:'',action:'ready',value:true})
    await host.receive('room',m=>m.room.players.some(p=>p.ready))
    host.send('manage',{action:'start',lobby,race:''})
    const countdown=await winner.receive('room',m=>m.room.phase==='COUNTDOWN')
    assert(countdown.room.players.every(p=>p.racer))
    host.send('manage',{action:'leave',lobby,race:countdown.room.race})
    await winner.receive('room',m=>m.room.host===winner.id)
    await winner.receive('room',m=>m.room.phase==='LOBBY'&&m.room.host===winner.id)
    winner.send('manage',{action:'close',lobby,race:''})
    await winner.receive('left')
    console.log('Toegang, laatste plaats, instellingen, ready, overdracht en afgebroken start geslaagd')
}finally{clients.forEach(c=>c.socket.close())}
