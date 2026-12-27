"""Author the collection pull in the combined room; export sampled web motion."""
import bpy, json, math
from pathlib import Path
from mathutils import Vector
here=Path(__file__).resolve().parent
root=bpy.data.objects['ARM-Enchanted installation']
pull=bpy.data.objects['ACT-Collections brass pull']
scene=bpy.context.scene
print('Interaction source:',bpy.data.filepath,pull.type,pull.parent.name)
scene.frame_set(1)
pivot=bpy.data.objects.get('ACT-Collection handle hinge')
if not pivot:
    points=[pull.matrix_local@Vector(c) for c in pull.bound_box]
    pivot=bpy.data.objects.new('ACT-Collection handle hinge',None)
    root.users_collection[0].objects.link(pivot);pivot.parent=root
    pivot.location=((min(p.x for p in points)+max(p.x for p in points))/2,max(p.y for p in points),min(p.z for p in points))
    bpy.context.view_layer.update();world=pull.matrix_world.copy();pull.parent=pivot;pull.matrix_world=world
rest=pivot.location.copy();pivot.rotation_mode='XYZ';pivot.animation_data_clear()
scene.render.fps=24
for frame,angle,depth in [(1,0,0),(9,-10,.012),(14,-25,.034),(19,-17,.024),(27,-10,.012)]:
    pivot.location=rest+Vector((0,-depth,0));pivot.rotation_euler=(math.radians(angle),0,0)
    pivot.keyframe_insert('location',frame=frame);pivot.keyframe_insert('rotation_euler',frame=frame)
action=pivot.animation_data.action;action.name='Collection pull • invitation and release'
for layer in action.layers:
    for strip in layer.strips:
        for bag in strip.channelbags:
            for curve in bag.fcurves:
                for key in curve.keyframe_points:key.interpolation='BEZIER';key.handle_left_type=key.handle_right_type='AUTO_CLAMPED'
samples=[]
for frame in range(1,28):
    scene.frame_set(frame);samples.append({'angle':pivot.rotation_euler.x,'depth':rest.y-pivot.location.y})
data={'source':Path(bpy.data.filepath).name,'action':action.name,'fps':24,'pivot':[rest.x,rest.z,-rest.y],'hoverFrame':8,'samples':samples}
(here.parents[1]/'Website/project-assets/collection-pull-motion.json').write_text(json.dumps(data,indent=2))
scene.frame_set(1);bpy.ops.wm.save_as_mainfile(filepath=str(here/'Enchanted_Desk_Room.blend'))
print('Saved physical pull action and 27 web samples')
