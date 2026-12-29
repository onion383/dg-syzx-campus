import { buildings, rectToWorld } from './campus'

export const dormStair={landing:1.12,foot:3.3,steps:9}
export const oldDormLayouts=buildings.filter(b=>/^dorm[123]$/.test(b.id)).map(def=>{
  const [north,spine,south]=def.volumes.map(v=>rectToWorld(v.rect)).sort((a,b)=>a.cz-b.cz)
  // Model X maps to south, model Z to west. Store local dimensions once for geometry and walking.
  const local=(r:typeof spine)=>({cx:r.cz-spine.cz,w:r.d,d:r.w})
  const {height,floors}=def.volumes[0]
  return {def,left:local(north),core:local(spine),right:local(south),origin:spine,storey:height/floors,floors}
})

// Choose the surface nearest the walker's previous feet, not the highest
// flight at this X/Z. Identical flights overlap vertically on every floor.
export function dormGround(x:number,z:number,previous:number){
  for(const {core,left,origin,storey,floors} of oldDormLayouts){
    const u=Math.abs(z-origin.cz),v=origin.cx-x
    const corridor=u>=core.w/2 && u<=core.w/2+1.74 && Math.abs(v)<core.d/2+.60*(left.d-core.d)/2
    if(!corridor && (u>core.w/2 || Math.abs(v)>core.d/2)) continue
    const {foot,landing}=dormStair
    if(u>=foot) return Math.max(0,Math.min(floors-1,Math.round(previous/storey)))*storey
    const t=Math.min(1,(foot-u)/(foot-landing))
    const offset=storey*(v>=0?t/2:1-t/2)
    return offset+storey*Math.max(0,Math.min(floors-2,Math.round((previous-offset)/storey)))
  }
  return undefined
}
