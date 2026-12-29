import {chromium} from 'playwright-core'
const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding']})
try {
const pages=await Promise.all(['Gerben','Rijder'].map(async name=>{
const page=await browser.newPage({viewport:{width:320,height:200},ignoreHTTPSErrors:false})
page.on('pageerror',error=>console.log(error.stack))
page.on('console',message=>{if(message.type()==='error')console.log(message.text().slice(0,200))})
await page.goto(process.argv[2]+"?touch=1")
await page.waitForFunction(()=>window.__g,null,{timeout:100000})
console.log('geladen',name)
await page.evaluate(()=>document.querySelector("#profile").click())
await page.evaluate(name=>document.querySelector("#nickname").value=name,name)
await page.getByText('Opslaan',{exact:true}).dispatchEvent("click")
return page
}))
const [host,guest]=pages
await host.locator('text=Race hosten').dispatchEvent("click")
await host.evaluate(()=>{
    document.querySelector('#title').value='Chrome'
    document.querySelector('#pace').value='rust'
})
await host.locator('text=Race maken').dispatchEvent("click")
await guest.locator('text=Race joinen').dispatchEvent("click")
await guest.locator('article').filter({hasText:'Chrome'}).getByText('Join',{exact:true}).first().dispatchEvent("click")
await host.locator('text=Start race').dispatchEvent("click")
for(const page of pages)await page.keyboard.down('ArrowUp')
await Promise.all(pages.map(page=>page.waitForFunction(()=>__g.P.prog>2428 && document.querySelector('#network').innerText.includes('Wachten op spelers'),null,{timeout:300000})))
for(const page of pages)console.log(await page.evaluate(()=>[__g.P.prog,__g.P.u,__g.I.th,document.hidden,__g.rivals().length,document.querySelector('#network').innerText]))
}finally{await browser.close()}
