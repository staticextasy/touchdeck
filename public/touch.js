// Each contact owns exactly one control until release or cancellation.
// Secondary fingers must never be filtered through PointerEvent.isPrimary.
export class TouchOwners extends Map {
  claim(event, controlId, details = {}) {
    if ((event.pointerType === 'mouse' && event.button !== 0) ||
        this.has(event.pointerId) || [...this.values()].some(p => p.id === controlId)) return false;
    this.set(event.pointerId, { ...details, id: controlId });
    return true;
  }
  owns(pointerId, controlId) { return this.get(pointerId)?.id === controlId; }
  finish(pointerId, controlId) {
    if (!this.owns(pointerId, controlId)) return false;
    this.delete(pointerId);
    return true;
  }
}

export function stickDiameter(width, height) {
  return Math.max(1, Math.min(width * .65, height - 56));
}

// Menus and geometry changes release contacts without forgetting latched switches.
export function retainToggles(controls, values) {
  const latched = controls.filter(c => c.type === 'button' && c.toggle && values.get(c.id)?.on);
  values.clear();
  for (const c of latched) values.set(c.id, {x: 0, y: 0, on: true});
}

export async function toggleFullscreen(doc) {
  // Close modal top-layer elements synchronously, while user activation is valid.
  for (const dialog of doc.querySelectorAll('dialog[open]')) dialog.close();
  const active = doc.fullscreenElement || doc.webkitFullscreenElement;
  const target = active ? doc : doc.documentElement;
  const method = active ? (doc.exitFullscreen || doc.webkitExitFullscreen)
    : (target.requestFullscreen || target.webkitRequestFullscreen);
  if (!method) throw new Error('Fullscreen unavailable');
  await method.call(target);
}

// Grid coordinates use layout percentages so alignment survives screen changes.
export function snapCoordinate(value, min, max, step = 0) {
  const snapped = step > 0 ? Math.round(value / step) * step : value;
  return Number(Math.max(min, Math.min(max, snapped)).toFixed(6));
}

// A backdrop tap must begin and end outside the dialog; drags and scrolling never dismiss it.
export function dismissOnBackdrop(dialog){
 const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
 let pointer=null;
 dialog.addEventListener('pointerdown',e=>{pointer=e.isPrimary!==false&&e.button===0&&outside(e)?e.pointerId:null;});
 dialog.addEventListener('pointerup',e=>{const close=pointer===e.pointerId&&outside(e);pointer=null;if(close){e.preventDefault();dialog.close();}});
 dialog.addEventListener('pointercancel',()=>{pointer=null;});
 dialog.addEventListener('close',()=>{pointer=null;});
}
