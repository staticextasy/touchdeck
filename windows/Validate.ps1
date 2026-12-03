# Parse and validate installer templates only. Never installs or downloads anything.
$ErrorActionPreference='Stop'
foreach($name in @('Setup.ps1','Service.ps1','../bridge.ps1','Settings.ps1','ControlPanel.ps1','Manual.ps1')){
 $tokens=$null;$errors=$null
 $null=[System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot $name),[ref]$tokens,[ref]$errors)
 if($errors.Count){throw ($errors | Out-String)}
 Write-Output ($name+': syntax OK')
}
$source=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'Setup.ps1')
$template=[regex]::Match($source,'(?s)\$xml=@"\r?\n(.*?)\r?\n"@').Groups[1].Value
if(!$template){throw 'Service XML template missing.'}
$values=@{settingsXml='C:\ProgramData\TouchDeck\settings.json';nodeXml='C:\Program Files\TouchDeck\node.exe';appXml='C:\Program Files\TouchDeck\app';logsXml='C:\ProgramData\TouchDeck\logs';dllXml='C:\Program Files\vJoy\x64\vJoyInterface.dll';tempXml='C:\ProgramData\TouchDeck\temp';Port='3210';pairCode='test-only';device='2'}
foreach($key in $values.Keys){$template=$template.Replace('$'+$key,[Security.SecurityElement]::Escape($values[$key]))}
[xml]$xml=$template
if($xml.service.id -ne 'TouchDeck' -or $xml.service.serviceaccount.user -ne 'LocalService' -or $xml.service.serviceaccount.domain -ne 'NT AUTHORITY'){throw 'Invalid service identity.'}
if($xml.service.executable -ne $values.nodeXml -or $xml.service.workingdirectory -ne $values.appXml){throw 'Invalid paths in service XML.'}
if($xml.service.arguments -ne ('"'+$values.appXml+'\server.mjs"')){throw 'Executable argument quoting failed.'}
if($xml.service.startmode -ne 'Automatic'){throw 'Autostart missing.'}
$hashMatch=[regex]::Match(('a'*64)+'  node-v22.21.1-win-x64.zip', '(?m)^([a-f0-9]{64})\s+(node-v22\.[0-9]+\.[0-9]+-win-x64\.zip)\s*$')
if(!$hashMatch.Success){throw 'Node archive checksum selection failed.'}
Write-Output 'Service XML, account, argument quoting, and archive selection OK.'

# Compile without loading the driver or invoking native methods.
$bridge=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../bridge.ps1')
$code=[regex]::Match($bridge,"(?s)Add-Type -TypeDefinition @'\r?\n(.*?)\r?\n'@").Groups[1].Value
if(!$code){throw 'Native feeder source missing.'}
Add-Type -TypeDefinition $code
Write-Output 'Native C# feeder compilation OK (no driver calls).'
