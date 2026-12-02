// One native report in flight. Keep button edges; merge pending analog motion.
export class InputPump {
 constructor(write,onOverflow,max=64){this.write=write;this.onOverflow=onOverflow;this.max=max;this.pending=[];this.inFlight=false;}
 submit(state){
  const tail=this.pending.at(-1);
  if(tail && tail.buttons.every((v,i)=>v===state.buttons[i])) this.pending[this.pending.length-1]=state;
  else if(this.pending.length>=this.max){this.onOverflow();return;}
  else this.pending.push(state);
  this.flush();
 }
 flush(){if(this.inFlight || !this.pending.length)return;this.inFlight=true;this.write(this.pending.shift());}
 acknowledge(){this.inFlight=false;this.flush();}
 reset(state){this.pending=[state];this.flush();}
}
