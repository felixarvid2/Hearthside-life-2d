import {bench,benchPlan} from './summer'
import {rotatedSize} from '../src/core/geometry'
import {seatMotion} from './quarter'

// Resolve the actual reserved seat, which is often unrelated to the thing
// clicked (TV, book, meal, desk). A bath or toilet uses its own primary slot.
export function sitting(view, person, pos) {
  if(pos.posture!=='seated') return
  const data=person.cafeVisit?.seatObj?person.cafeVisit:person.queue[0]?.data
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
  if(o.trim){
    const t=o.trim,angle=(t.angle||0)*Math.PI/180,scale=t.size/100
    const [tx,ty]=view.project(o.x+w/2+t.dx/100,o.z+d/2+t.dz/100)
    const [px,py]=view.project(pos.x,pos.z)
    const a=px-x+dx,b=py-y+dy-slot.height*30
    return {o,slot,x:tx,y:ty,dx:tx-px+scale*(a*Math.cos(angle)-b*Math.sin(angle)),dy:ty-py+slot.height*30+scale*(b*Math.cos(angle)+a*Math.sin(angle)),r,runs,depth:ty,angle,scale}
  }
  return {o,slot,x:x+dx,y:y+dy,dx,dy,r,runs,depth:y}
}

const layers=new WeakMap()
export function foreground(view,seat) {
  const plan=benchPlan(view,seat.o)
  if(plan){view.ctx.drawImage(bench(plan,seat.r).layer,seat.x-30,seat.y-44);return}
  if(!seat.runs?.length)return
  const {o,x,y,r,runs}=seat
  const sprite=view.furniture(o.defId,r,o.finishes,o.dyes)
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
  if(seat.scale){
    const g=view.ctx
    g.save();g.translate(x,y);g.rotate(seat.angle);g.scale(seat.scale,seat.scale)
    g.drawImage(front,sprite.dx,sprite.dy);g.restore()
  }else view.ctx.drawImage(front,x+sprite.dx,y+sprite.dy)
}
