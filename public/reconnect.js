// One retry timer per controller; no pairing codes are persisted to browser storage.
export class RetryConnection {
 constructor(attempt,{setTimer=setTimeout,clearTimer=clearTimeout}={}){this.attempt=attempt;this.setTimer=setTimer;this.clearTimer=clearTimer;this.enabled=false;this.timer=null;this.failures=0;}
 cancel(){if(this.timer!==null)this.clearTimer(this.timer);this.timer=null;}
 start(){this.stop();this.enabled=true;this.attempt();}
 connected(){this.cancel();this.failures=0;}
 retry(){if(!this.enabled||this.timer!==null)return;const delay=Math.min(10000,500*2**Math.min(this.failures++,5));this.timer=this.setTimer(()=>{this.timer=null;if(this.enabled)this.attempt();},delay);}
 now(){if(!this.enabled)return;this.cancel();this.attempt();}
 stop(){this.enabled=false;this.cancel();this.failures=0;}
}
