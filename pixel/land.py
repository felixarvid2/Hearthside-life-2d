from palette_forge import *
from math import sin,cos
def leafball(x,y,w,b):
    el(x,y,w,w*2//3,b)
    for i in range(w*4):
        t=i*2.4;f=rng.random()**.5
        a=round(cos(t)*w*f);v=round(sin(t)*w*.67*f)
        level=max(1,min(6,round(3-v*3/w-a/w+rand(-1,1))))
        el(x+a,y+v,rand(2,5),rand(2,4),b+level)
        for j in range(3):
            u=x+a+rand(-4,3);q=y+v-rand(1,4)
            rec(u,q,rand(1,3),2,b+level+1);point(u+2,q-1,b+level+1)
new(512,512)
rec(-256,-256,512,512,G+5)
for _ in range(1800):
    x=rand(-250,249);y=rand(-250,249)
    el(x,y,rand(3,14),rand(1,6),pick([G+6,G+4,G+5]))
for i in range(5800):
    x=rand(-251,250);y=rand(-251,250);c=pick([G+4,G+3,G+6,G+7])
    rec(x,y,rand(1,4),1,c);point(x+2,y-1,c)
    if i%4==0:line(x-1,y,x-2,y-2,c);line(x,y,x+1,y-3,c)
    if i%21==0:blossom(x,y,pick([C+7,Y+4,R+4]))
save('meadow')
for i in range(5):
    new(116,130,58,115)
    el(0,0,35,10,G+2);el(0,0,23,7,G+1)
    rec(-6,-46,13,44,W+2);rec(-5,-44,7,43,W+4)
    for j in [-1,1]:
        poly([(j*5,-1),(j*12,0),(j*4,-12)],W+2)
        poly([(0,-18),(j*24,-42),(j*18,-43),(0,-31)],W+3)
    for u,v,w in [(0,40,33),(-22,41,20),(21,43,22),(-4,54,30),(16,63,18),(-15,64,22),(1,78,19)]:
        leafball(u,-v,w,F if i%2 else L)
        if i==2:
            for _ in range(3):
                x=u+rand(-w,w);y=-v+rand(0,9)
                el(x,y,3,3,R);el(x,y-1,2,2,R+3);rec(x-1,y-2,2,1,Y+6);line(x,y-3,x+2,y-5,G+3)
    save('tree'+str(i),False,False)
    new(60,48,30,40);el(0,0,21,6,G+3);leafball(0,-12,16,L)
    for k in range(9):blossom(rand(-15,15),rand(-22,-4),[C+7,R+4,Y+5,R+5,C+7][i])
    save('bush'+str(i),False,False)
