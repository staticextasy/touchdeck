# Shared settings validation for the Windows control panel. No side effects on import.
function Get-TouchDeckDefaults {
 return [ordered]@{port=3210;host='0.0.0.0';pairingCode='';vjoyDevice=1;vjoyDll='';previewOnly=$false;inputTimeoutMs=600;nativeWatchdogMs=750;maxPendingReports=64}
}
function Confirm-TouchDeckSettings($Settings) {
 $defaults=Get-TouchDeckDefaults
 foreach($property in $Settings.PSObject.Properties){if(!$defaults.Contains($property.Name)){throw "Unknown setting: $($property.Name)"}}
 foreach($key in @($defaults.Keys)){if($Settings.PSObject.Properties[$key]){$defaults[$key]=$Settings.$key}}
 foreach($rule in @(@('port',1024,65535),@('vjoyDevice',1,16),@('inputTimeoutMs',400,5000),@('nativeWatchdogMs',500,10000),@('maxPendingReports',1,128))){
  $value=$defaults[$rule[0]]
  if(($value -isnot [int] -and $value -isnot [long]) -or $value -lt $rule[1] -or $value -gt $rule[2]){throw "$($rule[0]) must be an integer from $($rule[1]) to $($rule[2])."}
 }
 $address=$null
 if($defaults.host -isnot [string] -or ![Net.IPAddress]::TryParse($defaults.host,[ref]$address)){throw 'Host must be an IPv4 or IPv6 address.'}
 if($address.AddressFamily -eq [Net.Sockets.AddressFamily]::InterNetwork -and $address.ToString() -ne $defaults.host){throw 'Use a full IPv4 address such as 0.0.0.0 or 127.0.0.1.'}
 if($defaults.pairingCode -isnot [string] -or ($defaults.pairingCode -ne '' -and $defaults.pairingCode -notmatch '^[A-Za-z0-9_-]{8,128}$')){throw 'Pairing code must be empty or 8-128 letters, digits, underscores or hyphens.'}
 if($defaults.vjoyDll -isnot [string] -or $defaults.vjoyDll -match "[`r`n`0]"){throw 'vjoyDll must be a path without line breaks.'}
 if($defaults.previewOnly -isnot [bool]){throw 'previewOnly must be true or false.'}
 if($defaults.nativeWatchdogMs -lt $defaults.inputTimeoutMs+100){throw 'Native watchdog must be at least 100 ms above the input timeout.'}
 return [pscustomobject]$defaults
}
function Read-TouchDeckSettings([string]$Path) {
 if(!(Test-Path -LiteralPath $Path)){return [pscustomobject](Get-TouchDeckDefaults)}
 $parsed=Get-Content -Raw -LiteralPath $Path | ConvertFrom-Json
 if($null -eq $parsed -or $parsed -is [array] -or $parsed -isnot [pscustomobject]){throw 'Settings must be a JSON object.'}
 return Confirm-TouchDeckSettings $parsed
}
function Save-TouchDeckSettings([string]$Path,$Settings) {
 $validated=Confirm-TouchDeckSettings $Settings
 $parent=Split-Path -Parent $Path
 New-Item -ItemType Directory -Path $parent -Force | Out-Null
 $temporary=$Path+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
 try{
  $validated | ConvertTo-Json | Set-Content -LiteralPath $temporary -Encoding UTF8
  if(Test-Path -LiteralPath $Path){Copy-Item -LiteralPath $Path -Destination ($Path+'.bak') -Force}
  Move-Item -LiteralPath $temporary -Destination $Path -Force
 }finally{if(Test-Path -LiteralPath $temporary){Remove-Item -LiteralPath $temporary}}
}
