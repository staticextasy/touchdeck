import {readFileSync} from 'node:fs';
import {isIP} from 'node:net';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
export const defaults=Object.freeze({"port":3210,"host":"0.0.0.0","pairingCode":"","vjoyDevice":1,"vjoyDll":"","previewOnly":false,"inputTimeoutMs":600,"nativeWatchdogMs":750,"maxPendingReports":64});
export function validateConfig(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Settings must be a JSON object');
 for(const key of Object.keys(input))if(!Object.hasOwn(defaults,key))throw Error('Unknown setting: '+key);
 const c={...defaults,...input};
 const integer=(key,min,max)=>{if(!Number.isInteger(c[key])||c[key]<min||c[key]>max)throw Error(key+' must be an integer between '+min+' and '+max);};
 integer('port',1024,65535);integer('vjoyDevice',1,16);integer('inputTimeoutMs',400,5000);integer('nativeWatchdogMs',500,10000);integer('maxPendingReports',1,128);
 if(c.nativeWatchdogMs<c.inputTimeoutMs+100)throw Error('nativeWatchdogMs must be at least inputTimeoutMs + 100');
 if(typeof c.host!=='string'||!isIP(c.host))throw Error('host must be an IPv4 or IPv6 bind address');
 if(typeof c.pairingCode!=='string'||(c.pairingCode!==''&&!/^[A-Za-z0-9_-]{8,128}$/.test(c.pairingCode)))throw Error('pairingCode must be empty or 8-128 letters, digits, underscores or hyphens');
 if(typeof c.vjoyDll!=='string'||/[\r\n\0]/.test(c.vjoyDll))throw Error('vjoyDll must be a path string');
 if(typeof c.previewOnly!=='boolean')throw Error('previewOnly must be true or false');
 return c;
}
export function loadConfig(path=new URL('./settings.json',import.meta.url),env=process.env){
 let parsed;try{parsed=JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''));}catch(error){throw Error('Cannot read settings '+path+': '+error.message);}
 const overrides={};
 for(const [key,name] of Object.entries({port:'PORT',pairingCode:'PAIR_CODE',vjoyDevice:'VJOY_DEVICE',vjoyDll:'VJOY_DLL'}))if(env[name]!==undefined)overrides[key]=['port','vjoyDevice'].includes(key)?Number(env[name]):env[name];
 if(env.PREVIEW_ONLY!==undefined){if(!['0','1'].includes(env.PREVIEW_ONLY))throw Error('PREVIEW_ONLY must be 0 or 1');overrides.previewOnly=env.PREVIEW_ONLY==='1';}
 // Validate the file itself before applying legacy environment overrides.
 validateConfig(parsed);return validateConfig({...parsed,...overrides});
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const c=loadConfig(process.argv[3]||new URL('./settings.json',import.meta.url),{});console.log(process.argv[2]==='--print-config'?JSON.stringify(c):'Settings valid.');}catch(error){console.error(error.message);process.exitCode=1;}
}
