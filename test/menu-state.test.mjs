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
