from palette_forge import *
def extras():
 for kind in ['wall','window','door']:
  new(80,100,40,75)
  box(-18,-3,36,6,0,49,W+7,C+5,W+4,W+1)
  for z in range(0,48,8):edge((-18,3,z),(18,3,z),C+4)
  for x in [-18,15]:box(x,-3,3,7,0,50,W+7,W+4,W+3,W+1)
  board(-18,-4,36,8,47,3)
  board(-18,-4,36,8,1,4)
  if kind=='door':
   box(-13,3,26,2,0,42,W+7,W+3,W+2,W+1)
   for z in [3,23]:
    box(-10,5,20,1,z,16,W+5,W+4,W+3,W+2)
    edge((-8,6,z+2),(8,6,z+2),W+6)
   el(*P(9,7,19),2,2,W+1);el(*P(9,7,20),1,1,Y+4)
  if kind=='window':
   box(-13,3,26,1,14,27,W+7,W+3,W+2,W+1)
   for x in [-11,1]:
    for z in [16,28]:
     face(B+6,(x,4,z),(x+10,4,z),(x+10,4,z+11),(x,4,z+11))
     edge((x+1,4,z+2),(x+7,4,z+9),B+8)
   board(-14,4,28,4,13)
  save(kind)
 new(100,100,50,62)
 for x in [-12,8]:
  for y in [-22,18]:board(x,y,5,5,0,5)
 box(-14,-24,28,48,4,11,C+8,C+6,C+4,W+1)
 box(-16,-26,32,52,15,4,C+8,C+7,C+5,W+1)
 top(-13,-23,26,46,19,A+2);top(-11,-21,24,44,19,A+5)
 for i in range(45):
  x=rand(-10,10);y=rand(-20,20)
  rec(*P(x,y,19),3,1,A+7)
 for i in range(10):
  x=rand(-10,10);y=rand(10,20)
  el(*P(x,y,20),2,1,B+8)
 rec(25,-44,3,14,B+2);rec(18,-45,10,3,B+3);rec(18,-44,3,6,B+3);rec(19,-45,7,1,B+7)
 save('tub',True)
 new(26,26)
 el(0,0,9,9,Y+3);el(0,-1,8,8,Y+6);el(4,-4,8,8,0)
 rec(5,-6,1,5,Y+5);rec(3,-4,5,1,Y+5);save('moon',True,False)

