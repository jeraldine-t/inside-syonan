"""Build six watertight front-to-profile head surfaces with Blender's constrained Delaunay tessellation.

Run after sculpt_heads.py. MediaPipe's 468 original facial vertices and original
triangle connectivity are preserved. Only the surrounding scalp/throat is remeshed.
"""
import base64,json,struct,math
from pathlib import Path
from mathutils import Vector,geometry
from collections import Counter,defaultdict
from math import pi,sin,cos,atan2,exp

assets=Path('public/assets')
shared=json.loads((assets/'head-blender.js').read_text()[len('export default '):].strip()[:-1])
fit=json.loads(Path('model/fitted_portraits.json').read_text())
canon=[tuple(int(item.split('/')[0])-1 for item in ln.split()[1:]) for ln in Path('model/reference/canonical_face_model.obj').read_text().splitlines() if ln.startswith('f ')]
edges=Counter(tuple(sorted((t[i-1],t[i]))) for t in canon for i in range(3))
adj=defaultdict(list)
for (a,b),n in edges.items():
    if n==1:adj[a].append(b);adj[b].append(a)
border=[];cur=min(adj);prev=-1
while cur not in border:
    border.append(cur)
    prev,cur=cur,next(n for n in adj[cur] if n!=prev)
def point_info(pt,polygon):
    x,y=pt;inside=False;dist=100;nearest=None
    for i,a in enumerate(polygon):
        b=polygon[(i+1)%len(polygon)]
        dx,dy=b.x-a.x,b.y-a.y;ratio=min(1,max(0,((x-a.x)*dx+(y-a.y)*dy)/max(1e-9,dx*dx+dy*dy)))
        q=a.lerp(b,ratio);d=(pt-q).length
        if d<dist:dist=d;nearest=(i,ratio,q)
        if (a.y>y)!=(b.y>y) and x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x:inside=not inside
    return inside,dist,nearest
# Clean head silhouette without any intersecting frontal shells.
rings=[(-.193,.029,.03,-.013),(-.174,.049,.039,-.014),(-.157,.052,.044,-.015),(-.139,.050,.043,-.012),(-.129,.052,.049,-.007),(-.119,.056,.060,.001),(-.104,.062,.069,.005),(-.083,.071,.077,.004),(-.058,.078,.082,0),(-.032,.082,.087,-.004),(-.006,.085,.091,-.006),(.019,.086,.092,-.007),(.045,.086,.093,-.009),(.065,.082,.089,-.010),(.086,.069,.076,-.011),(.103,.053,.064,-.011),(.115,.035,.044,-.011),(.122,.009,.011,-.011),(.123,.001,.001,-.011)]
def shell(theta,y):
    i=next((i for i in range(len(rings)-1) if y<=rings[i+1][0]),len(rings)-2)
    lo,hi=rings[i:i+2];t=min(1,max(0,(y-lo[0])/(hi[0]-lo[0])))
    w,d,z=[lo[k]+t*(hi[k]-lo[k]) for k in (1,2,3)]
    rr=(((abs(theta)-1.63)/.33)**2+((y+.021)/.032)**2)**.5
    ear=.010*exp(-((rr-.62)/.37)**2)+.005*exp(-rr*rr)-.005*exp(-((abs(theta)-1.53)/.13)**2-((y+.026)/.018)**2)
    return Vector(((w+ear)*sin(theta),y,z+d*cos(theta)))
def base_uv(xyz):
    x,y,z=xyz
    # Existing wraps use original, unlowered Y for the photographed hairline.
    lo,hi=-.122,.136
    for _ in range(12):
        by=(lo+hi)*.5;k=max(0,min(1,(by-.048)/.088))
        if by-.013*k*k*(3-2*k)>y:hi=by
        else:lo=by
    return ((atan2(x,z+.005)/pi+1)*.5,max(0,min(1,((lo+hi)*.5+.122)/.258)))
def b64(fmt,nums):return base64.b64encode(struct.pack('<%d%s'%(len(nums),fmt),*nums)).decode()
result={}
for name,p in fit.items():
    front=[Vector(v) for v in p['xyz'][:468]]
    # Angular coordinates unwrap around the nape, away from the facial seam.
    def plane(xyz):return Vector((atan2(xyz.x,xyz.z+.005)/pi,xyz.y*3.6))
    outline=[plane(front[k]) for k in border]
    sites=list(outline);ids=list(border);coords=list(front);fore=list(p['uv_image'][:468])
    weight=[1.]*468
    from math import atan2
    for k,v in enumerate(front):
        theta=abs(atan2(v.x,v.z+.005))
        frac=min(1,max(0,(theta-.44)/.58))
        weight[k]=1-frac*frac*(3-2*frac)
        if k in border:weight[k]*=.28
    face_uv=[base_uv(v) for v in front]
    for row in range(42):
        y=-.193+.316*row/41
        for col in range(65):
            a=pi*(2*col/64-1);pt=Vector((a/pi,y*3.6))
            inside,dist,near=point_info(pt,outline)
            if inside or dist<.044:continue
            loc=shell(a,y)
            # Blend nearby supporting loops toward the measured silhouette
            # so temple, cheeks and mandibular angle continue without a crease.
            i,k,q=near;measured=front[border[i]].lerp(front[border[(i+1)%len(border)]],k)
            correction=measured-shell(q.x*pi,q.y/3.6)
            soft=max(0,1-dist/.32);loc+=correction*(soft*soft*(3-2*soft))
            # Release the frontal jaw correction smoothly as it meets the neck.
            jaw_blend=max(0,min(1,(y+.164)/.060))
            loc.x-=correction.x*(soft*soft*(3-2*soft))*(1-jaw_blend)*.80
            # Ease the side/back cranium into the measured facial outline.
            # Keep landmarked eyes, lips and nose strictly unchanged.
            side=max(0,min(1,(abs(a)-.42)/.98)); away=max(0,min(1,(dist-.04)/.20))
            volume=side*away*max(0,min(1,(y+.13)/.07))
            loc.x*=1-.045*volume
            loc.z*=1-.055*volume
            sites.append(pt);ids.append(len(coords));coords.append(loc)
            fore.append(list(Vector(fore[border[i]]).lerp(Vector(fore[border[(i+1)%len(border)]]),k)));weight.append(0)
            u=(a/pi+1)*.5;face_uv.append((u,base_uv(loc)[1]))
    boundary=[(i,(i+1)%len(border)) for i in range(len(border))]
    vv,ee,ff,orig,_,_=geometry.delaunay_2d_cdt(sites,boundary,[],0,1e-7,True)
    triangles=list(canon)
    for f in ff:
        center=sum((vv[i] for i in f),Vector((0,0)))/len(f)
        if point_info(center,outline)[0]:continue
        if len(f)!=3 or any(not orig[i] for i in f):raise ValueError('Unexpected tessellation vertex')
        triangles.append(tuple(ids[orig[i][0]] for i in f))
    packed={}
    packed['p']=b64('h',[round(c*100000) for v in coords for c in v])
    packed['uv']=b64('H',[round(c*65535) for v in face_uv for c in v])
    packed['front']=b64('H',[round(c*65535) for x,y in fore for c in (x,1-y)])
    packed['blend']=b64('B',[round(w*255) for w in weight])
    packed['i']=b64('H',[c for t in triangles for c in t])
    result[name]=packed
    print(name,len(coords),len(triangles))
(assets/'heads-fitted.js').write_text('export default '+json.dumps(result,separators=(',',':'))+';\n')
