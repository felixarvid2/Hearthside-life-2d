function tile(top:string,side:string,kind='tile'){
 const c=document.createElement('canvas');c.width=64;c.height=48;
 const g=c.getContext('2d')!;
 const shape=(d:string,color:string)=>{const a=new Path2D(d);g.fillStyle=color;g.fill(a);g.strokeStyle='#4f3030';g.stroke(a)};
 if(kind==='fence'){
  for(let i=0;i<2;i++)shape('M5 '+(26+i*7)+'l54 -20v5l-54 20z',side);
  for(let i=0;i<5;i++){g.fillStyle=top;g.fillRect(6+12*i,18-4*i,6,25);g.strokeRect(6+12*i,18-4*i,6,25)}
 }else{
 shape('M4 23L32 10L60 23V29L32 42L4 29Z',side);
 shape(kind==='roof'?'M4 23L20 4L46 4L60 23L32 36Z':'M4 23L32 10L60 23L32 36Z',top)
 }
 return c.toDataURL()
}
export const roofThumb=(_id,p)=>tile(...p.colors,'roof');
export const finishThumb=(_id,p)=>tile(...p.colors);
export const fenceThumb=(d,i=0)=>tile(d.variants?.[i]?.colors?.[0]||'#efa96a','#984a39','fence');
export const paintThumb=d=>tile(d.color,d.color2);
export const poolThumb=d=>tile(d.water||'#4fcfdb','#f9e3be');
