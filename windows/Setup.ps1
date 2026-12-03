#Requires -Version 5.1
[CmdletBinding()]
param([ValidateRange(1024,65535)][int]$Port=3210,[switch]$Pause,[switch]$CheckOnly,[string]$LogPath)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
# Resolve the Windows PowerShell module even when launched from PowerShell 7.
Import-Module (Join-Path $PSHOME 'Modules/Microsoft.PowerShell.Utility/Microsoft.PowerShell.Utility.psd1')
if(!$LogPath){$LogPath=Join-Path $env:TEMP ('TouchDeck-setup-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-'+[guid]::NewGuid().ToString('N').Substring(0,8)+'.log')}
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if(!$CheckOnly -and !$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){
 try{
  Write-Host 'Setup will continue in an administrator window. Keep it open to see the result.'
  Write-Host "Setup log: $LogPath"
  $elevatedArgs='-NoProfile -ExecutionPolicy Bypass -File "'+$PSCommandPath+'" -LogPath "'+$LogPath+'"'
  if($PSBoundParameters.ContainsKey('Port')){$elevatedArgs+=' -Port '+$Port}
  if($Pause){$elevatedArgs+=' -Pause'}
  $p=Start-Process powershell.exe -Verb RunAs -ArgumentList $elevatedArgs -Wait -PassThru
  if($p.ExitCode -ne 0){
   Write-Host "Setup exited with code $($p.ExitCode). Details from the administrator window:" -ForegroundColor Yellow
   if(Test-Path -LiteralPath $LogPath){Get-Content -LiteralPath $LogPath -Tail 40}else{Write-Host 'No log was created. Administrator access may have been cancelled, or PowerShell could not launch.'}
  }
  exit $p.ExitCode
 }catch{Write-Host ('Could not start administrator setup: '+$_.Exception.Message) -ForegroundColor Red;exit 1}
}
$transcribing=$false
try{
 Start-Transcript -LiteralPath $LogPath -Force | Out-Null
 $transcribing=$true
 Write-Host "TouchDeck setup log: $LogPath"
 $source=Split-Path -Parent $PSScriptRoot
 foreach($required in @('server.mjs','config.mjs','bridge.ps1','protocol.mjs','input-pump.mjs','package.json','package-lock.json','settings.json','public/app.js','public/index.html','windows/Service.ps1')){
  if(!(Test-Path -LiteralPath (Join-Path $source $required) -PathType Leaf)){throw "Required file missing: $required. Extract the entire release ZIP before running Setup TouchDeck.cmd."}
 }
 $null=Get-Content -Raw -LiteralPath (Join-Path $source 'settings.json') | ConvertFrom-Json
 if($CheckOnly){Write-Host 'Preflight passed. No downloads, drivers, services, or firewall changes were made.';exit 0}
 if (![Environment]::Is64BitProcess -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Run setup in 64-bit PowerShell on x64 Windows 10/11.' }
 [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
 $source=Split-Path -Parent $PSScriptRoot
 $install=Join-Path $env:ProgramFiles 'TouchDeck'
 $data=Join-Path $env:ProgramData 'TouchDeck'
 $logs=Join-Path $data 'logs'
 $configPath=Join-Path $install 'service.json'
 $settingsPath=Join-Path $data 'settings.json'
 $legacyService=Get-Service -Name TouchFlight -ErrorAction SilentlyContinue
 $legacyInstall=Join-Path $env:ProgramFiles 'TouchFlight'
 $legacyWrapper=Join-Path $legacyInstall 'TouchFlightService.exe'
 $legacySettingsPath=Join-Path $env:ProgramData 'TouchFlight/settings.json'
 $legacyMetadata=Join-Path $legacyInstall 'service.json'
 if($legacyService){
  $legacyInfo=Get-CimInstance Win32_Service -Filter "Name='TouchFlight'"
  if(!$legacyInfo -or $legacyInfo.PathName.Trim('"') -ine $legacyWrapper -or !(Test-Path -LiteralPath $legacyWrapper)){throw 'The TouchFlight service does not match the known installation. Stop and remove it manually before retrying; no unrelated service will be changed.'}
  Write-Host 'Upgrading the existing TouchFlight installation. Settings and vJoy will be preserved.'
 }
 $settingsDefaults=@{port=3210;host='0.0.0.0';pairingCode='';vjoyDevice=1;vjoyDll='';previewOnly=$false;inputTimeoutMs=600;nativeWatchdogMs=750;maxPendingReports=64}
 $settings=[pscustomobject]$settingsDefaults.Clone()
 if(Test-Path -LiteralPath $settingsPath){$settings=Get-Content -Raw -LiteralPath $settingsPath | ConvertFrom-Json}
 elseif($legacyService -and (Test-Path -LiteralPath $legacySettingsPath)){$settings=Get-Content -Raw -LiteralPath $legacySettingsPath | ConvertFrom-Json}
 elseif($legacyService -and (Test-Path -LiteralPath $legacyMetadata)){
  $legacyConfig=Get-Content -Raw -LiteralPath $legacyMetadata | ConvertFrom-Json
  $settings.port=[int]$legacyConfig.port;$settings.vjoyDevice=[int]$legacyConfig.device;$settings.pairingCode=[string]$legacyConfig.pairCode
 }
 elseif($legacyService){throw 'Old service settings could not be found. Restore its settings.json or remove the old service manually before setup.'}
 elseif(Test-Path -LiteralPath (Join-Path $source 'settings.json')){$settings=Get-Content -Raw -LiteralPath (Join-Path $source 'settings.json') | ConvertFrom-Json}
 foreach($key in $settingsDefaults.Keys){if(!$settings.PSObject.Properties[$key]){$settings | Add-Member -NotePropertyName $key -NotePropertyValue $settingsDefaults[$key]}}
 if($settings -and !$PSBoundParameters.ContainsKey('Port')){$Port=[int]$settings.port}
 $oldConfig=$null
 if(Test-Path -LiteralPath $configPath){$oldConfig=Get-Content -Raw -LiteralPath $configPath | ConvertFrom-Json;if(!(Test-Path -LiteralPath $settingsPath) -and !$PSBoundParameters.ContainsKey('Port')){$Port=[int]$oldConfig.port}}
 if((Test-Path -LiteralPath $configPath) -or $legacyService -or (Get-Service TouchDeck -ErrorAction SilentlyContinue)){$oldConfig=[pscustomobject]@{port=$Port;device=$settings.vjoyDevice;pairCode=$settings.pairingCode}}
 $service=Get-Service -Name TouchDeck -ErrorAction SilentlyContinue
 if($service){Stop-Service TouchDeck; $service.WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))}
 if($legacyService){Stop-Service TouchFlight;$legacyService.WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))}
 # Do not terminate unrelated or manually launched processes occupying the port.
 if(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue){throw "Port $Port is already in use. Stop the manual TouchDeck window or choose another -Port, then rerun setup."}
 foreach($dir in @($install,$data,$logs,(Join-Path $data 'temp'))){New-Item -ItemType Directory -Path $dir -Force | Out-Null}
 # Service code and credentials are administrator-owned; only logs/temp are writable by LocalService.
 & icacls.exe $install /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)RX' | Out-Null
 if($LASTEXITCODE){throw 'Could not secure the install folder.'}
 & icacls.exe $data /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-19:(OI)(CI)RX' | Out-Null
 if($LASTEXITCODE){throw 'Could not secure the data folder.'}
 foreach($dir in @($logs,(Join-Path $data 'temp'))){& icacls.exe $dir /grant:r '*S-1-5-19:(OI)(CI)M' | Out-Null;if($LASTEXITCODE){throw 'Could not grant service log access.'}}
 $cache=Join-Path $data 'downloads';New-Item -ItemType Directory -Path $cache -Force | Out-Null
 function Download([string]$Uri,[string]$Destination){Write-Host "Downloading $Uri";Invoke-WebRequest -UseBasicParsing -Uri $Uri -OutFile $Destination}
 function VerifyHash([string]$Path,[string]$Expected){if((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Expected){throw "SHA-256 verification failed: $Path"}}
 function Get-VerifiedDownload([string]$Uri,[string]$Destination,[string]$Expected){
  if((Test-Path -LiteralPath $Destination -PathType Leaf) -and (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash -eq $Expected){Write-Host "Reusing verified download: $Destination";return}
  $partial=$Destination+'.partial'
  try{Download $Uri $partial;VerifyHash $partial $Expected;Move-Item -LiteralPath $partial -Destination $Destination -Force}
  finally{if(Test-Path -LiteralPath $partial){Remove-Item -LiteralPath $partial -Force}}
 }
 Write-Host 'Installing the private Node.js 22 runtime...'
 $sums=(Invoke-WebRequest -UseBasicParsing 'https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt').Content
 $match=[regex]::Match($sums,'(?m)^([a-f0-9]{64})\s+(node-v22\.[0-9]+\.[0-9]+-win-x64\.zip)\s*$')
 if(!$match.Success){throw 'Could not find the official Node.js x64 archive checksum.'}
 $archive=Join-Path $cache $match.Groups[2].Value
 Get-VerifiedDownload ('https://nodejs.org/dist/latest-v22.x/'+$match.Groups[2].Value) $archive $match.Groups[1].Value
 $runtime=Join-Path $install 'runtime';Expand-Archive -LiteralPath $archive -DestinationPath $runtime -Force
 $nodeHome=Join-Path $runtime ([IO.Path]::GetFileNameWithoutExtension($archive))
 $node=Join-Path $nodeHome 'node.exe'
 & $node --version;if($LASTEXITCODE){throw 'Node runtime validation failed.'}
 $app=Join-Path $install 'app';New-Item -ItemType Directory -Path $app -Force | Out-Null
 if([IO.Path]::GetFullPath($source) -ne [IO.Path]::GetFullPath($app)){
 foreach($name in @('server.mjs','config.mjs','protocol.mjs','input-pump.mjs','bridge.ps1','package.json','package-lock.json','settings.json','Start TouchDeck.cmd','TouchDeck Control Panel.cmd','Edit TouchDeck Settings.cmd')){Copy-Item -LiteralPath (Join-Path $source $name) -Destination $app -Force}
 Copy-Item -LiteralPath (Join-Path $source 'public') -Destination $app -Recurse -Force
 Copy-Item -LiteralPath $PSScriptRoot -Destination $app -Recurse -Force
 }
 $env:PATH=$nodeHome+';'+$env:PATH
 Push-Location $app
 try{& $node (Join-Path $nodeHome 'node_modules/npm/bin/npm-cli.js') ci --omit=dev --ignore-scripts --no-audit --no-fund;if($LASTEXITCODE){throw 'npm ci failed.'}}finally{Pop-Location}
 $validationPath=Join-Path $cache 'settings-validation.json'
 $settings | ConvertTo-Json | Set-Content -LiteralPath $validationPath -Encoding UTF8
 & $node (Join-Path $app 'config.mjs') --check-config $validationPath
 if($LASTEXITCODE){throw 'Invalid settings. Correct settings.json and rerun setup.'}
 Write-Host 'Installing the Windows service wrapper...'
 $wrapper=Join-Path $install 'TouchDeckService.exe'
 $wrapperDownload=Join-Path $cache 'WinSW-x64.exe'
 $wrapperHash='77bc980a0ad882ada588d7682ad4281fcdf4a540e6dd599e35d3a28d1f622448'
 if((Test-Path -LiteralPath $wrapper -PathType Leaf) -and (Get-FileHash -LiteralPath $wrapper -Algorithm SHA256).Hash -eq $wrapperHash){Write-Host 'Reusing the verified installed Windows service wrapper.'}
 else{
  Get-VerifiedDownload 'https://github.com/winsw/winsw/releases/download/v2.14.2/WinSW-x64.exe' $wrapperDownload $wrapperHash
  Copy-Item -LiteralPath $wrapperDownload -Destination $wrapper -Force
 }
 $dll=if($settings.vjoyDll){[string]$settings.vjoyDll}else{Join-Path $env:ProgramFiles 'vJoy/x64/vJoyInterface.dll'}
 if($settings.vjoyDll -and !(Test-Path -LiteralPath $dll)){throw 'Configured vjoyDll does not exist. Correct the path before setup.'}
 $freshDriver=!(Test-Path -LiteralPath $dll)
 if($freshDriver){
  Write-Host 'Installing the signed vJoy driver. Windows may request driver approval.'
  $installer=Join-Path $cache 'vJoySetup.exe'
  Download 'https://github.com/BrunnerInnovation/vJoy/releases/download/v2.2.2.0/vJoySetup_v2.2.2.0_Win10_Win11.exe' $installer
  if((Get-AuthenticodeSignature -LiteralPath $installer).Status -ne 'Valid'){throw 'vJoy installer signature is invalid; setup stopped.'}
  $p=Start-Process -FilePath $installer -ArgumentList '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /RESTARTEXITCODE=3010' -WindowStyle Hidden -Wait -PassThru
  if($p.ExitCode -eq 3010){Write-Warning 'vJoy requires a reboot. Reboot Windows and run setup again to finish.';exit 3010}
  if($p.ExitCode -ne 0){throw "vJoy installer failed (exit $($p.ExitCode))."}
 }
 if(!(Test-Path -LiteralPath $dll)){throw 'vJoy DLL not found after installation. Reboot and rerun setup.'}
 $env:PATH=(Split-Path -Parent $dll)+';'+$env:PATH
 Add-Type -TypeDefinition @"
using System.Runtime.InteropServices;
public class SetupVJoy {
 [DllImport("vJoyInterface.dll",CallingConvention=CallingConvention.Cdecl)] public static extern bool vJoyEnabled();
 [DllImport("vJoyInterface.dll",CallingConvention=CallingConvention.Cdecl)] public static extern bool isVJDExists(uint id);
 [DllImport("vJoyInterface.dll",CallingConvention=CallingConvention.Cdecl)] public static extern bool GetVJDAxisExist(uint id,uint axis);
 [DllImport("vJoyInterface.dll",CallingConvention=CallingConvention.Cdecl)] public static extern int GetVJDButtonNumber(uint id);
}
"@
 if(![SetupVJoy]::vJoyEnabled()){throw 'vJoy is installed but not enabled. Reboot, or enable it in Configure vJoy, then rerun setup.'}
 $device=0
 if($oldConfig){$device=[int]$oldConfig.device}
 elseif($freshDriver){$device=1}
 else{foreach($candidate in 1..16){if(![SetupVJoy]::isVJDExists($candidate)){$device=$candidate;break}}}
 if(!$device){throw 'All vJoy device slots are occupied. Free a device before running setup.'}
 $vconfig=Join-Path (Split-Path -Parent $dll) 'vJoyConfig.exe'
 if(!$oldConfig){
  if(!(Test-Path -LiteralPath $vconfig)){throw 'vJoyConfig.exe is missing. Install the vJoy configuration tools and rerun setup.'}
  $arguments=@([string]$device,'-a','x','y','z','rx','ry','rz','sl0','sl1','-b','128')
  if($freshDriver){$arguments+= '-f'}
  & $vconfig @arguments
  if($LASTEXITCODE){throw 'vJoy device configuration failed. Reboot and rerun setup.'}
  Start-Sleep -Seconds 2
 }
 if(![SetupVJoy]::isVJDExists($device) -or [SetupVJoy]::GetVJDButtonNumber($device) -lt 128){throw "Device $device is not ready with 128 buttons. Reboot and rerun setup."}
 foreach($axis in 48..55){if(![SetupVJoy]::GetVJDAxisExist($device,$axis)){throw "Device $device is missing an axis. Configure all eight axes, then rerun setup."}}
 $pairCode=if($oldConfig -and $oldConfig.pairCode){[string]$oldConfig.pairCode}elseif($settings -and $settings.pairingCode){[string]$settings.pairingCode}else{$bytes=New-Object byte[] 8;$rng=[Security.Cryptography.RandomNumberGenerator]::Create();$rng.GetBytes($bytes);$rng.Dispose();([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()}
 if(!$settings.pairingCode){$settings.pairingCode=$pairCode;if(Test-Path -LiteralPath $settingsPath){$settings | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8}}
 if($PSBoundParameters.ContainsKey('Port') -and (Test-Path -LiteralPath $settingsPath)){$settings.port=$Port;$settings | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8}
 if(!(Test-Path -LiteralPath $settingsPath)){
  $settings.port=$Port;$settings.vjoyDevice=$device;$settings.pairingCode=$pairCode;$settings.vjoyDll=$dll
  $settings | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding UTF8
 }
 & $node (Join-Path $app 'config.mjs') --check-config $settingsPath
 if($LASTEXITCODE){throw 'Invalid server settings. Correct settings.json and rerun setup.'}
 function EscapeXml([string]$Value){[Security.SecurityElement]::Escape($Value)}
 $settingsXml=EscapeXml $settingsPath; $nodeXml=EscapeXml $node;$appXml=EscapeXml $app;$logsXml=EscapeXml $logs;$dllXml=EscapeXml $dll;$tempXml=EscapeXml (Join-Path $data 'temp')
 $xml=@"
<service>
 <id>TouchDeck</id><name>TouchDeck Controller</name><description>Browser touch controls to a vJoy virtual joystick.</description>
 <executable>$nodeXml</executable><arguments>&quot;$appXml\server.mjs&quot;</arguments><workingdirectory>$appXml</workingdirectory>
 <startmode>Automatic</startmode><delayedAutoStart/>
 <serviceaccount><domain>NT AUTHORITY</domain><user>LocalService</user></serviceaccount>
 <env name="TOUCHDECK_CONFIG" value="$settingsXml"/>
 <env name="TEMP" value="$tempXml"/><env name="TMP" value="$tempXml"/>
 <logpath>$logsXml</logpath><log mode="roll-by-size"><sizeThreshold>1024</sizeThreshold><keepFiles>4</keepFiles></log>
 <stoptimeout>15sec</stoptimeout><onfailure action="restart" delay="10sec"/>
</service>
"@
 $xml | Set-Content -LiteralPath (Join-Path $install 'TouchDeckService.xml') -Encoding UTF8
 @{port=$Port;device=$device;pairCode=$pairCode;install=$install} | ConvertTo-Json | Set-Content -LiteralPath $configPath -Encoding UTF8
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Service.ps1') -Destination $install -Force
 if(!$service){& $wrapper install;if($LASTEXITCODE){throw 'Windows service registration failed.'}}
 else{Set-Service -Name TouchDeck -StartupType Automatic}
 $rule='TouchDeck-Private-LAN'
 Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue | Remove-NetFirewallRule
 New-NetFirewallRule -Name $rule -DisplayName 'TouchDeck (private local network)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port -Program $node -Profile Private -RemoteAddress LocalSubnet | Out-Null
 $menu=Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'TouchDeck';New-Item -ItemType Directory -Path $menu -Force | Out-Null
 $shell=New-Object -ComObject WScript.Shell
 foreach($action in @('Start','Stop','Restart','Status','Uninstall')){
  $link=$shell.CreateShortcut((Join-Path $menu ($action+' TouchDeck.lnk')))
  $link.TargetPath=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
  $link.Arguments='-NoProfile -ExecutionPolicy Bypass -File "'+(Join-Path $install 'Service.ps1')+'" -Action '+$action+' -Pause'
  $link.Save()
 }
 $panelLink=$shell.CreateShortcut((Join-Path $menu 'TouchDeck Control Panel.lnk'))
 $panelLink.TargetPath=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
 $panelLink.Arguments='-NoProfile -STA -ExecutionPolicy Bypass -File "'+(Join-Path $app 'windows/ControlPanel.ps1')+'"'
 $panelLink.Save()
 Start-Service TouchDeck
 (Get-Service TouchDeck).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))
 $probeHost=if($settings.host -eq '0.0.0.0'){'127.0.0.1'}elseif($settings.host -eq '::'){'[::1]'}elseif($settings.host.Contains(':')){'['+$settings.host+']'}else{$settings.host}
 $ready=$false
 foreach($attempt in 1..20){try{$r=Invoke-WebRequest -UseBasicParsing -Uri "http://${probeHost}:$Port/" -TimeoutSec 2;if($r.StatusCode -eq 200){$ready=$true;break}}catch{};Start-Sleep -Milliseconds 500}
 if(!$ready){throw "Service started but HTTP is not ready. Check $logs"}
 if($legacyService){
  & $legacyWrapper uninstall
  if($LASTEXITCODE){throw 'TouchDeck is running, but the old service registration could not be removed. It remains stopped. Remove the old TouchFlight service before restarting Windows.'}
  Get-NetFirewallRule -Name 'TouchFlight-Private-LAN' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  Write-Host 'Old service registration removed. Old files and all vJoy devices have been retained.'
 }
 Write-Host "Installed and running. Open http://localhost:$Port" -ForegroundColor Green
 Write-Host "Pairing code: $pairCode | vJoy device: $device"
 Write-Host 'Start/Stop/Restart/Status shortcuts are in Start > TouchDeck.'
 Write-Host 'Check Settings in the browser for Connected - vJoy. HTTP readiness alone does not verify game input.'
 Write-Host "Logs: $logs"
 exit 0
}catch{
 Write-Host ('SETUP FAILED: '+$_.Exception.Message) -ForegroundColor Red
 Write-Host $_.InvocationInfo.PositionMessage
 Write-Host "Full setup log: $LogPath"
 Write-Host 'If upgrading, the old service may be stopped; its files and driver are retained.'
 Write-Host 'No automatic reboot is performed. Fix the error above and rerun setup.'
 exit 1
}finally{
 if($transcribing){Stop-Transcript | Out-Null}
 if($Pause){Read-Host 'Press Enter to close this setup window' | Out-Null}
}
