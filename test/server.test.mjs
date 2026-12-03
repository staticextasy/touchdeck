import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {encodePacket} from '../public/wire.js';
import {neutral} from '../protocol.mjs';
test('server pairing, exclusive controller, validation, and reconnection',async t=>{
 const port=34000+Math.floor(Math.random()*10000), origin=`http://127.0.0.1:${port}`;
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),PAIR_CODE:'test-code',PREVIEW_ONLY:'1'},stdio:['ignore','pipe','pipe']});
 t.after(()=>child.kill());
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Server startup timed out')),8000);child.stdout.on('data',()=>{clearTimeout(timer);resolve();});child.on('error',reject);});
 assert.equal((await fetch(origin)).status,200);assert.equal((await fetch(origin+'/missing')).status,404);
 for(const path of ['/app.js','/reconnect.js','/style.css','/responsive.css','/touch.js','/wire.js']){const r=await fetch(origin+path);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.ok((await r.text()).length>0);}
 for(const path of ['/settings.json','/bridge.ps1','/constructor','/__proto__'])assert.equal((await fetch(origin+path)).status,404);
 const connect=(code='test-code',site=origin)=>new WebSocket(`ws://127.0.0.1:${port}/input?code=${code}`,{origin:site});
 for(const [code,site] of [['test-code','http://evil.example']]){const bad=connect(code,site);await new Promise(resolve=>bad.on('error',e=>{assert.match(e.message,/403/);resolve();}));}
 const wrong=connect('wrong');const [rejected]=await once(wrong,'close');assert.equal(rejected,4003);
 const a=connect();t.after(()=>a.terminate());const [first]=await once(a,'message');assert.equal(JSON.parse(first).ready,false);
 const b=connect();const [busy]=await once(b,'message');assert.equal(JSON.parse(busy).type,'busy');await once(b,'close');
 a.send(JSON.stringify({type:'state',...neutral(),time:123}));const [ack]=await once(a,'message');assert.equal(JSON.parse(ack).time,123);
 a.send(encodePacket(neutral(),456));const [binaryAck]=await once(a,'message');assert.equal(JSON.parse(binaryAck).time,456);
 a.send(JSON.stringify({type:'state',axes:[99]}));const [code]=await once(a,'close');assert.equal(code,1008);
 const c=connect();t.after(()=>c.terminate());const [again]=await once(c,'message');assert.equal(JSON.parse(again).type,'status');c.close();await once(c,'close');
});
