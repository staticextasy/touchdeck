import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig,loadConfig} from '../config.mjs';
test('settings defaults, file loading and legacy overrides',()=>{
 assert.equal(validateConfig({}).port,3210);
 assert.equal(loadConfig(new URL('../settings.json',import.meta.url),{PORT:'3211'}).port,3211);
});
test('invalid settings and unsafe watchdog timing are rejected',()=>{
 for(const config of [{port:0},{port:'3210'},{host:'example.com'},{previewOnly:1},{nativeWatchdogMs:600},{maxPendingReports:0},{typo:true},JSON.parse('{"__proto__":{}}')])assert.throws(()=>validateConfig(config));
});
