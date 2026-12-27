import {MeshoptDecoder as M} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import fs from 'fs';await M.ready;
const L=JSON.parse(fs.readFileSync('tiles/list.json'));
L.forEach(([fn],k)=>{const d=fs.readFileSync(fn),l=d.readUInt32LE(12),j=JSON.parse(d.subarray(20,20+l).toString()),bin=d.subarray(28+l);
const bv=j.bufferViews.map(b=>{const e=b.extensions?.EXT_meshopt_compression;if(!e)return bin.subarray(b.byteOffset||0,(b.byteOffset||0)+b.byteLength);
const t=new Uint8Array(e.count*e.byteStride);M.decodeGltfBuffer(t,e.count,e.byteStride,bin.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);return t});
if(!k){console.log(JSON.stringify({n:j.nodes,m:j.meshes,mat:j.materials,ext:j.extensions}).slice(0,3500))}
const o={j:{nodes:j.nodes,meshes:j.meshes,accessors:j.accessors,bufferViews:j.bufferViews,ext:j.extensions,scenes:j.scenes},b:bv.map(b=>Buffer.from(b).toString('base64'))};
fs.writeFileSync(fn+'.json',JSON.stringify(o))})
