"""Rebuild the exhibit head in Blender metres, unwrap it and export the live mesh.
Run blender -b -P model/sculpt_heads.py from the project directory.
"""
import bpy, math, json, base64, struct
from pathlib import Path
from math import sin, cos, pi, exp, tanh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Cross sections from chin to crown. The jaw sits forward of the nape.
sections=[(-.122,.054,.057,.001),(-.115,.060,.066,.005),(-.101,.065,.072,.006),(-.079,.073,.078,.004),(-.052,.078,.081,.000),(-.027,.082,.085,-.003),(.003,.086,.088,-.005),(.032,.089,.090,-.006),(.059,.089,.092,-.009),(.086,.082,.087,-.010),(.107,.069,.074,-.010),(.122,.049,.054,-.010),(.132,.026,.032,-.010),(.136,.002,.002,-.010)]
# Fit the outer wrap to MediaPipe's landmarked 468-vertex anatomical reference.
# Radial shrinkwrap transfers its brow ridge, eye sockets, cheekbones, nasal
# bridge, mouth and jaw while retaining the closed head-to-neck surface.
reference=Path('model/reference/canonical_face_model.obj').read_text().splitlines()
ref_verts=[]
ref_faces=[]
for line in reference:
    fields=line.split()
    if not fields:continue
    if fields[0]=='v':
        x,y,z=map(float,fields[1:4])
        ref_verts.append(Vector((x*.0106,y*.0108-.016,z*.0087+.046)))
    elif fields[0]=='f':
        ref_faces.append([int(field.split('/')[0])-1 for field in fields[1:]])
ref_tree=BVHTree.FromPolygons(ref_verts,ref_faces)
people=json.loads(Path('model/fitted_portraits.json').read_text())
person_tree={key:BVHTree.FromPolygons([Vector(v) for v in face['xyz'][:468]],ref_faces) for key,face in people.items()}
offsets={key:[] for key in people}
def smooth(value,lo,hi):
    k=max(0,min(1,(value-lo)/(hi-lo)))
    return k*k*(3-2*k)
nx,ny=104,76
verts=[];faces=[];uvs=[]
def bump(x,y,cx,cy,dx,dy,h):
    return h*exp(-((x-cx)/dx)**2-((y-cy)/dy)**2)
# One continuous quad surface below the mandibular edge. Its front recedes
# from the chin into the throat, then flares over the clavicles inside the shirt.
neck=[(-.193,.027,.023,-.014),(-.183,.040,.030,-.014),
      (-.172,.049,.039,-.014),(-.162,.052,.043,-.015),
      (-.145,.050,.042,-.015),(-.136,.049,.043,-.013),
      (-.131,.050,.048,-.008),(-.127,.051,.053,-.004)]
for j in range(ny+1):
    t=j/ny
    y=sections[0][0]+t*(sections[-1][0]-sections[0][0])
    a=next((i for i in range(len(sections)-1) if y<=sections[i+1][0]),len(sections)-2)
    lo,hi=sections[a:a+2];k=(y-lo[0])/(hi[0]-lo[0])
    width,depth,cz=[lo[i]*(1-k)+hi[i]*k for i in (1,2,3)]
    neck.append((y,width,depth,cz))
for j,(y,width,depth,cz) in enumerate(neck):
    t=max(0,(y+.122)/.258)
    for i in range(nx+1):
        ang=pi*(2*i/nx-1);x=width*sin(ang);c=cos(ang)
        relief=bump(x,y,0,-.024,.017,.015,.016)+bump(x,y,0,-.002,.011,.030,.010)
        for sign in [-1,1]:
            relief+=bump(x,y,sign*.032,.012,.019,.011,-.003)+bump(x,y,sign*.046,-.023,.026,.022,.004)
        relief+=bump(x,y,0,-.063,.025,.009,.003)+bump(x,y,0,-.10,.035,.016,.003)
        # The pinna is formed in the same skin surface as temple and jaw.
        ea=(abs(ang)-1.63)/.29; ey=(y+.019)/.030; rr=(ea*ea+ey*ey)**.5
        ear=.008*exp(-rr*rr)+.0049*exp(-((rr-.76)/.17)**2)
        x+=sin(ang)*ear
        z=cz+depth*c+relief*max(0,c)
        # Mandibular angle rises toward the ear. Under the chin, the neck
        # remains behind the mentum instead of intersecting a separate shell.
        jaw_lift=.017*(1-c)*exp(-((y+.113)/.031)**2)
        tendon=.0019*exp(-((abs(ang)-.85)/.16)**2)*exp(-((y+.156)/.039)**2)
        z+=tendon*max(0,c)
        yy=y+jaw_lift
        local_offsets={key:(0,0) for key in people}
        if y>-.125 and y<.081 and c>-.13:
            normal=Vector((sin(ang),0,c))
            origin=Vector((0,yy,-.005))+normal*.25
            hit,_,_,_=ref_tree.ray_cast(origin,-normal,.25)
            if hit is not None:
                w=(1-smooth(abs(ang),1.28,1.69))*smooth(yy,-.122,-.100)*(1-smooth(yy,.061,.082))
                for key,tree in person_tree.items():
                    fitted,_,_,_=tree.ray_cast(origin,-normal,.25)
                    if fitted is not None:
                        local_offsets[key]=((fitted.x-hit.x)*w,(fitted.z-hit.z)*w)
                x+=(hit.x-x)*w
                z+=(hit.z-z)*w
        for key,(dx,dz) in local_offsets.items():
            offsets[key].extend((round(dx*100000),round(dz*100000)))
        # Reserve less height above the hairline; the crown sits over the
        # cranial vault, leaving the jaw and mid-face dominant in silhouette.
        yy-=.013*smooth(y,.048,.136)
        verts.append((x,-z,yy));uvs.append((i/nx,t))
        if i and j:
            q=j*(nx+1)+i;faces.extend(((q-nx-2,q-nx-1,q),(q-nx-2,q,q-1)))
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete()
mesh=bpy.data.meshes.new('Cranium, face, pinnae, mandible, throat and clavicles');mesh.from_pydata(verts,[],faces);mesh.update()
o=bpy.data.objects.new('Inside Syonan | composite head',mesh);bpy.context.collection.objects.link(o)
layer=mesh.uv_layers.new(name='Portrait wrap')
for p in mesh.polygons:
    p.use_smooth=True
    for li in p.loop_indices: layer.data[li].uv=uvs[mesh.loops[li].vertex_index]
def pack(values):return [round(float(x),6) for x in values]
out={'position':[],'normal':[],'uv':[],'index':[]}
for i,v in enumerate(mesh.vertices):
    x,y,z=v.co;out['position'].extend(pack((x,z,-y)))
    x,y,z=v.normal;out['normal'].extend(pack((x,z,-y)));out['uv'].extend(pack(uvs[i]))
for p in mesh.polygons:out['index'].extend(p.vertices)
Path('public/assets/head-blender.js').write_text('export default '+json.dumps(out,separators=(',',':'))+';\n')
pack_offsets={key:base64.b64encode(struct.pack('<%dh'%len(values),*values)).decode() for key,values in offsets.items()}
Path('public/assets/head-blends.js').write_text('export default '+json.dumps(pack_offsets,separators=(',',':'))+';\n')
print('Exported Blender mesh',len(mesh.vertices),len(mesh.polygons),mesh.uv_layers.active.name)
