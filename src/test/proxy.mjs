// Local TLS termination for acceptance only. Forward upgrade bytes unchanged.
import {createServer} from 'node:https'
import {request} from 'node:http'
import {connect} from 'node:net'
import {readFileSync} from 'node:fs'
const [, ,port,backend,key,cert]=process.argv
const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},(req,res)=>{
    const target=request({host:'127.0.0.1',port:backend,path:req.url,headers:req.headers,method:req.method},upstream=>{
        res.writeHead(upstream.statusCode,upstream.headers)
        upstream.pipe(res)
    })
    target.on('error',()=>res.destroy())
    req.pipe(target)
})
server.on('upgrade',(req,socket,head)=>{
    const upstream=connect(Number(backend),'127.0.0.1',()=>{
        const headers=Object.entries(req.headers).map(([name,value])=>name+': '+value)
        upstream.write(['GET '+req.url+' HTTP/1.1',...headers,'',''].join('\r\n'))
        upstream.write(head)
        socket.pipe(upstream).pipe(socket)
    })
    upstream.on('error',()=>socket.destroy())
    socket.on('error',()=>upstream.destroy())
    socket.on('close',()=>upstream.destroy())
})
server.listen(Number(port),'127.0.0.1')
