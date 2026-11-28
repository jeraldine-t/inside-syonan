"""Original prop artwork and tileable material studies for the composite kitchen."""
import math, random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
random.seed(1942)
root=Path(__file__).parent
rng=np.random.default_rng(1942)
def field(w,h):
    return np.asarray(Image.fromarray(rng.integers(0,255,(h,w),dtype=np.uint8)).resize((512,512),Image.Resampling.BICUBIC)).astype(float)/255-.5
y,x=np.mgrid[0:512,0:512]
wave=field(4,8)*9+field(16,12)*2
grain=field(8,160)*17+field(24,256)*12+field(4,60)*11+np.sin((y+wave)*.7)*3
fine=rng.normal(0,2,(512,512))
wood=np.clip(np.array([125,86,55])+((grain+fine)[:,:,None])*np.array([1,.84,.7]),0,255).astype('uint8')
im=Image.fromarray(wood); d=ImageDraw.Draw(im,'RGBA')
for i in range(180):
    px,py=random.randrange(512),random.randrange(512)
    d.line((px,py,px+random.randrange(4,90),py+random.choice([-1,0,1])),fill=(46,27,16,random.randrange(12,75)))
im.save(root/'timber.jpg',quality=86)
pat=field(5,5)*20+field(17,24)*9+field(64,64)*5+fine*1.6
Image.fromarray(np.clip([183,168,144]+pat[:,:,None],0,255).astype('uint8')).save(root/'plaster.jpg',quality=83)
W,H=640,282
im=Image.new('RGB',(W,H),(189,168,112)); d=ImageDraw.Draw(im)
olive=(88,88,58); dark=(61,67,48); rust=(130,98,68)
for margin in [7,10,17,21,26]:
    d.rectangle([margin,margin,W-margin-1,H-margin-1],outline=olive,width=2)
for j in range(52):
    t=j*12
    for py in (19,H-21):
        d.arc((t-12,py-7,t+12,py+7),0,360,fill=olive)
fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
def word(pos,txt,sz,fill=dark):
    d.text(pos,txt,font=ImageFont.truetype(fontpath,sz),fill=fill,anchor='mm')
for cx in (74,566):
    for ri in range(24,38,3): d.ellipse([cx-ri,62-ri,cx+ri,62+ri],outline=olive)
    word((cx,61),'10',29)
word((320,52),'THE JAPANESE GOVERNMENT',20)
word((320,194),'TEN DOLLARS',30)
word((320,233),'RECONSTRUCTION',15)
for bx,by,scale in [(290,165,1),(335,164,.8),(365,165,.67)]:
    top=(bx+int(7*scale),by-int(63*scale))
    d.polygon([(bx-4,by),(bx+4,by),(top[0]+2,top[1]),(top[0]-2,top[1])],fill=dark)
    for k in range(10):
        a=k*math.pi/6+.45
        dx,dy=math.cos(a)*49*scale,math.sin(a)*22*scale
        tip=(top[0]+dx,top[1]+dy)
        d.polygon([top,(top[0]+dx*.52-2,top[1]+dy*.42-9),tip,(top[0]+dx*.52+2,top[1]+dy*.42-3)],fill=olive)
for i in range(16000):
    px,py=random.randrange(W),random.randrange(H); c=im.getpixel((px,py)); v=random.randrange(-12,10); d.point((px,py),fill=tuple(max(0,min(255,n+v)) for n in c))
im.save(root/'note.jpg',quality=90)
# Woven bamboo wall panel with crossing split strips and occasional dark fibres.
weave=np.zeros((512,512,3),dtype=float)
for py in range(512):
    for px in range(512):
        u,v=(px+py)%512,(px-py)%512; a,b=u//16,v//16
        horizontal=(a+b)%4<2
        edge=(v if horizontal else u)%16
        shade=6*math.sin(edge/16*math.pi)-15*(edge<2)
        strip=(a*31+b*13)%19 if horizontal else (a*17+b*19)%15
        weave[py,px]=np.array([137,109,72])+shade+strip+fine[py,px]*1.6
Image.fromarray(np.uint8(np.clip(weave,0,255))).save(root/'woven.jpg',quality=87)
