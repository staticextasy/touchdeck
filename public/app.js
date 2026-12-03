import {RetryConnection} from './reconnect.js';
import {encodePacket} from './wire.js';
import {TouchOwners, stickDiameter, retainToggles, toggleFullscreen, snapCoordinate, dismissOnBackdrop} from './touch.js';
const $=s=>document.querySelector(s), axes=['X','Y','Z','RX','RY','RZ','SL0','SL1'];
const id=()=>globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
const base=(type,label,x,y,w,h,props={})=>({id:id(),type,label,x,y,w,h,color:'#6ad8c7',axis:0,axisY:1,button:1,deadzone:.08,curve:1,invert:false,invertY:false,spring:type!=='slider',toggle:false,...props});
const presets={flight:()=>({name:'Flight essentials',controls:[base('joystick','FLIGHT STICK',5,12,36,72),base('slider','THROTTLE',46,12,15,72,{axis:2,spring:false,color:'#b9ef6d'}),base('button','GEAR',67,12,27,20,{button:1,toggle:true}),base('button','FLAPS',67,38,27,20,{button:2,color:'#b9ef6d'}),base('button','BRAKES',67,64,27,20,{button:3,color:'#e9b57b'})]}),gamepad:()=>({name:'Twin-stick controller',controls:[base('joystick','LEFT STICK',4,23,32,65),base('joystick','RIGHT STICK',64,23,32,65,{axis:3,axisY:4}),base('button','A',41,22,18,24),base('button','B',41,56,18,24,{button:2,color:'#e9b57b'})]}),blank:()=>({name:'Untitled deck',controls:[]})};
let editGrid={snap:false,size:5},libraryInitialized=false,activeLayout='',appearance={theme:'dark',accent:'#b9ef6d',grid:true},library=Object.create(null),deck=presets.gamepad(),editing=false,selected=null,ws=null,values=new Map(),pointers=new TouchOwners(),lastAck=0,toastTimer;
function notify(text){$('#toast').textContent=text;$('#toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').style.display='none',3500);}
function validateDeck(d){
 if(!d || typeof d.name!=='string' || d.name.length>80 || !Array.isArray(d.controls) || d.controls.length>100) throw Error('Invalid layout (maximum 100 controls).');
 const ids=new Set();
 for(const c of d.controls){if(!c || !['joystick','button','slider'].includes(c.type) || typeof c.id!=='string' || ids.has(c.id) || typeof c.label!=='string' || c.label.length>60 || !/^#[0-9a-f]{6}$/i.test(c.color)) throw Error('Invalid control.');ids.add(c.id);
 for(const key of ['x','y','w','h','axis','axisY','button','deadzone','curve']) if(!Number.isFinite(c[key]))throw Error('Invalid control property.');
 if(c.x<0||c.y<0||c.w<8||c.h<10||c.x+c.w>100.01||c.y+c.h>100.01||![c.axis,c.axisY].every(a=>Number.isInteger(a)&&a>=0&&a<8)||!Number.isInteger(c.button)||c.button<1||c.button>128||c.deadzone<0||c.deadzone>.5||c.curve<.2||c.curve>3)throw Error('Control values are out of range.');
 for(const key of ['invert','invertY','spring','toggle']) if(typeof c[key]!=='boolean')throw Error('Invalid control option.');
 }return d;
}
try{const saved=JSON.parse(localStorage.getItem('touchdeck')||localStorage.getItem('touchflight')||'null');if(saved){libraryInitialized=Object.hasOwn(saved,'activeLayout');deck=validateDeck(saved.deck);for(const [k,v] of Object.entries(saved.library||{})){try{library[k]=validateDeck(v);}catch{}}activeLayout=Object.hasOwn(library,saved.activeLayout)?saved.activeLayout:'';if(saved.editGrid)editGrid=cleanEditGrid(saved.editGrid);if(saved.appearance){appearance=cleanAppearance(saved.appearance);}}}catch{deck=presets.gamepad();library=Object.create(null);activeLayout='';libraryInitialized=false;notify('Saved layout could not be loaded. Using twin-stick preset.');}
function cleanEditGrid(g){return {snap:g.snap===true,size:typeof g.size==='number'&&Number.isFinite(g.size)&&g.size>=1&&g.size<=25?g.size:5};}
function cleanAppearance(a){return {theme:['dark','light','midnight','contrast'].includes(a.theme)?a.theme:'dark',accent:/^#[0-9a-f]{6}$/i.test(a.accent)?a.accent:'#b9ef6d',grid:typeof a.grid==='boolean'?a.grid:true};}
function persist(){if(activeLayout)library[activeLayout]=structuredClone(deck);try{localStorage.setItem('touchdeck',JSON.stringify({deck,library,activeLayout,appearance,editGrid}));return true;}catch{notify('Browser storage unavailable. Export your layout to keep it.');return false;}}
function profiles(){const select=$('#profiles');select.replaceChildren();if(!activeLayout)select.add(new Option(deck.name+' (unsaved)', ''));for(const [key,d] of Object.entries(library))select.add(new Option(key===activeLayout?deck.name:d.name,key));select.value=activeLayout;}
function addLayout(d){persist();deck=structuredClone(d);const names=new Set(Object.values(library).map(item=>item.name));const original=deck.name||'Untitled deck';let name=original,n=2;while(names.has(name))name=original.slice(0,70)+' ('+(n++)+')';deck.name=name;activeLayout=id();library[activeLayout]=structuredClone(deck);selected=null;profiles();}
function saveNamedLayout(name,approve=confirm){name=name.trim().slice(0,80);if(!name)return false;const match=Object.entries(library).find(([,d])=>d.name.trim().toLowerCase()===name.toLowerCase());if(match&&!approve('Overwrite saved layout "'+match[1].name+'"? This replaces its controls.'))return false;persist();if(match){activeLayout=match[0];deck={...structuredClone(deck),name};library[activeLayout]=structuredClone(deck);profiles();}else addLayout({...deck,name});return true;}
function deleteLayout(key,approve=confirm){if(!Object.hasOwn(library,key))return false;if(!approve('Delete layout "'+library[key].name+'"? This cannot be undone.'))return false;release();delete library[key];if(activeLayout===key){activeLayout=Object.keys(library)[0]||'';deck=activeLayout?structuredClone(library[activeLayout]):presets.blank();selected=null;}persist();return true;}
function showLayouts(){suspend();renderLayoutList();$('#layoutsDialog').showModal();}
function renderLayoutList(){const list=$('#layoutList');list.replaceChildren();for(const [key,d] of Object.entries(library)){const row=document.createElement('div');row.className='layout-row';const load=document.createElement('button');load.textContent=d.name+(key===activeLayout?' · Current':'');load.onclick=()=>{persist();release();activeLayout=key;deck=structuredClone(library[key]);selected=null;render();$('#layoutsDialog').close();};const remove=document.createElement('button');remove.textContent='Delete';remove.className='danger';remove.setAttribute('aria-label','Delete layout '+d.name);remove.onclick=()=>{if(deleteLayout(key)){render();renderLayoutList();}};row.append(load,remove);list.append(row);}if(!Object.keys(library).length){const empty=document.createElement('p');empty.textContent='No saved layouts. Use Save as to create one.';list.append(empty);}}
function applyAppearance(){const root=document.documentElement;root.dataset.theme=appearance.theme;root.dataset.grid=String(appearance.grid);root.style.setProperty('--accent',appearance.accent);const rgb=appearance.accent.slice(1).match(/../g).map(x=>parseInt(x,16));root.style.setProperty('--accent-ink',rgb[0]*.299+rgb[1]*.587+rgb[2]*.114>150?'#10151b':'#ffffff');$('#theme').value=appearance.theme;$('#themeAccent').value=appearance.accent;$('#showGrid').checked=appearance.grid;document.querySelector('meta[name="theme-color"]').content=({dark:'#10151b',light:'#edf2f7',midnight:'#080e20',contrast:'#000000'})[appearance.theme];}
function val(c){if(!values.has(c.id))values.set(c.id,{x:0,y:0,on:false});return values.get(c.id);}
function transform(v,c,invert){const a=Math.abs(v);return (invert?-1:1)*Math.sign(v)*(a<=c.deadzone?0:Math.pow((a-c.deadzone)/(1-c.deadzone),c.curve));}
function output(){const state={axes:Array(8).fill(0),buttons:Array(128).fill(false)};if(document.hidden || !document.hasFocus() || editing || $('#layoutsDialog').open || $('#saveDialog').open || $('#settingsDialog').open || $('#pairDialog').open || $('#helpDialog').open)return state;for(const c of deck.controls){const v=val(c);if(c.type==='button')state.buttons[c.button-1] ||= Boolean(v.held);else{state.axes[c.axis]=transform(v.x,c,c.invert);if(c.type==='joystick')state.axes[c.axisY]=transform(v.y,c,c.invertY);}}return state;}
let lastProbe=0;
function send(){if(ws?.readyState!==1)return;if(ws.bufferedAmount>2048){dropConnection();notify('Network congested. Inputs released; reconnecting.');return;}const now=performance.now(),probe=now-lastProbe>=250;if(probe)lastProbe=now;ws.send(encodePacket(output(),probe?now:0));}
function suspend(){pointers.clear();retainToggles(deck.controls,values);if(ws?.readyState===1)ws.send(JSON.stringify({type:'release'}));paint();}
function release(){pointers.clear();values.clear();if(ws?.readyState===1)ws.send(JSON.stringify({type:'release'}));paint();}
let controlElements=[];
function render(){
 controlElements=[];
 $('#editSidebar').hidden=!editing;document.body.classList.toggle('editing-layout',editing);$('#deckTitle').textContent=deck.name;profiles();$('#controlCount').textContent=deck.controls.length;$('#deck').classList.toggle('editing',editing);$('#editor').hidden=!editing;$('#edit').textContent=editing?'Done editing':'Edit layout';$('#modeLabel').textContent=editing?'EDIT MODE':'LIVE VIEW';$('#hint').textContent=editing?'Drag to arrange · select to edit':'Touch to control';
 $('#deck').replaceChildren();if(!deck.controls.length){const empty=document.createElement('div');empty.className='empty';empty.textContent='Your blank canvas. Enter Edit layout to add controls.';$('#deck').append(empty);}
 for(const c of deck.controls){const el=document.createElement('div');el.className='control '+c.type+(selected===c.id&&editing?' selected':'');el.dataset.id=c.id;el.style.cssText=`left:${c.x}%;top:${c.y}%;width:${c.w}%;height:${c.h}%;--control-color:${c.color}`;el.setAttribute('aria-label',c.label);el.setAttribute('role',c.type==='button'?'button':'group');el.tabIndex=0;
 if(c.type==='joystick')el.innerHTML='<div class="label"></div><div class="stick-ring"><div class="knob"></div></div><div class="mapping"></div>';
 if(c.type==='slider')el.innerHTML='<div class="label"></div><div class="slider-track"><div class="slider-fill"></div><div class="slider-thumb"></div></div><div class="slider-value"></div><div class="mapping"></div>';
 if(c.type==='button')el.innerHTML='<div class="button-face"><span></span><small></small></div>';
 if(c.type==='button'){el.querySelector('span').textContent=c.label;el.querySelector('small').textContent=`B${c.button} · ${c.toggle?'VISUAL TOGGLE':'HOLD'}`;}else{el.querySelector('.label').textContent=c.label;el.querySelector('.mapping').textContent=c.type==='joystick'?`${axes[c.axis]} / ${axes[c.axisY]}`:axes[c.axis];}
 const handle=document.createElement('span');handle.className='resize';el.append(handle);$('#deck').append(el);controlElements.push([c,el]);
 el.addEventListener('pointerdown',e=>down(e,c,el));el.addEventListener('pointermove',e=>move(e,c,el));el.addEventListener('pointerup',e=>up(e,c));el.addEventListener('pointercancel',e=>up(e,c,true));el.addEventListener('lostpointercapture',e=>up(e,c,true));
 el.addEventListener('keydown',e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(editing){selected=c.id;renderInspector();}else if(c.type==='button'&&!e.repeat){val(c).held=true;val(c).on=c.toggle?!val(c).on:true;send();paint();}}});el.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key)&&!editing&&c.type==='button'){val(c).held=false;if(!c.toggle)val(c).on=false;send();paint();}});el.addEventListener('blur',()=>{if(c.type==='button'){val(c).held=false;if(!c.toggle)val(c).on=false;send();paint();}});
 }renderInspector();fitControls();paint();persist();
}
function down(e,c,el){const rect=$('#deck').getBoundingClientRect();if(!pointers.claim(e,c.id,{startX:e.clientX,startY:e.clientY,x:c.x,y:c.y,w:c.w,h:c.h,rect,resize:e.target.classList.contains('resize'),inputRect:c.type==='button'?null:el.querySelector(c.type==='joystick'?'.stick-ring':'.slider-track').getBoundingClientRect()}))return;e.preventDefault();el.setPointerCapture(e.pointerId);if(editing){selected=c.id;document.querySelectorAll('.control').forEach(n=>n.classList.toggle('selected',n.dataset.id===c.id));renderInspector();}else if(c.type==='button'){val(c).held=true;val(c).on=c.toggle?!val(c).on:true;send();paint();}else move(e,c,el);}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function move(e,c,el){const p=pointers.get(e.pointerId);if(!pointers.owns(e.pointerId,c.id))return;e.preventDefault();if(editing){const dx=(e.clientX-p.startX)/p.rect.width*100,dy=(e.clientY-p.startY)/p.rect.height*100;if(p.resize){const step=editGrid.snap?editGrid.size:0;c.w=snapCoordinate(c.x+p.w+dx,c.x+8,100,step)-c.x;c.h=snapCoordinate(c.y+p.h+dy,c.y+10,100,step)-c.y;}else{const step=editGrid.snap?editGrid.size:0;c.x=snapCoordinate(p.x+dx,0,100-c.w,step);c.y=snapCoordinate(p.y+dy,0,100-c.h,step);}Object.assign(el.style,{left:c.x+'%',top:c.y+'%',width:c.w+'%',height:c.h+'%'});fitControls();return;}
 const v=val(c);if(c.type==='joystick'){const r=p.inputRect;let x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2);const length=Math.max(1,Math.hypot(x,y));v.x=x/length;v.y=y/length;}else if(c.type==='slider'){const r=p.inputRect;v.x=clamp(1-2*(e.clientY-r.top)/r.height,-1,1);}send();paint();}
function up(e,c,cancel=false){if(!pointers.finish(e.pointerId,c.id))return;if(editing){persist();renderInspector();return;}if(c.type==='button'){val(c).held=false;if(!c.toggle)val(c).on=false;}else if(c.type!=='button'&&(c.spring||cancel)){val(c).x=0;val(c).y=0;}send();paint();}
let paintFrame=0;
function paint(){if(!paintFrame)paintFrame=requestAnimationFrame(()=>{paintFrame=0;paintNow();});}
function paintNow(){for(const [c,el] of controlElements){if(!c)continue;const v=val(c);el.classList.toggle('pressed',v.on);if(c.type==='button')el.setAttribute('aria-pressed',String(v.on));if(c.type==='joystick')el.querySelector('.knob').style.transform=`translate(${v.x*95}%,${v.y*95}%)`;if(c.type==='slider'){const pct=(v.x+1)*50;el.querySelector('.slider-thumb').style.bottom=pct+'%';el.querySelector('.slider-fill').style.height=pct+'%';el.querySelector('.slider-value').textContent=Math.round(pct)+'%';}}if(!$('#settingsDialog').open)return;const state=output();document.querySelectorAll('.meter').forEach((el,i)=>{const v=state.axes[i];el.querySelector('.meter-fill').style.cssText=`left:${v<0?(1+v)*50:50}%;width:${Math.abs(v)*50}%`;el.querySelector('output').textContent=v.toFixed(2);});}
function field(parent,label,key,value,type='text',options){const wrapper=document.createElement('label');wrapper.textContent=label;const input=document.createElement(options?'select':'input');if(options){for(const [text,value] of options)input.add(new Option(text,value));}else input.type=type;if(type==='checkbox')input.checked=value;else input.value=value;wrapper.append(input);parent.append(wrapper);input.addEventListener('change',()=>{const c=deck.controls.find(c=>c.id===selected);if(!c)return;const old=c[key];let v=type==='checkbox'?input.checked:options||type==='number'?Number(input.value):input.value;if(key==='label')v=v.slice(0,60);c[key]=v;try{validateDeck(deck);suspend();render();}catch(error){c[key]=old;notify(error.message);renderInspector();}});return input;}
function renderInspector(){const box=$('#inspector');box.replaceChildren();const c=deck.controls.find(c=>c.id===selected);if(!c){const p=document.createElement('p');p.textContent='Select a control on the deck.';p.className='muted';box.append(p);return;}
 field(box,'Label','label',c.label);field(box,'Accent color','color',c.color,'color');
 if(c.type==='button'){const b=field(box,'Button number (1–128)','button',c.button,'number');b.min=1;b.max=128;field(box,'Remember visual on / off state','toggle',c.toggle,'checkbox');}
 else{field(box,c.type==='joystick'?'Horizontal axis':'Output axis','axis',c.axis,'select',axes.map((a,i)=>[a,i]));if(c.type==='joystick')field(box,'Vertical axis','axisY',c.axisY,'select',axes.map((a,i)=>[a,i]));field(box,'Invert primary axis','invert',c.invert,'checkbox');if(c.type==='joystick')field(box,'Invert vertical axis','invertY',c.invertY,'checkbox');field(box,'Return to center on release','spring',c.spring,'checkbox');const dz=field(box,'Dead zone (0–0.5)','deadzone',c.deadzone,'number');dz.min=0;dz.max=.5;dz.step=.01;const curve=field(box,'Response curve (0.2–3)','curve',c.curve,'number');curve.min=.2;curve.max=3;curve.step=.1;}
 for(const k of ['x','y','w','h']){const input=field(box,({x:'Left (%)',y:'Top (%)',w:'Width (%)',h:'Height (%)'})[k],k,Number(c[k].toFixed(1)),'number');input.step=.5;}
 const used=deck.controls.filter(x=>x.id!==c.id&&x.type!=='button').flatMap(x=>x.type==='joystick'?[x.axis,x.axisY]:[x.axis]);if(c.type!=='button'&&(used.includes(c.axis)||(c.type==='joystick'&&(used.includes(c.axisY)||c.axis===c.axisY)))){const p=document.createElement('p');p.className='muted';p.textContent='Shared axis: the last control in the layout wins. Assign unique axes for independent controls.';box.append(p);}
 const duplicate=document.createElement('button');duplicate.textContent='Duplicate control';duplicate.onclick=()=>{if(deck.controls.length>=100)return notify('Maximum 100 controls.');const copy={...c,id:id(),x:Math.min(c.x+3,100-c.w),y:Math.min(c.y+3,100-c.h)};deck.controls.push(copy);selected=copy.id;render();};box.append(duplicate);
 const remove=document.createElement('button');remove.className='danger';remove.textContent='Remove control';remove.onclick=()=>{release();deck.controls=deck.controls.filter(x=>x.id!==c.id);selected=null;render();};box.append(remove);
}
$('#meters').innerHTML=axes.map(a=>`<div class="meter"><span>${a}</span><div class="meter-track"><div class="meter-fill"></div></div><output>0.00</output></div>`).join('');
$('#edit').onclick=()=>{suspend();editing=!editing;render();send();};$('#release').onclick=()=>{release();notify('All inputs released to center.');};
document.querySelectorAll('[data-add]').forEach(button=>button.onclick=()=>{if(deck.controls.length>=100)return notify('Maximum 100 controls.');const type=button.dataset.add;const used=new Set(deck.controls.filter(c=>c.type!=='button').flatMap(c=>c.type==='joystick'?[c.axis,c.axisY]:[c.axis]));const free=axes.map((_,i)=>i).filter(i=>!used.has(i));const usedButtons=new Set(deck.controls.filter(c=>c.type==='button').map(c=>c.button));let n=1;while(usedButtons.has(n)&&n<128)n++;const c=base(type,type.toUpperCase(),10,10,type==='joystick'?30:type==='slider'?15:23,type==='button'?20:60,{axis:free[0]??0,axisY:free[1]??1,button:n});deck.controls.push(c);selected=c.id;render();});
function openSave(){suspend();$('#layoutName').value=deck.name;$('#saveDialog').showModal();$('#layoutName').focus();}
$('#save').onclick=openSave;
$('#saveForm').onsubmit=e=>{e.preventDefault();const name=$('#layoutName').value.trim();if(!name)return;if(!saveNamedLayout(name))return;render();$('#saveDialog').close();if(persist())notify('Layout saved in this browser.');};
$('#profiles').onchange=e=>{const key=e.target.value;if(!Object.hasOwn(library,key))return;persist();release();activeLayout=key;deck=structuredClone(library[key]);selected=null;render();};
$('#deleteProfile').onclick=showLayouts;
$('#manageLayouts').onclick=showLayouts;
$('#preset').onchange=e=>{if(!e.target.value)return;release();addLayout(presets[e.target.value]());render();e.target.value='';};
$('#export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...deck},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=deck.name.replace(/[^a-z0-9_-]/gi,'_')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#import').onclick=()=>$('#file').click();$('#file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>200000)throw Error('Layout file is too large.');const d=validateDeck(JSON.parse(await file.text()));release();addLayout(d);render();if(persist())notify('Layout imported and saved in the dropdown.');}catch(error){notify(error.message);}e.target.value='';};
$('#fullscreen').onclick=async()=>{suspend();try{await toggleFullscreen(document);}catch{notify('Full screen is unavailable in this browser. The controller still fills the available page.');}finally{fitControls();send();paint();}};
$('#help').onclick=()=>$('#helpDialog').showModal();
let pairingCode='',pageLeaving=false;
const retryConnection=new RetryConnection(connectAttempt);
function connectionIdle(message='Disconnected'){$('#connection').textContent=message;$('#signal').classList.remove('connected');$('#latency').textContent='— ms';$('#connect').textContent=retryConnection.enabled?'Stop retrying':'Connect device';}
function dropConnection(){const old=ws;ws=null;release();old?.close();connectionIdle('Connection lost · retrying…');retryConnection.retry();}
function disconnect(){retryConnection.stop();release();const old=ws;ws=null;old?.close();pairingCode='';connectionIdle();$('#driver').textContent='No input is being sent.';}
function openPairing(){disconnect();$('#pairError').textContent='';$('#pairDialog').showModal();$('#code').focus();}
$('#connect').onclick=()=>{if(ws||retryConnection.enabled){disconnect();return;}openPairing();};
$('#changeCode').onclick=openPairing;
$('#pairForm').onsubmit=e=>{e.preventDefault();disconnect();pairingCode=$('#code').value.trim();retryConnection.start();};
function connectAttempt(){
 if(!retryConnection.enabled||ws||pageLeaving)return;
 if(document.hidden){retryConnection.retry();return;}
 release();lastAck=0;connectionIdle('Connecting…');$('#pairError').textContent='Connecting…';
 const candidate=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/input?code=${encodeURIComponent(pairingCode)}`);ws=candidate;
 const handshake=setTimeout(()=>{if(ws===candidate&&!lastAck)dropConnection();},5000);
 candidate.onmessage=e=>{if(ws!==candidate)return;let msg;try{msg=JSON.parse(e.data);}catch{candidate.close();return;}if(msg.type==='busy'){retryConnection.stop();$('#pairError').textContent=msg.message;notify(msg.message);return;}if(msg.type==='status'){clearTimeout(handshake);retryConnection.connected();$('#pairDialog').close();$('#connection').textContent=msg.ready?'Connected · vJoy':'Connected · preview';$('#driver').textContent=msg.message;$('#signal').classList.add('connected');$('#connect').textContent='Disconnect';lastAck=Date.now();if(msg.axes){const missing=axes.filter((_,i)=>!msg.axes[i]);if(missing.length)notify('Enable missing vJoy axes: '+missing.join(', '));}}if(msg.type==='ack'){lastAck=Date.now();$('#latency').textContent=(performance.now()-msg.time).toFixed(1)+' ms RTT';}};
 candidate.onclose=e=>{clearTimeout(handshake);if(ws!==candidate)return;ws=null;release();if(e.code===4003){retryConnection.stop();pairingCode='';$('#pairError').textContent='Pairing code rejected. Enter the code from the running server.';if(!document.hidden&&!$('#pairDialog').open)$('#pairDialog').showModal();}else if(e.code===1008)retryConnection.stop();connectionIdle(retryConnection.enabled?'Connection lost · retrying…':'Disconnected');$('#driver').textContent=retryConnection.enabled?'Inputs released. Reconnecting automatically…':'No input is being sent. Check the pairing code or connect again.';retryConnection.retry();};candidate.onerror=()=>{};
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();else if(!ws)retryConnection.now();});window.addEventListener('online',()=>{if(!ws)retryConnection.now();});window.addEventListener('blur',suspend);window.addEventListener('focus',()=>{send();paint();});window.addEventListener('pagehide',()=>{pageLeaving=true;retryConnection.cancel();release();const old=ws;ws=null;old?.close();});window.addEventListener('pageshow',()=>{pageLeaving=false;if(!ws)retryConnection.now();});
setInterval(()=>{if(document.hidden)return;if(ws?.readyState===1){if(lastAck&&Date.now()-lastAck>2000){dropConnection();notify('Connection lost. Inputs released; reconnecting.');return;}send();}},200);
dismissOnBackdrop($('#settingsDialog'));
$('#settings').onclick=()=>{suspend();$('#settingsDialog').showModal();};
$('#deck').addEventListener('contextmenu',e=>e.preventDefault());
function applyEditGrid(sync=true){const r=$('#deck').getBoundingClientRect();$('#deck').style.setProperty('--edit-grid-x',r.width*editGrid.size/100+'px');$('#deck').style.setProperty('--edit-grid-y',r.height*editGrid.size/100+'px');$('#deck').classList.toggle('snap-grid',editGrid.snap);$('#snapGrid').checked=editGrid.snap;if(sync&&document.activeElement!==$('#gridSize'))$('#gridSize').value=editGrid.size;}
function fitControls(){
 applyEditGrid();
 let small=0;
 for(const el of document.querySelectorAll('.control')){
  const r=el.getBoundingClientRect(),ring=el.querySelector('.stick-ring');
  if(ring){const size=stickDiameter(r.width,r.height);ring.style.width=size+'px';ring.style.height=size+'px';}
  if(r.width<44||r.height<44)small++;
 }
 const r=$('#deck').getBoundingClientRect();
 $('#screenInfo').textContent=`${Math.round(r.width)} × ${Math.round(r.height)} control surface · Multi-touch enabled`;
 $('#sizeWarning').textContent=small?`${small} control${small===1?' is':'s are'} smaller than 44 px. Enlarge in Edit layout, or rotate your device.`:'Use both joysticks at once, or hold buttons while moving a stick.';
}
let lastDeckSize='';
new ResizeObserver(()=>{const r=$('#deck').getBoundingClientRect();const size=`${r.width},${r.height}`;if(size!==lastDeckSize){if(lastDeckSize)suspend();lastDeckSize=size;fitControls();}}).observe($('#deck'));
$('#driver').textContent='Connect to the PC bridge to check vJoy status.';if(!activeLayout&&!libraryInitialized){const match=Object.entries(library).find(([,d])=>JSON.stringify(d)===JSON.stringify(deck));if(match)activeLayout=match[0];else addLayout(deck);}applyAppearance();profiles();render();

$('#saveSettings').onclick=openSave;

// Resume output after menus close; remembered button visuals never hold game input.
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',()=>{send();paint();});
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,()=>{suspend();fitControls();send();paint();});

$('#theme').onchange=e=>{appearance.theme=e.target.value;applyAppearance();persist();};
$('#themeAccent').oninput=e=>{appearance.accent=e.target.value;applyAppearance();};
$('#themeAccent').onchange=()=>persist();
$('#showGrid').onchange=e=>{appearance.grid=e.target.checked;applyAppearance();persist();};
$('#resetTheme').onclick=()=>{appearance={theme:'dark',accent:'#b9ef6d',grid:true};applyAppearance();persist();};

$('#snapGrid').onchange=e=>{editGrid.snap=e.target.checked;applyEditGrid();persist();};
$('#gridSize').onchange=e=>{const size=Number(e.target.value);if(!Number.isFinite(size)||size<1||size>25){notify('Grid size must be between 1% and 25%.');e.target.value=editGrid.size;applyEditGrid();return;}editGrid.size=size;applyEditGrid();persist();};

$('#gridSize').oninput=e=>{const size=Number(e.target.value);if(Number.isFinite(size)&&size>=1&&size<=25){editGrid.size=size;applyEditGrid(false);persist();}};
