// This illustrative weather cycle is independent of historical dates and routes.
const start = performance.now();
export const weatherClock = () => Math.max(0,(performance.now()-start)/1000);
const ease = x => { const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t); };
function shower(t,start,end,intensity) {
  return intensity*ease((t-start)/3.8)*ease((end-t)/4.8);
}
export function rainAt(seconds) {
  const t=((seconds%122)+122)%122;
  return Math.max(shower(t,19,37,.84),shower(t,83,99,.67));
}
