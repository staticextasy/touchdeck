import {test} from 'node:test';
import assert from 'node:assert/strict';
import {InputPump} from '../input-pump.mjs';
import {neutral} from '../protocol.mjs';
import {encodePacket,decodePacket} from '../public/wire.js';
test('binary state preserves all axes and 128 button bits in 56 bytes',()=>{
 const s=neutral();s.axes=[-1,1,.5,-.5,0,.25,-.25,1];s.buttons[0]=s.buttons[31]=s.buttons[127]=true;
 const wire=encodePacket(s,123.5);assert.equal(wire.byteLength,56);
 const decoded=decodePacket(wire);assert.deepEqual(decoded.axes,s.axes);assert.deepEqual(decoded.buttons,s.buttons);assert.equal(decoded.time,123.5);
 // Node Buffer views may have nonzero offsets.
 const carrier=Buffer.alloc(80);Buffer.from(wire).copy(carrier,12);assert.deepEqual(decodePacket(carrier.subarray(12,68)),decoded);
});
test('binary rejects malformed packets and nonfinite inputs',()=>{
 assert.throws(()=>decodePacket(new ArrayBuffer(55)));
 for(const value of [NaN,Infinity,2]){const wire=encodePacket(neutral());new DataView(wire).setFloat32(0,value,true);assert.throws(()=>decodePacket(wire));}
 const wire=encodePacket(neutral(),NaN);assert.throws(()=>decodePacket(wire));
});
test('input forwards synchronously and slow native consumer gets freshest analog motion',()=>{
 const writes=[];const pump=new InputPump(s=>writes.push(s),()=>assert.fail('overflow'));
 pump.submit(neutral());assert.equal(writes.length,1);
 for(let i=0;i<1000;i++){const s=neutral();s.axes[0]=i/1000;pump.submit(s);}
 assert.equal(pump.pending.length,1);pump.acknowledge();assert.equal(writes[1].axes[0],.999);
});
test('rapid press/release edges survive analog merging; reset discards stale pending inputs',()=>{
 const writes=[];const pump=new InputPump(s=>writes.push(s),()=>assert.fail('overflow'));
 pump.submit(neutral());const press=neutral();press.buttons[3]=true;pump.submit(press);pump.submit(neutral());
 pump.acknowledge();pump.acknowledge();assert.equal(writes[1].buttons[3],true);assert.equal(writes[2].buttons[3],false);
 pump.submit(press);pump.reset(neutral());pump.acknowledge();assert.ok(writes.at(-1).buttons.every(x=>!x));
});
test('button queue is bounded and overflow resets safely',()=>{
 const writes=[];let overflow=0;const pump=new InputPump(s=>writes.push(s),()=>{overflow++;pump.reset(neutral());},2);
 pump.submit(neutral());for(let i=0;i<3;i++){const s=neutral();s.buttons[0]=i%2===0;pump.submit(s);}
 assert.equal(overflow,1);assert.equal(pump.pending.length,1);pump.acknowledge();assert.ok(writes.at(-1).buttons.every(x=>!x));
});
