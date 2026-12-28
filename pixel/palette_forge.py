"""Pixel art for Hearthside Life, using saldestechnology/pixelforge."""
from pixelforge import Palette, Doc, render
from pixelforge.canvas import ellipse_mask
from functools import lru_cache
import random as rng, json
from math import sin,cos,pi
rng.seed(81)
rand=rng.randint
pick=rng.choice
pal=Palette()
ramps={
'wood':'382434 532d35 71393a 935041 b86545 d98755 f0a861 ffc77f ffe3a1',
'sand':'843f41 aa674f c68460 dc996c e9aa73 f2b979 fac98b ffdb9f ffe9bb',
'linen':'61404c 906059 bc8d71 d7af86 eac796 f4dbac ffe9c5 fff4d9 fffff0',
'grass':'214844 2f6346 437e49 5b9848 79b347 94c64c aada59 c1e964 def389',
'leaf':'173e41 225541 2a7046 3a8a47 50a145 72bb42 94d345 bde752 e5f78b',
'pine':'203e42 215152 26695b 32805c 43965b 61b456 89cc5e aadc63 cff584',
'rose':'652842 973552 c44358 e45961 f97774 ff938a ffb39b ffd0ae ffe5c7',
'gold':'883b32 c35b28 e88822 f6ad24 ffce36 ffe259 fff787 fffee0 fffff2',
'teal':'23394b 305461 32747b 3f9993 50b8a2 74d1af 9ce6bc c9f7d8 e6fff0',
'blue':'2c2d49 354365 43648a 538ab4 65aed1 7ad8e5 a3edf2 d5fbfb f4ffff',
'pool':'24547b 247797 259cb1 29b7c6 39ced3 5bded7 88ede1 b1faeb e4fffa'}
for name,colors in ramps.items():pal.add_ramp(name,colors.split())
W,S,C,G,L,F,R,Y,T,B,A=[pal.index[k,0] for k in ramps]
D=W
assets={'garden':[-550,-300,1100,800]}
def new(w,h,x=None,y=None):
 global d,ox,oy
 d=Doc(w,h,pal)
 ox=w//2 if x==None else x
 oy=h//2 if y==None else y
def save(name,outline=False,trim=True):
 if outline:d.outline(color=D,pixel_perfect=False)
 im=render(d,1,checker=False)
 a,b,c,e=im.getbbox() if trim else (0,0,d.w,d.h)
 im.crop((a,b,c,e)).save('art/'+name+'.png')
 assets[name]=[a-ox,b-oy,c-a,e-b]
def point(x,y,c):d.px(round(x)+ox,round(y)+oy,c)
def rec(x,y,w,h,c):d.rect(round(x)+ox,round(y)+oy,w,h,c)
def line(x,y,u,v,c):d.line(round(x)+ox,round(y)+oy,round(u)+ox,round(v)+oy,c)
@lru_cache(None)
def disc(w,h):return ellipse_mask(2*h+1,2*w+1,w,h,w,h)
def el(x,y,w,h,c):
 x=round(x)+ox;y=round(y)+oy
 a,b=max(0,x-w),max(0,y-h)
 i,j=min(d.w,x+w+1),min(d.h,y+h+1)
 if i>a and j>b:d.L[b:j,a:i][disc(w,h)[b-y+h:j-y+h,a-x+w:i-x+w]]=c
def poly(p,c):
 edges=list(zip(p,p[1:]+p[:1]))
 for y in range(min(y for x,y in p),max(y for x,y in p)):
  nodes=sorted(round(x+(y-v)*(u-x)/(z-v)) for ((x,v),(u,z)) in edges if min(v,z)<=y<max(v,z))
  for x,u in zip(nodes[::2],nodes[1::2]):rec(x,y,u-x+1,1,c)
 for a,b in edges:line(*a,*b,c)
def P(x,y,z=0):return (x-y,(x+y)//2-z)
def edge(a,b,c):line(*P(*a),*P(*b),c)
def face(c,*pts):poly([P(*a) for a in pts],c)
def top(x,y,w,h,z,c):face(c,(x,y,z),(x+w,y,z),(x+w,y+h,z),(x,y+h,z))
def box(x,y,w,h,z,n,t,l,r,ol=D):
 a=x+w;b=y+h;u=z+n
 face(l,(x,b,z),(a,b,z),(a,b,u),(x,b,u))
 face(r,(a,y,z),(a,b,z),(a,b,u),(a,y,u))
 top(x,y,w,h,u,t)
 if ol:
  for i,j in [(x,b),(a,b),(a,y)]:edge((i,j,z),(i,j,u),ol)
  for v in [z,u]:
   edge((x,b,v),(a,b,v),ol);edge((a,b,v),(a,y,v),ol)
  edge((x,y,u),(a,y,u),ol);edge((x,y,u),(x,b,u),ol)
def board(x,y,w,h,z,n=3):box(x,y,w,h,z,n,W+7,W+5,W+4,W+1)
def blossom(x,y,c):
 rec(x-1,y,3,2,G+1);line(x-2,y-1,x,y+1,L+4)
 rec(x-1,y-3,3,3,c);rec(x-2,y-2,5,1,c);rec(x-1,y-3,2,1,c+1);point(x,y-2,Y+4)
def leaves(x,y,w,h,b):
 el(x,y,w,h,b+1)
 for i in range(w*3):
  a=i*2.4;r=rng.random()**.5
  u=round(cos(a)*w*r);v=round(sin(a)*h*r)
  level=max(1,min(6,round(3.2-v*2.2/h-u/w+rand(-1,1))))
  el(x+u,y+v,rand(1,3),rand(1,2),b+level)
  rec(x+u,y+v-2,2,1,b+level+1)
def pot(x,y,tall=False,color=R):
 el(x,y,7,3,W+2);rec(x-6,y-9,13,9,color+2);rec(x-4,y-8,6,8,color+4)
 el(x,y-9,8,3,W+1);el(x,y-10,7,2,color+6);el(x,y-10,6,1,W+1)
 if tall:
  for i in range(15):
   u=x+rand(-13,13);v=y-rand(16,35)
   line(x,y-10,u,v,G+1);el(u,v,4,6,L+1);el(u,v-1,3,5,L+rand(2,5));line(u,v+2,u-1,v-4,L+6)
 else:
  leaves(x,y-15,7,4,L)
  for u,v in [(-5,0),(0,-4),(4,1)]:blossom(x+u,y-16+v,Y+4)

