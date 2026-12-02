import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,existsSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

test('setup preflight logs success and missing-file failures without installing anything',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 const nested=join(dir,'windows');mkdirSync(nested);
 const copy=join(nested,'Setup.ps1'),okLog=join(dir,'success.log'),badLog=join(dir,'failure.log');
 copyFileSync('windows/Setup.ps1',copy);
 t.after(()=>{for(const path of [copy,okLog,badLog])if(existsSync(path))unlinkSync(path);rmdirSync(nested);rmdirSync(dir);});
 const run=(script,log)=>spawnSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',script,'-CheckOnly','-LogPath',log],{encoding:'utf8',timeout:20000,windowsHide:true});
 const ok=run(resolve('windows/Setup.ps1'),okLog);assert.equal(ok.status,0,ok.stdout+ok.stderr);assert.match(readFileSync(okLog,'utf8'),/Preflight passed/);
 const bad=run(copy,badLog);assert.equal(bad.status,1,bad.stdout+bad.stderr);assert.match(bad.stdout,/SETUP FAILED: Required file missing: server.mjs/);assert.match(readFileSync(badLog,'utf8'),/Extract the entire release ZIP/);
});
