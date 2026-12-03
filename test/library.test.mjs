import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {TouchOwners,retainToggles} from '../public/touch.js';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
function harness(saved=null){
 let stored=saved;
 const select={value:'',options:[],replaceChildren(){this.options=[];},add(option){this.options.push(option);}};
 const context=vm.createContext({TouchOwners,retainToggles,structuredClone,Option:function(text,value){return {text,value};},localStorage:{getItem:()=>stored,setItem:(key,value)=>{stored=value;}},document:{querySelector:()=>select},paint:()=>{},setTimeout:()=>0,clearTimeout:()=>{}});
 const run=code=>vm.runInContext(code,context);
 run(source.slice(source.indexOf('const $='),source.indexOf('let controlElements=[];')));
 run('function render(){profiles();persist();} function notify(){}');
 return {run,select,saved:()=>stored};
}
function handler(prefix){const line=source.split('\n').find(l=>l.startsWith(prefix));return line.slice(prefix.length).replace(/;\s*$/,'');}
test('preset selection saves a dropdown entry and survives reload with edits',()=>{
 const h=harness();h.run('addLayout(presets.flight());persist();');
 h.run('('+handler("$('#preset').onchange=")+')({target:{value:"gamepad"}})');
 assert.equal(h.select.options.length,2);
 h.run('deck.controls[0].label="Custom stick";persist();');
 const restored=harness(h.saved());restored.run('profiles()');
 assert.equal(restored.run('deck.name'),'Twin-stick controller');
 assert.equal(restored.run('deck.controls[0].label'),'Custom stick');
 assert.equal(restored.select.value,restored.run('activeLayout'));
 const first=restored.run('Object.keys(library)[0]');
 restored.run('('+handler("$('#profiles').onchange=")+')({target:{value:'+JSON.stringify(first)+'}})');
 assert.equal(restored.run('deck.name'),'Flight essentials');
});
test('import saves to library, selects it, disambiguates names, and survives reload',async()=>{
 const h=harness();h.run('addLayout(deck);persist();');
 const line=source.split('\n').find(l=>l.startsWith("$('#import').onclick="));
 const fn=line.slice(line.indexOf("$('#file').onchange=")+"$('#file').onchange=".length).replace(/;\s*$/,'');
 h.run('const imported=JSON.stringify({...deck,name:"My flight"});');
 await h.run('('+fn+')({target:{files:[{size:100,text:async()=>imported}],value:"file"}})');
 assert.equal(h.run('deck.name'),'My flight');assert.equal(h.select.options.length,2);
 await h.run('('+fn+')({target:{files:[{size:100,text:async()=>imported}],value:"file"}})');
 assert.equal(h.run('deck.name'),'My flight (2)');assert.equal(h.select.options.length,3);
 const restored=harness(h.saved());restored.run('profiles()');
 assert.equal(restored.select.options.length,3);assert.equal(restored.run('deck.name'),'My flight (2)');
});
test('appearance persists and invalid preference values fall back safely',()=>{
 const h=harness();h.run('appearance={theme:"light",accent:"#2255aa",grid:false};persist();');
 const restored=harness(h.saved());assert.equal(restored.run('appearance.theme'),'light');assert.equal(restored.run('appearance.grid'),false);
 assert.equal(restored.run('cleanAppearance({theme:"invalid",accent:"bad",grid:1}).theme'),'dark');
});


test('edit grid preferences survive reload and validate old or corrupt settings',()=>{
 const h=harness();h.run('editGrid={snap:true,size:2.5};persist();');
 const restored=harness(h.saved());
 assert.equal(restored.run('editGrid.snap'),true);assert.equal(restored.run('editGrid.size'),2.5);
 for(const input of ['{}','{snap:"true",size:0}','{size:26}','{size:NaN}','{size:"5"}']){
  assert.equal(restored.run('cleanEditGrid('+input+').size'),5);
  assert.equal(restored.run('cleanEditGrid('+input+').snap'),false);
 }
});


test('grid input saves valid custom spacing immediately before focus or resize changes',()=>{
 const h=harness();h.run('function applyEditGrid(){}');
 h.run('('+handler("$('#gridSize').oninput=")+')({target:{value:"2.5"}})');
 assert.equal(harness(h.saved()).run('editGrid.size'),2.5);
 h.run('('+handler("$('#gridSize').oninput=")+')({target:{value:"0"}})');
 assert.equal(h.run('editGrid.size'),2.5);
});

test('old TouchFlight storage migrates without losing layouts or appearance',()=>{
 const old=harness();old.run('addLayout(presets.flight());appearance.theme="midnight";persist();');
 const store=new Map([['touchflight',old.saved()]]);
 const context=vm.createContext({TouchOwners,retainToggles,structuredClone,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)},document:{querySelector:()=>({})},paint:()=>{},setTimeout:()=>0,clearTimeout:()=>{}});
 vm.runInContext(source.slice(source.indexOf('const $='),source.indexOf('let controlElements=[];')),context);
 vm.runInContext('persist()',context);
 const migrated=JSON.parse(store.get('touchdeck'));assert.equal(migrated.deck.name,'Flight essentials');assert.equal(migrated.appearance.theme,'midnight');assert.equal(Object.keys(migrated.library).length,1);assert.ok(store.has('touchflight'));
});


test('Save as overwrites a matching name only after confirmation',()=>{
 const h=harness();h.run('addLayout(presets.flight());persist();const originalKey=activeLayout;deck.controls[0].label="Edited";');
 assert.equal(h.run('saveNamedLayout(" Flight essentials ",()=>false)'),false);
 assert.equal(h.run('activeLayout===originalKey'),true);
 assert.equal(h.run('library[originalKey].controls[0].label'),'FLIGHT STICK');
 assert.equal(h.run('saveNamedLayout("flight essentials",()=>true)'),true);
 assert.equal(h.run('Object.keys(library).length'),1);
 assert.equal(h.run('library[originalKey].controls[0].label'),'Edited');
 h.run('persist()');assert.equal(harness(h.saved()).run('deck.controls[0].label'),'Edited');
});

test('deleting layouts confirms, switches current selection, and persists an empty library',()=>{
 const h=harness();h.run('addLayout(presets.flight());const first=activeLayout;addLayout(presets.gamepad());const second=activeLayout;persist();');
 assert.equal(h.run('deleteLayout(second,()=>false)'),false);assert.equal(h.run('Object.keys(library).length'),2);
 assert.equal(h.run('deleteLayout(second,()=>true)'),true);assert.equal(h.run('activeLayout===first'),true);
 assert.equal(h.run('deleteLayout(first,()=>true)'),true);assert.equal(h.run('deck.controls.length'),0);
 const restored=harness(h.saved());assert.equal(restored.run('Object.keys(library).length'),0);assert.equal(restored.run('activeLayout'),'');
});
