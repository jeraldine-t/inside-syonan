"""Run with blender -b -P model/build.py. Geometry units are metres."""
import bpy, math, random
from pathlib import Path
from mathutils import Vector
from collections import defaultdict
from math import sin,cos,pi
root=Path(__file__).resolve().parent
dest=root.parent/'public'/'assets'
random.seed(1942); bpy.ops.wm.read_factory_settings(use_empty=True)
groups=defaultdict(list); mats={}
def material(name, color, texture=None, rough=.78, metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if texture:
        t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(root/texture),check_existing=True)
        if color==(1,1,1):m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color'])
        else: # Tint through exported glTF baseColorFactor
            mix=m.node_tree.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.inputs[2].default_value=(*color,1);m.node_tree.links.new(t.outputs['Color'],mix.inputs[1]);m.node_tree.links.new(mix.outputs[0],p.inputs['Base Color'])
    mats[name]=m
material('teak',(1,1,1),'timber.jpg');material('limewash',(1,1,1),'plaster.jpg');material('woven',(1,1,1),'woven.jpg')
for name,col in dict(dark=(.095,.059,.034),umber=(.16,.082,.043),green=(.108,.18,.129),greenlight=(.19,.27,.178),teal=(.1,.17,.14),cream=(.74,.72,.55),blue=(.022,.092,.13),clay=(.32,.13,.076),floor=(.185,.156,.124),ochre=(.42,.329,.19),leaf=(.13,.245,.109),sunleaf=(.27,.35,.146),roof=(.27,.15,.096),sky=(.78,.83,.73),shadow=(.043,.049,.039),rice=(.84,.8,.61),tapioca=(.87,.80,.58),grain=(.68,.61,.44),flesh=(.67,.56,.36),peel=(.28,.15,.076),fabric=(.47,.40,.26),uniform=(.18,.192,.128),iron=(.083,.079,.064)).items(): material(name,col)
material('stoneware',(.73,.72,.565),rough=.32);material('enamel',(.21,.327,.277),rough=.37,metal=.13);material('tin',(.34,.33,.26),rough=.5,metal=.57);material('paper',(1,1,1),'note.jpg')
def mesh(name,verts,faces,mat,g='Kitchen',uv=None,smooth=False):
    md=bpy.data.meshes.new(name);md.from_pydata(verts,[],faces);md.update();ob=bpy.data.objects.new(name,md);bpy.context.collection.objects.link(ob);md.materials.append(mats[mat]);groups[(g,mat)].append(ob)
    if uv or mat in ('teak','limewash','woven'):
        layer=md.uv_layers.new(name='UVMap')
        for face in md.polygons:
            for idx in face.loop_indices:
                vi=md.loops[idx].vertex_index; x,y,z=verts[vi]
                if uv: coord=uv[vi]
                else:
                    n=face.normal
                    if abs(n.z)>.6: coord=(x*.67,y*2.5)
                    elif abs(n.y)>.6: coord=(x*.67,z*2.5)
                    else: coord=(y*.67,z*2.5)
                layer.data[idx].uv=coord
    if smooth:
        for face in md.polygons:face.use_smooth=True
    return ob
def box(name,xyz,dim,mat,g='Kitchen',angle=0):
    x,y,z=xyz; a,b,c=[v/2 for v in dim]
    verts=[(x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle),z+w) for u,v,w in [(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]]
    return mesh(name,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,g)
def lathe(name,xyz,profile,mat,g='Kitchen',segments=44,stretch=1):
    x,y,z=xyz;verts=[(x+r*cos(i*2*pi/segments),y+r*sin(i*2*pi/segments)*stretch,z+h) for r,h in profile for i in range(segments)]
    faces=[(j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i) for j in range(len(profile)-1) for i in range(segments)]
    return mesh(name,verts,faces,mat,g,smooth=True)
def rod(name,a,b,r,mat,g='Kitchen',n=9):
    va,vb=Vector(a),Vector(b);d=(vb-va).normalized();v=d.cross(Vector((1,0,0)) if abs(d.x)<.8 else Vector((0,1,0))).normalized();w=d.cross(v)
    verts=[tuple(p+r*(v*cos(i*2*pi/n)+w*sin(i*2*pi/n))) for p in (va,vb) for i in range(n)]
    return mesh(name,verts,[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]+[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))],mat,g,smooth=True)
# Table and framing
for j in range(7):box('Worn tabletop plank',(0,-.76+j*.188,.716+random.uniform(-.0007,.0007)),(2.28,.185,.065),'teak')
for x in (-.96,.96):
    for y in (-.69,.33):box('Mortised leg',(x,y,.34),(.079,.085,.68),'dark')
for y in (-.72,.35):box('Apron',(0,y,.62),(2,.065,.15),'teak')
for x in (-1.075,1.075):
    for j in range(7):lathe('Peg',(x,-.76+j*.188,.749),[(.004,0),(.004,.0008),(0,.0008)],'umber',segments=8)
for j in range(4):box('Bench slat',(-.45,.86+j*.083,.45),(1.7,.078,.052),'teak')
for x in (-1.16,.23):
    for y in (.88,1.09):box('Bench leg',(x,y,.218),(.08,.08,.43),'green')
# Timber-and-woven wall panels, open doorway, raised plank floor and exposed pitched rafters.
for x,w in [(-2.63,.72),(-.17,.38),(2.13,1.45)]:box('Woven wall',(x,2.03,1.37),(w,.12,2.74),'woven')
box('Window apron',(-1.30,2.03,.48),(1.91,.12,.96),'woven');box('Wall head',(0,2.03,2.64),(6,.12,.24),'woven')
for x in (-2.98,2.98):box('Woven side wall',(x,0,1.38),(.10,4.4,2.76),'woven')
for x in (-2.93,-.36,1.40,2.95):box('Vertical frame',(x,1.94,1.34),(.089,.11,2.68),'dark')
for n in range(25):box('Floor plank',(0,-2.16+n*.18,-.025),(6,.176,.065),'teak')
for x in (-2.29,-.36,.03,1.40):box('Timber jamb',(x,1.90,1.42),(.102,.16,2.84),'teak')
box('Door lintel',(.72,1.91,2.52),(1.49,.17,.135),'teak')
for z in (.95,2.48):box('Window frame',(-1.32,1.91,z),(2.03,.18,.085),'teak')
for x in (-1.81,-.85):
    for edge in (-.437,.437):box('Shutter stile',(x+edge,1.87,1.73),(.065,.068,1.46),'green')
    for z in (1.03,1.73,2.42):box('Shutter rail',(x,1.855,z),(.9,.083,.068),'green')
    for i in range(15):
        z=1.07+i*.089
        ob=box('Angled timber louvre',(x,1.875,z),(.823,.106,.032),'greenlight' if i%5==1 else 'green')
        for vertex in ob.data.vertices:vertex.co.z+=(vertex.co.y-1.875)*.48
for y in (-2.15,-1.23,-.30,.63,1.56,2.32):
    rod('Paired rafters',(-3.23,y,2.65),(0,y,3.83),.071,'teak',n=7)
    rod('Paired rafters',(0,y,3.83),(3.23,y,2.65),.071,'teak',n=7)
    rod('Collar beam',(-1.75,y,3.16),(1.75,y,3.16),.045,'dark',n=7)
for side in (-1,1):
    mesh('Palm roof',[(0,-2.64,3.93),(side*3.55,-2.64,2.63),(side*3.55,2.63,2.63),(0,2.63,3.93)],[(0,1,2,3),(3,2,1,0)],'woven')
for end in (-2.24,2.05):
    mesh('Gable',[(-2.99,end,2.73),(2.99,end,2.73),(0,end,3.86)],[(0,1,2),(2,1,0)],'woven')
# Open passage connects the sleeping room to the kitchen in the same raised house.
for x in (-1.80,1.80):
    box('Bedroom partition',(x,-2.24,1.38),(2.4,.12,2.76),'woven')
box('Passage header',(0,-2.24,2.48),(1.24,.12,.56),'woven')
for x in (-.64,.64):box('Passage jamb',(x,-2.24,1.11),(.082,.18,2.22),'teak')
box('Passage beam',(0,-2.24,2.22),(1.35,.18,.10),'dark')
for side in (-2.87,2.87):box('Skirting',(side,0,.11),(.055,4.45,.22),'green')
for x in (-1.80,1.80):box('Partition skirting',(x,-2.135,.11),(2.3,.052,.22),'green')
for k in range(17):
    box('Woven sleeping mat',(-1.84,-1.91+k*.046,.018),(1.48,.045,.018),'fabric' if k%4 else 'ochre')
box('Folded blanket',(-2.22,-1.57,.061),(.40,.58,.068),'green')
for k in range(3):box('Blanket weave',(-2.33+k*.037,-1.57,.097),(.012,.57,.003),'ochre')
for k in range(6):box('Rear screen',(.97+k*.165,-2.135,1.45),(.157,.046,1.89),'teak')
for z in (.58,1.47,2.31):box('Screen strap',(1.38,-2.10,z),(.99,.042,.065),'dark')
for y in (-1.23,-.73):box('Wall shelf bracket',(2.80,y,1.15),(.24,.044,.11),'green')
box('Wall shelf',(2.74,-.99,1.24),(.33,.98,.043),'teak')
for y in (-1.24,-.98,-.72):
    lathe('Cup',(2.71,y,1.266),[(.037,0),(.051,.069),(.046,.071),(.03,.009)],'stoneware',segments=22)
# Household earthenware, low shelving, folded cloth.
for z in (.21,.87):box('Sideboard',(-1.96,1.19,z),(1.47,.48,.06),'teak')
for x in (-2.58,-1.35):
    for y in (1.0,1.38):box('Sideboard upright',(x,y,.46),(.066,.066,.92),'dark')
for x,r,h in [(-2.40,.19,.40),(-2,.137,.29),(-1.62,.12,.235)]:
    lathe('Storage jar',(x,1.22,.90),[(.04,0),(r*.74,.01),(r,h*.34),(r*.95,h*.66),(r*.54,h*.86),(r*.54,h*.95),(r*.62,h),(r*.39,h),(r*.39,h*.93)],'clay')
    lathe('Jar lid',(x,1.22,.90+h),[(r*.59,0),(r*.58,.014),(r*.15,.032),(.02,.044),(0,.046)],'umber')
# A timber veranda opens onto the wet kampong lane and a neighbouring raised house.
for n in range(9):box('Porch decking',(0,2.18+n*.172,-.045),(6.2,.168,.07),'teak')
for x in (-2.8,-.52,2.6):rod('Porch post',(x,3.55,-.48),(x,3.55,2.35),.067,'teak',n=8)
for k in range(22):
    y=2.14+k*.085
    box('Palm porch thatch',(0,y,2.73-k*.022),(6.5,.115,.082),'ochre' if k%5==0 else 'umber')
for x in (-2.31,-1.41,-.52,1.57,2.57):rod('Porch railing',(x,3.53,0),(x,3.53,.66),.033,'teak')
for x,w in [(-1.62,2.1),(2.08,1.05)]:box('Rail',(x,3.53,.69),(w,.058,.065),'teak')
box('Rain-softened lane',(0,5.9,-.30),(22,10,.38),'floor')
for x,y,w in [(-2.7,8,3.3),(2.65,8.8,3.6)]:
    box('Raised neighbouring home',(x,y,1.12),(w,1.7,1.82),'woven')
    for px in [-w*.43,w*.43]:rod('House stilt',(x+px,y-.77,-.34),(x+px,y-.77,2.06),.064,'dark')
    for side in (-1,1):
        roof=[(x-w*.59,y,2.80),(x+w*.59,y,2.80),(x+w*.59,y+side*1.28,1.95),(x-w*.59,y+side*1.28,1.95)]
        mesh('Attap roof',roof,[(0,1,2,3),(3,2,1,0)],'umber')
    box('Neighbour window',(x,y-.86,1.30),(w*.36,.03,.75),'shadow')
    for side in (-1,1):box('Opened shutter',(x+side*w*.26,y-.91,1.30),(w*.17,.07,.78),'green')
for x,y in [(-1.35,6.1),(-.83,6.3),(1.6,7.1),(4.96,7.85)]:
    rod('Banana pseudostem',(x,y,-.1),(x+.12,y,2.2),.051,'leaf',n=7)
    for k in range(8):
        a=k*2.4;l=.74+random.random()*.51
        dx=cos(a);dy=sin(a);h=2.09+random.random()*.26
        pts=[(x+.12,y,h),(x+.12+dx*l*.45-dy*.13,y+dy*l*.45+dx*.13,h+.29),(x+.12+dx*l,y+dy*l,h+.06),(x+.12+dx*l*.45+dy*.13,y+dy*l*.45-dx*.13,h+.29)]
        mesh('Broad banana leaf',pts,[(0,1,2,3),(3,2,1,0)],'sunleaf' if k%2 else 'leaf')
# One distant stylized figure, static and partly occluded by the doorway.
sx,sy=-4.25,6.96
for s in [-1,1]:
    rod('Trouser',(sx+s*.069,sy,.83),(sx+s*.082,sy-.01,.13),.064,'uniform')
    box('Boot',(sx+s*.082,sy-.048,.066),(.12,.23,.125),'shadow')
lathe('Tunic',(sx,sy,.70),[(.15,0),(.178,.10),(.129,.26),(.166,.53),(.125,.61),(.068,.64)],'uniform',segments=10,stretch=.74)
lathe('Head',(sx,sy,1.33),[(.06,0),(.093,.07),(.094,.20),(.075,.24)],'flesh',segments=10,stretch=.89)
lathe('Helmet',(sx,sy,1.50),[(.131,0),(.126,.035),(.101,.10),(.054,.13),(0,.137)],'uniform',segments=14)
for s in [-1,1]:rod('Sleeve',(sx+s*.148,sy,1.23),(sx+s*.197,sy-.02,.88),.055,'uniform')
rod('Distant carried rifle',(sx+.22,sy,.71),(sx+.19,sy,1.53),.015,'dark')
rod('Static silhouette detail',(sx+.19,sy,1.53),(sx+.18,sy,1.63),.005,'iron')
# Small flared stoneware rice bowl, glazed blue rim and hand-painted sprigs.
bx,by,bz=-.17,-.19,.749
lathe('Bowl',(bx,by,bz),[(.0,.001),(.060,.001),(.063,.008),(.058,.017),(.077,.022),(.104,.035),(.131,.057),(.151,.088),(.158,.112),(.156,.116),(.151,.115),(.145,.092),(.125,.064),(.099,.045),(.072,.035),(.043,.030),(0,.029)],'stoneware','bowl',72)
for z,r in [(.112,.1575),(.105,.1556),(.019,.069)]:
    lathe('Painted rim',(bx,by,bz),[(r-.0004,z-.0014),(r+.0006,z),(r+.0002,z+.0013)],'blue','bowl',72)
for i in range(12):
    ang=i*2*pi/12
    def porcelain(z,a):
        r=.132+(z-.057)*(.92 if z<.057 else .66)+.001
        return (bx+r*cos(a),by+r*sin(a),bz+z)
    for h in range(4):
        a=ang+h*.03;z=.047+h*.008
        rod('Brushstroke',porcelain(z,a),porcelain(z+.011,a+.04),.0011,'blue','bowl',5)
        for side in [-1,1]:
            mesh('Glaze leaf',[porcelain(z+.006,a+.02),porcelain(z+.015,a+side*.085),porcelain(z+.013,a+side*.042)],[(0,1,2),(2,1,0)],'blue','bowl')
def grain(g,total,radius,height):
    for i in range(total):
        theta=random.random()*2*pi;dist=radius*random.random()**.55
        px=bx+cos(theta)*dist;py=by+sin(theta)*dist;z=bz+.032+(dist/.15)**2*.065+height*(1-dist/radius)+random.uniform(0,.003)
        if i%6==0: box('Finely chopped tapioca',(px,py,z+.002),(random.uniform(.005,.01),.006,.005),'tapioca',g,theta)
        else:
            a=.004;b=.0017
            verts=[(px+u*cos(theta)-v*sin(theta),py+u*sin(theta)+v*cos(theta),z+w) for u,v,w in [(-a,0,0),(0,-b,0),(a,0,0),(0,b,0),(0,0,.002)]]
            mesh('Rice grain',verts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],'rice' if i%4 else 'grain',g)
grain('bowl',52,.062,0)
lathe('Small serving',(bx,by,bz),[(0,.036),(.101,.052),(.088,.064),(.06,.071),(0,.078)],'rice','meal',48)
grain('meal',750,.105,.047)
# Supper pot, wooden spoon and a ladle rail attest only to the composite staging.
lathe('Cooking pot',(.67,.22,.75),[(0,.006),(.094,.006),(.123,.030),(.127,.096),(.118,.126),(.124,.131),(.117,.136),(.108,.126),(.106,.103),(.082,.024),(0,.022)],'iron',segments=40)
for side in (-1,1):
    rod('Pot handle',(.67+side*.111,.22,.846),(.67+side*.155,.22,.871),.011,'iron')
rod('Hanging peg rail',(1.58,1.92,1.72),(2.65,1.92,1.72),.035,'dark')
for k in range(4):
    x=1.76+k*.20
    rod('Peg',(x,1.91,1.73),(x,1.82,1.71),.011,'teak')
    rod('Hanging spoon',(x,1.82,1.72),(x,1.82,1.39),.010,'umber')
    lathe('Utensil head',(x,1.81,1.34),[(.009,0),(.033,.025),(.035,.055),(.014,.077)],'tin' if k%2 else 'umber',segments=12,stretch=.34)
# Enamel milk flask with carrying bail, rolled seams and grip.
fx,fy,fz=.39,.195,.749
lathe('Enamel flask',(fx,fy,fz),[(0,0),(.059,0),(.067,.009),(.067,.025),(.064,.033),(.064,.215),(.06,.234),(.045,.249),(.042,.256),(.042,.286),(0,.286)],'enamel','flask',48)
for r,z in [(.066,.015),(.065,.038),(.044,.265),(.048,.284)]:
    lathe('Rolled seam',(fx,fy,fz),[(r-.001,z-.002),(r+.0014,z),(r-.001,z+.002)],'tin','flask',48)
lathe('Flask stopper',(fx,fy,fz),[(.047,.28),(.048,.296),(.043,.302),(.019,.304),(.018,.314),(0,.314)],'umber','flask',48)
for j in range(16):
    def bail(i):return (fx+.067*cos(i*pi/16),fy-.009,fz+.218+.118*sin(i*pi/16))
    rod('Bail',bail(j),bail(j+1),.0028,'tin','flask')
# Creased original, illustrated banknote.
nx,ny=.278,-.427; angle=-.22;w=.195;h=.087
verts=[];uv=[];faces=[]
for j in range(5):
    for i in range(11):
        u=i/10;v=j/4;x=(u-.5)*w;y=(v-.5)*h
        verts.append((nx+x*cos(angle)-y*sin(angle),ny+x*sin(angle)+y*cos(angle),.751+.0023*abs(u-.5)+.003*max(0,1-abs(u-.5)*13)+.002*(u*v)**4));uv.append((u,v))
for j in range(4):
    for i in range(10):
        a=j*11+i;faces.append((a,a+1,a+12,a+11))
mesh('Creased note',verts,faces,'paper','note',uv)
# Chopping board with a cut root and small chopped pieces.
box('Board',(-.665,.125,.762),(.38,.22,.022),'teak',angle=-.14)
rod('Cassava skin',(-.74,.13,.803),(-.62,.11,.803),.031,'peel')
rod('Cut face',(-.619,.11,.803),(-.618,.11,.803),.0305,'tapioca')
for n in range(18):
    box('Chopped cassava',(-.61+random.random()*.08,.04+random.random()*.069,.782),(.01,.011,random.uniform(.006,.014)),'tapioca',angle=random.random()*3)
# A nearly empty open-mouthed rice jar; the witness's bowl remains a separate object.
jx,jy,jz=-.58,-.40,.75
lathe('Earthenware rice jar',(jx,jy,jz),[(0,0),(.096,0),(.111,.019),(.130,.061),(.138,.140),(.135,.196),(.123,.227),(.122,.238),(.136,.241),(.138,.253),(.133,.258),(.119,.258),(.114,.249),(.115,.232),(.123,.195),(.126,.143),(.117,.072),(.093,.020),(0,.019)],'clay','jar',60)
for size,z in [(.135,.239),(.137,.251),(.137,.140),(.133,.198)]:
    lathe('Thrown ring',(jx,jy,jz),[(size-.001,z-.001),(size+.002,z),(size-.001,z+.002)],'umber','jar',60)
lathe('Loose jar lid',(-.91,-.38,.752),[(0,0),(.106,0),(.13,.009),(.131,.019),(.099,.028),(.025,.033),(.02,.05),(0,.051)],'clay','jar',44)
lathe('Rice left in jar',(jx,jy,jz),[(0,.019),(.094,.020),(.093,.030),(.064,.039),(.032,.046),(0,.047)],'grain','jarfill',44)
for i in range(125):
    a=random.random()*2*pi;r=.089*random.random()**.55
    px=jx+r*cos(a);py=jy+r*sin(a);pz=jz+.047-(r/.092)**1.4*.018
    box('Grain in jar',(px,py,pz),(.0045,.0021,.0018),'rice','jarfill',a)
# A soft provision sack slackens and a hand of notes spreads out during the visual time-lapse.
lathe('Cloth provision sack',(-.89,.28,.75),[(0,0),(.108,0),(.135,.020),(.141,.072),(.125,.14),(.092,.206),(.042,.232),(.061,.25),(.054,.261),(.026,.239)],'fabric','sack',28,.76)
lathe('Sack tie',(-.89,.28,.75),[(.042,.23),(.047,.233),(.042,.235)],'umber','sack',28,.77)
for k in range(2):
    gx=-.76+k*.13;gy=.34
    rod('Supplementary cut root',(gx,gy,.777),(gx+.10,gy+.024,.777),.025,'peel','roots'+str(k))
    rod('Starchy cut',(gx+.100,gy+.024,.777),(gx+.101,gy+.024,.777),.024,'tapioca','roots'+str(k))
# Bedroom. Generated here so the bed, textiles, and flooring share the kitchen's scale and light.
for j in range(20):box('Bedroom floor',(0,-2.33-j*.177,-.025),(6,.173,.065),'teak')
box('Bedchamber end panel',(0,-5.80,1.38),(6,.11,2.76),'woven')
for x in (-2.98,2.98):
    box('Bedchamber wall',(x,-4.05,.52),(.11,3.6,1.04),'woven')
    for y,w in [(-5.29,1.02),(-2.77,1.05)]:
        box('Side window wall',(x,y,1.78),(.11,w,1.49),'woven')
    box('Eaves panel',(x,-4.05,2.62),(.11,3.6,.29),'woven')
    for i in range(9):box('Bedchamber window slats',(x,-4.01,1.12+i*.152),(.15,1.47,.061),'green')
for y in (-2.29,-3.32,-4.45,-5.77):
    rod('Bedchamber eaves',(-3.23,y,2.65),(0,y,3.83),.066,'teak')
    rod('Bedchamber eaves',(0,y,3.83),(3.23,y,2.65),.066,'teak')
for side in (-1,1):
    mesh('Bedroom roof',[(0,-6.02,3.93),(side*3.55,-6.02,2.63),(side*3.55,-2.54,2.63),(0,-2.54,3.93)],[(0,1,2,3),(3,2,1,0)],'woven')
for px in (-2.55,-1.66):
    for py in (-3.10,-5.16):
        box('Bed post',(px,py,.25),(.072,.075,.5),'dark')
for k in range(24):
    box('Woven bed',(-2.105,-5.17+k*.09,.448),(.98,.088,.09),'fabric' if k%5 else 'ochre')
box('Sleeping pillow',(-2.10,-4.99,.535),(.68,.28,.11),'cream')
box('Folded cover',(-2.11,-3.30,.525),(.99,.47,.06),'teal')
for k in range(5):box('Bedspread stripe',(-2.11,-3.47+k*.035,.558),(.96,.012,.004),'ochre')
for px in (-1.48,-1.0):
    for py in (-3.49,-3.83):box('Low stool leg',(px,py,.22),(.042,.042,.44),'teak')
box('Bedside stool',(-1.24,-3.67,.47),(.59,.45,.05),'teak')
lathe('Oil lamp',(-1.43,-3.72,.495),[(.055,0),(.063,.018),(.045,.057),(.022,.07),(.022,.13),(.038,.14),(.026,.184)],'tin',segments=18)
box('Linen chest',(1.92,-4.58,.34),(1.48,.68,.65),'teak')
for px in (1.37,2.48):box('Chest band',(px,-4.58,.68),(.035,.69,.018),'iron')
rod('Clothesline',(-2.87,-5.47,1.68),(2.86,-5.50,1.84),.009,'umber')
for px,col in [(.92,'cream'),(1.49,'greenlight')]:box('Drying linen',(px,-5.46,1.42),(.44,.02,.74),col)

# A modest timber schoolhouse, a blackboard, open windows, desks, and hand slates.
# It is a composite, not a portrait of a named historic school.
for j in range(29):box('School floor',(9.25,6.15+j*.17,-.105),(5.84,.165,.07),'teak')
for px in (6.35,12.15):
    if px==12.15:
        for midpoint,length in ((6.75,1.35),(9.76,2.55)):
            box('School sill',(px,midpoint,.49),(.11,length,1.16),'woven')
        for py in (7.40,8.48):
            box('School garden doorway jamb',(px,py,1.23),(.13,.10,2.67),'teak')
        box('School garden doorway head',(px,7.94,2.33),(.14,1.17,.13),'teak')
        for j in range(7):box('School garden ramp',(12.07+j*.095,7.94,-.105),(.091,1.04,.064),'teak')
    else:
        box('School sill',(px,8.52,.49),(.11,4.9,1.16),'woven')
    box('School upper rail',(px,8.52,2.54),(.11,4.9,.29),'woven')
    for py in (6.08,7.3,8.5,9.72,10.93):box('School post',(px,py,1.32),(.10,.12,2.9),'teak')
    for py in (6.74,8.0,9.1,10.25):
        if px==12.15 and py==8.0:continue
        for n in range(5):box('School shutter',(px,py,1.24+n*.21),(.12,1.0,.07),'greenlight')
box('School back wall',(9.25,10.99,1.28),(5.87,.13,2.85),'woven')
for px in (7.44,11.03):box('School front panels',(px,6.08,.84),(2.13,.11,1.83),'woven')
for px in (8.50,10.0):box('School entry jamb',(px,6.06,1.32),(.10,.13,2.92),'teak')
box('School entry head',(9.25,6.06,2.56),(5.95,.14,.26),'teak')
for py in (5.80,7.23,8.67,10.1,11.22):
    for side in (-1,1):rod('School rafters',(9.25+side*3.12,py,2.54),(9.25,py,3.60),.075,'teak')
for side in (-1,1):mesh('School roof',[(9.25,5.64,3.71),(9.25+side*3.23,5.64,2.60),(9.25+side*3.23,11.28,2.60),(9.25,11.28,3.71)],[(0,1,2,3),(3,2,1,0)],'roof')
box('Chalkboard frame',(9.27,10.82,1.50),(3.38,.08,1.20),'teak')
box('Used painted board',(9.27,10.77,1.50),(3.26,.036,1.08),'shadow')
box('Chalk ledge',(9.27,10.69,.94),(3.39,.17,.048),'teak')
for px in [7.28,8.31,10.19,11.22]:
    for py in [7.35,8.93]:
        box('Student desk',(px,py,.62),(.80,.40,.05),'teak')
        box('Desk apron',(px,py+.14,.52),(.78,.05,.2),'green')
        box('Seat',(px,py-.39,.32),(.73,.22,.049),'teak')
        for leg in (-.31,.31):
            box('Desk leg',(px+leg,py,.25),(.042,.18,.72),'teak')
            box('Seat leg',(px+leg,py-.39,.109),(.042,.1,.38),'dark')
        box('Slate frame',(px,py,.652),(.33,.23,.013),'ochre',angle=.03)
        box('Slate',(px,py,.662),(.31,.21,.008),'shadow',angle=.03)
# Extend the lane east, lined by a ditch, footbridge and market baskets.
box('School lane earth',(7.25,5.17,-.24),(15,4.9,.25),'floor')
for px in (2.7,4.7,6.8,8.8,11.1,12.9):
    rod('Fence stake',(px,3.84,-.12),(px+.05,3.84,.63),.031,'teak',n=7)
for px in (3.7,5.7,7.8,9.9,12.0):
    box('Lane fence rail',(px,3.84,.46),(2.17,.061,.060),'teak')
for j in range(7):box('School threshold board',(9.25,5.58+j*.082,-.095),(1.55,.079,.068),'teak')
box('Lane sharing bench',(3.68,5.68,.68),(1.62,.48,.055),'teak')
for px in (3.02,4.34):
    for py in (5.51,5.85):box('Bench leg',(px,py,.28),(.07,.07,.83),'dark')
for px in (3.23,4.18):
    lathe('Wicker basket',(px,5.66,.707),[(0,.005),(.115,0),(.171,.16),(.171,.18),(.16,.18),(.13,.055),(0,.024)],'ochre',segments=23)
    for j in range(4):lathe('Basket weave',(px,5.66,.707),[(.118+j*.013,.029+j*.039),(.12+j*.013,.036+j*.039)],'umber',segments=23)
# Two narrow shuttered fronts catch light in succession down the lane. They
# are original facades, with an overhung threshold and worn timber benches.
for px,py,width in [(4.88,7.66,1.93),(13.40,8.48,1.92)]:
    box('Lane frontage',(px,py,.99),(width,.13,2.21),'woven')
    for side in (-1,1):box('Facade timber post',(px+side*width*.48,py-.082,1.04),(.074,.108,2.30),'teak')
    box('Eave shade',(px,py-.18,2.10),(width+.22,.66,.09),'umber')
    box('Window recess',(px-.21,py-.082,1.22),(.91,.032,.82),'shadow')
    for k in range(7):box('Shutter bars',(px-.21,py-.116,.89+k*.106),(.84,.059,.049),'green')
    box('Window sill',(px-.21,py-.13,.78),(.99,.14,.06),'teak')
    box('Frontage bench',(px+.15,py-.38,.26),(1.19,.24,.07),'teak')
    for k in (-1,1):box('Bench support',(px+.15+k*.46,py-.38,.083),(.059,.17,.34),'dark')
# The lane sits within a planted landscape. Distant vegetation closes the horizon.
box('Distant earth',(3,6,-.54),(71,45,.44),'floor')
# Merge static geometry by material so a phone draws dozens, not thousands, of meshes.
for (group,mat),objects in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    if len(objects)>1:bpy.ops.object.join()
    objects[0].name=group+'__'+mat
bpy.ops.export_scene.gltf(filepath=str(dest/'kitchen.glb'),export_format='GLB',export_yup=True,export_texcoords=True,export_animations=False)
