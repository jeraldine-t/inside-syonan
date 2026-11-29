"""Create the runtime anatomical head meshes using CC0 MPFB assets in Blender.
Run with the MPFB Blender extension enabled and MPFB_BASE_OBJ pointing at its
data/3dobjs/base.obj. Coordinates are in metres, Three.js Y up, local +Z front.
"""
import bpy, sys, json, os, math, base64, struct
from pathlib import Path
from collections import defaultdict, Counter
from mathutils import Vector
from mathutils.kdtree import KDTree

if os.environ.get('MPFB_DEV_SOURCE'):
    sys.path.insert(0,os.environ['MPFB_DEV_SOURCE'])
    import mpfb
    old=bpy.utils.extension_path_user
    bpy.utils.extension_path_user=lambda p,*a,**kw: os.environ['MPFB_DEV_DATA'] if p=='mpfb' else old(p,*a,**kw)
    import addon_utils
    addon_utils.enable('mpfb',default_set=True)
from mpfb.services.humanservice import HumanService
from mpfb.services.targetservice import TargetService
from mpfb.entities.objectproperties import HumanObjectProperties

groups=defaultdict(list)
for line in Path(os.environ['MPFB_BASE_OBJ']).read_text().splitlines():
    q=line.split()
    if not q: continue
    if q[0]=='g': group=q[1]
    if q[0]=='f':groups[group].append(tuple(int(a.split('/')[0])-1 for a in q[1:]))
body=groups['body']
eyegroups=[{i for face in groups['helper-'+side+'-eye'] for i in face} for side in ('r','l')]
fitted=json.loads(Path('model/fitted_portraits.json').read_text())
ids={'resident':(.58,0.,0.,.19),'lin':(.49,0.,0.,.055),'amina':(.46,0.,0.,.24),
     'ravi':(.55,1.,0.,.50),'clara':(.48,0.,.31,.10),'passer':(.59,1.,.08,.07)}
def smooth(x,a,b):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def mean(vals):return sum(vals)/len(vals)
def pack(code,vals):return base64.b64encode(struct.pack('<'+str(len(vals))+code,*vals)).decode()
result={}
for key,(age,gender,caucasian,african) in ids.items():
    for child in (False,True):
        if child and key not in ('lin','amina','ravi','clara'):continue
        ob=HumanService.create_human()
        for k,v in {'african':african,'asian':1-caucasian-african,'caucasian':caucasian,'gender':gender,'age':.22 if child else age}.items():
            HumanObjectProperties.set_value(k,v,entity_reference=ob)
        TargetService.reapply_macro_details(ob)
        for mod in list(ob.modifiers):
            if mod.type=='MASK':ob.modifiers.remove(mod)
        bpy.context.view_layer.update()
        mesh=ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        raw=[v.co.copy() for v in mesh.vertices]
        # MPFB's unmasked topology remains stable across macro shape changes.
        assert len(raw)==19158,len(raw)
        eye_raw=[sum((raw[i] for i in e),Vector())/len(e) for e in eyegroups]
        eye_z=mean([e.z for e in eye_raw])
        eye_span=abs(eye_raw[0].x-eye_raw[1].x)
        body_ids={i for face in body for i in face}
        crown=max(raw[i].z for i in body_ids)
        stand=(crown-eye_z)/.119
        zoff=.065+mean([e.y for e in eye_raw])
        low=eye_z-.194*stand
        face=[f for f in body if all(raw[i].z>=low for i in f)]
        used=sorted({i for f in face for i in f})
        # Map MPFB in-world positions to the current collar and proportions.
        xpos=.066/eye_span
        def xyz(q):
            x,y,z=q
            vertical=(z-eye_z)/stand+.010
            x,z=x*xpos,-y+zoff
            # The full-body MPFB mesh contains shoulders below the neck.
            # Taper only this section to meet the tailored exhibit collar.
            neck=1-smooth(vertical,-.151,-.122)
            x=x*(1-neck)+(max(-.043,min(.043,x*.65)))*neck
            z=z*(1-neck)+max(-.051,min(.024,z*.64-.006))*neck
            return (x,vertical,z)
        points={i:xyz(raw[i]) for i in used}
        mapped=[tuple(v) for v in fitted[key]['xyz'][:468]]
        front_uv=fitted[key]['uv_image']
        front_uv=[(u,1-v) for u,v in front_uv]
        tree=KDTree(len(mapped))
        for j,(x,y,z) in enumerate(mapped): tree.insert(Vector((x,y,0)),j)
        tree.balance()
        # Find the eye aperture boundary loops in the full-resolution topology.
        edges=Counter(tuple(sorted((a,b))) for poly in face for a,b in zip(poly,(*poly[1:],poly[0])))
        frontier=defaultdict(set)
        for (a,b),cnt in edges.items():
            if cnt==1:
                frontier[a].add(b);frontier[b].add(a)
        remaining=set(frontier); apertures=[]
        while remaining:
            cur=[remaining.pop()]; comb=set(cur)
            for j in cur:
                for k in frontier[j]-comb:
                    comb.add(k);cur.append(k);remaining.discard(k)
            center=sum((Vector(points[j]) for j in comb),Vector())/len(comb)
            if .014<abs(center.x)<.059 and -.013<center.y<.042 and center.z>.052 and len(comb)>=6:
                start=next(iter(comb)); ordered=[start];last=None
                while len(ordered)<len(comb):
                    candidates=frontier[ordered[-1]]-set(ordered)
                    if not candidates: break
                    ordered.append(next(iter(candidates)))
                if len(ordered)==len(comb):apertures.append((ordered,center))
        indices={i:j for j,i in enumerate(used)}
        pos=[points[j] for j in used]
        triangles=[]
        for f in face:
            for j in range(1,len(f)-1):triangles.extend(indices[i] for i in (f[0],f[j],f[j+1]))
        for loop,c in apertures:
            # A shallow, curved eye insert takes the registered photographic iris.
            # Both it and the eyelid rim move with the same expression field.
            c.z+=.002
            idx=len(pos);pos.append(tuple(c))
            for a,b in zip(loop,(*loop[1:],loop[0])):
                pa,pb=Vector(points[a]),Vector(points[b])
                if (pa-c).cross(pb-c).z<0:a,b=b,a
                triangles.extend([idx,indices[a],indices[b]])
        def texture(q):
            x,y,z=q
            ang=math.atan2(x,z+.005)
            v=max(0,min(1,(y+.122)/.258))
            # Soft boundaries: side and back use the photographed profile atlas;
            # the frontal identity fades off before the pinna and chin.
            w=(1-smooth(abs(ang),.56,1.025))*smooth(y,-.107,-.081)*(1-smooth(y,.052,.076))*smooth(z,.030,.060)
            sy=y
            nearest=tree.find_n(Vector((x,sy,0)),6)
            weights=[(d+.0018)**-3.6 for _,_,d in nearest]
            f=[sum(front_uv[i][c]*k for (_,i,_),k in zip(nearest,weights))/sum(weights) for c in (0,1)]
            return ((ang/math.tau+.5,v),f,w)
        uv=[];front=[];blend=[]
        for q in pos:
            a,b,c=texture(q);uv.extend(a);front.extend(b);blend.append(c)
        # Preserve wrap continuity around the rear seam via per-face seam vertices.
        extra={}
        for j in range(0,len(triangles),3):
            t=triangles[j:j+3]
            if max(uv[2*i] for i in t)-min(uv[2*i] for i in t)>.52:
                for k,i in enumerate(t):
                    if uv[2*i]<.5:
                        if i not in extra:
                            extra[i]=len(pos);pos.append(pos[i])
                            uv.extend((uv[2*i]+1,uv[2*i+1]));front.extend(front[2*i:2*i+2]);blend.append(blend[i])
                        triangles[j+k]=extra[i]
        name=key+('-child' if child else '')
        result[name]={'p':pack('h',[round(k*100000) for a in pos for k in a]),
          'uv':pack('H',[round(max(0,min(1.5,k))/1.5*65535) for k in uv]),
          'front':pack('H',[round(max(0,min(1,k))*65535) for k in front]),
          'blend':pack('B',[round(k*255) for k in blend]),'i':pack('H',triangles),
          'eyes':[list(xyz(a)) for a in eye_raw]}
        print(name,len(pos),len(triangles)//3,'eye inserts',len(apertures),result[name]['eyes'],flush=True)
        bpy.data.objects.remove(ob,do_unlink=True)
Path('public/assets/anatomical-cast.js').write_text('export default '+json.dumps(result,separators=(',',':'))+';\n')
