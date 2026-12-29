export class NetworkMetrics {
    constructor(){
        this.reset()
        this.reconnects=0
    }
    reset(){
        this.since=performance.now()
        this.rates={}
        this.counters={frames:0,steps:0,snapshots:0,inputs:0,incoming:0,outgoing:0,serverTicks:0}
        this.skipped=0
        this.errors=0
        this.errorSum=0
        this.maximum=0
        this.hard=0
        this.shortages=0
        this.extrapolations=0
        this.duration=0
        this.extrapolating=false
    }
    recordFrame(elapsed,steps){
        this.counters.frames++
        this.counters.steps+=steps
        if(elapsed>0){
            this.shortages++
            if(!this.extrapolating)this.extrapolations++
            this.duration=Math.min(elapsed,120)
        }
        this.extrapolating=elapsed>0
        const now=performance.now()
        if(now-this.since>=1000){
            for(const key of Object.keys(this.counters)){
                this.rates[key]=Math.round(this.counters[key]*1000/(now-this.since))
                this.counters[key]=0
            }
            this.since=now
        }
    }
    recordError(distance,hard){
        this.errors++
        this.errorSum+=distance
        this.maximum=Math.max(this.maximum,distance)
        if(hard)this.hard++
    }
    describe({samples,jitter,offset,delay,occupancy,buffered,age,race,tick}){
        const {frames,steps,serverTicks,snapshots,inputs,incoming,outgoing}=this.rates
        const times=samples.map(s=>s[0]).sort((a,b)=>a-b)
        const average=times.reduce((a,b)=>a+b,0)/Math.max(times.length,1)
        const p95=times[Math.ceil(.95*times.length)-1]||0
        return [
            race,'Tick '+tick+' · '+(frames||0)+' fps · server '+(serverTicks||0)+' Hz',
            'Replay '+(steps||0)+'/s · input '+(inputs||0)+'/s · snapshots '+(snapshots||0)+'/s',
            'RTT nu / gem / P95 '+[samples.at(-1)?.[0]||0,average,p95].map(Math.round).join(' / ')+' ms',
            'Jitter '+Math.round(jitter)+' ms · klok '+Math.round(offset)+' ms',
            'Buffer '+occupancy+' · '+Math.round(delay)+' ms · tekorten '+this.shortages,
            'Extrapolatie '+this.extrapolations+'× · laatst '+Math.round(this.duration)+' ms',
            'Correcties '+this.errors+' · hard '+this.hard,
            'Fout gem / max '+(this.errorSum/Math.max(1,this.errors)).toFixed(2)+' / '+this.maximum.toFixed(2)+' m',
            '↓ '+(incoming||0)+' ↑ '+(outgoing||0)+' B/s · wachtrij '+(buffered||0)+' B',
            'Leeftijd '+Math.round(age)+' ms · gemist '+this.skipped+' · herstel '+this.reconnects
        ].join('\n')
    }
}
