import {joinery} from '../src/world/woodshop'
import {poseOf} from '../src/world/free/pose'
import {bench,benchPlan} from './summer'
import {rotatedSize} from '../src/core/geometry'
import {seatMotion} from './quarter'

// Resolve the actual reserved seat, which is often unrelated to the thing
// clicked (TV, book, meal, desk). A bath or toilet uses its own primary slot.
export function sitting(view, person, pos) {
  if(pos.posture!=='seated') return
  const assigned=person.location.post?.slot;
  const data=assigned?{seatObj:assigned.objectId,seatSlot:assigned.slotId}:person.cafeVisit?.seatObj?person.cafeVisit:person.queue[0]?.data
  if(!data)return
  const o=view.lot.objects[data.seatObj || data.useObj]
  if(!o)return
  const def=view.content.objects[o.defId]
  const slot=def?.slots.find(s=>s.id===(data.seatSlot || data.useSlot))
  if(!slot || slot.posture!=='seated')return
  const {w,d}=rotatedSize(def.footprint,o.rot)
  const [x,y]=view.project(o.x+w/2,o.z+d/2)
  const [dx,dy]=seatMotion(view,o)
  const r=(o.rot+view.r)%4
  const model=o.defId==='sun-lounger'?'chair-deck':o.defId
  const runs=SEAT_LAYERS[model]?.[slot.id]?.[r]
  const craft=joinery(o)
  if(craft||o.pose||o.trim||o.facings?.length){
    const t=poseOf(o,def.footprint)
    const [tx,ty]=view.project(t.x,t.z,t.lift)
    const sprite=view.furniture(o.defId,r,o.finishes,o.dyes,0,undefined,t,craft?{joinery:craft}:benchPlan(view,o),o.facings)
    return {o,slot:{...slot,height:slot.height*t.sy+t.lift},x:tx+dx,y:ty+dy,dx,dy,r,
      runs:sprite.layers?.[slot.id]?.[view.r]??runs,depth:ty,sprite}
  }
  return {o,slot,x:x+dx,y:y+dy,dx,dy,r,runs,depth:y}
}

const layers=new WeakMap()
export function foreground(view,seat) {
  const plan=benchPlan(view,seat.o)
  if(plan&&!seat.sprite){view.ctx.drawImage(bench(plan,seat.r).layer,seat.x-30,seat.y-44);return}
  if(!seat.runs?.length)return
  const {o,x,y,r,runs}=seat
  const sprite=seat.sprite||view.furniture(o.defId,r,o.finishes,o.dyes)
  let map=layers.get(sprite)
  if(!map)layers.set(sprite,map=new Map())
  let front=map.get(runs)
  if(!front){
    front=document.createElement('canvas')
    front.width=sprite.w;front.height=sprite.h
    const g=front.getContext('2d')
    for(let i=0;i<runs.length;i+=3) {
      const col=runs[i], row=runs[i+1], width=runs[i+2]
      g.drawImage(sprite.c,col,row,width,1,col,row,width,1)
    }
    map.set(runs,front)
  }
  view.ctx.drawImage(front,x+sprite.dx,y+sprite.dy)
}
