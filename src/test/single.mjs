import {vehicles,readFixture} from "./fixtures.mjs"
import {chromium} from 'playwright-core'
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
const page=await browser.newPage({viewport:{width:420,height:280},ignoreHTTPSErrors:false})
page.on('pageerror',error=>console.log(error.stack))
page.on('console',message=>console.log(message.text().slice(0,120)))
await page.addInitScript(()=>window.__noloop=true)
await page.goto(process.argv[2]+'?touch=1')
await page.waitForFunction(()=>window.__g,null,{timeout:100000})
for(const vehicle of vehicles){
    const start=readFixture(vehicle,0),expected=readFixture(vehicle,180)
    const actual=await page.evaluate(async({start,vehicle})=>{
        const game=__g
        Object.assign(game.opt,{veh:vehicle,rij:'sport'})
        await game.wissel()
        Object.assign(start,{hit:0,bump:0})
        for(let tick=1;tick<=180;tick++)game.predictOnlineStep(start,{gas:1,brake:0,steer:tick>=90&&tick<=105?.3:0},tick)
        return start
    },{start,vehicle})
    console.log('Verschil',vehicle,Math.hypot(actual.x-expected.x,actual.z-expected.z),Math.abs(actual.u-expected.u))
}
await page.evaluate(async()=>{
const game=__g
for(const veh of ['auto','fiets','fatbike','quad','brandweer','kart']){
 game.opt.veh=veh
 await game.wissel()
 for(const mode of ['race','time','free']){
  game.start(mode)
  game.K.ArrowUp=1
  for(let i=0;i<600;i++)game.tick(1/120)
  console.log(veh,mode,game.P.u)
  if(!Number.isFinite(game.P.u)||game.P.u===0||game.opt.veh!==veh)throw Error(veh)
  game.set('state','menu')
 }
}
await game.magisch()
await new Promise(r=>setTimeout(r,2000))
for(let i=0;i<600;i++)game.tick(1/120)
console.log('magic',game.P.u,!!game.MG())
})
}finally{await browser.close()}
