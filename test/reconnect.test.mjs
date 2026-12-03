import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RetryConnection} from '../public/reconnect.js';

test('retries back off, stay bounded, reset on connection, and stop on manual disconnect',()=>{
 let attempts=0,id=0;const scheduled=new Map(),delays=[];
 const retry=new RetryConnection(()=>attempts++,{setTimer:(fn,ms)=>{scheduled.set(++id,fn);delays.push(ms);return id;},clearTimer:id=>scheduled.delete(id)});
 retry.start();assert.equal(attempts,1);
 for(let n=0;n<9;n++){retry.retry();retry.retry();assert.equal(scheduled.size,1);const [key,fn]=[...scheduled][0];scheduled.delete(key);fn();}
 assert.deepEqual(delays.slice(0,6),[500,1000,2000,4000,8000,10000]);assert.equal(delays.at(-1),10000);
 retry.connected();retry.retry();assert.equal(delays.at(-1),500);
 retry.stop();assert.equal(scheduled.size,0);const count=attempts;retry.now();retry.retry();assert.equal(attempts,count);assert.equal(scheduled.size,0);
});

test('online recovery cancels stale retry timers before making a fresh attempt',()=>{
 let pending=null,attempts=0;
 const retry=new RetryConnection(()=>attempts++,{setTimer:fn=>{pending=fn;return 1;},clearTimer:()=>{pending=null;}});
 retry.start();retry.retry();retry.now();assert.equal(pending,null);assert.equal(attempts,2);
 retry.connected();assert.equal(retry.failures,0);
});


test('browser connection retries a dropped socket but stops on manual disconnect and rejected code',async()=>{
 const {default:vm}=await import('node:vm');const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 let next=0;const timers=new Map(),sockets=[];
 const setTimer=(fn,delay)=>{timers.set(++next,{fn,delay});return next;};const clearTimer=id=>timers.delete(id);
 class Retry extends RetryConnection{constructor(attempt){super(attempt,{setTimer,clearTimer});}}
 class Socket{constructor(url){this.url=url;this.readyState=0;sockets.push(this);}close(code=1000){this.readyState=3;this.onclose?.({code});}status(){this.readyState=1;this.onmessage({data:JSON.stringify({type:'status',ready:false,message:'Preview'})});}}
 const nodes=new Map();const get=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='#code'?'test-code':'',textContent:'',open:false,classList:{add(){},remove(){}},close(){this.open=false;},showModal(){this.open=true;},focus(){}});return nodes.get(id);};
 const context=vm.createContext({RetryConnection:Retry,WebSocket:Socket,document:{hidden:false},location:{protocol:'http:',host:'localhost:3210'},setTimeout:setTimer,clearTimeout:clearTimer,$:get});
 const run=code=>vm.runInContext(code,context);
 run('let ws=null,lastAck=0,releases=0;const axes=[];function release(){releases++;}function notify(){}');
 run(source.slice(source.indexOf("let pairingCode=''"),source.indexOf("document.addEventListener('visibilitychange'")));
 get('#pairForm').onsubmit({preventDefault(){}});assert.equal(sockets.length,1);sockets[0].status();assert.equal(get('#connect').textContent,'Disconnect');
 sockets[0].close(1006);assert.equal(get('#connection').textContent,'Connection lost · retrying…');assert.equal(timers.size,1);
 const [id,timer]=[...timers][0];timers.delete(id);timer.fn();assert.equal(sockets.length,2);sockets[1].status();assert.ok(run('releases')>=3);
 get('#connect').onclick();assert.equal(timers.size,0);assert.equal(run('retryConnection.enabled'),false);
 get('#pairForm').onsubmit({preventDefault(){}});sockets[2].close(4003);assert.equal(get('#pairDialog').open,true);assert.equal(timers.size,0);assert.match(get('#pairError').textContent,/rejected/);
});
