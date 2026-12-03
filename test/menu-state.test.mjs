import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {TouchOwners,retainToggles} from '../public/touch.js';

test('real app keeps visual toggle through settings without holding or restoring game input',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const dialogs=new Map(['#layoutsDialog','#saveDialog','#settingsDialog','#pairDialog','#helpDialog'].map(id=>[id,{open:false,showModal(){this.open=true;}}]));
 const context=vm.createContext({TouchOwners,retainToggles,localStorage:{getItem:()=>null},document:{hidden:false,hasFocus:()=>true,querySelector:id=>dialogs.get(id)},paint:()=>{}});
 // Run the app's actual state/output functions without constructing the visual editor.
 vm.runInContext(source.slice(source.indexOf('const $='),source.indexOf('let controlElements=[];')),context);
 vm.runInContext("deck=presets.flight();const gear=deck.controls.find(c=>c.toggle);val(gear).on=true;",context);
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
 const handler=source.match(/\$\('#settings'\)\.onclick=([^\n]+);/)[1];
 vm.runInContext('('+handler+')()',context);
 assert.equal(dialogs.get('#settingsDialog').open,true);
 assert.equal(vm.runInContext('val(gear).on',context),true);
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
 dialogs.get('#settingsDialog').open=false;
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
 vm.runInContext('release()',context);
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
});


test('visual toggle emits press/release on every tap, including the tap that turns its light off',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const dialogs=new Map(['#layoutsDialog','#saveDialog','#settingsDialog','#pairDialog','#helpDialog'].map(id=>[id,{open:false}]));
 dialogs.set('#deck',{getBoundingClientRect:()=>({width:100,height:100})});
 const context=vm.createContext({TouchOwners,retainToggles,localStorage:{getItem:()=>null},document:{hidden:false,hasFocus:()=>true,querySelector:id=>dialogs.get(id)},paint:()=>{}});
 const run=code=>vm.runInContext(code,context);
 run(source.slice(source.indexOf('const $='),source.indexOf('let controlElements=[];')));
 run(source.slice(source.indexOf('function down('),source.indexOf('let paintFrame=0;')));
 run("deck=presets.flight();const gear=deck.controls.find(c=>c.toggle);const el={setPointerCapture(){}};const event={pointerId:1,pointerType:'touch',button:0,clientX:0,clientY:0,target:{classList:{contains:()=>false}},preventDefault(){}};");
 for(const visual of [true,false,true]){
  run('down(event,gear,el)');assert.equal(run('output().buttons[0]'),true);assert.equal(run('val(gear).on'),visual);
  run('up(event,gear)');assert.equal(run('output().buttons[0]'),false);assert.equal(run('val(gear).on'),visual);
 }
 run('down(event,gear,el);up(event,gear,true)');assert.equal(run('output().buttons[0]'),false);
 run('down(event,gear,el);suspend()');assert.equal(run('output().buttons[0]'),false);
});

// Backdrop dismissal must not turn an in-dialog drag into a close gesture.
test('settings backdrop dismisses outside taps, not content, drags or canceled touches',async()=>{
 const {dismissOnBackdrop}=await import('../public/touch.js');
 const handlers={};let closed=0,prevented=0;
 const dialog={addEventListener:(name,fn)=>handlers[name]=fn,getBoundingClientRect:()=>({left:10,top:10,right:100,bottom:100}),close:()=>closed++};
 dismissOnBackdrop(dialog);
 const event=(x,y,target=dialog,id=1)=>({target,pointerId:id,isPrimary:true,button:0,clientX:x,clientY:y,preventDefault:()=>prevented++});
 handlers.pointerdown(event(0,0));handlers.pointerup(event(0,0));assert.equal(closed,1);assert.equal(prevented,1);
 handlers.pointerdown(event(50,50));handlers.pointerup(event(50,50));assert.equal(closed,1);
 handlers.pointerdown(event(50,50,{}));handlers.pointerup(event(0,0));assert.equal(closed,1);
 handlers.pointerdown(event(0,0));handlers.pointerup(event(50,50));assert.equal(closed,1);
 handlers.pointerdown(event(0,0));handlers.pointercancel();handlers.pointerup(event(0,0));assert.equal(closed,1);
 handlers.pointerdown(event(0,0));handlers.pointerup(event(0,0,dialog,2));assert.equal(closed,1);
});
