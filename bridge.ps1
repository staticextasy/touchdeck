param([int]$Device = 1, [ValidateRange(500,10000)][int]$WatchdogMs = 750)
$ErrorActionPreference = 'Stop'
$dll = $env:VJOY_DLL
if (!$dll) {
  $dll = @("$env:ProgramFiles\vJoy\x64\vJoyInterface.dll", "$env:ProgramFiles\vJoy\vJoyInterface.dll") | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}
if (!$dll -or !(Test-Path -LiteralPath $dll)) { Write-Output '{"ready":false,"message":"Preview only: install vJoy, then restart TouchDeck."}'; exit 0 }
$env:PATH = (Split-Path -Parent $dll) + ';' + $env:PATH
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Threading;
public class Feeder {
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool vJoyEnabled();
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool AcquireVJD(uint id);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern void RelinquishVJD(uint id);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool SetAxis(int value,uint id,uint axis);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool SetBtn(bool value,uint id,byte button);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool GetVJDAxisExist(uint id,uint axis);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool GetVJDAxisMin(uint id,uint axis,ref int value);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern bool GetVJDAxisMax(uint id,uint axis,ref int value);
 [DllImport("vJoyInterface.dll", CallingConvention=CallingConvention.Cdecl)] public static extern int GetVJDButtonNumber(uint id);
 static object gate=new object(); static DateTime last=DateTime.UtcNow; static bool active=false;
 static int[] previous=new int[8]; static bool[] previousButtons=new bool[128]; static bool initialized=false;
 static int[] min=new int[8],max=new int[8]; static bool[] axes=new bool[8]; static int buttons;
 static void Neutral(uint id) { for(int i=0;i<8;i++) if(axes[i]) SetAxis((min[i]+max[i])/2,id,(uint)(48+i)); for(int i=1;i<=buttons;i++) SetBtn(false,id,(byte)i); active=false; initialized=false; }
 public static void Run(uint id, int watchdogMs) {
  if(!vJoyEnabled() || !AcquireVJD(id)) { Console.WriteLine("{\"ready\":false,\"message\":\"vJoy unavailable or busy. Enable device and close other feeders.\"}"); return; }
  buttons=Math.Min(128,GetVJDButtonNumber(id));
  for(int i=0;i<8;i++) { axes[i]=GetVJDAxisExist(id,(uint)(48+i)); GetVJDAxisMin(id,(uint)(48+i),ref min[i]); GetVJDAxisMax(id,(uint)(48+i),ref max[i]); }
  Console.WriteLine("{\"ready\":true,\"message\":\"vJoy device "+id+" connected\",\"buttons\":"+buttons+",\"axes\":["+String.Join(",",Array.ConvertAll(axes,x=>x?"true":"false"))+"]}");
  using(var watchdog=new Timer(_=>{ lock(gate) { if(active && (DateTime.UtcNow-last).TotalMilliseconds>watchdogMs) Neutral(id); } },null,100,100)) {
   try { string line; while((line=Console.ReadLine())!=null) { var fields=line.Split(','); if(fields.Length!=9) continue;
    lock(gate) { bool ok=true; for(int i=0;i<8;i++) { int v; if(!Int32.TryParse(fields[i],out v)) v=0; v=Math.Max(-10000,Math.Min(10000,v)); int target=min[i]+(int)((v+10000)/20000.0*(max[i]-min[i])); if(axes[i] && (!initialized || previous[i]!=target)) ok=SetAxis(target,id,(uint)(48+i)) && ok; previous[i]=target; }
     for(int i=1;i<=buttons;i++) { bool pressed=fields[8].Length>=i && fields[8][i-1]=='1'; if(!initialized || previousButtons[i-1]!=pressed) ok=SetBtn(pressed,id,(byte)i) && ok; previousButtons[i-1]=pressed; }
     initialized=true; active=true; last=DateTime.UtcNow; if(!ok) { Neutral(id); Console.WriteLine("{\"ready\":false,\"message\":\"vJoy write failed. Restart the bridge.\"}"); break; }
     Console.WriteLine("{\"applied\":true}");
    }
   }} finally { lock(gate) { Neutral(id); RelinquishVJD(id); } }
  }
 }
}
'@
try { [Feeder]::Run($Device,$WatchdogMs) } catch { Write-Output '{"ready":false,"message":"Could not load vJoy. Check driver and 64-bit DLL installation."}' }
