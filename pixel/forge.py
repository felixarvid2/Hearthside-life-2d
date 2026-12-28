from palette_forge import *
def wall(right):
 def pos(a,h):return (a if right else -a,a//2-h)
 def panel(a,z,w,h,c):
  poly([pos(a,z),pos(a+w,z),pos(a+w,z+h),pos(a,z+h)],c)
 def rail(a,z,w,c):line(*pos(a,z),*pos(a+w,z),c)
 panel(0,0,192,65,C+5 if right else C+6)
 for i in range(0,192,8):
  panel(i,0,1,65,C+4 if right else C+5)
  for j in range(21,62,11):
   u,v=pos(i+4,j);rec(u-1,v,3,1,C+4);point(u,v-1,C+4)
 panel(0,0,192,15,W+5)
 for i in range(0,192,6):rail(i,1,6,W+2);panel(i,0,1,15,W+3)
 for i in [3,15,62]:
  panel(0,i,192,3,W+3);rail(0,i+3,192,W+1);rail(0,i+2,192,W+6)
 panel(0,65,192,4,W+5)
 rail(0,68,192,W+8)
 for i in [0,93,187]:panel(i,0,5,67,W+3);panel(i+2,0,2,67,W+5)
 for a in ([103] if right else [46,132]):
  panel(a,23,42,35,W+2);panel(a+2,25,38,31,C+8)
  for i in [0,1]:
   for j in [0,1]:
    u=a+4+i*18;v=26+j*15
    panel(u,v,16,13,B+5 if j else G+5)
    panel(u,v+5,16,8,B+6)
    for k in range(16):
     panel(u+k,v,1,rand(1,6),pick([G+6,G+7]) if not j else B+5)
    for k in range(6):panel(u+k+3,v+k+4,2,1,B+7)
  panel(a-2,21,46,3,W+4);rail(a-2,24,46,W+7)
  panel(a-4,58,50,2,W+2)
  for i in [0,1]:
   for v in range(26,59):
    w=abs(v-37)//3+4
    u=a-3 if not i else a+45-w
    rail(u,v,w,R+2);rail(u+1,v,w-2,R+4);rail(u+2,v,w//3,R+6)
   panel(a-3+i*40,35,6,2,Y+4)
  if not right:
   u,v=pos(a+15,24);el(u,v-2,4,3,W+4);leaves(u,v-7,4,2,L)
 # landscape painting
 a=161 if right else 108
 panel(a-12,31,24,20,W+2);panel(a-10,33,20,16,W+6)
 panel(a-9,34,18,14,B+5);el(*pos(a+3,43),3,3,Y+6)
 for j in range(18):panel(a-9+j,34,1,round(5+3*sin(j/3)),F+2);panel(a-9+j,34,1,round(3+2*cos(j/3)),G+5)
 if right:
  for i in [23,45]:
   panel(6,i,41,3,W+3);rail(6,i+3,41,W+7)
   for j in range(6):panel(9+j*4,i+4,3,rand(6,10),pick([T+2,R+3,W+6,B+2]))
   u,v=pos(39,i+4);el(u,v-2,4,3,R+3);leaves(u,v-7,5,2,L)
 for a in [7,93,187]:
  u,v=pos(a,66)
  for i in range(5):
   x=u+rand(-6,6);z=rand(7,28)
   for j in range(z):
    point(x,v+j,L+2)
    if j%3==0:el(x+pick([-2,1]),v+j,2,1,pick([L+3,L+4,L+5]))
  leaves(u,v+3,6,3,L)
def house():
 new(440,320,220,90)
 box(-6,-6,199,199,-11,11,S+5,W+4,W+3)
 for i in [-8,-3]:
  edge((-5,193,i),(193,193,i),W+2);edge((193,-5,i),(193,193,i),W+2)
 for y in range(0,192,8):
  x=0
  while x<192:
   w=min(rand(13,40),192-x)
   top(x,y,w,8,0,S+3);top(x+1,y+1,w-1,7,0,pick([S+4,S+5,S+5,S+6]))
   edge((x+1,y+1,0),(x+w-1,y+1,0),S+6)
   if w>10:edge((x+3,y+4,0),(x+rand(5,w-2),y+4,0),S+4)
   x+=w
 for i in [0,1]:
  a=192 if i else -6
  box(a,-6 if i else a,5 if i else 198,198 if i else 5,-10,11,W+7,W+5,W+4,W+1)
  if i:box(-6,-6,198,6,0,68,W+7,W+4,W+3)
  else:box(-6,-6,6,198,0,68,W+7,W+4,W+3)
 wall(False);wall(True)
 for x,y in [(0,189),(189,0)]:
  box(x-4,y-4,8,8,0,69,W+7,W+5,W+3,W+1)
  board(x-5,y-5,10,10,66)
 for i in range(3):board(153+i*5,197+i*6,39,6,-3-i*3)
 save('home')
def rug(x,y,w,h,c,z=0):
 top(x,y,w,h,z,c+1)
 for i in range(1,6):top(x+i,y+i,w-2*i,h-2*i,z,[c+3,c+5,C+6,c+5,c+4][i-1])
 for i in range(7,w-5,6):
  for j in [3,h-3]:top(x+i,y+j,2,2,z,C+7)
 for i in range(10,w-8,12):
  for j in range(10,h-8,12):
   u,v=P(x+i,y+j,z)
   line(u-3,v,u+3,v,c+5);line(u,v-2,u,v+2,c+5)
def legs(w,h,n):
 for x,y in [(-w,-h),(w-3,-h),(-w,h-3),(w-3,h-3)]:box(x,y,3,3,0,n,W+4,W+4,W+3,W+1)
def handle(x,y,z):
 a,b=P(x,y,z);el(a,b,2,2,W+1);rec(a-1,b-1,3,2,Y+4);point(a-1,b-1,Y+6)
def lamp(x,y):
 el(x,y,6,2,W+1);el(x,y-1,4,2,Y+3);rec(x-1,y-12,3,11,W+3)
 poly([(x-8,y-7),(x-5,y-18),(x+5,y-18),(x+8,y-7)],Y+3)
 poly([(x-6,y-8),(x-4,y-18),(x+2,y-18),(x+4,y-8)],Y+6)
 el(x,y-18,5,1,Y+7);rec(x-8,y-7,17,1,W+2)
def book(x,y,z,c):
 box(x,y,8,12,z,3,c+3,C+5,c+2,W+1);edge((x+2,y,z+3),(x+2,y+12,z+3),c+5)
def furniture():
 def start():new(148,145,74,96)
 start()
 legs(20,30,7);box(-21,-32,42,5,4,24,W+7,W+5,W+3)
 board(-22,-33,44,7,26)
 box(-21,-27,42,58,5,5,W+6,W+4,W+3)
 box(-20,-26,40,56,10,6,C+8,C+5,C+4,W+2)
 box(-21,-7,42,38,11,7,R+4,R+3,R+2,W+2)
 for x in range(-19,20,7):
  for y in range(-6,31,7):
   if (x+y)%2:top(x,y,6,6,18,R+5)
   else:top(x+1,y+1,4,4,18,R+3)
 for x in [-18,1]:
  box(x,-24,17,12,16,4,C+7,C+5,C+5,C+2);top(x+2,-23,14,9,20,C+8)
 box(-21,-9,42,7,17,3,C+7,R+6,R+5,R+1);board(-22,30,44,4,6,6)
 save('bed',True)
 start()
 legs(19,10,6);box(-20,-11,40,22,4,45,W+6,W+4,W+3)
 for i in [-19,0]:
  box(i,11,18,2,7,39,W+7,W+5,W+4,W+1)
  for z,n in [(10,12),(25,18)]:
   box(i+2,13,14,1,z,n,W+7,W+4,W+3,W+3)
   edge((i+3,14,z+1),(i+15,14,z+1),W+6)
  handle(i+(15 if i<0 else 4),14,23)
 board(-22,-13,44,27,48,4)
 for z in [6,45]:edge((20,-10,z),(20,10,z),W+2)
 for i in [-8,7]:edge((20,i,6),(20,i,45),W+2)
 pot(-6,-55,False,T);save('closet',True)
 start()
 legs(12,12,7);box(-12,-12,24,24,4,14,W+6,W+5,W+3)
 board(-13,-13,26,26,17);handle(0,13,12);lamp(1,-20)
 save('light',True)
 start()
 # Sofa faces down-right
 legs(14,32,6);box(-15,-33,29,66,4,10,T+5,T+2,T+3)
 box(-16,-32,9,64,10,19,T+6,T+3,T+4)
 for y in [-27,0]:
  box(-8,y,22,26,11,5,T+5,T+3,T+4,T+1)
  box(-10,y,6,26,16,12,T+5,T+3,T+4,T+1)
  edge((-4,y+2,27),(-4,y+24,27),T+6)
 for y in [-34,27]:box(-12,y,28,7,8,13,T+5,T+3,T+4,T+1)
 for y,c in [(-17,Y),(17,R)]:
  box(-4,y-6,7,13,16,12,c+6,c+3,c+4,W+2)
  a,b=P(3,y,22);el(a,b,2,2,c+6)
 save('sofa',True)
 start()
 legs(10,18,9);board(-12,-20,24,40,8,4)
 book(-6,-13,12,R);book(-3,-10,15,B)
 el(-10,-5,6,3,C+1);el(-10,-6,6,2,C+8);rec(-13,-11,7,5,T+3);el(-10,-11,3,1,W+2)
 save('coffee',True)
 start()
 legs(20,16,18);board(-22,-18,44,36,16,4)
 top(-8,-18,16,36,20,R+4)
 for x in [-8,4]:top(x,-18,3,36,20,C+6)
 for x in [-13,14]:
  u,v=P(x,1,20);el(u,v,7,4,C+2);el(u,v-1,7,3,C+8);el(u,v-1,4,2,C+5)
 pot(10,-26,False,T)
 save('table',True)
 start();legs(9,9,11);board(-10,-10,20,20,9,3)
 for i in [-10,7]:box(i,8,3,3,11,18,W+7,W+5,W+4)
 board(-10,8,20,3,22,6);save('chair',True)
 start()
 box(-10,-12,20,24,0,41,C+8,T+3,T+5)
 for z,n in [(2,21),(24,16)]:
  box(10,-12,2,24,z,n,T+7,T+3,T+5,T+1)
  edge((12,-8,z+3),(12,-8,z+n-3),C+8);edge((12,-7,z+3),(12,-7,z+n-3),T+2)
 rec(6,-33,6,6,C+7);point(9,-33,R+2);save('fridge',True)
 start()
 box(-12,-12,24,24,0,20,C+6,B+1,B+2)
 box(12,-10,1,20,3,10,B+1,B+1,B)
 edge((13,-9,13),(13,9,13),C+6)
 for i in range(-8,10,5):el(*P(12,i,17),1,1,C+7)
 for i in [-6,6]:
  for j in [-6,6]:
   el(*P(i,j,20),6,3,B);el(*P(i,j,20),4,2,B+2)
 el(0,-25,9,5,R+1);rec(-9,-32,19,7,R+3);rec(-12,-32,25,2,D)
 el(0,-33,9,4,C+5);el(0,-35,7,3,C+7);el(0,-38,3,2,D)
 save('stove',True)
 start()
 box(-11,-22,22,44,0,19,T+4,T+2,T+3)
 for j in [-21,0]:
  box(11,j,1,20,2,16,T+6,T+2,T+4,T+1);handle(13,j+10,14)
 box(-12,-23,25,46,18,4,C+8,C+6,C+5)
 top(-9,-15,17,24,22,B+2);top(-6,-12,14,21,22,A+5)
 rec(-9,-38,3,11,B+2);rec(-7,-38,8,2,B+1);rec(-7,-39,8,1,B+7);rec(-1,-38,2,4,B+1)
 pot(-19,-16);save('sink',True)
 start()
 pot(0,0,True,W);save('plant',True)
 start()
 legs(19,10,17);board(-21,-11,42,22,16,4);book(6,-6,20,T)
 box(-12,-8,22,3,20,14,B+3,B,B+1)
 face(B+4,(-10,-5,22),(8,-5,22),(8,-5,32),(-10,-5,32))
 box(-12,-4,22,12,20,1,B+2,B+1,B);top(-10,-3,18,6,21,B)
 save('desk',True)
 for name,c in [('sunrug',Y),('bluerug',T),('redrug',R)]:
  start();rug(-32,-42,64,84,c);save(name)

def people():
 # Individual colour ramps are reassigned for each resident in game.js
 for hair in range(4):
  for back in range(2):
   new(40,56,20,50)
   if hair==0:
    el(-4,-39,8,7,W+2);el(-4,-40,7,5,W+4);el(-6,-42,4,2,W+5)
    rec(-10,-38,11,3,Y+4)
   if hair==2:el(0,-26,11,10,W+2);rec(-11,-28,23,11,W+3)
   el(0,-30,11,10,W+2)
   el(-1,-32,10,8,W+3);el(0,-34,8,5,W+4)
   if hair==3:
    for x,y in [(-9,-27),(9,-28),(-8,-34),(9,-33),(-4,-37),(3,-37)]:
     el(x,y,5,5,W+2);el(x-1,y-1,4,4,W+4);el(x-2,y-2,2,1,W+5)
   if not back:
    el(1,-26,9,7,S+3);el(2,-26,8,6,S+7);rec(-5,-28,15,5,S+7)
    for x in [-2,6]:
     rec(x,-27,2,4,D);point(x,-27,C+8);rec(x-1,-29,3,1,W+1)
    rec(-5,-23,3,1,R+4);rec(7,-23,3,1,R+4);rec(2,-22,2,1,S+1)
    el(-8,-25,2,2,S+5);point(-9,-24,Y+5)
    poly([(-10,-31),(-5,-35),(7,-36),(10,-30),(5,-32),(4,-30),(1,-32),(-3,-29),(-6,-28),(-7,-25),(-9,-28)],W+3)
    line(-7,-30,1,-34,W+4);line(-6,-34,0,-36,W+5)
    if hair==2:rec(-9,-29,3,10,W+3);rec(9,-30,2,9,W+3)
   else:el(0,-28,10,8,W+3);el(0,-24,8,4,W+2)
   if hair!=3:
    rec(-7,-36,3,1,W+6);rec(-3,-37,4,1,W+6);rec(4,-36,2,1,W+5)
   save('hair'+str(hair)+str(back),True,False)
 for style in range(5):
  for frame in range(3):
   new(40,56,20,50)
   swim=style>=3
   for i in [-1,1]:
    y=-1 if not frame else (-4 if (frame==1)==(i==1) else -1)
    x=-2+i*(3+bool(frame))
    rec(x,y-8,5,8,S+6 if swim or style==2 else B+2)
    if not swim:
     rec(x,y-2,6,3,W+1);rec(x,y-2,5,1,C+7)
    else:rec(x,y,6,1,S+4)
   for i in [-1,1]:
    x=-2+i*(7+bool(frame));y=-15+(frame-1)*i
    rec(x,y,4,8,S+5);rec(x+1,y+4,3,4,S+7)
    if not swim:rec(x,y-1,4,5,T+3);rec(x,y+3,4,1,T+6)
   rec(-6,-18,13,12,T+2);rec(-4,-18,10,11,T+5);rec(-2,-20,6,4,S+6)
   if style==0:
    rec(-6,-10,13,5,B+2);rec(-3,-14,9,8,B+3)
    for x in [-3,4]:rec(x,-18,2,6,B+2);point(x,-14,Y+5)
    rec(-1,-11,5,2,B+4)
   if style==1:
    rec(-6,-9,13,3,B+2);rec(-4,-8,10,2,B+3)
    for j in [-15,-12]:rec(-4,j,10,1,C+8)
   if style==2:
    poly([(-5,-12),(5,-12),(8,-5),(-8,-5)],B+3)
    rec(-6,-12,13,2,Y+4);rec(-2,-9,3,5,B+4)
   if swim:
    rec(-6,-18,13,5,S+6)
    if style==3:
     for x in [-5,4]:rec(x,-18,2,7,T+5)
     rec(-6,-13,13,2,C+8);rec(-5,-8,12,2,T+3)
    else:
     rec(-6,-15,13,6,S+7);rec(-6,-10,13,5,T+3);rec(-6,-10,13,1,C+7)
   save('look'+str(style)+str(frame),True,False)
def icons():
 def begin():new(26,26)
 def done(name):save(name,True,False)
 begin()
 for i in range(8):
  x=round(cos(i*pi/4)*9);y=round(sin(i*pi/4)*9)
  rec(x-1,y-1,3,3,Y+3)
 el(0,0,7,7,Y+1);el(0,-1,6,6,Y+4);el(-1,-2,5,4,Y+5);rec(-4,-4,3,2,C+8);done('sun')
 begin();el(0,0,9,10,Y+1);el(0,-1,9,9,Y+4);el(0,-1,7,7,Y+2);el(1,0,6,6,Y+4)
 rec(-1,-5,3,10,Y+2);rec(-2,-4,3,7,Y+6);rec(-6,-7,4,2,Y+7);done('coin')
 begin()
 poly([(-10,-6),(-4,-9),(4,-9),(10,-6),(8,0),(6,-1),(6,9),(-6,9),(-6,-1),(-8,0)],B+2)
 poly([(-10,-6),(-4,-9),(4,-9),(10,-6),(8,-2),(5,-3),(5,6),(-6,6),(-6,-3),(-9,-2)],B+4)
 rec(-6,-4,9,9,B+5);rec(-4,-9,9,2,B+2);rec(-2,-9,5,3,C+7)
 rec(1,-2,3,3,C+7);rec(-6,6,12,1,C+8);done('shirt')
 begin()
 poly([(-10,6),(3,-7),(7,-3),(-6,10)],W+3)
 for i in [0,1,2]:line(-9+i,6+i,3+i,-6+i,W+5 if i!=1 else W+7)
 poly([(-5,-8),(1,-10),(10,-1),(5,4),(-2,-3),(0,-5)],B+1)
 poly([(-5,-8),(1,-10),(9,-2),(5,1),(-1,-6)],B+3)
 line(0,-9,8,-1,B+7);line(6,2,10,-2,B+5);done('hammer')
 begin()
 rec(-8,-8,17,18,W+4);rec(-6,-6,13,14,C+7);rec(-4,-10,9,5,W+2);rec(-3,-9,7,3,Y+4)
 for y in [-2,2,6]:
  rec(-1,y,6,1,W+3);rec(-5,y-1,2,2,G+3)
 done('list')
 begin()
 for x,y,c in [(4,-2,T),(-4,1,R)]:
  el(x,y+6,6,5,D);el(x,y+6,5,4,c+3);el(x,y+5,4,2,c+5)
  el(x,y-3,6,6,D);el(x,y-3,5,5,W+3 if x<0 else W+6);el(x,y-2,4,3,S+6)
  rec(x-2,y-3,1,2,D);rec(x+2,y-3,1,2,D)
 done('friends')
 begin()
 poly([(-9,-5),(-4,-9),(0,-5),(4,-9),(9,-5),(9,0),(0,9),(-9,0)],R+1)
 for x in [-4,4]:el(x,-3,5,5,R+4)
 poly([(-9,-2),(9,-2),(0,6)],R+4);rec(-6,-6,3,2,C+8);done('heart')
 begin()
 poly([(0,-10),(7,-10),(2,-2),(9,-2),(-5,10),(-2,2),(-8,2)],Y+2)
 poly([(0,-10),(5,-10),(-1,0),(5,0),(-4,7),(0,0),(-6,0)],Y+5);done('energy')
 begin()
 el(0,3,9,7,W+3);el(0,1,9,7,Y+3);el(-1,-1,8,6,Y+5)
 for x in [-4,0,4]:line(x-1,-5,x+1,-1,W+4)
 done('food')
 begin()
 for i in range(8):
  x=round(cos(i*pi/4)*8);y=round(sin(i*pi/4)*8)
  rec(x-2,y-2,5,5,W+3)
 el(0,0,8,8,W+3);el(0,-1,7,7,W+5);el(0,0,4,4,W+1);el(0,0,3,3,C+6);done('gear')
 begin()
 rec(-7,-2,15,10,W+3);rec(-6,-3,13,10,C+6);rec(-2,1,5,7,W+3)
 poly([(-10,-1),(0,-10),(10,-1),(8,1),(0,-6),(-8,1)],R+3);done('house')
if __name__=='__main__':
 house();furniture();people();icons()
 from extra import extras
 extras()
 open('sprites.js','w').write('const sprites='+json.dumps(assets)+', ramps='+json.dumps(ramps)+';')

