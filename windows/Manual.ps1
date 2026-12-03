#Requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$NodePath,[Parameter(Mandatory=$true)][string]$ConfigPath)
$ErrorActionPreference='Stop'
try{
 $source=Split-Path -Parent $PSScriptRoot
 Set-Location -LiteralPath $source
 $nodeHome=Split-Path -Parent $NodePath
 $env:PATH=$nodeHome+';'+$env:PATH
 $env:TOUCHDECK_CONFIG=$ConfigPath
 $version=& $NodePath --version
 if($LASTEXITCODE -ne 0 -or $version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22){throw 'Node.js 22 or newer is required.'}
 if(!(Test-Path -LiteralPath (Join-Path $source 'node_modules/ws'))){
  & $NodePath (Join-Path $nodeHome 'node_modules/npm/bin/npm-cli.js') ci --omit=dev --ignore-scripts --no-audit --no-fund
  if($LASTEXITCODE){throw 'npm ci failed.'}
 }
 & $NodePath (Join-Path $source 'server.mjs')
 exit $LASTEXITCODE
}catch{Write-Error $_;exit 1}
