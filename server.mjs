import http from 'node:http';
import {loadConfig} from './config.mjs';
import {decodePacket} from './public/wire.js';
import {InputPump} from './input-pump.mjs';
import {readFile} from 'node:fs/promises';
import {networkInterfaces} from 'node:os';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {WebSocketServer,WebSocket} from 'ws';
import {neutral,validateState,encode} from './protocol.mjs';
const root = new URL('.',import.meta.url);
let config;try{config=loadConfig(process.env.TOUCHDECK_CONFIG || process.env.TOUCHFLIGHT_CONFIG || new URL('./settings.json',root));}catch(error){console.error('Configuration error: '+error.message);process.exit(1);}
const port=config.port;
const token=config.pairingCode || randomBytes(4).toString('hex');
let status = {ready:false,message:'Starting Windows bridge…'}, state=neutral(), owner=null, last=0;
const bridge = process.platform==='win32' && !config.previewOnly ? spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',fileURLToPath(new URL('bridge.ps1',root)),'-Device',String(config.vjoyDevice),'-WatchdogMs',String(config.nativeWatchdogMs)],{env:{...process.env,VJOY_DLL:config.vjoyDll},windowsHide:true,stdio:['pipe','pipe','pipe']}) : null;
if(!bridge) status={ready:false,message:'Preview only: no Windows vJoy output.'};
const pump=new InputPump(s=>{if(bridge?.stdin.writable)bridge.stdin.write(encode(s));},()=>{owner?.close(1013,'Input congestion; reconnect');reset();},config.maxPendingReports);
function forward(){if(status.ready && bridge?.stdin.writable)pump.submit(state);}
function announce() { for(const c of wss.clients) if(c.readyState===WebSocket.OPEN) c.send(JSON.stringify({type:'status',...status})); }
if(bridge) {
 createInterface({input:bridge.stdout}).on('line',line=>{try {const msg=JSON.parse(line);if(msg.applied){pump.acknowledge();return;}status=msg;announce();if(status.ready)forward();}catch{}});
 bridge.stderr.on('data',()=>{status={ready:false,message:'Windows bridge failed. Check vJoy installation and restart.'};announce();});
 bridge.on('error',()=>{status={ready:false,message:'Could not launch Windows bridge.'};announce();});
 bridge.on('exit',()=>{status={ready:false,message:status.ready?'Windows bridge stopped. Restart TouchDeck.':status.message};announce();});
 bridge.stdin.on('error',()=>{});
}
const assets = {'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/touch.js':['touch.js','text/javascript'],'/style.css':['style.css','text/css']};
assets['/reconnect.js']=['reconnect.js','text/javascript'];
assets['/wire.js']=['wire.js','text/javascript'];
assets['/responsive.css']=['responsive.css','text/css'];
const server=http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(!Object.hasOwn(assets,path)) {res.writeHead(404).end();return;}
 try {const [name,type]=assets[path];res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});res.end(await readFile(new URL('public/'+name,root)));}catch {res.writeHead(500).end('Could not read app assets');}
});
const wss=new WebSocketServer({noServer:true,maxPayload:16384,perMessageDeflate:false});
server.on('upgrade',(req,socket,head)=>{
 socket.setNoDelay(true);
 const url=new URL(req.url,'http://localhost');
 const code=Buffer.from(url.searchParams.get('code')||''); const expected=Buffer.from(token);
 let originOK=false;try {originOK=new URL(req.headers.origin).host===req.headers.host;}catch{}
 if(url.pathname!='/input' || !originOK) {socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');return;}
 if(code.length!==expected.length || !timingSafeEqual(code,expected)){wss.handleUpgrade(req,socket,head,ws=>ws.close(4003,'Pairing code rejected'));return;}
 wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
});
function reset() {state=neutral();last=0;if(status.ready)pump.reset(state);}
wss.on('connection',ws=>{
 if(owner) {ws.send(JSON.stringify({type:'busy',message:'Another device is controlling. Disconnect it first.'}));ws.close(1008);return;}
 owner=ws;ws.send(JSON.stringify({type:'status',...status}));
 ws.on('message',(data,isBinary)=>{try {const msg=isBinary?decodePacket(data):JSON.parse(data);if(msg.type==='release') reset();else if(msg.type==='state'){state=validateState(msg);last=Date.now();forward();if(msg.time)ws.send(JSON.stringify({type:'ack',time:msg.time}));}}catch{ws.close(1008,'Invalid input');reset();}});
 ws.on('close',()=>{if(owner===ws){owner=null;reset();}}); ws.on('error',()=>{});
});
const tick=setInterval(()=>{if(last && Date.now()-last>config.inputTimeoutMs)reset();},50);
server.listen(port,config.host,()=>{
 console.log(`\nTouchDeck | Pairing code: ${token}\nPC: http://localhost:${port}`);
 for(const list of Object.values(networkInterfaces())) for(const address of list || []) if(address.family==='IPv4' && !address.internal) console.log(`Phone / tablet: http://${address.address}:${port}`);
 console.log('Bind address: '+config.host);
 console.log('Use the same Wi-Fi. Keep this window open. Ctrl+C stops the bridge.\n');
});
server.on('error',error=>{console.error(error.message);stop();});
function stop(){clearInterval(tick);if(bridge?.stdin.writable) bridge.stdin.end(encode(neutral()));wss.close();server.close();setTimeout(()=>process.exit(),500).unref();}
process.on('SIGINT',stop);process.on('SIGTERM',stop);
