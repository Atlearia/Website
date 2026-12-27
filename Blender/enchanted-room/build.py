"""Reconstruct the approved cabinet as solid, UV-mapped Blender geometry.

Run on Restored_Corner_Library.blend. Save a NEW combined room; never alter source.
The approved artwork supplies surface colour, not a room backdrop or billboard.
Front profiles are registered in artwork pixels; every structural part has depth.
"""
import bpy, math, json, random
from pathlib import Path
from mathutils import Vector,Matrix

HERE=Path(__file__).resolve().parent
SITE=HERE.parents[1]/'Website'
scene=bpy.context.scene
old=bpy.data.objects['ARM-01_Sylvan_Scriptorium installation']
placement=old.matrix_world.copy()
# Remove the superseded cabinet only from this working scene, preserving source file.
for o in [old]+list(old.children_recursive):
    for col in list(o.users_collection): col.objects.unlink(o)
col=bpy.data.collections.new('COL-Enchanted library • approved design');scene.collection.children.link(col)
root=bpy.data.objects.new('ARM-Enchanted installation',None);col.objects.link(root);root.matrix_world=placement
root.location=(0,1.8,.04);root.rotation_euler=(0,0,0)
root['source_artwork']='05-project-shelf-empty.png'
root['construction']='Closed structural timber meshes, deep shelves, modeled arch, carved leaf relief, brass index pull'
image=bpy.data.images.load(str(SITE/'bookshelf-studies'/'05-project-shelf-empty.png'),check_existing=True);image.pack()
def material(name,emission=0,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;b=n.get('Principled BSDF')
    t=n.new('ShaderNodeTexImage');t.image=image;m.node_tree.links.new(t.outputs['Color'],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=.78;b.inputs['Metallic'].default_value=metal
    if emission:
        m.node_tree.links.new(t.outputs['Color'],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=emission
    return m
wood=material('Approved aged walnut • registered colour',.28)
back=material('Deep olive woven cabinet backing',.18)
brass=material('Aged engraved brass index',.32,.45)
foliage=material('Botanical leaves • registered pigment',.18)
def point(x,y,z):
    # Register each surface along the reference camera ray, at its true depth.
    # This prevents deep timber and recessed backing from sliding off their paint.
    camera_y=1.12;distance=4.4;rise=.1;norm=math.hypot(distance,rise)
    fy,fz=rise/norm,-distance/norm;uy,uz=-fz,fy
    px=(x-768)/400;py=(1000-y)/400-1.22
    ray_y=fy+uy*py/distance;ray_z=fz+uz*py/distance;t=(z-distance)/ray_z
    return (px/distance*t,-z,camera_y+ray_y*t)
def pixels(p):
    x,z,y=p.x,-p.y,p.z;norm=math.hypot(4.4,.1);fy,fz=.1/norm,-4.4/norm;uy,uz=-fz,fy
    vy=y-1.12;vz=z-4.4;dist=vy*fy+vz*fz
    return (768+400*x*4.4/dist,1000-400*(1.22+(vy*uy+vz*uz)*4.4/dist))
def solid(name,outline,front=.10,rear=-.42,mat=wood,bevel=0):
    # clockwise image contours become counterclockwise front loops in Blender.
    verts=[point(x,y,z) for z in [front,rear] for x,y in outline];n=len(outline)
    faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
    o=bpy.data.objects.new(name,me);col.objects.link(o);o.parent=root;me.materials.append(mat)
    uv=me.uv_layers.new(name='Registered artwork / edge grain')
    for face in me.polygons:
        for li in face.loop_indices:
            p=me.vertices[me.loops[li].vertex_index].co;x,y=pixels(p)
            if face.index<2:u,v=x/1536,1-y/1024
            else:
                # Side grain uses actual wood, not stretched subject artwork.
                u=(340+(p.y+front)*24)/1536;v=1-(180+(y-180)*.78)/1024
            uv.data[li].uv=(u,v)
    if bevel:
        mod=o.modifiers.new('Worn edge radius','BEVEL');mod.width=bevel;mod.segments=3
        mod=o.modifiers.new('Weighted cabinet normals','WEIGHTED_NORMAL')
    return o
def rect(name,x1,y1,x2,y2,z=.10,rear=-.42,mat=wood,bevel=.005):return solid(name,[(x1,y1),(x2,y1),(x2,y2),(x1,y2)],z,rear,mat,bevel)

# Deep interior; arch-shaped upper opening. No surrounding picture plane.
backing=solid('GEO-Olive recessed backing',[(370,800),(370,270),(405,209),(480,170),(580,150),(720,141),(870,153),(970,185),(1043,267),(1043,800)],-.39,-.44,back)
for u in backing.data.uv_layers.active.data:u.uv=(.40+(u.uv.x-.24)*.45,.48+(u.uv.y-.20)*.25)
rect('GEO-Left carved upright',326,120,378,820,.12,-.44)
rect('GEO-Right botanical pilaster',1040,130,1215,820,.13,-.44)
rect('GEO-Plinth worn upper lip',306,805,1236,839,.20,-.48)
solid('GEO-Sculpted root plinth',[(306,828),(1236,828),(1250,868),(1225,892),(1195,884),(1182,872),(370,871),(355,891),(306,891),(298,866)],.15,-.46,wood,.008)
for name,top,bottom in [('upper',276,303),('middle',526,553),('lower',766,802)]:
    rect('GEO-'+name+' shelf • solid depth',376,top,1042,bottom,.13,-.40,wood,.007)
# Flowing arch: separate joined front/back surfaces along a measured contour.
outer=[(340,264),(352,202),(389,146),(445,98),(518,62),(620,38),(727,29),(837,34),(949,53),(1050,83),(1135,114),(1188,149)]
inner=[(1042,275),(1029,229),(992,194),(942,168),(871,151),(776,142),(675,145),(580,158),(490,183),(426,218),(388,268)]
solid('GEO-Hand carved arch • full thickness',outer+inner,.15,-.43,wood,.006)

# Relief leaves follow the approved carving. They stand proud of the timber.
leaves=[[(584,103),(613,92),(652,100),(672,121),(640,127),(610,118)],[(656,69),(641,49),(675,56),(705,77),(723,102),(687,92)],[(742,40),(779,43),(803,67),(807,95),(777,81)],[(888,90),(930,66),(954,83),(933,111),(905,117)],[(1080,194),(1113,163),(1138,155),(1121,183),(1096,201)],[(1130,277),(1178,265),(1165,287),(1138,297)],[(1085,655),(1100,614),(1125,592),(1110,629)],[(1104,750),(1138,722),(1159,733),(1137,752)],[(1110,691),(1082,669),(1085,649),(1110,670)]]
for i,outline in enumerate(leaves):solid('GEO-Carved laurel leaf %02d'%i,outline,.175,.14,foliage,.002)
# The collection control is physical, raised brass, including a cupped handle.
rect('GEO-Collections engraved plate',1054,382,1202,587,.18,.125,brass,.009)
handle=[]
for i in range(21):
    a=math.pi-i*math.pi/20;handle.append((1131+53*math.cos(a),514-26*math.sin(a)))
handle.extend([(1184,521),(1078,521)])
solid('ACT-Collections brass pull',handle,.245,.18,brass,.004)
rect('GEO-Open index inset',1080,542,1177,568,.191,.181,brass,.003)

# Independent foliage on the upper shelf, with actual silhouette and parallax.
for i,outline in enumerate(json.loads((HERE/'ivy-contours.json').read_text())):
    solid('GEO-Registered ivy leaf %02d'%i,outline,.115+(i%5)*.006,.105,foliage)
# Image-matched earthenware pot is a lathed, closed vessel.
profile=[(0,0),(20,0),(34,9),(37,23),(30,38),(23,42),(24,48)]
verts=[];faces=[]
for radius,h in profile:
    for j in range(32):
        a=j*math.tau/32;verts.append(point(612+radius*math.cos(a),277-h,-.05+radius/400*math.sin(a)))
for k in range(len(profile)-1):
    for j in range(32):a=k*32+j;b=k*32+(j+1)%32;faces.append((a,b,b+32,a+32))
me=bpy.data.meshes.new('Hand thrown pot');me.from_pydata(verts,[],faces);me.materials.append(wood);me.update()
o=bpy.data.objects.new('GEO-Ivy earthenware vessel',me);col.objects.link(o);o.parent=root
uv=me.uv_layers.new()
for p in me.polygons:
    p.use_smooth=True
    for li in p.loop_indices:
        v=me.vertices[me.loops[li].vertex_index].co;x,y=pixels(v);uv.data[li].uv=(x/1536,1-y/1024)

# Author the architectural surround as continuous three-dimensional surfaces.
exec(compile((HERE/'alcove.py').read_text(encoding='utf-8'),str(HERE/'alcove.py'),'exec'))

# Reuse the original room's actual potted ivy, fitted to the reference ledge.
plant=bpy.data.objects.get('Hanging Plant');pot=bpy.data.objects.get('Flower Pot')
if plant and pot:
    bpy.context.view_layer.update();pts=[pot.matrix_world@Vector(c) for c in pot.bound_box];center=sum(pts,Vector())/8
    width=max(v.x for v in pts)-min(v.x for v in pts);scale=.22/width
    target=root.matrix_world@Vector(point(1485,520,.07))
    world=Matrix.Translation(target)@Matrix.Diagonal((scale,scale,scale,1))@Matrix.Translation(-center)@plant.matrix_world
    plant.parent=root;plant.matrix_parent_inverse.identity();plant.matrix_world=world;plant.name='ENV-Library hanging ivy'
    clay=pot.data.materials[0].copy();clay.name='MAT-Worn ochre earthenware';pot.data.materials[0]=clay
    bs=clay.node_tree.nodes.get('Principled BSDF')
    for link in list(bs.inputs['Base Color'].links):clay.node_tree.links.remove(link)
    bs.inputs['Base Color'].default_value=(.21,.12,.054,1);bs.inputs['Roughness'].default_value=.87

# A static assembly of the existing room's real armillary retains correct joined
# transforms. Its old animation tracks must not overwrite a newly parented pose.
bpy.context.view_layer.update()
delta=Matrix.Translation((.88,-.18,.64))@Matrix.Diagonal((.72,.72,.72,1))@Matrix.Translation((-.58,.5,-.64))
for name in ['Icosphere','Enclosing_Ring','Mesh_0.002','SpinnerRing_1','SpinnerRing_2','SpinnerRing_3','SpinnerRing_4']:
    original=bpy.data.objects.get(name)
    if not original or original.type!='MESH':continue
    world=delta@original.matrix_world
    copy=original.copy();copy.data=original.data.copy();copy.animation_data_clear();copy.name='PROP-Desk armillary '+name;col.objects.link(copy);copy.parent=root;copy.matrix_parent_inverse.identity();copy.matrix_world=world
    if name=='Icosphere':
        copy.data.materials[0]=copy.data.materials[0].copy()
        for node in copy.data.materials[0].node_tree.nodes:
            if node.type=='BSDF_PRINCIPLED':node.inputs['Emission Strength'].default_value=.18
    original.hide_render=True;original.hide_set(True)

# Carve a real recess into the original room wall at the new desk-facing location.
# This is the original textured mesh, deformed continuously; no wall hides the model.
bpy.context.view_layer.update()
wall=bpy.data.objects['Mesh1.003'];wall.data=wall.data.copy();inv=root.matrix_world.inverted();to_wall=wall.matrix_world.inverted()@root.matrix_world
def ease(t):t=max(0,min(1,t));return t*t*(3-2*t)
changed=0
for vertex in wall.data.vertices:
    q=inv@wall.matrix_world@vertex.co;x,y,z=q.x,q.z,-q.y
    w=(1-ease((abs(x)-2.35)/.40))*ease((y+.03)/.08)*(1-ease((y-2.72)/.40))*(1-ease((z-.75)/.5))
    d=w*max(0,z+.66)
    if d>1e-8:q.y+=d;vertex.co=to_wall@q;changed+=1
wall.data.update();wall.name='ENV-Library alcove shell'
bpy.ops.object.select_all(action='DESELECT');wall.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(SITE/'project-assets'/'enchanted-room-wall.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animations=False,export_materials='PLACEHOLDER',export_lights=False)
wall.name='Mesh1.003';print('Wall vertices fitted',changed,flush=True)

# Web export contains the integrated alcove. Room and desk remain original assets.
bpy.context.view_layer.update();bpy.ops.object.select_all(action='DESELECT')
for o in [root]+list(root.children_recursive):o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(SITE/'project-assets'/'enchanted-cabinet.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animations=False,export_cameras=False,export_lights=True)

# Actual website bindings: identical textures, geometry, pivots and 17 actions.
before=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=str(HERE/'enchanted-project-bindings.glb'))
imported=set(bpy.data.objects)-before
for o in imported:
    if o.parent not in imported:o.parent=root
scene.frame_set(0)
bpy.ops.file.pack_all()

camera=scene.camera;camera.animation_data_clear();camera.data.animation_data_clear()
eye=root.matrix_world@Vector((0,-4.4,1.12));target=root.matrix_world@Vector((0,0,1.22));camera.location=eye;camera.rotation_euler=(target-eye).to_track_quat('-Z','Y').to_euler();camera.data.type='PERSP';camera.data.lens=41.25
scene.render.resolution_x=1440;scene.render.resolution_y=1080;scene.render.resolution_percentage=100
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
scene['Enchanted library']='Approved cabinet reconstructed as solid meshes in the SAME room as the desk book. Shared runtime camera pans to this installation.'
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Enchanted_Desk_Room.blend'))
report={'file':str(HERE/'Enchanted_Desk_Room.blend'),'asset':str(SITE/'project-assets'/'enchanted-cabinet.glb'),'parts':len(root.children_recursive),'root_matrix':[list(r) for r in root.matrix_world],'same_room_object_count':len(scene.objects),'geometry':'closed structural members and separately modeled relief; no background plane'}
(HERE/'build-report.json').write_text(json.dumps(report,indent=2));print('ENCHANTED_BUILD',json.dumps(report),flush=True)
