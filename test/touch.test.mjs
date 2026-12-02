import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TouchOwners,stickDiameter} from '../public/touch.js';
const finger=(pointerId,isPrimary=false)=>({pointerId,pointerType:'touch',button:0,isPrimary});
test('two simultaneous sticks and a button keep independent ownership',()=>{
 const touches=new TouchOwners();
 assert.equal(touches.claim(finger(11,true),'left',{x:.7,y:-.3}),true);
 assert.equal(touches.claim(finger(22),'right',{x:-.5,y:.9}),true);
 assert.equal(touches.claim(finger(33),'fire'),true);
 assert.equal(touches.claim(finger(44),'left'),false);
 assert.equal(touches.finish(11,'right'),false);
 assert.equal(touches.finish(11,'left'),true);
 assert.deepEqual(touches.get(22),{id:'right',x:-.5,y:.9});
 assert.equal(touches.owns(33,'fire'),true);
 // Lost capture after pointer-up is harmless; cancellation removes only its owner.
 assert.equal(touches.finish(11,'left'),false);
 assert.equal(touches.finish(33,'fire'),true);
 assert.equal(touches.owns(22,'right'),true);
 touches.clear();assert.equal(touches.size,0);
});
test('reject mouse secondary clicks without rejecting secondary touch contacts',()=>{
 const touches=new TouchOwners();
 assert.equal(touches.claim({pointerId:1,pointerType:'mouse',button:2},'left'),false);
 assert.equal(touches.claim(finger(2,false),'right'),true);
 assert.equal(touches.claim(finger(2,false),'left'),false);
});
test('stick diameter fits portrait, landscape, and small resized controls',()=>{
 for(const [w,h] of [[100,300],[300,100],[120,160],[400,350],[30,40]]){
  const d=stickDiameter(w,h);assert.ok(d>0);assert.ok(d<=w);assert.ok(d<=h);
 }
 assert.equal(stickDiameter(300,100),44);
});


test('menus retain only latched toggles, dropping held buttons and moving axes', async()=>{
 const {retainToggles}=await import('../public/touch.js');
 const controls=[{id:'gear',type:'button',toggle:true},{id:'off',type:'button',toggle:true},{id:'fire',type:'button',toggle:false},{id:'stick',type:'joystick'}];
 const values=new Map([['gear',{on:true,x:0,y:0}],['off',{on:false}],['fire',{on:true}],['stick',{x:.8,y:-.4}],['deleted',{on:true}]]);
 retainToggles(controls,values);
 assert.deepEqual([...values],[['gear',{x:0,y:0,on:true}]]);
 retainToggles(controls,values);assert.equal(values.get('gear').on,true);
 controls[0].toggle=false;retainToggles(controls,values);assert.equal(values.size,0);
});

test('fullscreen closes every modal before requesting fullscreen, including Safari fallback',async()=>{
 const {toggleFullscreen}=await import('../public/touch.js');
 for(const prefixed of [false,true]){
  const events=[],dialog={open:true,close(){this.open=false;events.push('close');}};
  const root={[prefixed?'webkitRequestFullscreen':'requestFullscreen'](){assert.equal(this,root);assert.equal(dialog.open,false);events.push('enter');}};
  const doc={documentElement:root,querySelectorAll:()=>[dialog]};
  await toggleFullscreen(doc);assert.deepEqual(events,['close','enter']);
  doc[prefixed?'webkitFullscreenElement':'fullscreenElement']=root;
  doc[prefixed?'webkitExitFullscreen':'exitFullscreen']=function(){assert.equal(this,doc);events.push('exit');};
  await toggleFullscreen(doc);assert.equal(events.at(-1),'exit');
 }
});

test('unavailable or denied fullscreen leaves no modal blocking controller input',async()=>{
 const {toggleFullscreen}=await import('../public/touch.js');
 for(const root of [{},{requestFullscreen:()=>Promise.reject(Error('denied'))}]){
  const dialog={open:true,close(){this.open=false;}};
  await assert.rejects(toggleFullscreen({documentElement:root,querySelectorAll:()=>[dialog]}));
  assert.equal(dialog.open,false);
 }
});


test('grid snapping supports custom spacing, free movement and surface limits',async()=>{
 const {snapCoordinate}=await import('../public/touch.js');
 assert.equal(snapCoordinate(13,0,80,5),15);
 assert.equal(snapCoordinate(13,0,80,2.5),12.5);
 assert.equal(snapCoordinate(13.125,0,80,0),13.125);
 assert.equal(snapCoordinate(-9,0,80,5),0);
 assert.equal(snapCoordinate(99,0,77,10),77);
 // Resizing snaps the far edge, including controls that start off-grid.
 const left=7,right=snapCoordinate(left+26,left+8,100,10);
 assert.equal(right,30);assert.equal(right-left,23);
 assert.equal(snapCoordinate(8,15,100,10),15);
 for(const size of [1,2,2.5,5,10,25])for(let value=-10;value<120;value+=.7){
  const position=snapCoordinate(value,0,73,size);assert.ok(position>=0&&position<=73);
 }
});
