"""Render each score, compare whole pixel sequences and check static and back poses."""
from city_view import start,shot,open_game,sync_playwright,which

def exercise(p):
    import subprocess
    js=p.evaluate
    p.add_script_tag(content=subprocess.check_output(['node','tests/lib/filmstrip.mjs']).decode())
    js("filmstrip.ready()")
    js("""()=>{
     window.drawSample=(g,c,age='adult',time=.51,back=false,still=false)=>{
        const {avatar,currentOutfit,perform,drawPerformance,collection}=filmstrip
        const a=window.actor
        const o=currentOutfit(a)
        const fig=avatar(a.appearance,o,0,back,false,false,'',age)
        const clip=typeof c==='number'?collection.all[c]:typeof c==='string'?collection.byId.get(c):c
        const m=perform(clip,time,age,clip.scene.flags.includes('S'),still)
        drawPerformance(g,fig,a,m,o,back)
        return m
     }
     window.sampleGrid=(grid,factor=2)=>{
        const c=document.createElement('canvas')
        c.width=grid[0].length*72;c.height=grid.length*84
        const g=c.getContext('2d')
        for(let i=0;i<grid.length;i++)for(let j=0;j<grid[i].length;j++){
           const args=grid[i][j]
           g.save()
           g.translate(j*72,i*84)
           g.fillStyle=(i+j)%2===0?'#a1c9a4':'#eec285'
           g.fillRect(0,0,72,84)
           g.fillStyle='#77444955';g.beginPath();g.ellipse(36,71,14,4,0,0,Math.PI*2);g.fill()
           g.translate(36,70)
           drawSample(g,...args)
           g.restore()
        }
        const v=document.createElement('canvas')
        v.width=factor*c.width;v.height=factor*c.height
        const ctx=v.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,v.width,v.height)
        return v.toDataURL()
     }
    }""")
    import base64
    def contact(grid,name="poses",zoom=2):
        k=js("([grid,zoom])=>sampleGrid(grid,zoom)",[grid,zoom])
        open("/tmp/cityViews/"+name+".png","wb").write(base64.b64decode(k.split(",")[1]))
    import os
    batch=os.getenv('STORY_BOOK','')
    books=js("filmstrip.collection.books.map(q=>q.id)")
    total=0
    for theme in books:
        if batch and theme not in batch.split(','):continue
        report=js("""theme=>{
          const {all}=filmstrip.collection
          const canvas=document.createElement('canvas')
          canvas.width=98;canvas.height=96
          const g=canvas.getContext('2d',{willReadFrequently:true})
          g.imageSmoothingEnabled=false
          const set=new Set(),dupes=[],counts=[]
          const records=window.posePrints??=new Map()
          for(const q of all.filter(q=>q.scene.book.id===theme)){
             const series=[]
             const describe=(still=false,back=false)=>{
               const hashes=[]
               for(const fraction of (still?[.2,.7]:back?[.17,.48,.74]:Array.from({length:17},(_,j)=>(j+1)/18))){
                  g.setTransform(1,0,0,1,0,0)
                  g.clearRect(0,0,98,96)
                  g.translate(49,81)
                  drawSample(g,q,'adult',fraction,back,still)
                  const img=new Uint32Array(g.getImageData(0,0,98,96).data.buffer)
                  let a=7,z=0
                  for(let i=0;i<img.length;i++){
                    if(!img[i])continue
                    a=(Math.imul(a,31)+img[i]+i)|0
                    z++
                  }
                  if(z<200)throw Error('Missing figure '+q.id+' '+fraction)
                  hashes.push(a)
               }
               return hashes
             }
             const visible=describe()
             const movement=visible.join(';')
             if(records.has(movement))dupes.push([records.get(movement),q.id])
             records.set(movement,q.id)
             counts.push(new Set(visible).size)
             if(new Set(describe(true)).size!==1)throw Error('Motion preference '+q.id)
             if(new Set(describe(false,true)).size<2)throw Error('Back view '+q.id)
          }
          return [counts.length,Math.min(...counts),dupes]
        }""",theme)
        assert report[0]==100 and report[1]>=7 and not report[2],(theme,report)
        total+=report[0]
        print('PASS',theme,report[0],'pixel sequences, minimum',report[1],'distinct frames in 17 samples',flush=True)
        if os.getenv('STORY_PICTURES'):
            first=books.index(theme)*100
            contact([[[first+i*10+j,'adult',.435+((i+j)%3)*.10] for j in range(10)] for i in range(10)],theme+'Grid',2)
    assert total and (batch or total==js('filmstrip.collection.all.length'))
    print("PASS",total,"unique animation sequences rendered in Chromium with reverse and still checks")


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=which('chromium'))
        p=open_game(browser,True)
        try:
            start(p)
            exercise(p)
        finally:
            shot(p,'lastfilm')
            browser.close()
