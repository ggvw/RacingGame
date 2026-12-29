// The renderer can stall during shader compilation. Keep the socket and input clock together.
let socket,controls,receivedAt,sequence=0,previousSend=0,inputHz=30,timer,bytes=0
const encoder=new TextEncoder()
function sendCommand(command){
    const text=JSON.stringify(command)
    socket.send(text)
    bytes+=encoder.encode(text).byteLength
}
function sendInput(){
    if(!controls||socket.readyState!==1||socket.bufferedAmount>8192)return
    const now=performance.now()
    if(now-receivedAt>3000){controls=null;return}
    const input={...controls,seq:++sequence,tick:Math.floor(now*.06)}
    sendCommand(input)
    postMessage({event:'sent',input,buffered:socket.bufferedAmount,bytes})
    bytes=0
    previousSend=now
}
onmessage=({data})=>{
    if(data.url){
        sequence=data.sequence
        socket=new WebSocket(data.url)
        socket.binaryType='arraybuffer'
        socket.onopen=()=>postMessage({event:'open'})
        socket.onmessage=event=>{
            const data=event.data
            postMessage({event:'message',data},typeof data==='string'?[]:[data])
        }
        socket.onclose=()=>{postMessage({event:'close'});close()}
    }else if(data.inputHz){
        inputHz=data.inputHz
        clearInterval(timer)
        timer=setInterval(sendInput,1000/inputHz)
    }else if(data.stop){
        socket.close()
        close()
    }else if(data.reset){
        controls=null
    }else if(data.type==='input'){
        controls=data
        receivedAt=performance.now()
        if(!previousSend)sendInput()
    }else if(socket.readyState===1)sendCommand(data)
}
