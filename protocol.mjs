export const axisNames = ['X','Y','Z','RX','RY','RZ','SL0','SL1'];
export const neutral = () => ({axes:Array(8).fill(0), buttons:Array(128).fill(false)});
export function validateState(value) {
 if (!value || !Array.isArray(value.axes) || value.axes.length !== 8 || !value.axes.every(x=>typeof x==='number' && Number.isFinite(x) && x>=-1 && x<=1) || !Array.isArray(value.buttons) || value.buttons.length!==128 || !value.buttons.every(x=>typeof x==='boolean')) throw Error('Invalid controller state');
 return {axes:[...value.axes],buttons:[...value.buttons]};
}
export function encode(state) { return state.axes.map(x=>Math.round(x*10000)).join(',')+','+state.buttons.map(x=>x?'1':'0').join('')+'\n'; }
