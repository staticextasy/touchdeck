import {test} from 'node:test';
import assert from 'node:assert/strict';
import {neutral,validateState,encode} from '../protocol.mjs';
test('neutral releases all 128 buttons and centers eight axes',()=>{const s=neutral();assert.equal(s.buttons.length,128);assert.ok(s.buttons.every(v=>v===false));assert.deepEqual(s.axes,Array(8).fill(0));assert.equal(encode(s),'0,0,0,0,0,0,0,0,'+'0'.repeat(128)+'\n');});
test('full travel converts to native integer range without losing buttons',()=>{const s=neutral();s.axes[0]=-1;s.axes[7]=1;s.buttons[127]=true;assert.ok(encode(validateState(s)).startsWith('-10000,0,0,0,0,0,0,10000,'));assert.ok(encode(s).endsWith('1\n'));});
test('reject malformed, nonfinite and out-of-range packets',()=>{for(const x of [null,{}, {axes:[],buttons:[]}])assert.throws(()=>validateState(x));for(const x of [NaN,Infinity,1.01,-1.01,'0']){const s=neutral();s.axes[0]=x;assert.throws(()=>validateState(s));}const s=neutral();s.buttons[0]=1;assert.throws(()=>validateState(s));});
