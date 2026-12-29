import {NetworkMetrics} from './diagnostics.js'
import {decodeSnapshot} from './snapshot.js'
import {interpolateCar,replayInputs} from './prediction.js'
const statuses={LOBBY:'Wachten op spelers',COUNTDOWN:'Countdown',RESTARTING:'Countdown',RACING:'Race bezig',FINISHED:'Race afgelopen'}
const modes={race:'Race',time:'Tijdrit',magic:'Magic Kart',free:'Vrij rijden'}
const byId=id=>document.getElementById(id)
const style=document.createElement('style')
style.textContent=`
#network,#feedback,#metrics{position:fixed;z-index:25;background:#07274ef5;color:white;padding:18px;border-radius:14px;box-shadow:0 10px 40px #001c3944}
#network{inset:8% auto auto 50%;transform:translateX(-50%);width:min(94vw,650px);max-height:84vh;overflow:auto;touch-action:pan-y}
#network.live{inset:24% auto auto 12px;transform:none;width:min(310px,46vw);max-height:55vh;font-size:13px;background:#07274eb8;padding:8px}
#network :is(input,select,button){border:0;border-radius:6px;padding:9px;margin:4px;background:white;color:#092850;font:inherit;max-width:95%}
#network button{font-weight:bold}#network button:hover{background:#ffda50}#network button:disabled{opacity:.5}
#network h2{margin:0 0 12px}#network article{border-top:1px solid #ffffff44;padding:8px}
#network .primary{background:var(--red);color:white}#feedback{bottom:14%;left:30%}#metrics{top:12%;right:2%;pointer-events:none;white-space:pre-line;font:12px/1.5 monospace;background:#00172dbb}
`
document.head.append(style)
function createPanel(id){
    const panel=document.createElement('div')
    panel.id=id;panel.hidden=true;document.body.append(panel)
    return panel
}
const panel=createPanel('network'),feedback=createPanel('feedback'),metrics=createPanel('metrics')
let noticeTimer
function notify(text){
    feedback.textContent=text;feedback.hidden=false
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>feedback.hidden=true,3200)
}
function button(title,action,parent=panel){
    const element=document.createElement('button')
    element.textContent=title;element.onclick=action;parent.append(element)
    return element
}
function showPanel(markup,live=false){
    byId('menu').inert=true;panel.classList.toggle('live',live);panel.innerHTML=markup;panel.hidden=false
}
function options(values){
    return Object.entries(values).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('')
}
export function setupMultiplayer(vehicles,game){
    let profile=JSON.parse(localStorage.getItem('racingProfile')||'null')
    let socket,id,token,room,page,rooms=[],attempts=0,sequence=0,action=0,follow=0
    const diagnostics=new NetworkMetrics(),predictions=new Map()
    const hardLimit=Number(localStorage.getItem('racingCorrectionMeters'))||3
    let history=[],inputHz=30,snapshotHz=20,correctionX=0,correctionZ=0,lastCorrection=-1
    function resetTimeline(){
        history=[];frames=[];predictions.clear();diagnostics.reset()
        correctionX=correctionZ=0;lastCorrection=-1;delay=100;jitter=0;lastSnapshot=0
    }
    let offset=0,rtt=0,samples=[],frames=[],lastSnapshot=0,delay=100,jitter=0
    const serverTime=()=>performance.now()+offset
    function send(type,data={}){
        if(socket?.readyState===1)socket.postMessage({type,...data})
    }
    function manage(action,data={}){
        if(room)send('manage',{action,lobby:room.id,race:room.race,...data})
    }
    function leaveMenu(){
        page=null;byId('menu').inert=false;panel.hidden=true;metrics.hidden=true;token=null
        const old=socket;socket=null;old?.postMessage({stop:true})
    }
    function editProfile(){
        page='profile'
        showPanel('<h2>Profiel</h2>Naam <input id="nickname"><br>Helmkleur <input type="color" id="picker"><input id="hex" size="8"><br>')
        const picker=byId('picker'),hex=byId('hex'),name=byId('nickname')
        name.value=profile?.name||''
        picker.value=hex.value=profile?.color||'#e23730'
        picker.oninput=()=>hex.value=picker.value
        hex.oninput=()=>picker.value=hex.value
        for(const color of ['#e23730','#ffbd00','#35d8bc','#4076ee']){
            button('●',()=>hex.value=picker.value=color).style.color=color
        }
        panel.append(document.createElement('br'))
        button('Opslaan',()=>{
            const normalized=name.value.replace(/[\s\u0085]+/gu,' ').trim()
            if([...normalized].length<2||[...normalized].length>24||/\p{Cc}/u.test(normalized)||!/^#[a-f\d]{6}$/i.test(hex.value))return notify('Gebruik 2–24 tekens en #RRGGBB')
            profile={name:normalized,color:hex.value,id:profile?.id||crypto.getRandomValues(new Uint32Array(4)).join('-')}
            localStorage.setItem('racingProfile',JSON.stringify(profile));connect()
        }).className='primary'
        button('Terug',leaveMenu)
    }
    function menu(){
        page='menu';room=null;frames=[];game.stop()
        showPanel('<h2>Multiplayer · Rondje Zuilen</h2>')
        button('Race hosten',()=>configure())
        button('Race joinen',browse)
        button('Terug naar hoofdmenu',leaveMenu)
    }
    function configure(current){
        page='configure'
        showPanel(`<h2>Rondje Zuilen</h2>Racenaam <input id="title"><br>Plaatsen <input type="number" id="capacity" min="2" max="24" value="8"><br>
        Voertuig <select id="vehicle">${options(Object.fromEntries(Object.entries(vehicles).map(([key,v])=>[key,v.nm])))}</select>
        Rijstijl <select id="pace"><option value="sport">Sport</option><option value="rust">Rustig</option></select>
        Wegdek <select id="wet"><option value="0">Droog</option><option value="1">Vochtig</option><option value="2">Nat</option></select><br>
        Modus <select id="raceMode">${options(modes)}</select><br>Rondes <input type="number" min="1" max="10" value="1" id="laps"><br>
        ${current?'':'<label><input id="locked" type="checkbox">Privé</label><input type="password" placeholder="Wachtwoord" id="password" hidden>'}<br>`)
        if(current){
            for(const field of ['title','capacity','vehicle','laps','pace','wet'])byId(field).value=current[field]
            byId('raceMode').value=current.mode
        }else byId('locked').onchange=()=>byId('password').hidden=!byId('locked').checked
        byId('raceMode').onchange=()=>{
            if(byId('vehicle').disabled=byId('raceMode').value==='magic')byId('vehicle').value='kart'
        }
        byId('raceMode').onchange()
        button(current?'Opslaan':'Race maken',()=>{
            const settings={title:byId('title').value.trim(),capacity:+byId('capacity').value,vehicle:byId('vehicle').value,laps:+byId('laps').value,pace:byId('pace').value,wet:+byId('wet').value,mode:byId('raceMode').value}
            if(current)return manage('settings',{settings})
            const password=byId('locked').checked?byId('password').value:''
            if(byId('locked').checked&&!password)return notify('Vul een wachtwoord in')
            send('create',{settings,password})
        }).className='primary'
        button('Terug',current?showRoom:menu)
    }
    function describe(entry){
        const {settings,players,host,locked,phase}=entry
        const racers=players.filter(p=>p.racer).length
        return [locked?'🔒 Privé':'Openbaar',settings.title,'Host '+players.find(p=>p.id===host)?.name,
            players.length+'/'+settings.capacity,'Zuilen',vehicles[settings.vehicle].nm,modes[settings.mode],
            settings.pace,['Droog','Vochtig','Nat'][settings.wet],settings.laps+' ronde(s)',statuses[phase],phase==='LOBBY'?'':racers+' racers · '+(players.length-racers)+' kijkers'].join(' · ')
    }
    function browse(){
        page='browse'
        showPanel(`<h2>Race joinen</h2><input placeholder="Zoek race" id="search"><select id="access"><option>Alle</option><option>Openbaar</option><option>Privé</option></select>
        <select id="status"><option value="">Alle statussen</option>${options(statuses)}</select>
        <select id="order"><option>Naam</option><option>Bezetting</option></select><label><input type="checkbox" id="space">Vrije plaatsen</label><div id="results"></div>`)
        for(const key of ['search','access','status','order','space'])byId(key).oninput=renderList
        button('Verversen',()=>send('list'));button('Terug',menu);send('list')
    }
    function renderList(){
        if(page!=='browse')return
        const results=byId('results')
        results.replaceChildren()
        rooms.sort((a,b)=>byId('order').selectedIndex?b.players.length-a.players.length:a.settings.title.localeCompare(b.settings.title))
        for(const entry of rooms){
            const full=entry.players.length>=entry.settings.capacity
            if(!entry.settings.title.toLowerCase().includes(byId('search').value.toLowerCase()) ||
                byId('access').selectedIndex && byId('access').selectedIndex!==1+Number(entry.locked) ||
                byId('status').value && byId('status').value!==entry.phase || full&&byId('space').checked)continue
            const row=document.createElement('article')
            row.textContent=describe(entry)+' · '+Math.round(rtt)+' ms'
            results.append(row)
            button(entry.phase==='LOBBY'?'Join':'Eerst meekijken',()=>{
                if(!entry.locked)return send('join',{lobby:entry.id})
                page='password';showPanel('<h2>Privérace</h2><input type="password" id="password">')
                button('Join',()=>send('join',{lobby:entry.id,password:byId('password').value}))
                button('Terug',browse)
            },row).disabled=full
        }
        if(!results.children.length)results.textContent='Geen races gevonden'
    }
    function showRoom(){
        page='room'
        const me=room.players.find(p=>p.id===id),host=room.host===id,live=!!room.race
        showPanel('<div id="info"></div><strong id="remaining"></strong><div id="standing"></div>',live)
        byId('info').textContent=describe(room)
        if(!live){
            for(const player of room.players){
                const row=document.createElement('article')
                const dot=document.createElement('span');dot.textContent='● ';dot.style.color=player.color
                row.append(dot,player.name,player.id===room.host?' · Host':'',!player.online?' · Gereserveerd':player.ready?' · Klaar':' · Verbonden')
                panel.append(row)
            }
            button(me.ready?'Niet klaar':'Klaar',()=>manage('ready',{value:!me.ready}))
            if(host){
                button('Instellingen',()=>configure(room.settings))
                button('Start race',()=>manage('start')).className='primary'
            }
        }else if(!me.racer){
            panel.append('Je kijkt mee tot de volgende start. ')
            button('‹',()=>follow--);button('›',()=>follow++)
        }
        const vote=room.vote
        if(vote){
            panel.append('Herstart voor '+room.players.filter(p=>!p.racer).map(p=>p.name).join(', ')+'? '+vote.yes+' voor · '+vote.no+' tegen')
            if(vote.remaining.includes(id)){
                button('Ja (J)',()=>cast(true));button('Nee (N)',()=>cast(false))
            }
            if(host)confirmAction('Veto','veto')
        }
        if(host){
            const tools=document.createElement('details')
            tools.innerHTML='<summary>Beheer</summary>';panel.append(tools)
            if(room.phase==='RACING'){
                confirmAction('Herstart','restart',tools)
                button('Stemming',()=>manage('propose'),tools)
            }
            for(const p of room.players)if(p.id!==id)button('Verwijder '+p.name,()=>manage('kick',{target:p.id}),tools)
            confirmAction('Sluiten','close',tools)
        }
        button('Vertrekken',()=>manage('leave'))
    }
    function confirmAction(title,action,parent){
        const control=button(title,()=>{
            control.textContent='Bevestig '+title
            control.onclick=()=>manage(action,{proposal:room.vote?.id||''})
        },parent)
    }
    function cast(value){
        if(room?.vote?.remaining.includes(id))manage('vote',{proposal:room.vote.id,value})
    }
    function connect(){
        if(!profile)return editProfile()
        showPanel('Verbinden…');button('Terug',leaveMenu)
        const url=new URL('live',location.href);url.protocol=location.protocol==='https:'?'wss:':'ws:'
        const active=socket=new Worker(new URL('./transport.js',import.meta.url),{type:'module'})
        active.postMessage({url:url.href,sequence})
        active.onerror=()=>{active.terminate();active.onclose()}
        active.onopen=()=>token&&room?send('resume',{version:2,token}):send('connect',{version:2,profile:{name:profile.name,color:profile.color}})
        active.onclose=()=>{
            if(active!==socket)return
            notify('Verbinding verbroken')
            if(++attempts>7){menu();leaveMenu();return}
            setTimeout(()=>{if(active===socket)connect()},Math.min(5000,300*2**attempts))
        }
        active.onmessage=({data:event})=>{
            if(active!==socket)return
            if(event.event==='open'){active.readyState=1;active.onopen();return}
            if(event.event==='close'){active.readyState=3;active.onclose();return}
            if(event.event==='sent'){
                diagnostics.counters.inputs++;diagnostics.counters.outgoing+=event.bytes
                sequence=event.input.seq;active.bufferedAmount=event.buffered
                if(event.input.race===room?.race){
                    history.push(event.input)
                    if(history.length>60)history.shift()
                }
                return
            }
            diagnostics.counters.incoming+=typeof event.data==='string'?new TextEncoder().encode(event.data).length:event.data.byteLength
            const message=typeof event.data==='string'?JSON.parse(event.data):decodeSnapshot(event.data),now=performance.now()
            switch(message.type){
                case 'connected':
                    attempts=0;token=message.token;id=message.id;samples=[];offset=message.now-now;resetTimeline()
                    if(room)diagnostics.reconnects++
                    inputHz=message.inputHz;snapshotHz=message.snapshotHz
                    active.postMessage({inputHz})
                    send('ping',{time:now});if(!room)menu();break
                case 'pong':
                    rtt=now-message.time;samples.push([rtt,message.now-now+rtt/2])
                    if(samples.length>12)samples.shift()
                    offset=samples.reduce((a,b)=>a[0]<b[0]?a:b)[1];break
                case 'list':rooms=message.rooms;renderList();break
                case 'left':token=message.token;menu();break
                case 'notice':case 'error':
                    notify(message.text)
                    if(message.text==='Sessie verlopen'){room=null;token=null;game.stop();active.postMessage({stop:true});active.onclose()}
                    break
                case 'room':
                    if(room?.race!==message.room.race){active.postMessage({reset:true});resetTimeline();follow=0;game.stop()}
                    room=message.room;showRoom()
                    if(room.race)game.start(room)
                    break
                case 'world':
                    if(message.race!==room?.race||message.tick<=(frames.at(-1)?.tick??-1))break
                    diagnostics.counters.snapshots++
                    if(frames.length){
                        const ticks=message.tick-frames.at(-1).tick
                        diagnostics.counters.serverTicks+=ticks
                        diagnostics.skipped+=Math.max(0,Math.round(ticks*snapshotHz/60)-1)
                        jitter=.9*jitter+.1*Math.min(300,Math.abs(now-lastSnapshot-1000/snapshotHz))
                    }
                    lastSnapshot=now
                    frames.push(message);if(frames.length>32)frames.shift()
            }
        }
    }
    addEventListener('blur',()=>{
        if(room?.phase==='RACING'&&room.players.some(p=>p.id===id&&p.racer))
            send('input',{race:room.race,gas:0,brake:0,steer:0})
    })
    byId('itm').addEventListener('pointerdown',()=>{
        if(room?.settings.mode==='magic'&&room.players.some(p=>p.racer&&p.id===id))send('use',{race:room.race,action:++action})
    })
    byId('bR').addEventListener('click',()=>{if(room?.phase==='RACING')manage('reset')})
    byId('profile').onclick=editProfile;byId('online').onclick=connect
    addEventListener('keydown',event=>{
        if(event.code==='F8'&&socket)metrics.hidden=!metrics.hidden
        if(!room?.race||event.repeat)return
        if(event.code==='KeyR')manage('reset')
        if(event.code==='KeyJ')cast(true)
        if(event.code==='KeyN')cast(false)
        if(event.code==='BracketLeft')follow--
        if(event.code==='BracketRight')follow++
        if(event.code==='Space'&&room.settings.mode==='magic')send('use',{race:room.race,action:++action})
    })
    setInterval(()=>{
        if(socket?.readyState!==1)return
        send('ping',{time:performance.now()})
        if(page==='browse')send('list')
    },2000)
    setInterval(()=>{
        if(!game.loaded()||room?.phase!=='RACING'||!room.players.some(p=>p.id===id&&p.racer)||socket?.bufferedAmount>8192)return
        send('input',{race:room.race,...game.controls()})
    },1000/30)
    return function renderOnline(dt){
        const latest=frames.at(-1)
        if(!room?.race||!latest)return
        const now=serverTime(),remaining=byId('remaining')
        if(remaining)remaining.textContent=room.vote||room.phase==='COUNTDOWN'?Math.max(0,Math.ceil(((room.vote||room).deadline-now)/1000))+' s':''
        const desired=Math.max(75,Math.min(250,2000/snapshotHz+jitter*2+rtt*.5))
        if(Math.abs(desired-delay)>4)delay+=Math.max(-dt*12,Math.min(dt*40,desired-delay))
        const target=now-delay
        const right=frames.findIndex(f=>f.now>=target)
        let steps=0
        const before=right<0?latest:frames[Math.max(0,right-1)],after=frames[right]||latest
        const cars=latest.cars.map(car=>{
            const a=before.cars.find(c=>c.id===car.id)||car,b=after.cars.find(c=>c.id===car.id)||car
            if(car.id!==id)return interpolateCar(a,b,before.now,after.now,target)
            if(car.finish!=null||room.phase!=='RACING'||now-latest.now>500)return car
            const estimate=predictions.get(latest.tick)
            if(lastCorrection!==latest.tick && estimate){
                const dx=estimate.x-car.x,dz=estimate.z-car.z
                const error=Math.hypot(dx,dz)
                const hard=error>=hardLimit || estimate.respawnTick!==car.respawnTick
                if(error>.01)diagnostics.recordError(error,hard)
                correctionX=hard?0:correctionX+dx;correctionZ=hard?0:correctionZ+dz
                lastCorrection=latest.tick
            }
            const predicted=replayInputs(car,history,game.advance,now-latest.now,latest.tick,inputHz,(tick,state)=>{
                steps++
                predictions.set(tick,{x:state.x,z:state.z,respawnTick:state.respawnTick})
                if(predictions.size>90)predictions.delete(predictions.keys().next().value)
            })
            correctionX*=Math.exp(-dt*14);correctionZ*=Math.exp(-dt*14)
            predicted.x+=correctionX;predicted.z+=correctionZ
            return predicted
        })
        const targets=room.players.filter(p=>p.racer&&p.online)
        const focus=cars.some(c=>c.id===id)?id:targets[((follow%targets.length)+targets.length)%targets.length]?.id
        if(focus)game.draw(cars,focus,room,dt,latest,latest.tick+(target-latest.now)*.06,focus===id)
        if(byId('standing')){
            const ranks=cars.sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity)||b.distance-a.distance||a.id-b.id)
            byId('standing').textContent=focus?ranks.map((c,i)=>(i+1)+'. '+(room.players.find(p=>p.id===c.id)?.name||'')+' '+(c.finish?'🏁 '+(c.finish/60).toFixed(2)+'s':c.effect||c.item||'')).join(' · '):'Wachten op racers'
        }
        diagnostics.recordFrame(room.phase==='RACING'?target-latest.now:0,steps)
        if(!metrics.hidden)metrics.textContent=diagnostics.describe({samples,jitter,offset,delay,
            occupancy:right<0?0:frames.length-right,buffered:socket?.bufferedAmount,age:now-latest.now,race:room.race,tick:latest.tick})
    }
}
