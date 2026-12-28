"""Generate per-facing indexed material maps. PixelForge outlines are applied at final pixel size."""
import numpy as np
from pixelforge import Palette, Doc
from PIL import Image
import json
from pathlib import Path
data=json.loads(Path('geometry.json').read_text())
raw=np.fromfile('geometry.bin',dtype=np.uint8)
frames=[]
offset=0
pal=Palette();pal.add_ramp('edge',[(0,0,0)])
for model in data.values():
    for frame in model['frames']:
        x,y,w,h=frame
        pairs=raw[offset:offset+2*w*h].reshape(h,w,2)
        offset+=2*w*h
        idx=pairs[:,:,0]
        assert idx.max()<31
        canvas=Doc(w,h,pal)
        canvas.L[:]=idx!=0
        canvas.outline(color=1,pixel_perfect=False)
        canvas.L[idx==0]*=255
        mask=idx>0
        canvas.L[mask]=(idx[mask]-1)*8+pairs[:,:,1][mask]+1
        frames.append((frame,canvas.L))
assert offset==len(raw)
frames.sort(key=lambda t:-t[0][3])
left=top=bottom=0
for frame,_ in frames:
    x,y,w,h=frame
    if left+w>2048:
        left=0;top=bottom
    frame.extend([left,top])
    left+=w
    bottom=max(bottom,top+h)
atlas=np.zeros((bottom,2048),dtype=np.uint8)
for (_,_,w,h,x,y),layer in frames:atlas[y:y+h,x:x+w]=layer
Image.fromarray(atlas).save('models.png')
Path('models.json').write_text(json.dumps(data,separators=(',',':')))
print(atlas.shape)

