// 56-byte state: eight float32 axes, 128 packed buttons, float64 probe timestamp.
export function encodePacket(state,time=0){
 const buffer=new ArrayBuffer(56),view=new DataView(buffer);
 for(let i=0;i<8;i++)view.setFloat32(i*4,state.axes[i],true);
 for(let i=0;i<128;i++)if(state.buttons[i])view.setUint8(32+(i>>3),view.getUint8(32+(i>>3))|(1<<(i&7)));
 view.setFloat64(48,time,true);return buffer;
}
export function decodePacket(bytes){
 const view=bytes instanceof ArrayBuffer?new DataView(bytes):new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.byteLength!==56)throw Error('Invalid packet length');
 const axes=Array.from({length:8},(_,i)=>view.getFloat32(i*4,true));
 if(!axes.every(x=>Number.isFinite(x)&&x>=-1&&x<=1))throw Error('Invalid axis');
 const time=view.getFloat64(48,true);if(!Number.isFinite(time)||time<0)throw Error('Invalid probe');
 return {type:'state',axes,buttons:Array.from({length:128},(_,i)=>Boolean(view.getUint8(32+(i>>3))&(1<<(i&7)))),time};
}
