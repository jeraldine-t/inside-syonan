"""Render the kampong fallback from the same GLB, camera and animated resident's opening pose."""
import bpy, math, json, subprocess, sys, tempfile
from mathutils import Vector
from array import array
from pathlib import Path
here=Path(__file__).resolve().parent
assets=here.parent/'public'/'assets'
late='1945' in sys.argv
frames={
    'bedroom':((.10,-5.42,1.43),(-1.30,-3.62,.86)),
    'kitchen':((-.08,-1.79,1.46),(.02,.07,.98)),
    'lane':((.68,4.58,1.37),(3.74,5.75,1.08)),
    'market':((15.20,2.38,1.37),(16.57,2.11,1.10)),
    'garden':((17.93,8.83,1.40),(16.30,7.84,.70)),
    'school':((9.26,6.58,1.41),(9.27,10.61,1.27)),
    'shelter':((-.17,-.70,.28),(.37,.31,.21)),
    'home':((-1.49,-.54,1.34),(-.62,.14,.986))
}
place=next((name for name in frames if name in sys.argv),'kitchen')
qa='--qa' in sys.argv
tick=sys.argv[sys.argv.index('--qa')+1] if qa else '.22'
eye,target=frames[place]
if qa and place=='lane':eye,target=((3.05,4.07,1.10),(.98,5.03,.81))
if qa and '--face' in sys.argv and place=='lane':eye,target=((4.60,5.61,1.37),(4.11,6.06,1.29))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(assets/'kitchen.glb'))
for ob in bpy.context.scene.objects:
    if ob.name.startswith('meal__') or (not late and ob.name.startswith(('roots0__','roots1__'))):ob.hide_render=True
    if place=='shelter' and ob.name.startswith('flask__'):
        ob.location.x+=.16;ob.location.y+=.085;ob.location.z-=.721
    if late and ob.name.startswith(('sack__','jarfill__')):
        base,scale=(.75,.20) if ob.name.startswith('sack__') else (.768,.35)
        ob.scale.z=scale;ob.location.z=base*(1-scale)
if late:
    note=next(o for o in bpy.context.scene.objects if o.name=='note__paper')
    for i in range(4):
        extra=note.copy();bpy.context.collection.objects.link(extra)
        extra.location=(.040*(i+1),-.012*(i+1),-.00012-i*.00018)
cache={}
pixel_cache={}
def face_neck_tone(md,mat,tex,part):
    # The live shader extends the cheek tone over the connected throat. The
    # Blender fallback uses an interpolated vertex layer for the same blend.
    image=tex.image
    if image.name not in pixel_cache:
        pixels=array('f',[0])*len(image.pixels)
        image.pixels.foreach_get(pixels)
        pixel_cache[image.name]=pixels
    pixels=pixel_cache[image.name];width,height=image.size
    def sample(u,v):
        pos=4*(min(height-1,int(v*height))*width+min(width-1,int(u*width)))
        return pixels[pos:pos+3]
    def smooth(a,b,x):
        t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)
    rgba=[]
    for i,y in enumerate(part['headY']):
        side=math.sin((part['uv'][i*2]-.5)*2*math.pi)
        v=.38+.016*side
        l,r=sample(.28,v),sample(.72,v);lr=smooth(-.9,.9,side)
        jaw=1-.13*math.exp(-((y+.128)/.016)**2)
        rgba.extend([(l[k]*(1-lr)+r[k]*lr)*jaw for k in range(3)])
        rgba.append(1-smooth(-.131,-.098,y))
    attr=md.color_attributes.new(name='Throat',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',rgba)
    nodes=mat.node_tree.nodes;link=mat.node_tree.links.new
    colors=nodes.new('ShaderNodeVertexColor');colors.layer_name='Throat'
    blend=nodes.new('ShaderNodeMixRGB');link(colors.outputs['Alpha'],blend.inputs[0])
    complexion=tex.outputs['Color']
    if 'frontUV' in part:
        layer=md.uv_layers.new(name='Facial landmarks')
        uv=part['frontUV']
        layer.data.foreach_set('uv',[value for loop in md.loops for value in uv[loop.vertex_index*2:loop.vertex_index*2+2]])
        base_uv=nodes.new('ShaderNodeUVMap');base_uv.uv_map='UVMap';link(base_uv.outputs['UV'],tex.inputs['Vector'])
        front=nodes.new('ShaderNodeTexImage');front.image=bpy.data.images.load(str(assets/part['frontImage']),check_existing=True)
        front_uv=nodes.new('ShaderNodeUVMap');front_uv.uv_map=layer.name;link(front_uv.outputs['UV'],front.inputs['Vector'])
        weights=md.attributes.new(name='Face coverage',type='FLOAT',domain='POINT')
        weights.data.foreach_set('value',part['frontWeight'])
        coverage=nodes.new('ShaderNodeAttribute');coverage.attribute_name=weights.name
        portrait=nodes.new('ShaderNodeMixRGB');link(coverage.outputs['Fac'],portrait.inputs[0])
        link(complexion,portrait.inputs[1]);link(front.outputs['Color'],portrait.inputs[2])
        complexion=portrait.outputs[0]
        if 'throatUV' in part:
            lower=md.uv_layers.new(name='Throat photograph')
            uv=part['throatUV']
            lower.data.foreach_set('uv',[value for loop in md.loops for value in uv[loop.vertex_index*2:loop.vertex_index*2+2]])
            throat=nodes.new('ShaderNodeTexImage');throat.image=front.image
            throat_uv=nodes.new('ShaderNodeUVMap');throat_uv.uv_map=lower.name;link(throat_uv.outputs['UV'],throat.inputs['Vector'])
            weights=md.attributes.new(name='Throat coverage',type='FLOAT',domain='POINT')
            weights.data.foreach_set('value',part['throatWeight'])
            coverage=nodes.new('ShaderNodeAttribute');coverage.attribute_name=weights.name
            extension=nodes.new('ShaderNodeMixRGB');link(coverage.outputs['Fac'],extension.inputs[0])
            link(complexion,extension.inputs[1]);link(throat.outputs['Color'],extension.inputs[2])
            out=extension.outputs[0]
            if part.get('neckPigment'):
                weights=md.attributes.new(name='Sealed skin at collar',type='FLOAT',domain='POINT')
                weights.data.foreach_set('value',[(.40+.60*w)*(1-smooth(-.170,-.124,y)) for y,w in zip(part['headY'],part['throatWeight'])])
                amount=nodes.new('ShaderNodeAttribute');amount.attribute_name=weights.name
                seal=nodes.new('ShaderNodeMixRGB');link(amount.outputs['Fac'],seal.inputs[0])
                link(out,seal.inputs[1]);seal.inputs[2].default_value=(*part['neckPigment'],1)
                out=seal.outputs[0]
            link(out,nodes.get('Principled BSDF').inputs['Base Color'])
            return
    link(complexion,blend.inputs[1]);link(colors.outputs['Color'],blend.inputs[2])
    link(blend.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
def add_cloth(md,base,part):
    layer=md.uv_layers.new(name='Tailor UV')
    uv=part['tailorUV']
    layer.data.foreach_set('uv',[v for loop in md.loops for v in uv[2*loop.vertex_index:2*loop.vertex_index+2]])
    photo=bpy.data.images.load(str(assets/part['garmentImage']),check_existing=True)
    for zone in (1,2):
        mat=base.copy();nodes=mat.node_tree.nodes;link=mat.node_tree.links.new
        tex=nodes.new('ShaderNodeTexImage');tex.image=photo
        rgb=tex.outputs['Color']
        if zone==2:
            luminance=nodes.new('ShaderNodeRGBToBW');link(rgb,luminance.inputs[0])
            sqrt=nodes.new('ShaderNodeMath');sqrt.operation='SQRT';link(luminance.outputs[0],sqrt.inputs[0])
            gain=nodes.new('ShaderNodeMath');gain.operation='MULTIPLY_ADD';link(sqrt.outputs[0],gain.inputs[0])
            gain.inputs[1].default_value=1.03;gain.inputs[2].default_value=.63
            color=nodes.new('ShaderNodeVertexColor');color.layer_name='Garment'
            dye=nodes.new('ShaderNodeMixRGB');dye.blend_type='MULTIPLY';dye.inputs[0].default_value=1
            link(color.outputs[0],dye.inputs[1]);link(gain.outputs[0],dye.inputs[2]);rgb=dye.outputs[0]
        link(rgb,nodes.get('Principled BSDF').inputs['Base Color'])
        md.materials.append(mat)
    md.polygons.foreach_set('material_index',part['garmentZones'])
def add_part(part):
    md=bpy.data.meshes.new('Household');md.from_pydata(part['points'],[],part['faces']);md.update()
    ob=bpy.data.objects.new('Household',md);bpy.context.collection.objects.link(ob)
    key=tuple(part['color'])
    if key not in cache:
        m=bpy.data.materials.new('Clothing or household finish');m.use_nodes=True
        p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*key,1);p.inputs['Roughness'].default_value=.87;cache[key]=m
    mat=cache[key]
    if 'vertexColors' in part:
        mat=mat.copy()
        vertex=mat.node_tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Garment'
        mat.node_tree.links.new(vertex.outputs['Color'],mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
        layer=md.color_attributes.new(name='Garment', type='FLOAT_COLOR', domain='POINT')
        values=part['vertexColors']
        layer.data.foreach_set('color',[c for i in range(0,len(values),3) for c in (*values[i:i+3],1)])
    if part.get('image'):
        mat=mat.copy();p=mat.node_tree.nodes.get('Principled BSDF')
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(assets/part['image']),check_existing=True)
        mat.node_tree.links.new(tex.outputs['Color'],p.inputs['Base Color'])
        layer=md.uv_layers.new(name='UVMap')
        for loop in md.loops:
            vi=2*loop.vertex_index;layer.data[loop.index].uv=part['uv'][vi:vi+2]
        if 'headY' in part:face_neck_tone(md,mat,tex,part)
    md.materials.append(mat)
    if 'garmentImage' in part:add_cloth(md,mat,part)
    for f in md.polygons:f.use_smooth=True
for part in json.loads(subprocess.check_output(['node',str(here/'pose_still.mjs'),'1945' if late else '1942',place,tick,'1.25'])):add_part(part)
bpy.ops.object.camera_add(location=eye);cam=bpy.context.object
cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=17.5 if place=='shelter' else 23;cam.data.clip_start=.016
s=bpy.context.scene;s.camera=cam;s.render.engine='CYCLES';s.cycles.samples=12;s.cycles.use_denoising=False
if place in ('market','garden'):s.cycles.samples=9;s.render.resolution_percentage=82
w=bpy.data.worlds.new('Tropical daylight');w.use_nodes=True
w.node_tree.nodes['Background'].inputs[0].default_value=(.86,.92,.94,1);w.node_tree.nodes['Background'].inputs[1].default_value=1.1;s.world=w
def area(pos,target,size,power,color):
    bpy.ops.object.light_add(type='AREA',location=pos);o=bpy.context.object;o.data.size=size;o.data.energy=power*(.61 if late else 1);o.data.color=color;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area((-1.5,1.65,2.0),(-.1,-.5,.7),.85,155,(1,.83,.60))
area((1.05,1.8,2.3),(0,-.4,.75),1.5,225,(1,.90,.73))
area((.1,-1.65,2.65),(0,0,.8),2.5,48,(.9,.88,.83))
if place=='home':
    # Diffuse room bounce keeps the close face readable beneath the shutters.
    area((-1.01,-.70,1.90),(-.62,.61,1.38),1.35,21,(1,.94,.87))
area((.95,2.82,2.09),(.50,1.42,.68),1.05,115,(1,.73,.46))
area((8.8,4.25,3.95),(3.46,5.74,.45),3.4,345,(1,.73,.46))
area((-2.65,-3.8,2.16),(-1.04,-3.65,.61),1.5,120,(1,.88,.69))
area((1.30,-4.22,2.58),(-.3,-3.55,1.02),2.2,73,(.81,.87,1))
area((8.6,6.45,2.48),(9.6,9.63,.83),2.7,175,(1,.88,.70))
bpy.ops.object.light_add(type='SUN',location=(2,2,8));bpy.context.object.rotation_euler=(math.radians(30),math.radians(14),math.radians(145));bpy.context.object.data.energy=1.8;bpy.context.object.data.angle=.07
s.render.resolution_x=1100;s.render.resolution_y=780;s.render.resolution_percentage=100
output=assets/(place+('-late.jpg' if late else '-still.jpg'))
if qa:
    output=Path(sys.argv[sys.argv.index('--qa')+2]);s.render.resolution_percentage=57;s.cycles.samples=9
with tempfile.TemporaryDirectory(prefix='syonan-still-') as work:
    raw=Path(work)/'render.png'
    s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
    s.render.filepath=str(raw)
    bpy.ops.render.render(write_still=True)
    # Edge-preserving denoising at native resolution keeps facial features
    # legible while reducing the number of Cycles samples a fallback needs.
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-filter_threads','2','-i',str(raw),
                    '-vf','nlmeans=s=5.5:p=3:r=11','-frames:v','1','-threads','2','-q:v','3',
                    '-pix_fmt','yuvj420p',str(output)],check=True)
