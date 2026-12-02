import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {TouchOwners,retainToggles} from '../public/touch.js';

test('real app keeps toggle visual state through settings and restores output on close',()=>{
 const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const dialogs=new Map(['#saveDialog','#settingsDialog','#pairDialog','#helpDialog'].map(id=>[id,{open:false,showModal(){this.open=true;}}]));
 const context=vm.createContext({TouchOwners,retainToggles,localStorage:{getItem:()=>null},document:{hidden:false,hasFocus:()=>true,querySelector:id=>dialogs.get(id)},paint:()=>{}});
 // Run the app's actual state/output functions without constructing the visual editor.
 vm.runInContext(source.slice(source.indexOf('const $='),source.indexOf('let controlElements=[];')),context);
 vm.runInContext("deck=presets.flight();const gear=deck.controls.find(c=>c.toggle);val(gear).on=true;",context);
 assert.equal(vm.runInContext('output().buttons[0]',context),true);
 const handler=source.match(/\$\('#settings'\)\.onclick=([^\n]+);/)[1];
 vm.runInContext('('+handler+')()',context);
 assert.equal(dialogs.get('#settingsDialog').open,true);
 assert.equal(vm.runInContext('val(gear).on',context),true);
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
 dialogs.get('#settingsDialog').open=false;
 assert.equal(vm.runInContext('output().buttons[0]',context),true);
 vm.runInContext('release()',context);
 assert.equal(vm.runInContext('output().buttons[0]',context),false);
});
