#Requires -Version 5.1
[CmdletBinding()]
param([switch]$SmokeTest,[string]$PreviewImage,[string]$LogPath)
$ErrorActionPreference='Stop'
if(!$LogPath){$LogPath=Join-Path $env:TEMP ('TouchDeck-panel-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'.log')}
$panelTranscript=$false
try{
if(!$SmokeTest){
 $principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
 if(!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){
  Write-Host 'Approve the administrator prompt to open the TouchDeck Control Panel.'
  Write-Host "Startup log: $LogPath"
  $panelProcess=Start-Process powershell.exe -Verb RunAs -WindowStyle Normal -ArgumentList ('-NoProfile -STA -ExecutionPolicy Bypass -File "'+$PSCommandPath+'" -LogPath "'+$LogPath+'"') -PassThru -ErrorAction Stop
  exit 0
 }
}
if(!$SmokeTest){Start-Transcript -LiteralPath $LogPath -Force | Out-Null;$panelTranscript=$true;Write-Host "TouchDeck Control Panel startup log: $LogPath"}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
. (Join-Path $PSScriptRoot 'Settings.ps1')
[Windows.Forms.Application]::EnableVisualStyles()
$sourceRoot=Split-Path -Parent $PSScriptRoot
$serviceSettings=Join-Path $env:ProgramData 'TouchDeck/settings.json'
$manualSettings=Join-Path $sourceRoot 'settings.json'
$installRoot=Join-Path $env:ProgramFiles 'TouchDeck'
$script:operation=$null
$script:operationKind=''
$script:dirty=$false
$script:loading=$false
$script:settingsPath=$manualSettings
$script:activeUrl=''
$form=New-Object Windows.Forms.Form
$form.Text='TouchDeck Control Panel'
$form.Size=New-Object Drawing.Size(900,800)
$form.MinimumSize=New-Object Drawing.Size(760,680)
$form.StartPosition='CenterScreen'
$form.Font=New-Object Drawing.Font('Segoe UI',10)
$root=New-Object Windows.Forms.TableLayoutPanel
$root.Dock='Fill';$root.Padding=New-Object Windows.Forms.Padding(16);$root.ColumnCount=1;$root.RowCount=6
foreach($height in @(90,90,42,38)){[void]$root.RowStyles.Add((New-Object Windows.Forms.RowStyle('Absolute',$height)))}
[void]$root.RowStyles.Add((New-Object Windows.Forms.RowStyle('Percent',100)))
[void]$root.RowStyles.Add((New-Object Windows.Forms.RowStyle('Absolute',95)))
$form.Controls.Add($root)
$status=New-Object Windows.Forms.Label;$status.Dock='Fill';$status.Text='Checking TouchDeck...';$root.Controls.Add($status,0,0)
$actions=New-Object Windows.Forms.FlowLayoutPanel;$actions.Dock='Fill';$actions.WrapContents=$true;$root.Controls.Add($actions,0,1)
function Add-Button($Panel,[string]$Text,[scriptblock]$Handler){$button=New-Object Windows.Forms.Button;$button.Text=$Text;$button.AutoSize=$true;$button.Height=34;$button.Padding=New-Object Windows.Forms.Padding(6);$button.Add_Click($Handler);[void]$Panel.Controls.Add($button);return $button}
function Show-Error($Problem){[void][Windows.Forms.MessageBox]::Show($form,[string]$Problem,'TouchDeck','OK','Error')}
$progress=New-Object Windows.Forms.Form
$progress.Text='TouchDeck activity';$progress.Size=New-Object Drawing.Size(780,480);$progress.StartPosition='CenterParent'
$activity=New-Object Windows.Forms.TextBox;$activity.Multiline=$true;$activity.ReadOnly=$true;$activity.ScrollBars='Both';$activity.WordWrap=$false;$activity.Dock='Fill';$activity.Font=New-Object Drawing.Font('Consolas',10);$progress.Controls.Add($activity)
$progress.Add_FormClosing({param($sender,$eventArgs) if($eventArgs.CloseReason -eq 'UserClosing'){$eventArgs.Cancel=$true;$progress.Hide()}})
function Start-Operation([string]$Script,[string]$Arguments,[string]$Kind='service'){
 if($script:operation -and !$script:operation.HasExited){throw 'An operation is already running. Stop the manual server or wait for it to finish.'}
 if(!(Test-Path -LiteralPath $Script)){throw "Missing script: $Script. Extract the full release ZIP."}
 $prefix=Join-Path $env:TEMP ('TouchDeck-action-'+[guid]::NewGuid().ToString('N'))
 $script:outputLog=$prefix+'.out.log';$script:errorLog=$prefix+'.err.log'
 $script:operation=Start-Process powershell.exe -WindowStyle Hidden -ArgumentList ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "'+$Script+'" '+$Arguments) -RedirectStandardOutput $script:outputLog -RedirectStandardError $script:errorLog -PassThru
 $null=$script:operation.Handle # Retain the process handle so ExitCode remains available after exit.
 $script:operationKind=$Kind
 $activity.Text='Starting...';if(!$progress.Visible){$progress.Show($form)};$progress.Activate()
 $message.Text='Running in the background. Progress and errors appear in TouchDeck activity.'
}
function Update-Operation {
 if(!$script:operation){return}
 try{
  $output=if(Test-Path -LiteralPath $script:outputLog){(Get-Content -LiteralPath $script:outputLog -Tail 180 -ErrorAction Stop) -join [Environment]::NewLine}else{''}
  $errors=if(Test-Path -LiteralPath $script:errorLog){(Get-Content -LiteralPath $script:errorLog -Tail 60 -ErrorAction Stop) -join [Environment]::NewLine}else{''}
  $text=$output+[Environment]::NewLine+$errors
  if($activity.Text -ne $text){$activity.Text=$text;$activity.SelectionStart=$activity.TextLength;$activity.ScrollToCaret()}
  if($script:operation.HasExited){
   $exitCode=$script:operation.ExitCode
   $message.Text="Finished (exit $exitCode). Logs: $script:outputLog"
   $activity.AppendText([Environment]::NewLine+"Finished (exit $exitCode).")
   $script:operation.Dispose();$script:operation=$null;$script:operationKind=''
   $manualButton.Text='Start without service'
   if($exitCode -ne 0){if(!$progress.Visible){$progress.Show($form)};Show-Error "The operation failed (exit $exitCode). See TouchDeck activity for details. Logs: $script:outputLog and $script:errorLog"}
  }
 }catch{$message.Text='Could not read operation output: '+$_.Exception.Message}
}
function Stop-Manual {
 if($script:operation -and !$script:operation.HasExited -and $script:operationKind -eq 'manual'){
  # Only stop the process tree launched and tracked by this panel.
  $stop=Start-Process taskkill.exe -WindowStyle Hidden -ArgumentList ('/PID '+$script:operation.Id+' /T /F') -Wait -PassThru
  if($stop.ExitCode -ne 0 -and !$script:operation.HasExited){throw 'Could not stop the manual server.'}
  $script:operation.WaitForExit();$script:operation.Dispose();$script:operation=$null;$script:operationKind=''
  $manualButton.Text='Start without service';$message.Text='Manual server stopped.';$activity.AppendText([Environment]::NewLine+'Manual server stopped.')
 }
}
$installButton=Add-Button $actions 'Install / update service' {try{if($script:dirty){throw 'Save or reload your settings before installing.'};Start-Operation (Join-Path $PSScriptRoot 'Setup.ps1') ''}catch{Show-Error $_.Exception.Message}}
$startButton=Add-Button $actions 'Start service' {try{Start-Operation (Join-Path $PSScriptRoot 'Service.ps1') '-Action Start'}catch{Show-Error $_.Exception.Message}}
$stopButton=Add-Button $actions 'Stop service' {try{Start-Operation (Join-Path $PSScriptRoot 'Service.ps1') '-Action Stop'}catch{Show-Error $_.Exception.Message}}
$restartButton=Add-Button $actions 'Restart service' {try{if($script:dirty){throw 'Save the settings first.'};Start-Operation (Join-Path $PSScriptRoot 'Service.ps1') '-Action Restart'}catch{Show-Error $_.Exception.Message}}
$uninstallButton=Add-Button $actions 'Uninstall service' {try{if([Windows.Forms.MessageBox]::Show($form,'Remove the TouchDeck service and firewall rule? vJoy, other software, layouts and files will remain.','Uninstall TouchDeck','YesNo','Warning') -eq 'Yes'){Start-Operation (Join-Path $PSScriptRoot 'Service.ps1') '-Action Uninstall'}}catch{Show-Error $_.Exception.Message}}
$manualButton=Add-Button $actions 'Start without service' {
 try{
  if($script:operationKind -eq 'manual' -and $script:operation -and !$script:operation.HasExited){Stop-Manual;return}
  if($script:operation -and !$script:operation.HasExited){throw 'Wait for the current operation to finish.'}
  if($script:dirty){throw 'Save your settings first.'}
  $running=Get-Service TouchDeck -ErrorAction SilentlyContinue
  if($running -and $running.Status -eq 'Running'){throw 'Stop the service first to avoid competing controller inputs.'}
  $manual=Read-TouchDeckSettings $manualSettings
  if(Get-NetTCPConnection -State Listen -LocalPort $manual.port -ErrorAction SilentlyContinue){throw 'The manual port is already occupied. Stop the other server first.'}
  $node=Get-Command node.exe -ErrorAction SilentlyContinue
  $nodeFolder=if($node){Split-Path -Parent $node.Source}else{$null}
  if(!$nodeFolder -and (Test-Path -LiteralPath (Join-Path $installRoot 'TouchDeckService.xml'))){[xml]$wrapperXml=Get-Content -Raw -LiteralPath (Join-Path $installRoot 'TouchDeckService.xml');$nodeFolder=Split-Path -Parent ([string]$wrapperXml.service.executable)}
  if(!$nodeFolder -or !(Test-Path -LiteralPath (Join-Path $nodeFolder 'node.exe'))){throw 'Manual mode needs Node.js 22 or newer. Install Node.js, or use Install / update service.'}
  Get-NetFirewallRule -Name 'TouchDeck-Private-LAN' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  New-NetFirewallRule -Name 'TouchDeck-Private-LAN' -DisplayName 'TouchDeck (private local network)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $manual.port -Program (Join-Path $nodeFolder 'node.exe') -Profile Private -RemoteAddress LocalSubnet | Out-Null
  Start-Operation (Join-Path $PSScriptRoot 'Manual.ps1') ('-NodePath "'+(Join-Path $nodeFolder 'node.exe')+'" -ConfigPath "'+$manualSettings+'"') 'manual'
  $manualButton.Text='Stop manual server'
  $message.Text='Manual server is running in the background. Pairing details appear in TouchDeck activity.'
 }catch{Show-Error $_.Exception.Message}
}
$openButton=Add-Button $actions 'Open controller' {try{if(!$script:activeUrl){throw 'No listening TouchDeck server was found.'};Start-Process $script:activeUrl}catch{Show-Error $_.Exception.Message}}
$selectorRow=New-Object Windows.Forms.FlowLayoutPanel;$selectorRow.Dock='Fill';$root.Controls.Add($selectorRow,0,2)
$selectorLabel=New-Object Windows.Forms.Label;$selectorLabel.Text='Edit settings for:';$selectorLabel.AutoSize=$true;$selectorLabel.Padding=New-Object Windows.Forms.Padding(0,6,8,0);$selectorRow.Controls.Add($selectorLabel)
$target=New-Object Windows.Forms.ComboBox;$target.DropDownStyle='DropDownList';$target.Width=270
[void]$target.Items.Add('Windows service (ProgramData)');[void]$target.Items.Add('Manual server (this folder)');$selectorRow.Controls.Add($target)
$pathLabel=New-Object Windows.Forms.TextBox;$pathLabel.ReadOnly=$true;$pathLabel.Dock='Fill';$root.Controls.Add($pathLabel,0,3)
$scroll=New-Object Windows.Forms.Panel;$scroll.Dock='Fill';$scroll.AutoScroll=$true;$root.Controls.Add($scroll,0,4)
$fields=New-Object Windows.Forms.TableLayoutPanel;$fields.Dock='Top';$fields.AutoSize=$true;$fields.ColumnCount=2
[void]$fields.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle('Absolute',230)))
[void]$fields.ColumnStyles.Add((New-Object Windows.Forms.ColumnStyle('Percent',100)))
$scroll.Controls.Add($fields)
$inputs=@{}
$definitions=@(@('port','Port',1024,65535),@('host','Listen address'),@('pairingCode','Pairing code (8+ characters)'),@('vjoyDevice','vJoy device',1,16),@('vjoyDll','vJoy DLL path (optional)'),@('previewOnly','Preview only - no game input'),@('inputTimeoutMs','Input timeout (ms)',400,5000),@('nativeWatchdogMs','Native watchdog (ms)',500,10000),@('maxPendingReports','Maximum queued reports',1,128))
foreach($definition in $definitions){
 $key=$definition[0];$label=New-Object Windows.Forms.Label;$label.Text=$definition[1];$label.AutoSize=$true;$label.Padding=New-Object Windows.Forms.Padding(0,8,0,0)
 if($definition.Length -eq 4){$control=New-Object Windows.Forms.NumericUpDown;$control.Minimum=$definition[2];$control.Maximum=$definition[3]}
 elseif($key -eq 'previewOnly'){$control=New-Object Windows.Forms.CheckBox}
 else{$control=New-Object Windows.Forms.TextBox;if($key -eq 'pairingCode'){$control.UseSystemPasswordChar=$true}}
 $control.Dock='Top';$control.Margin=New-Object Windows.Forms.Padding(4,5,4,5);$inputs[$key]=$control
 $row=$fields.RowCount;$fields.RowCount++;$fields.Controls.Add($label,0,$row);$fields.Controls.Add($control,1,$row)
 if($control -is [Windows.Forms.NumericUpDown]){$control.Add_ValueChanged({if(!$script:loading){$script:dirty=$true}})}elseif($control -is [Windows.Forms.CheckBox]){$control.Add_CheckedChanged({if(!$script:loading){$script:dirty=$true}})}else{$control.Add_TextChanged({if(!$script:loading){$script:dirty=$true}})}
}
$showCode=New-Object Windows.Forms.CheckBox;$showCode.Text='Show pairing code';$showCode.AutoSize=$true;$showCode.Add_CheckedChanged({$inputs.pairingCode.UseSystemPasswordChar=!$showCode.Checked});$row=$fields.RowCount;$fields.RowCount++;$fields.Controls.Add($showCode,1,$row)
$bottom=New-Object Windows.Forms.FlowLayoutPanel;$bottom.Dock='Fill';$root.Controls.Add($bottom,0,5)
function Load-Settings {
 $script:settingsPath=if($target.SelectedIndex -eq 0){$serviceSettings}else{$manualSettings};$pathLabel.Text=$script:settingsPath
 $loaded=Read-TouchDeckSettings $script:settingsPath
 $script:loading=$true
 try{foreach($key in $inputs.Keys){$control=$inputs[$key];if($control -is [Windows.Forms.NumericUpDown]){$control.Value=$loaded.$key}elseif($control -is [Windows.Forms.CheckBox]){$control.Checked=$loaded.$key}else{$control.Text=[string]$loaded.$key}}}finally{$script:loading=$false}
 $script:dirty=$false
}
$save=Add-Button $bottom 'Save settings' {try{
 $values=[ordered]@{};foreach($key in $inputs.Keys){$control=$inputs[$key];$values[$key]=if($control -is [Windows.Forms.NumericUpDown]){[int]$control.Value}elseif($control -is [Windows.Forms.CheckBox]){$control.Checked}else{$control.Text.Trim()}}
 Save-TouchDeckSettings $script:settingsPath ([pscustomobject]$values);$script:dirty=$false;$message.Text='Settings saved. Restart the service or manual server to apply. A .bak copy preserves the previous settings.'
}catch{Show-Error $_.Exception.Message}}
$reload=Add-Button $bottom 'Reload settings' {try{if(!$script:dirty -or [Windows.Forms.MessageBox]::Show($form,'Discard unsaved settings?','Reload','YesNo') -eq 'Yes'){Load-Settings}}catch{Show-Error $_.Exception.Message}}
$viewActivity=Add-Button $bottom 'View activity' {if(!$progress.Visible){$progress.Show($form)};$progress.Activate()}
$message=New-Object Windows.Forms.Label;$message.AutoSize=$true;$message.MaximumSize=New-Object Drawing.Size(700,0);$message.Text='Service settings and manual settings are separate. Restart after saving.';$bottom.Controls.Add($message)
$script:previousTarget=0
$target.Add_SelectedIndexChanged({
 if($script:loading){return}
 if($script:dirty -and [Windows.Forms.MessageBox]::Show($form,'Discard unsaved settings and change file?','Settings','YesNo') -ne 'Yes'){$script:loading=$true;$target.SelectedIndex=$script:previousTarget;$script:loading=$false;return}
 $script:previousTarget=$target.SelectedIndex
 try{Load-Settings}catch{Show-Error $_.Exception.Message}
})
function Refresh-Status {
 try{
  $service=Get-Service TouchDeck -ErrorAction SilentlyContinue
  $state=if($service){[string]$service.Status}else{'Not installed'}
  $activePath=if($service -and $service.Status -eq 'Running'){$serviceSettings}else{$manualSettings}
  $configured=Read-TouchDeckSettings $activePath
  $port=$configured.port
  # Read actual listening ports for the service process tree, even before a saved port change is restarted.
  $serviceInfo=Get-CimInstance Win32_Service -Filter "Name='TouchDeck'" -ErrorAction SilentlyContinue
  $ids=@();if($serviceInfo -and $serviceInfo.ProcessId){$ids+=([int]$serviceInfo.ProcessId);$ids+=@(Get-CimInstance Win32_Process -Filter "ParentProcessId=$($serviceInfo.ProcessId)" -ErrorAction SilentlyContinue | ForEach-Object {[int]$_.ProcessId})}
  $listeners=@(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object {($_.OwningProcess -in $ids) -or (!$service -and $_.LocalPort -eq $port) -or ($state -ne 'Running' -and $_.LocalPort -eq $port)})
  if($listeners.Count){$port=$listeners[0].LocalPort}
  $profiles=@(Get-NetConnectionProfile -ErrorAction SilentlyContinue)
  $addresses=@(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {$_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notlike 'vEthernet*'} | ForEach-Object {"$($_.InterfaceAlias): http://$($_.IPAddress):$port"})
  $listen=if($listeners.Count){"Listening on port $port"}else{"Not listening (configured port $port)"}
  $script:activeUrl=if($listeners.Count){"http://localhost:$port"}else{''}
  $networkWarning=if($profiles | Where-Object {$_.NetworkCategory -eq 'Public'}){' | Public network detected: private-only firewall rule may not apply.'}else{''}
  $status.Text="Service: $state | $listen$networkWarning"+"`r`n"+($addresses -join "`r`n")
  $busy=$script:operation -and !$script:operation.HasExited
  $installButton.Enabled=!$busy;$manualButton.Enabled=!$busy -or $script:operationKind -eq 'manual'
  $startButton.Enabled=!!$service -and $state -ne 'Running' -and !$busy
  $stopButton.Enabled=!!$service -and $state -eq 'Running' -and !$busy
  $restartButton.Enabled=!!$service -and !$busy;$uninstallButton.Enabled=!!$service -and !$busy
 }catch{$status.Text='Status unavailable: '+$_.Exception.Message}
}
$target.SelectedIndex=if(!$SmokeTest -and (Test-Path -LiteralPath $serviceSettings)){0}else{1}
$activityTimer=New-Object Windows.Forms.Timer;$activityTimer.Interval=500;$activityTimer.Add_Tick({Update-Operation})
$timer=New-Object Windows.Forms.Timer;$timer.Interval=3000;$timer.Add_Tick({Refresh-Status})
$form.Add_FormClosing({param($sender,$eventArgs)
 if($script:operation -and !$script:operation.HasExited){
  if($script:operationKind -ne 'manual'){Show-Error 'Wait for the current operation to finish before closing.';$eventArgs.Cancel=$true;return}
  if([Windows.Forms.MessageBox]::Show($form,'Stop the manual server and close TouchDeck?','TouchDeck','YesNo') -ne 'Yes'){$eventArgs.Cancel=$true;return}
  try{Stop-Manual}catch{Show-Error $_.Exception.Message;$eventArgs.Cancel=$true;return}
 }
 if($script:dirty -and [Windows.Forms.MessageBox]::Show($form,'Close without saving settings?','TouchDeck','YesNo') -ne 'Yes'){$eventArgs.Cancel=$true}})
if($SmokeTest){
 if($inputs.Count -ne 9 -or $actions.Controls.Count -ne 7){throw 'Control panel construction failed.'}
 $form.CreateControl();$form.PerformLayout();if($PreviewImage){function Initialize-Handles($control){$null=$control.Handle;foreach($child in $control.Controls){Initialize-Handles $child};$control.PerformLayout()};Initialize-Handles $form;$bitmap=New-Object Drawing.Bitmap($form.Width,$form.Height);try{$form.DrawToBitmap($bitmap,(New-Object Drawing.Rectangle(0,0,$form.Width,$form.Height)));$bitmap.Save($PreviewImage,[Drawing.Imaging.ImageFormat]::Png)}finally{$bitmap.Dispose()}}; $script:smokeShown=$false
 $smokeTimer=New-Object Windows.Forms.Timer;$smokeTimer.Interval=150
 $smokeTimer.Add_Tick({$smokeTimer.Stop();$form.Close()})
 $form.Add_Shown({$script:smokeShown=$form.Visible;$smokeTimer.Start()})
 try{[void]$form.ShowDialog();if(!$script:smokeShown){throw 'Control panel did not become visible.'};Write-Output 'Control panel displayed: 9 settings fields and 7 actions. No system changes.'}finally{$smokeTimer.Dispose();$activityTimer.Dispose();$progress.Dispose();$timer.Dispose();$form.Dispose()}
 exit 0
}
# Hide only our console after the GUI is visible, never the GUI process itself.
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class TouchDeckConsole {
 [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
}
'@
$form.Add_Shown({
 $console=[TouchDeckConsole]::GetConsoleWindow()
 if($console -ne [IntPtr]::Zero){[void][TouchDeckConsole]::ShowWindow($console,0)}
 $form.Activate();$timer.Start();$activityTimer.Start()
})
try{[void]$form.ShowDialog()}finally{$activityTimer.Stop();$activityTimer.Dispose();$progress.Dispose();$timer.Stop();$timer.Dispose();$form.Dispose()}

}catch{
 $failure='TouchDeck Control Panel could not open: '+$_.Exception.Message
 Write-Host $failure -ForegroundColor Red
 Write-Host $_.InvocationInfo.PositionMessage
 Write-Host "Startup log: $LogPath"
 if(!$SmokeTest){try{Add-Type -AssemblyName System.Windows.Forms;[void][Windows.Forms.MessageBox]::Show(($failure+"

Startup log: "+$LogPath),'TouchDeck startup error','OK','Error')}catch{}}
 exit 1
}finally{if($panelTranscript){Stop-Transcript | Out-Null}}
