import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,existsSync,unlinkSync,rmdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {spawnSync} from 'node:child_process';

test('setup preflight logs success and missing-file failures without installing anything',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 const nested=join(dir,'windows');mkdirSync(nested);
 const copy=join(nested,'Setup.ps1'),okLog=join(dir,'success.log'),badLog=join(dir,'failure.log');
 copyFileSync('windows/Setup.ps1',copy);
 t.after(()=>{for(const path of [copy,okLog,badLog])if(existsSync(path))unlinkSync(path);rmdirSync(nested);rmdirSync(dir);});
 const run=(script,log)=>spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-ExecutionPolicy','Bypass','-File',script,'-CheckOnly','-LogPath',log],{encoding:'utf8',timeout:60000,windowsHide:true});
 const ok=run(resolve('windows/Setup.ps1'),okLog);assert.equal(ok.status,0,String(ok.error||'')+ok.stdout+ok.stderr);assert.match(readFileSync(okLog,'utf8'),/Preflight passed/);
 const bad=run(copy,badLog);assert.equal(bad.status,1,bad.stdout+bad.stderr);assert.match(bad.stdout,/SETUP FAILED: Required file missing: server.mjs/);assert.match(readFileSync(badLog,'utf8'),/Extract the entire release ZIP/);
});


test('upgrade reads legacy device and pairing settings without reconfiguring vJoy',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 t.after(()=>{if(!resolve(dir).startsWith(resolve(tmpdir())+sep+'touchdeck-setup-test-'))throw Error('Unsafe test cleanup path');rmSync(dir,{recursive:true,force:true});});
 const programs=join(dir,'programs'),data=join(dir,'data'),old=join(programs,'TouchFlight');mkdirSync(old,{recursive:true});mkdirSync(data);
 writeFileSync(join(old,'TouchFlightService.exe'),'test placeholder, never executed');
 writeFileSync(join(old,'service.json'),JSON.stringify({port:4567,device:4,pairCode:'migration-test'}));
 const setup=readFileSync('windows/Setup.ps1','utf8');
 const block=setup.slice(setup.indexOf(' $legacyService='),setup.indexOf(' $service=Get-Service -Name TouchDeck'));
 const quote=x=>"'"+x.replaceAll("'","''")+"'";
 const script=["$ErrorActionPreference='Stop'",'Set-StrictMode -Version Latest',"$env:ProgramFiles="+quote(programs),"$env:ProgramData="+quote(data),"$settingsPath="+quote(join(data,'TouchDeck/settings.json')),"$configPath="+quote(join(programs,'TouchDeck/service.json')),"$source="+quote(resolve('.')),'$Port=3210',"function Get-Service { param($Name,$ErrorAction) return $true }","function Get-CimInstance { param($ClassName,$Filter) return [pscustomobject]@{PathName=(Join-Path $env:ProgramFiles 'TouchFlight/TouchFlightService.exe')} }",block,"Write-Output ('RESULT:'+($settings|ConvertTo-Json -Compress))"].join('\n');
 const path=join(dir,'migration.ps1');writeFileSync(path,script);
 const run=spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-ExecutionPolicy','Bypass','-File',path],{encoding:'utf8',timeout:60000,windowsHide:true});
 assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr);
 const settings=JSON.parse(run.stdout.split(/\r?\n/).find(l=>l.startsWith('RESULT:')).slice(7));
 assert.equal(settings.port,4567);assert.equal(settings.vjoyDevice,4);assert.equal(settings.pairingCode,'migration-test');
});


test('PowerShell control panel displays safely without running administrative actions',{skip:process.platform!=='win32'},()=>{
 const run=spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-STA','-ExecutionPolicy','Bypass','-File','windows/ControlPanel.ps1','-SmokeTest'],{encoding:'utf8',timeout:60000,windowsHide:true});
 assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr);assert.match(run.stdout,/Control panel displayed: 9 settings fields and 7 actions/);
});

test('GUI settings validate and save the chosen file with a backup',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 t.after(()=>{if(!resolve(dir).startsWith(resolve(tmpdir())+sep+'touchdeck-setup-test-'))throw Error('Unsafe cleanup');rmSync(dir,{recursive:true,force:true});});
 const quote=x=>"'"+x.replaceAll("'","''")+"'";
 const path=join(dir,'settings-test.ps1'),config=join(dir,'settings.json');
 const script=["$ErrorActionPreference='Stop'",'. '+quote(resolve('windows/Settings.ps1')),'$path='+quote(config),'$settings=Read-TouchDeckSettings $path',"$settings.pairingCode='test-new-code';$settings.port=4321",'Save-TouchDeckSettings $path $settings',"$settings.pairingCode='test-changed-code'",'Save-TouchDeckSettings $path $settings',"if((Read-TouchDeckSettings $path).pairingCode -ne 'test-changed-code'){throw 'Code not saved'}","if(!(Test-Path -LiteralPath ($path+'.bak'))){throw 'Backup missing'}","$settings.nativeWatchdogMs=500;try{Confirm-TouchDeckSettings $settings;throw 'Validation accepted invalid timeout'}catch{if($_.Exception.Message -notlike '*at least 100*'){throw}}","Write-Output 'Settings persistence OK'"].join('\n');
 writeFileSync(path,script);const run=spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-ExecutionPolicy','Bypass','-File',path],{encoding:'utf8',timeout:60000,windowsHide:true});
 assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr);assert.match(run.stdout,/Settings persistence OK/);
});
test('setup reuses verified downloads and replaces corrupt cache safely',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 t.after(()=>{if(!resolve(dir).startsWith(resolve(tmpdir())+sep+'touchdeck-setup-test-'))throw Error('Unsafe cleanup');rmSync(dir,{recursive:true,force:true});});
 const setup=readFileSync('windows/Setup.ps1','utf8');
 const helpers=setup.slice(setup.indexOf(' function VerifyHash'),setup.indexOf(" Write-Host 'Installing the private Node.js"));
 const quote=x=>"'"+x.replaceAll("'","''")+"'";
 const script=["$ErrorActionPreference='Stop'",'Set-StrictMode -Version Latest',"Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1')",helpers,'$dest='+quote(join(dir,'download.bin')),"$script:downloads=0; $script:bad=$false",'function Download($Uri,$Destination){$script:downloads++;[IO.File]::WriteAllText($Destination,$(if($script:bad){\'bad\'}else{\'valid\'}))}',"[IO.File]::WriteAllText($dest,'valid')",'$hash=(Get-FileHash -LiteralPath $dest).Hash',"Get-VerifiedDownload 'unused' $dest $hash","if($script:downloads -ne 0){throw 'Redownloaded valid cache'}","[IO.File]::WriteAllText($dest,'corrupt')","Get-VerifiedDownload 'unused' $dest $hash","if($script:downloads -ne 1 -or [IO.File]::ReadAllText($dest) -ne 'valid'){throw 'Cache repair failed'}",'Remove-Item -LiteralPath $dest',"Get-VerifiedDownload 'unused' $dest $hash","if($script:downloads -ne 2){throw 'Missing file not downloaded'}","[IO.File]::WriteAllText($dest,'original');$script:bad=$true","try{Get-VerifiedDownload 'unused' $dest $hash;throw 'Accepted bad hash'}catch{if($_.Exception.Message -notlike '*SHA-256 verification failed*'){throw}}","if([IO.File]::ReadAllText($dest) -ne 'original' -or (Test-Path -LiteralPath ($dest+'.partial'))){throw 'Failed download damaged cache or left partial file'}","Write-Output 'Cache tests passed'"].join('\n');
 const path=join(dir,'cache-test.ps1');writeFileSync(path,script);
 const run=spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-ExecutionPolicy','Bypass','-File',path],{encoding:'utf8',timeout:60000,windowsHide:true});
 assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr);assert.match(run.stdout,/Cache tests passed/);
});

test('hidden panel operations capture success and failure output without terminal prompts',{skip:process.platform!=='win32'},t=>{
 const dir=mkdtempSync(join(tmpdir(),'touchdeck-setup-test-'));
 t.after(()=>{if(!resolve(dir).startsWith(resolve(tmpdir())+sep+'touchdeck-setup-test-'))throw Error('Unsafe cleanup');rmSync(dir,{recursive:true,force:true});});
 const quote=x=>"'"+x.replaceAll("'","''")+"'";
 const panel=readFileSync('windows/ControlPanel.ps1','utf8');
 const functions=panel.slice(panel.indexOf('function Start-Operation('),panel.indexOf('function Stop-Manual'));
 const child=join(dir,'child.ps1');writeFileSync(child,"param([int]$Result=0)\nWrite-Output 'visible in GUI'\nif($Result){[Console]::Error.WriteLine('test failure')}\nexit $Result\n");
 const script=["$ErrorActionPreference='Stop'",'Add-Type -AssemblyName System.Windows.Forms','$env:TEMP='+quote(dir),'$script:operation=$null;$script:operationKind="";$script:failures=0','$form=New-Object Windows.Forms.Form','$progress=New-Object Windows.Forms.Form','$activity=New-Object Windows.Forms.TextBox','$message=New-Object Windows.Forms.Label','$manualButton=New-Object Windows.Forms.Button','function Show-Error($Problem){$script:failures++}',functions,'foreach($result in @(0,7)){','Start-Operation '+quote(child)+' ("-Result "+$result)','if(!$script:operation.WaitForExit(20000)){throw "Child timeout"}','Update-Operation','if($script:operation){throw "Operation was not reaped"}',"if($activity.Text -notlike '*visible in GUI*'){throw 'Output missing'}",'if($result -and $activity.Text -notlike "*test failure*"){throw "Error missing"}','}',"if($script:failures -ne 1){throw ('Failure count: '+$script:failures+'; '+$message.Text+'; '+$activity.Text)}",'$progress.Dispose();$form.Dispose();$activity.Dispose();$message.Dispose();$manualButton.Dispose()',"Write-Output 'Hidden operation checks passed'"].join('\n');
 const path=join(dir,'runner.ps1');writeFileSync(path,script);
 const run=spawnSync('powershell.exe',['-NonInteractive','-NoProfile','-STA','-ExecutionPolicy','Bypass','-File',path],{encoding:'utf8',timeout:60000,windowsHide:true});
 assert.equal(run.status,0,String(run.error||'')+run.stdout+run.stderr);assert.match(run.stdout,/Hidden operation checks passed/);
});
