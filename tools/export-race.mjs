import {readFileSync,writeFileSync} from 'node:fs'
import {inflateRawSync} from 'node:zlib'
const bytes=inflateRawSync(Buffer.concat(JSON.parse(readFileSync('world.json')).map(chunk=>Buffer.from(chunk,'base64'))))
const start=4+bytes.readUInt32LE()
const world=JSON.parse(bytes.subarray(4,start))
const readPoints=([offset,count])=>Array.from({length:count/2},(_,i)=>[bytes.readFloatLE(start+offset+i*8),bytes.readFloatLE(start+offset+i*8+4)])
const line=readPoints(world.lap)
const length=line.reduce((total,[x,y],i)=>{
    const [nextX,nextY]=line[(i+1)%line.length]
    return total+Math.hypot(nextX-x,nextY-y)
},0)
const source=readFileSync('game.js','utf8')
// VE is a literal data register. Convert only keys, strings and JavaScript number notation.
const definitions=source.split('const VE=')[1].split(';')[0]
const vehicles=JSON.parse(definitions.replace(/(\w+):/g,'"$1":').replaceAll("'",'"')
    .replace(/([:,\[])(-?)\./g,'$1$20.').replace(/(\d)\.([,}])/g,'$1$2'))
if(!vehicles.auto || !length) throw Error('Register of baan ontbreekt')
writeFileSync('src/main/resources/course.json',JSON.stringify({length,vehicles},null,2)+'\n')
const magic=readFileSync('magie.js','utf8')
function readMagicTable(name){
    return JSON.parse(magic.split('const '+name+'=')[1].split(';')[0]
        .replace(/\/\/[^\n]*/g,'').replaceAll("'",'"').replace(/([:,\[])(-?)\./g,'$1$20.'))
}
const weights=readMagicTable('KEUS').map(entries=>Object.fromEntries(entries))
writeFileSync('src/main/resources/magic.json',JSON.stringify({rows:readMagicTable('RIJEN'),pads:readMagicTable('VAKKEN'),weights},null,2)+'\n')
