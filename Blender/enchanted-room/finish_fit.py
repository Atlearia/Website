import bpy,json
from mathutils import Vector
import numpy as np
from pathlib import Path
here=Path(__file__).resolve().parent;site=here.parents[1]/'Website';scene=bpy.context.scene
root=bpy.data.objects['ARM-Enchanted installation'];wall=bpy.data.objects['Mesh1.003'];bpy.context.view_layer.update()
inv=root.matrix_world.inverted();to_wall=wall.matrix_world.inverted()@root.matrix_world
def ease(t):t=max(0,min(1,t));return t*t*(3-2*t)
changed=0
for v in wall.data.vertices:
 q=inv@wall.matrix_world@v.co;x,y,z=q.x,q.z,-q.y
 w=(1-ease((abs(x)-2.35)/.4))*ease((y+.03)/.08)*(1-ease((y-2.72)/.40))*(1-ease((z-3.1)/.4));d=w*max(0,z+.66)
 if d>1e-8:q.y+=d;v.co=to_wall@q;changed+=1
wall.data.update();wall.name='ENV-Library alcove shell';bpy.ops.object.select_all(action='DESELECT');wall.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(site/'project-assets/enchanted-room-wall.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animations=False,export_materials='PLACEHOLDER',export_lights=False)
wall.name='Mesh1.003'
# Continue the upper bark without a rectangular UV seam at the reference edge.
shell=bpy.data.objects['ENV-Continuous carved root alcove'].data
indices=np.empty(len(shell.loops),dtype=np.int32);shell.loops.foreach_get('vertex_index',indices)
x=-210+(indices%145)*(1956/144);y=-390+(indices//145)*(1350/128)
y=np.where(y<0,-y*.10,y);x=np.where(x<0,-x*.3,np.where(x>1536,1536-(x-1536)*.3,x))
uv=np.column_stack((x/1536,1-y/1024)).astype(np.float32);shell.uv_layers.active.data.foreach_set('uv',uv.ravel())
back=bpy.data.materials.get('Deep olive woven cabinet backing')
if back:
 image=bpy.data.images.get('deep-olive-backing')
 if not image:
  source=bpy.data.images.get('05-project-shelf-empty.png');w,h=source.size
  pixels=np.array(source.pixels[:],dtype=np.float32).reshape(-1,4);pixels[:,:3]*=np.array([.60,.65,.58],dtype=np.float32)
  image=bpy.data.images.new('deep-olive-backing',width=w,height=h,alpha=False);image.pixels.foreach_set(pixels.ravel());image.filepath_raw=str(here/'deep-olive-backing.png');image.file_format='PNG';image.save();image.pack()
 for node in back.node_tree.nodes:
  if node.type=='TEX_IMAGE':node.image=image
for name in ['Mesh_0.003','Octagon cut diamond.001']:
 if name in bpy.data.objects:bpy.data.objects[name].hide_render=True
# Connect the registered ivy leaves with actual rounded stems in depth.
mat=bpy.data.materials.new('MAT-Ivy woody stems');mat.diffuse_color=(.08,.10,.026,1);mat.use_nodes=True
bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=mat.diffuse_color;bs.inputs['Roughness'].default_value=.88
paths=[[(610,238),(570,218),(530,230),(476,254),(439,292),(419,340),(401,393)],[(562,224),(520,197),(472,205),(437,225)],[(475,253),(440,249),(407,272),(390,307)],[(436,300),(451,325),(422,352)]]
for o in list(root.children_recursive):
 if o.name.startswith('GEO-Living ivy stem'):bpy.data.objects.remove(o,do_unlink=True)
for i,path in enumerate(paths):
 c=bpy.data.curves.new('Living ivy stem','CURVE');c.dimensions='3D';c.bevel_depth=.003;c.bevel_resolution=2;s=c.splines.new('BEZIER');s.bezier_points.add(len(path)-1)
 for b,(x,y) in zip(s.bezier_points,path):b.co=((x-768)/400*.97,-.125,1.22+((1000-y)/400-1.22)*.97);b.handle_left_type=b.handle_right_type='AUTO'
 o=bpy.data.objects.new('GEO-Living ivy stem %02d'%i,c);root.users_collection[0].objects.link(o);o.parent=root;c.materials.append(mat)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
def static(o):
 p=o
 while p and p!=root:
  if p.name.startswith(('BOOK_','Project bindings')):return False
  p=p.parent
 return True
bpy.ops.object.select_all(action='DESELECT')
for o in [root]+list(root.children_recursive):
 if static(o):o.hide_set(False);o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(site/'project-assets/enchanted-cabinet.glb'),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animations=False,export_cameras=False,export_lights=True)
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Enchanted_Desk_Room.blend'));print('Overscan wall fit',changed)
