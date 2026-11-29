"""Bake clothed, skinned people from the CC0 MPFB body and deform weights."""
import bpy, sys, os, math, base64, struct, json
from collections import defaultdict
from pathlib import Path
from mathutils import Vector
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

def pack(code,vals):
    return base64.b64encode(struct.pack('<'+str(len(vals))+code,*vals)).decode()
def smooth(a,b,x):
    t=max(0,min(1,(x-a)/(b-a))); return t*t*(3-2*t)
def scene_co(v): return Vector((v.x,v.z,-v.y))
def avg(values): return sum(values)/len(values)

# Body-root, arm sections left/right, leg sections left/right.
zones={'pelvis':0,'spine_01':0,'spine_02':0,'spine_03':0,'neck_01':0,'head':0,'Root':0}
rest=[(Vector((0,0,0)),Vector((0,1,0)))]
for sign,suffix in [(-1,'r'),(1,'l')]:
    i=len(rest)
    shoulder=Vector((sign*.152,1.170,.002)); elbow=Vector((sign*.187,.972,.014))
    wrist=Vector((sign*.179,.790,.051)); palm=wrist+(wrist-elbow).normalized()*.064
    rest += [(shoulder,elbow),(elbow,wrist),(wrist,palm)]
    zones.update({'clavicle_'+suffix:0,'upperarm_'+suffix:i,'lowerarm_'+suffix:i+1,'hand_'+suffix:i+2})
    for finger in ('index','middle','thumb','ring','pinky'):
        for k in (1,2,3): zones[f'{finger}_0{k}_{suffix}']=i+2
for sign,suffix in [(-1,'r'),(1,'l')]:
    i=len(rest); hip=Vector((sign*.075,.790,.006)); ankle=Vector((sign*.0825,.061,0))
    ray=(ankle-hip); L=ray.length; ray.normalize(); along=(.391**2-.376**2+L**2)/(2*L)
    knee=hip+ray*along; bend=(.391**2-along**2)**.5;knee.y+=ray.z*bend;knee.z-=ray.y*bend
    rest += [(hip,knee),(knee,ankle),(ankle,ankle+Vector((0,-.055,.125)))]
    zones.update({'thigh_'+suffix:i,'calf_'+suffix:i+1,'foot_'+suffix:i+2,'ball_'+suffix:i+2})
names=('','upperarm_r','lowerarm_r','hand_r','upperarm_l','lowerarm_l','hand_l',
       'thigh_r','calf_r','foot_r','thigh_l','calf_l','foot_l')
variants={
    'resident':(.58,0,0,.19,'skirt'), 'lin':(.49,0,0,.055,'trouser'),
    'amina':(.46,0,0,.24,'skirt'), 'ravi':(.55,1,0,.50,'trouser'),
    'clara':(.48,0,.31,.10,'skirt'), 'passer':(.59,1,.08,.07,'trouser'),
    'lin-child':(.22,0,0,.055,'shorts'), 'amina-child':(.22,0,0,.24,'shorts'),
    'ravi-child':(.22,1,0,.50,'shorts'), 'clara-child':(.22,0,.25,.10,'shorts'),
    'ravi-uniform':(.51,1,0,.02,'uniform'), 'passer-uniform':(.59,1,.03,.015,'uniform'),
}
r={}
for key,(age,sex,western,african,outfit) in variants.items():
    ob=HumanService.create_human()
    for k,v in {'african':african,'asian':1-western-african,'caucasian':western,'gender':sex,'age':age}.items():
        HumanObjectProperties.set_value(k,v,entity_reference=ob)
    TargetService.reapply_macro_details(ob)
    for md in list(ob.modifiers):
        if md.type=='MASK':ob.modifiers.remove(md)
    bpy.context.view_layer.update()
    body=[p.vertices[:] for p in ob.data.polygons if max(p.vertices)<13380]
    assert len(body)>10000
    evaluated=ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    raw=[scene_co(v.co) for v in evaluated.data.vertices]
    rig=HumanService.add_builtin_rig(ob,'game_engine')
    dictnames={g.index:zones.get(g.name,0) for g in ob.vertex_groups}
    ends={}
    for i in range(1,len(rest)):
        b=rig.data.bones[names[i]]
        a,e=scene_co(b.head_local),scene_co(b.tail_local)
        if i in (3,6):e=scene_co(rig.data.bones['middle_02_'+names[i][-1]].head_local)
        d=(e-a).normalized();s,t=rest[i];delta=t-s
        ratio=(delta.length/(e-a).length) if i not in (3,6,9,12) else (.78 if i in (3,6) else 1.)
        ends[i]=(a,d,s,ratio,d.rotation_difference(delta.normalized()))
    pelvis=scene_co(rig.data.bones['pelvis'].head_local)
    shoulder=scene_co(rig.data.bones['upperarm_l'].head_local)
    neck=scene_co(rig.data.bones['neck_01'].head_local)
    depth=max(abs(shoulder.z-pelvis.z),.06)
    bscale=(.152/abs(shoulder.x),(.1+1.17-.79)/(neck.y-pelvis.y),.85 if age>.3 else 1.03)
    origin=Vector((0,.79,.006))
    def weights(i):
        acc=defaultdict(float)
        for g in ob.data.vertices[i].groups:
            if g.group in dictnames: acc[dictnames[g.group]]+=g.weight
        if not acc:return [(0,1.)]
        a=sorted(acc.items(),key=lambda kv:kv[1],reverse=True)[:4]
        return [(j,b/sum(k for _,k in a)) for j,b in a]
    def transform(p,i):
        if i==0:return Vector(((p.x-pelvis.x)*bscale[0],(p.y-pelvis.y)*bscale[1],(p.z-pelvis.z)*bscale[2]))+origin
        a,d,t,ratio,q=ends[i]
        rel=p-a
        x=rel.dot(d)
        lateral=(rel-d*x)
        scale=(min(1.10,max(.84,bscale[0])) if age>.3 else min(1.40,max(1.0,bscale[0])))
        if i in (3,6): scale*=.78
        if i in (9,12):
            # Length of the naturally bare child's foot is slightly shorter.
            scale*=.92 if outfit=='shorts' else 1.04
        return t + q @ (d*(x*ratio)+lateral*scale)
    ws={}; baked={}
    for i in {i for p in body for i in p}:
        w=weights(i); ws[i]=w
        baked[i]=sum((transform(raw[i],bon)*v for bon,v in w),Vector())
    # Garment panels follow the real shoulder and arm topology. A continuous
    # human mesh supplies exposed feet, shins, neck and individual fingers.
    def garment(p, w):
        x,y,z=p
        upper=sum(k for i,k in w if i in (1,4))
        arm=sum(k for i,k in w if 1<=i<=6)
        if y>.74 and (arm<.65 or (upper>.48 and y>1.040)):
            # V-neck opening under the visible head and throat.
            return 1
        if arm>.44:return 0
        if outfit=='shorts': return 2 if .455<y<.775 else 0
        if outfit=='skirt':return 0
        if y>.108:return 2
        return 3
    dressed=[]; seam=defaultdict(set)
    for f in body:
        pts=[baked[i] for i in f]; c=sum(pts,Vector())/len(pts)
        arm=sum(k for i in f for j,k in ws[i] if 1<=j<=6)/len(f)
        if c.y>1.252 and arm<.55:continue
        if outfit=='skirt' and .520<c.y<.746 and arm<.45:continue
        meanweights=defaultdict(float)
        for i in f:
            for j,k in ws[i]:meanweights[j]+=k/len(f)
        g=garment(c,meanweights.items());dressed.append((f,pts,g))
        for i in f:seam[i].add(g)
    xyz=[]; skin=[]; quality=[]; indices=[]; refs={}
    def add(p,w,g,fold):
        idx=len(xyz)//3; xyz.extend(p)
        total=0; packed=[]
        for j,k in w[:4]: packed.extend((j,round(k*255)));total+=packed[-1]
        packed[1]+=255-total
        skin.extend(packed+[0]*(8-len(packed)));quality.extend((g,round(max(0,min(1,fold))*255)))
        return idx
    for f,points,g in dressed:
        got=[]
        for i,p in zip(f,points):
            ix=(i,g)
            if ix not in refs:
                x,y,z=p
                ripple=.54+.17*math.sin(x*51+y*41+math.sin(z*19))+.075*math.sin(z*91-y*74)
                offset=Vector((0,0,0))
                if g in (1,2,3):
                    side=1 if x>=0 else -1
                    armw=sum(k for j,k in ws[i] if 1<=j<=6)
                    norm=Vector((x-(side*.075 if g in (2,3) else side*.175*armw),0,z-.006))
                    if norm.length>.001:norm.normalize()
                    gap=(.008+.006*ripple) if g==1 else (.011+.006*ripple if g==2 else .010)
                    if g==3 and y<.019:offset.y=-.009
                    offset+=norm*gap
                    if g==2 and outfit=='shorts' and .46<y<.52:offset+=norm*.012
                    if g==1 and .762<y<.82:offset+=norm*.007
                refs[ix]=add(p+(offset if len(seam[i])==1 else offset*0),ws[i],g,ripple)
            got.append(refs[ix])
        for v in range(1,len(got)-1):indices.extend((got[0],got[v],got[v+1]))
    if outfit=='skirt':
        start=len(xyz)//3; n=56
        for layer in range(15):
            a=layer/14; y=.762-.266*a
            for k in range(n+1):
                t=math.tau*k/n; x=math.sin(t); z=math.cos(t)
                pleat=(.004+ .012*a)*(.65*math.sin(t*(8 if key=='clara' else 5))+.35*math.cos(11*t+a*4))
                point=Vector((x*(.138+.057*a+pleat),y+(.008*math.sin(t*3.5))*a**4,z*(.096+.036*a+pleat)))
                side=7 if x<0 else 10
                fit=.46*a*(.45+.55*abs(x))
                add(point,[(0,1-fit),(side,fit)],2,.55+pleat*17)
                i=start+layer*(n+1)+k
                if layer and k:indices.extend((i-n-2,i-n-1,i,i-n-2,i,i-1))
    assert len(xyz)//3<65536 and len(xyz)//3>4000
    r[key]={'p':pack('h',[round(x*10000) for x in xyz]),'i':pack('H',indices),'s':pack('B',skin),'q':pack('B',quality)}
    print(key,len(xyz)//3,len(indices)//3,flush=True)
    bpy.data.objects.remove(ob,do_unlink=True);bpy.data.objects.remove(rig,do_unlink=True)
out={'rest':[[list(a),list(b)] for a,b in rest],'figures':r}
Path('public/assets/full-cast.js').write_text('export default '+json.dumps(out,separators=(',',':'))+';\n')
