#Requires -Version 5.1
[CmdletBinding()]
param([ValidateSet('Start','Stop','Restart','Status','Uninstall')][string]$Action='Status',[switch]$Pause)
$ErrorActionPreference='Stop'
$install=Join-Path $env:ProgramFiles 'TouchDeck'
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if(!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){
 $argsText='-NoProfile -ExecutionPolicy Bypass -File "'+$PSCommandPath+'" -Action '+$Action
 if($Pause){$argsText+=' -Pause'}
 $p=Start-Process powershell.exe -Verb RunAs -ArgumentList $argsText -Wait -PassThru
 exit $p.ExitCode
}
$result=0
try{
 $service=Get-Service TouchDeck -ErrorAction Stop
 $settingsPath=Join-Path $env:ProgramData 'TouchDeck/settings.json'
 [xml]$serviceXml=Get-Content -Raw -LiteralPath (Join-Path $install 'TouchDeckService.xml')
 $node=[string]$serviceXml.service.executable
 if($Action -ne 'Stop' -and $Action -ne 'Uninstall'){
  $resolved=& $node (Join-Path $install 'app/config.mjs') --print-config $settingsPath
  if($LASTEXITCODE){throw 'Settings are invalid. Fix settings.json before starting the service.'}
  $config=$resolved | ConvertFrom-Json
 }
 if($Action -in @('Start','Restart')){
  # Changing the port must also update the app-specific private LAN firewall rule.
  Get-NetFirewallRule -Name 'TouchDeck-Private-LAN' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -Name 'TouchDeck-Private-LAN' -DisplayName 'TouchDeck (private local network)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $config.port -Program $node -Profile Private -RemoteAddress LocalSubnet | Out-Null
 }
 switch($Action){
  'Start' {Start-Service TouchDeck;(Get-Service TouchDeck).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))}
  'Stop' {Stop-Service TouchDeck;(Get-Service TouchDeck).WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))}
  'Restart' {Restart-Service TouchDeck;(Get-Service TouchDeck).WaitForStatus('Running',[TimeSpan]::FromSeconds(30))}
  'Uninstall' {
   Stop-Service TouchDeck
   (Get-Service TouchDeck).WaitForStatus('Stopped',[TimeSpan]::FromSeconds(30))
   & (Join-Path $install 'TouchDeckService.exe') uninstall
   if($LASTEXITCODE){throw 'Service removal failed.'}
   Get-NetFirewallRule -Name 'TouchDeck-Private-LAN' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
   Write-Host 'Service and firewall rule removed. App files, saved browser layouts, logs, and vJoy are retained.'
  }
 }
 if($Action -ne 'Uninstall'){
  Get-Service TouchDeck | Format-Table Name,Status,StartType
  if($Action -eq 'Stop'){Write-Host 'Service stopped.';if($Pause){Read-Host 'Press Enter to close' | Out-Null};exit 0}
  Write-Host "Browser: http://localhost:$($config.port) | Pairing code: $($config.pairingCode) | vJoy device: $($config.vjoyDevice)"
  Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*'} | ForEach-Object {Write-Host "Phone/tablet: http://$($_.IPAddress):$($config.port)"}
  Write-Host "Settings: $settingsPath (restart to apply changes)"
  Write-Host "Logs: $env:ProgramData\TouchDeck\logs"
 }
}catch{Write-Error $_ -ErrorAction Continue;$result=1}
if($Pause){Read-Host 'Press Enter to close' | Out-Null}
exit $result
