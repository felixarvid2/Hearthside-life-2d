import {screenFor} from '../src/content/screens'
import {screenContent} from '../src/content/programmes'
const navy='#19284d', night='#1a1936', sky='#5eceee', white='#fff7d9',
  red='#f24857', teal='#25c4ab', yellow='#ffcf42', green='#75ce4d', blue='#3371c9'
const inks=[red,yellow,teal,'#f58646','#b595f5',sky]
const frames=new Map()
// Shared pixel art for the device and its larger programme buttons.
export function picture(id,frame=0) {
  const f=frame%48, key=id+':'+f
  if(frames.has(key)) return frames.get(key)
  const c=document.createElement('canvas')
  c.width=32;c.height=18
  const g=c.getContext('2d')
  function box(x,y,w,h,ink){g.fillStyle=ink;g.fillRect(Math.round(x),Math.round(y),w,h)}
  function dot(x,y,r,ink){
    for(let i=-r;i<=r;i++){
      const n=Math.round(Math.sqrt(r*r-i*i))
      box(x-n,y+i,n*2+1,1,ink)
    }
  }
  const bob=Math.round(1.7*Math.sin(f*Math.PI/12))
  const stars=()=>{for(let i=0;i<21;i++)box((78+i*17-f*(1+i%2))%32,i*7%18,1,1,i%3?white:sky)}
  box(0,0,32,18,navy)
  switch(id){
    case 'training':{
      box(0,0,32,14,'#5ca49b');box(0,14,32,4,'#e39768')
      const lift=Math.round(4+4*Math.sin(f*Math.PI/12))
      for(const x of [6,16,26]){
        box(x-1,4,3,3,'#ffdea4');box(x-1,7,3,5,x===16?yellow:red)
        box(x-2,11,2,4,navy);box(x+1,11,2,4,navy)
        for(let i=1;i<=3;i++)for(const d of [-1,1])box(x+d*i,8-i*lift/4,2,2,white)
      }
      break
    }
    case 'reef':
      box(0,0,32,6,sky);box(0,6,32,7,'#198ec6')
      for(let x=0;x<32;x+=7) {
        box(x,14+(x%3),2,4,teal); box(x+1,15,2,2,green)
        box(x+3,13-(f+x)%13,1,1,white)
      }
      for(let i=0;i<2;i++){
        const x=(f+24*i+10)%48-7,y=5+6*i+bob
        box(x-3,y-1,7,3,i?yellow:'#fa6926');box(x-1,y-2,3,5,i?yellow:'#fa6926')
        box(x-5,y-2,2,5,red);box(x-1,y-1,1,3,white);box(x+2,y,1,1,navy)
      }break
    case 'match':
      for(let i=0;i<8;i++)box(i*4,0,4,18,i%2?'#4cba5c':'#38a965')
      dot(16,9,5,white);dot(16,9,4,'#38a965');box(16,0,1,18,white)
      for(let i=0;i<2;i++){box(i*29,5,3,8,white);box(i*30,6,2,6,'#a4dfbf')}
      for(let i=0;i<6;i++) {
        const x=5+i*4+bob,y=3+(i*7)%12
        box(x,y,3,4,i%2?blue:red);box(x+1,y-1,2,2,white)
      }
      dot(4+Math.abs(24-f),9+bob,1,white);break
    case 'news':
      box(0,0,32,13,blue);box(2,2,13,9,navy);dot(8,6,4,sky)
      box(6+f%4,4,3,2,teal);box(7,7,3,2,green)
      box(19,8,10,5,navy);box(22,9,3,4,white);box(23,10,1,3,red)
      box(20,2,7,6,'#ffb583');box(19,1,9,3,night);box(20,3,2,3,night)
      box(23,5,1,1,night);box(26,5,1,1,night);box(24,7,2,1,f%3?red:white)
      box(0,13,32,5,white);box(0,13,8,5,red)
      for(let x=9-f%6;x<32;x+=6)if(x>=8)box(x,15,4,1,navy)
      break
    case 'food':
      box(0,0,32,18,'#ffae65');box(0,14,32,4,'#753953')
      box(4,8,24,2,navy);box(7,9,18,6,red);box(9,10,4,4,'#ff8174')
      box(8,7,16,2,white);box(10+2*bob,7,4,2,green);box(17,7,3,2,yellow)
      for(let i=0;i<3;i++){const y=6-(f+i*2)%7;box(10+i*5+bob,y,2,3,white)}
      break
    case 'forecast':
      box(0,0,32,18,sky);dot(10,6,5,yellow)
      for(let i=0;i<8;i++)box(i*4,14+(i%3),4,5,blue)
      for(let i=0;i<5;i++)box(9+i*4,11+(i+f)%5,1,2,white)
      dot(17+bob,7,4,white);dot(23+bob,8,3,white);box(10+bob,8,17,3,white)
      break
    case 'orbit':
      box(0,0,32,18,night);stars()
      dot(15,9,6,'#ed7960');box(10,7,11,2,'#ffb052')
      for(let i=-12;i<=12;i++)box(15+i,10-i*.28,1,2,yellow)
      dot(25+bob,4,2,sky);break
    case 'flight':
      box(0,0,32,18,night);stars()
      box(3,8+bob,9,3,white);box(4,6+bob,3,7,sky);box(1,9+bob,4,1,red)
      box(12+f%18,9+bob,3,1,yellow)
      dot(29-f%12,4,2,red);dot(24-f%12,13,2,'#ab83dd');break
    case 'race':
      box(0,0,32,6,sky);box(0,6,32,12,green)
      for(let i=0;i<12;i++){
        box(13-i,6+i,6+i*2,1,'#515060')
        if((i+f)%5<3)box(15,6+i,2,1,white)
      }
      box(11+bob,12,10,4,red);box(13+bob,10,6,3,red);box(14+bob,11,4,2,sky)
      for(let x of [11,18]){box(x+bob,15,3,2,night);box(x+bob,13,3,1,yellow)}
      break
    case 'blocks':
      box(8,0,16,18,night)
      for(let i=0;i<22;i++)box(8+i%4*4+(i>=12?0:i%3===0?-8:16),15-Math.floor(i/4)*3,3,3,inks[(i+Math.floor(f/12))%6])
      box(12,f%12-1,7,3,yellow);box(16,f%12+2,3,3,yellow);break
    case 'garden':
      box(0,0,32,9,sky);box(0,9,32,9,green);dot(25,4,3,yellow)
      for(let i=0;i<4;i++){const x=i*8+3,y=10-(f+i*3)%6
        box(x-3,13,7,3,'#9b5b39');box(x,y,2,14-y,'#216d48');dot(x,y,2,i%2?red:white);box(x,y,1,1,yellow)}
      break
    case 'mix':
      for(let i=0;i<8;i++){
        const h=3+Math.round(4*(1+Math.sin((f+i*3)*Math.PI/12)))
        box(i*4+1,16-h,2,h,teal);box(i*4+1,14-h,2,1,yellow)
      }
      break
    case 'edit':
      box(6,1,20,10,sky);dot(11+bob,5,3,yellow);box(6,8,20,3,green)
      for(let i=0;i<4;i++)box(i*8,13,7,3,inks[i])
      box(f%32,12,1,6,white);break
    case 'art':
      box(2,2,28,14,white);box(3,3,18,12,sky);dot(17,6,2,yellow);box(3,11,18,4,green)
      for(let i=0;i<5;i++)box(23,3+2*i,5,2,inks[i])
      dot(7+Math.floor(f/8),8,3,red);break
    case 'code':
      box(0,0,32,3,'#6649b0');box(0,3,6,15,night)
      for(let i=0;i<5;i++){const x=8+i%3*2;box(x,4+i*3,4,1,inks[i]);box(x+5,4+i*3,2+(f+i*5)%9,1,teal)}
      box(6+f%24,16,1,2,white);break
    default:{
      const book=id==='book'||id==='study', photo=['research','family','article'].includes(id)
      box(0,0,32,18,book?'#b76145':blue)
      box(2,3,28,14,white);box(2,1,10,2,teal)
      if(book)box(15,3,2,14,'#deaa7a')
      if(id==='article'){box(4,5,10,9,sky);dot(9,8,2,yellow);box(4,11,10,3,green)}
      if(id==='family'){
        box(4,5,10,10,teal);box(6,11,6,4,red);box(6,7,6,5,'#ffb583')
        box(5,6,8,2,night);box(7,9,1,1,night);box(10,9,1,1,night)
        box(8,10,2,1,f%6?white:red)
      }
      if(id==='research'){
        dot(8,8,4,blue);dot(8,8,2,sky)
        for(let i=0;i<5;i++)box(10+i,10+i,2,2,navy)
      }
      for(let j=0;j<4;j++){
        if(!photo)box(4,5+j*3,book?9:6,2,id==='jobs'?teal:navy)
        box(book||photo?18:12,5+j*3,4+(f+2*j)%7,1,j===0?red:navy)
      }
      if(id==='study'){
        for(let i=0;i<10;i++)box(12+i+bob,14-i,3,2,i>7?red:yellow)
        box(11+bob,15,2,1,night)
      }
      if(id==='paper') {
        box(3,4,8,12,white)
        for(let i=0;i<3;i++){const h=4+(i*3+Math.floor(f/8))%7;box(3+i*3,15-h,2,h,inks[i])}
      }
    }
  }
  frames.set(key,c)
  return c
}

// Each visible plane has a local horizontal and a vertical axis. The other
// two rotations show the back of the cabinet, never a mirrored transmission.
export function drawScreen(g,def,r,x,y,id,tick,pose,view=0){
  const panel=screenFor(def.id)
  if(!panel||(!pose&&r>1)||!id)return
  const [cx,cy,cz]=panel.centre
  const l=cx-(def.footprint.w+panel.width)/2
  const dz=panel.height*panel.facing[1]/2, dy=panel.height*panel.facing[2]/2
  const topZ=cz-def.footprint.d/2-dz, t=cy+dy
  if(pose){
    const turn=(pose.angle+view*90)*Math.PI/180,cs=Math.cos(turn),sn=Math.sin(turn);
    if(cs+sn<.015)return;
    const project=(u,v,h)=>{
      u*=pose.sx*(pose.flip?-1:1);v*=pose.sz;h*=pose.sy
      return [(cs+sn)*u*24+(sn-cs)*v*24,(cs-sn)*u*12+(cs+sn)*v*12-h*30]
    }
    const a=project(l,topZ,t),u=project(panel.width/32,0,0),v=project(0,dz/9,-dy/9)
    g.save()
    g.imageSmoothingEnabled=false
    g.transform(...u,...v,x+a[0],y+a[1])
    g.drawImage(picture(id,tick),0,0)
    g.restore()
    return
  }
  const side=r===0?1:-1
  const w=panel.width*24
  g.save()
  g.imageSmoothingEnabled=false
  g.transform(w/32,side*w/64,-side*dz*48/18,(dy*60+dz*24)/18,
    x+24*(l-side*topZ),y+12*(side*l+topZ)-30*t)
  g.drawImage(picture(id,tick),0,0)
  g.restore()
}

export function broadcasts(state,lot){
  const on=new Map()
  for(const p of Object.values(state.people)){
    const a=p.queue[0]
    if(a?.phase!=='perform'||p.location.lotId!==lot.id||a.target.kind!=='object')continue
    const o=lot.objects[a.target.objectId]
    if(!o||!screenFor(o.defId)||o.condition?.broken)continue
    const content=screenContent(a)
    if(content && (!on.has(o.id)||a.phaseSince>=on.get(o.id).start))on.set(o.id,{content,start:a.phaseSince})
  }
  for(const j of state.journal?.chapters?.jobs||[]){
    if(j.lot===lot.id&&j.started!==undefined&&['arc.exercise','first.movie'].includes(j.key))
      on.set(j.id,{content:j.key==='arc.exercise'?'training':'orbit',start:j.started})
  }
  return on
}
