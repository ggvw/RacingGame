import {readFileSync} from 'node:fs'
import {decodeSnapshot} from '../../snapshot.js'
import assert from 'node:assert/strict'
export const vehicles=['auto','fiets','fatbike','quad','kart','brandweer']
export function readFixture(vehicle,tick){
    const sample=Uint8Array.from(readFileSync('build/fixtures/'+vehicle+'-'+tick+'.bin'))
    const message=decodeSnapshot(sample.buffer)
    assert.equal(message.tick,tick)
    assert.equal(message.now,100000+tick)
    assert.equal(message.race,'8d2a84dd-d721-494c-b4b2-b2406dc14eee')
    assert.equal(message.cars[0].ack,tick)
    assert.equal(message.projectiles[0].spell,'ijs')
    assert.equal(message.projectiles[0].id,42)
    assert.equal(message.pickups[2],214)
    assert.throws(()=>decodeSnapshot(sample.slice(0,-1).buffer))
    return message.cars[0]
}
for(const vehicle of vehicles)readFixture(vehicle,180)
