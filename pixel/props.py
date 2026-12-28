"""Special Hearthside objects without model files."""
from palette_forge import *

new(100,80,50,54)
for x in range(-4,4):
 for y in range(-4,4):
  top(x*5,y*5,5,5,0,[C+7,R+5,R+3][(x%2)+(y%2)])
for x in range(-19,20,4):
 edge((x,20,0),(x,22,0),C+7)
 edge((20,x,0),(22,x,0),C+7)
save('prop-picnic-blanket',True,False)

new(100,80,50,54)
for i in [-1,1]:
 line(0,-17,i*19,-24,W+3)
 line(i*15,-22,i*16,-28,W+3)
for y,r in [(-8,12),(-21,9),(-32,8)]:
 el(0,y,r,r-2,B+5)
 el(-1,y-1,r-1,r-3,B+8)
for x in [-2,4]:rec(x,-34,2,2,D)
for y in [-21,-17,-11]:el(2,y,1,1,D)
poly([(2,-31),(3,-29),(9,-30)],Y+2)
rec(-8,-27,17,3,R+3);rec(-6,-24,4,8,R+4)
rec(-9,-39,18,3,B+1);rec(-6,-46,12,8,B+1);rec(-6,-41,12,2,R+3)
save('prop-snowman',True,False)

new(100,80,50,54)
for x,y,k in [(0,-10,8),(-3,-8,3),(2,-3,8)]:line(x,y,k,2,W+4)
line(0,-19,-6,-10,W+1);line(-6,-10,7,0,W+1)
for x,y in [(-5,-10),(3,-3)]:rec(x-2,y-2,5,3,T+4)
pts=[(-3,-42),(13,-34),(0,-16),(-13,-30)]
for i in range(4):poly([pts[i],pts[(i+1)%4],(0,-31)],[R+3,Y+5,T+4,B+4][i])
line(-3,-42,0,-16,C+7);line(13,-34,-13,-30,C+7)
save('prop-kite',True,False)

new(100,80,50,54)
el(0,-5,8,7,W+4);el(-2,-6,5,6,W+5)
el(0,-12,7,3,W+6);el(0,-12,6,2,W+1)
rec(-7,-6,15,2,T+6);rec(-6,-3,13,1,W+7)
save('prop-pot-handmade',True,False)
