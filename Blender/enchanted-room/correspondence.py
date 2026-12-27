"""Add an independent writing stand and its brass letter box to the desk room.

Run with Blender 5.1 on Enchanted_Desk_Room.blend. Keep the original file and
the shelf atlas intact. All dimensions below are in metres, ordered from the
front as (right, up, forward). Export only the new assembly for the web scene.
"""
from pathlib import Path
from math import sin, cos, pi, tau, atan2, radians
from mathutils import Vector
import bpy, bmesh

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] / 'Website'
ASSETS = SITE / 'project-assets'
scene = bpy.context.scene
assert bpy.data.filepath.endswith('Enchanted_Desk_Room.blend')
cabinet = scene.objects['ARM-Enchanted installation']
scene.frame_set(1)
col = bpy.data.collections.new('COL-Correspondence')
scene.collection.children.link(col)

def point(x,y,d):
    return Vector((x,-d,y))

def obj(name,data,parent,at=(0,0,0)):
    o = bpy.data.objects.new(name, data)
    col.objects.link(o)
    o.parent = parent
    o.location = point(*at)
    return o

def material(name,color,met=0,rough=.6):
    m = bpy.data.materials.new('Letter-'+name)
    b = m.node_tree.nodes.get('Principled BSDF')
    m.diffuse_color = (*color,1)
    b.inputs['Base Color'].default_value = m.diffuse_color
    b.inputs['Metallic'].default_value = met
    b.inputs['Roughness'].default_value = rough
    return m

wood = material('walnut',(.22,.067,.022),0,.55)
rose = material('burr',(.39,.14,.052),0,.48)
dark = material('recess',(.029,.012,.007))
brass = material('brass',(.71,.34,.11),.81,.42)
old = material('bronze',(.33,.138,.047),.77,.57)
gold = material('gilding',(.94,.58,.21),.67,.35)
green = material('velvet',(.012,.049,.036),0,.84)
wax = material('wax',(.32,.021,.009),.19,.39)
paper = material('fold',(.84,.59,.3),0,.84)
fold = material('crease',(.53,.299,.123),0,.72)
edge = material('silk',(.99,.74,.404),.15,.42)
emerald = material('cabochon',(.008,.139,.081),.35,.2)

def mesh(parent,name,verts,faces,mat,b=0,smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([point(*p) for p in verts],[],faces)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(me)
    bm.free()
    me.update()
    o = obj(name,me,parent)
    me.materials.append(mat)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if b:
        m=o.modifiers.new('Softened lip','BEVEL')
        m.width=b
        m.segments=3
        m.harden_normals=True
        o.modifiers.new('Cabinet normals','WEIGHTED_NORMAL')
    return o

def slab(p,poly,front,back,mat,b=0,name='GEO-Carving'):
    n=len(poly)
    v=[(x,y,z) for z in [front,back] for x,y in poly]
    f=[tuple(range(n)),tuple(reversed(range(n,n*2)))]
    f.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
    return mesh(p,name,v,f,mat,b)

def box(p,x,y,w,h,front,back,mat,b=0,name='GEO-Moulding',notch=0):
    a=x-w/2; c=x+w/2; l=y-h/2; u=y+h/2; r=notch
    poly=[(a,l),(c,l),(c,u),(a,u)] if not r else [
        (a+r,l),(c-r,l),(c,l+r),(c,u-r),(c-r,u),(a+r,u),(a,u-r),(a,l+r)]
    return slab(p,poly,front,back,mat,b,name)

def turned(p,x,y,z,profile,mat,front=False,n=28,name='GEO-Turned detail',waxedge=0):
    v=[]
    for h,r in profile:
        for i in range(n):
            a=tau*i/n
            r1=r*(1+waxedge*(.47*sin(5*a)+.3*cos(7*a)+.4*sin(11*a)))
            X,Y=r1*cos(a),r1*sin(a)
            v.append((x+X,y+Y,z+h) if front else (x+X,y+h,z+Y))
    f=[tuple(range(n)),tuple(reversed(range(len(v)-n,len(v))))]
    for j in range(len(profile)-1):
        for i in range(n):
            a=j*n+i;c=j*n+(i+1)%n
            f.append((a,a+n,c+n,c))
    o=mesh(p,name,v,f,mat,smooth=True)
    for i in (0,1): o.data.polygons[i].use_smooth=False
    return o

def tube(p,pts,r,mat,name='GEO-Inlaid wire',n=7):
    points=[Vector(q) for q in pts]
    v=[]; f=[]
    prev=Vector((0,0,1))
    for j,pt in enumerate(points):
        tangent=(points[min(j+1,len(pts)-1)]-points[max(0,j-1)]).normalized()
        across=prev.cross(tangent).normalized()
        if not across.length: across=Vector((1,0,0))
        prev=tangent.cross(across).normalized()
        for i in range(n):
            a=tau*i/n
            v.append(pt+(prev*cos(a)+across*sin(a))*r)
            if j:
                l=j*n+i;k=j*n+(i+1)%n
                f.append((l-n,k-n,k,l))
    f.extend([tuple(range(n)),tuple(reversed(range(len(v)-n,len(v))))])
    return mesh(p,name,v,f,mat,smooth=True)

def star(p,x,y,z,r,mat):
    return slab(p,[(x+cos(t*pi/4)*r*(.31 if t%2 else .85), y+sin(t*pi/4)*r*(.31 if t%2 else 1.12)) for t in range(8)],z,z-r*.17,mat,.045*r,'GEO-North star')

def leaf(p,x,y,z,dx,dy,w,mat):
    # Curved elliptical blade, folded around a raised central vein.
    v=[];f=[];mid=[]
    ang=atan2(dy,dx)
    for j in range(10):
        t=j/9
        s=sin(pi*t)**.86
        for i in range(5):
            k=(i-2)/2
            bend=w*(k*(s+.011)+.34*sin(t*pi))
            X=x+dx*t-sin(ang)*bend
            Y=y+dy*t+cos(ang)*bend
            v.append((X,Y,z+w*(s*(.96-.55*abs(k))+.28*t)))
            if i==2:mid.append(v[-1])
            if j*i: f.append((5*j+i-6,5*j+i-5,5*j+i,5*j+i-1))
    o=mesh(p,'GEO-Repousse leaf',v,f,mat,smooth=True)
    mod=o.modifiers.new('Leaf metal','SOLIDIFY');mod.thickness=w*.15
    tube(p,mid[:8],w*.061,gold,n=5)

def signet(p,x,y,z,r):
    turned(p,x,y,z,[(0,r*.91),(.002,r),(.006,r),(.0095,r*.88),(.0095,r*.8),(.0068,r*.74),(.0068,r*.1)],wax,True,60,'GEO-Beeswax seal',.083)
    tube(p,[(x+cos(t*tau/44)*r*.69,y+sin(t*tau/44)*r*.69,z+.0071) for t in range(45)],.00075,gold,n=6)
    star(p,x,y,z+.009,r*.45,gold)

def finish_uv(o):
    me=o.data
    uv=me.uv_layers.new(name='Carving grain')
    dx,dy,dz=o.dimensions
    # Reuse actual worn edges, branches of oak and the interior cloth from
    # the cabinet atlas. Map each fitting independently to avoid broad stripes.
    coords=[v.co for v in me.vertices]
    def norm(a,b,t):return (t-a)/(b-a) if a!=b else 0
    bounds=[(min(q),max(q)) for q in zip(*coords)]
    for face in me.polygons:
        a=max(range(3),key=lambda j:abs(face.normal[j]))
        for li in face.loop_indices:
            x,y,z=me.vertices[me.loops[li].vertex_index].co
            u,v=[(y,z),(x,z),(x,y)][a]
            if dx>dz and a!=0:u,v=v,u
            U,V,H=[norm(*bounds[i],t) for i,t in enumerate([x,y,z])]
            if me.materials[0] in (wood,rose,green):
                horiz=V if a==0 else U
                vert=V if a==2 else H
                if me.materials[0]==green:
                    px,py=422+horiz*529,329+vert*177
                elif o.name.startswith('GEO-Curved'):
                    # The front sweeps above the arch of the parchment.
                    t=x/.278
                    yh=norm(curve(t)*.12+.349,curve(t)+.021,z) if a==1 else vert
                    px,py=364+horiz*823,870-yh*55
                elif dz>dx:
                    px,py=1196+horiz*24,341+vert*421
                elif dx>.55:
                    px,py=390+horiz*637,553-vert*24 if a==1 else 873-vert*50
                else:
                    px,py=412+horiz*438,833+vert*35
                uv.data[li].uv=(px/1536,1-py/1024)
            else: uv.data[li].uv=(u*6.71+1.37,v*4.74+.43)

stand=obj('ARM-Correspondence',None,None,(.581,.63,.624))
stand.rotation_euler.z=radians(-4)
stand.scale=(.90,)*3
# The stand is deliberately forward of the brass globe. Its two broad feet
# clear the raised central relief and leave space to turn the book's pages.
for s in (-1,1):
    for d in (-.066,.084):
        turned(stand,s*.248,-.006,d,[(0,.023),(.004,.026),(.008,.026),(.012,.019),(.018,.021)],old)
for y,w,h,d,m,b in [
    (.018,.654,.022,.118,wood,.007),(.031,.647,.005,.113,brass,.0016),
    (.043,.627,.021,.104,rose,.004),(.056,.636,.008,.109,wood,.003),
    (.061,.632,.002,.107,brass,.0006),(.066,.641,.009,.112,wood,.003)]:
    box(stand,0,y,w,h,d,-d+.012,m,b,'GEO-Stepped writing base',.004)
# A bronze escutcheon inset in the front edge of the writing base.
# The engraving changes with the reader's route.
back_plate=obj('ARM-Return plate',None,stand,(0,.039,.123))
box(back_plate,0,0,.266,.052,-.003,-.022,old,.002,'GEO-Return escutcheon',.008)
box(back_plate,0,0,.259,.046,-.001,-.004,brass,.001,'GEO-Return fillet',.006)
box(back_plate,0,0,.254,.041,0,-.002,dark,.0007,'GEO-Return field',.005)
for side in [-1,1]:
    turned(back_plate,side*.116,0,0,[(0,.0045),(.002,.0039),(.003,.0022)],gold,True,16)
frame=obj('ARM-Reading frame',None,stand,(0,.07,.029))
frame.rotation_euler.x=radians(-12)
# Backboard and recessed green lining
box(frame,0,.212,.534,.43,-.012,-.038,wood,.006,'GEO-Reading board')
box(frame,0,.214,.508,.408,-.009,-.014,old,.002)
box(frame,0,.214,.501,.401,-.007,-.01,green,.001)
for i in [-1,1]:
    for j in [-1,1]:
        tube(frame,[(.237*i,.215+.028*j,-.006),(.237*i,.215+.17*j,-.006),(.225*i,.215+.185*j,-.006),(.026*i,.215+.185*j,-.006)],.00082,brass)
        leaf(frame,.234*i,.215+.18*j,-.005,-.032*i,-.023*j,.006,brass)
        leaf(frame,.234*i,.215+.18*j,-.005,-.008*i,-.031*j,.004,old)
    # Pairs of delicate compass rose motifs behind the closed letter
    for j in range(11):
        a=(j-5)*.212
        x=sin(a)*.147; y=cos(a)*.142
        tube(frame,[(.12*x,.215+i*.034,-.006), (x,.215+i*(.016+y),-.006)],.00056,old,n=5)
        star(frame,x,.215+i*(.016+y),-.005,.0033 if j!=5 else .008,brass)
    # Long turned columns, flared capitals and guide rail inlay
    x=i*.282
    turned(frame,x,0,0,[(0,.032),(.014,.032),(.019,.028),(.03,.028),(.04,.023),
                         (.057,.022),(.067,.017),(.363,.017),(.375,.023),(.385,.024),
                         (.396,.028),(.412,.028),(.425,.032),(.433,.032)],rose,n=32,name='GEO-Walnut column')
    for y,r,h in [(0,.034,.013),(.028,.03,.008),(.057,.025,.013),(.363,.025,.013),(.394,.03,.009),(.419,.034,.014)]:
        turned(frame,x,y,0,[(0,r*.92),(.002,r),(h-.002,r),(h,r*.91)],brass)
    for j in range(10):
        a=tau*j/10
        tube(frame,[(x+.017*cos(a),.068,.017*sin(a)),(x+.017*cos(a),.366,.017*sin(a))],.0013,old)
    turned(frame,x,.433,0,[(0,.016),(.006,.019),(.01,.012),(.015,.014),(.021,.017),(.029,.015),(.041,.009),(.052,.001)],brass,name='GEO-Acorn finial')
    turned(frame,x,.451,0,[(0,.017),(.004,.018),(.008,.018),(.01,.016)],old)
    box(frame,x,.215,.008,.36,.021,.014,brass,.002)
# Scroll mounting point sits at the centre of the spindle travel
axis=obj('REF-Scroll centre',None,frame,(0,.215,.047))

# Curving crest and raised marquetry vines.
def curve(t):
    return .426 + .059*(1-t*t)**2 + .004*cos(3*pi*t)
ts=[i/40 for i in range(-40,41)]
slab(frame,[(.278*t,curve(t)+.021) for t in ts]+[(.278*t,curve(t)*.12+.349) for t in reversed(ts)],.018,-.042,wood,.0035,'GEO-Curved bookmatched crown')
for y,r,m in [(.018,.006,rose),(.0095,.0013,brass),(.023,.002,brass)]:
    tube(frame,[(.278*t,curve(t)+y,.018) for t in ts],r,m,n=10)
tube(frame,[(-.281,.403,.019),(.281,.403,.019)],.002,brass)
for s in [-1,1]:
    def stem(t):
        return .427+.023*(1-t)**2-.005*sin(4*pi*t)
    tube(frame,[(s*(.026+.234*t/52),stem(t/52),.02) for t in range(53)],.0027,old,n=9)
    for j in range(6):
        t=.015+j*.144
        x=s*(.026+.234*t)
        y=stem(t)
        leaf(frame,x,y,.021,s*.032,(.032-.019*t)*(-1 if j%2 else 1),.008,brass if j%2 else gold)
    for j in range(3):
        turned(frame,s*(.064+.065*j),stem(.17+.27*j),.022,[(0,.005),(.004,.004),(.006,.001)],gold,True,n=14)
turned(frame,0,.453,.019,[(0,.041),(.004,.041),(.009,.039),(.01,.033),(.015,.033),(.017,.029)],old,True,60)
turned(frame,0,.453,.035,[(0,.032),(.002,.033),(.004,.03),(.004,.028),(.002,.027)],gold,True,60)
turned(frame,0,.453,.036,[(0,.027),(.003,.027),(.007,.023),(.01,.013),(.011,.005)],emerald,True,60)
star(frame,0,.453,.049,.017,gold)
# Shelf fitting in the same room as the stand, directly under the original pull.
plate=obj('ARM-Letter box',None,None)
plate.matrix_world=cabinet.matrix_world.copy()
plate.location+=point(.869,.823,.173)
box(plate,0,0,.362,.31,.003,-.049,dark,.007,'GEO-Letter mortise',.016)
box(plate,0,0,.355,.304,.011,-.004,brass,.005,'GEO-Foundry lip',.014)
box(plate,0,0,.343,.293,.015,.008,old,.003,'GEO-Escutcheon',.012)
box(plate,0,0,.326,.276,.018,.014,brass,.001,'GEO-Fillet',.011)
box(plate,0,0,.321,.271,.02,.016,wood,.001,'GEO-Heartwood inset',.01)
for s in [-1,1]:
    for j in [-1,1]:
        turned(plate,s*.151,j*.127,.02,[(0,.01),(.004,.009),(.007,.006),(.008,.003)],gold,True,18)
        tube(plate,[(s*.151-.004,j*.127+.002,.028),(s*.151+.004,j*.127-.002,.028)],.0014,old)
    leaf(plate,s*.145,.111,.022,-s*.032,-.025,.01,gold)
    leaf(plate,s*.14,.12,.021,-s*.044,-.003,.009,brass)
    leaf(plate,s*.145,-.113,.022,-s*.026,.018,.008,brass)
box(plate,0,.018,.254,.067,.028,.016,brass,.004,notch=.012)
box(plate,0,.018,.243,.054,.03,.025,dark,.003,notch=.01)
letter=obj('ACT-Sealed letter',None,plate,(0,-.013,.028))
box(letter,0,.058,.186,.118,.008,-.002,fold,.003,'GEO-Envelope',.005)
box(letter,0,.059,.18,.11,.01,.006,paper,.0015)
slab(letter,[(-.089,.005),(.089,.005),(0,.068)],.012,.009,edge,.0012)
slab(letter,[(-.09,.113),(.09,.113),(0,.038)],.014,.011,fold,.001)
slab(letter,[(-.09,.115),(.09,.115),(0,.046)],.016,.013,edge,.0015)
signet(letter,0,.053,.016,.027)
box(plate,0,-.024,.259,.022,.056,.018,old,.005)
box(plate,0,-.019,.267,.011,.058,.019,gold,.003)
box(plate,0,-.081,.283,.071,.028,.019,dark,.004,'GEO-Name recess',.012)
def label():
    c=bpy.data.curves.new('Contact serif','FONT')
    c.body='CONTACT'
    c.space_character=1.09
    c.align_x='CENTER';c.align_y='CENTER'
    c.font=bpy.data.fonts.load('C:/Windows/Fonts/georgiab.ttf')
    c.extrude=.0012;c.bevel_depth=.00046;c.resolution_u=5
    c.materials.append(edge)
    o=obj('TXT-Contact',c,plate,(0,-.08,.031))
    o.rotation_euler.x=pi/2
    bpy.context.view_layer.update()
    c.size=.244/o.dimensions.x
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.convert(target='MESH')
label()
# A small cut-glass inkwell on the right, with a split goose quill.
ink=material('ink',(.012,.036,.044),.39,.24)
nib=material('nib',(.28,.136,.045),.28,.49)
barb=material('barb',(.43,.34,.22),.09,.85)
quartz=material('quartz',(.12,.066,.025),.08,.82)
well=obj('ARM-Inkwell',None,stand,(.384,.002,.058))
turned(well,0,0,0,[(0,.048),(.004,.054),(.011,.054),(.014,.047)],old,n=32,name='GEO-Ink foot')
turned(well,0,0,0,[(.012,.045),(.02,.05),(.027,.051),(.062,.047),(.071,.044),(.082,.023),(.09,.022)],ink,n=12,name='GEO-Inkwell')
turned(well,0,0,0,[(.075,.035),(.078,.034),(.081,.026),(.086,.024),(.088,.025),(.092,.025),(.095,.028),(.1,.028),(.103,.024)],brass)
for y,r in [(.017,.05),(.068,.045),(.086,.026)]:
    turned(well,0,0,0,[(y-.001,r), (y,r+.001), (y+.001,r)],gold,n=36)
turned(well,0,0,0,[(.102,.017),(.104,.017)],ink)
for j in range(12):
    a=tau*j/12
    tube(well,[(r*cos(a),h,r*sin(a)) for r,h in [(.05,.016),(.052,.026),(.048,.064),(.045,.07)]],.00115,old)
turned(well,0,.043,.049,[(0,.018),(.002,.019),(.004,.017)],brass,True)
turned(well,0,.043,.052,[(0,.015),(.002,.015)],green,True)
star(well,0,.043,.056,.011,gold)
quill=obj('ACT-Quill',None,well,(0,.104,0))
# The very tip is the writing pivot. Keep a marker on the instrument so
# changing the nib length here also changes its point of contact in the room.
obj('REF-Nib',None,quill,(0,-.036,0))
turned(quill,0,0,0,[(-.036,.00034),(-.034,.00082),(-.020,.0056),(-.016,.0058),(-.011,.0046),(-.008,.0042)],gold,n=18,name='GEO-Pen nib')
tube(quill,[(0,-.035,.00072),(0,-.027,.00334),(0,-.020,.0056)],.00037,ink,n=6)
turned(quill,0,-.020,.00525,[(0,.00115),(.0006,.001)],ink,True,12)
turned(quill,0,0,0,[(-.012,.0045),(-.010,.0053),(-.007,.0053),(-.006,.0044)],old,n=18)
turned(quill,0,0,0,[(-.009,.004),(.012,.005),(.099,.003)],nib,n=12)
for h in [.024,.036,.074]:
    turned(quill,0,h,0,[(0,.005),(.002,.006),(.005,.005)],brass,n=12)
def spine(t):
    return Vector((.088*t**1.57+.002*sin(t*pi*1.35),.079+t*.247,.029*sin(pi*t)-.011*t))
tube(quill,[spine(t/32) for t in range(33)],.00135,nib)
def vane(t,k,side):
    s=max(.00001,sin(pi*t))**.61
    # The outer barbs run up the shaft and are split in a few places.
    cuts=[.093,.575,.641,.81] if side==1 else [.135,.267,.508,.514,.73,.886]
    split=max(max(.0,1-abs(u-t)*120) for u in cuts)
    r=(.029 if side<0 else .024)*s*(1+.035*sin(311*t)+.024*cos(90*t)-.70*split)
    return spine(t)+Vector((side*r*k, k*s*(.029-.008*side), -r*k*(.19+.44*t)+s*.002*sin(pi*k)))
for side in [-1,1]:
    vertices=[];faces=[]
    for j in range(151):
        for i in range(5):
            vertices.append(vane(j/150,i/4,side))
            if i*j:
                a=j*5+i
                faces.append((a-6,a-5,a,a-1))
    o=mesh(quill,'GEO-Feather vane',vertices,faces,barb,smooth=True)
    # Bronze bands, a translucent tip, and the dipped outer edge of the vane.
    color=o.data.color_attributes.new(name='Plumage',type='FLOAT_COLOR',domain='POINT')
    o.data.color_attributes.active_color=color
    for v in o.data.vertices:
        t=(v.index//5)/150;u=(v.index%5)/4
        pattern=t+.068*sin(u*pi*.72)
        mark=max(0,cos(34*pattern-1))**2.5
        stain=min(1.,max(0.,(pattern-.68)*4.))
        light=(.64+.24*sin(u*pi)+.08*cos(307*t))*(.91 if side>0 else 1)
        light*=1-.62*mark*(.23+stain)
        light*=1-.76*stain
        color.data[v.index].color=(light,light*(.88+.12*u),light*(.73+.27*u),1)
    mod=o.modifiers.new('Feather thickness','SOLIDIFY');mod.thickness=.00035
    for j in range(2,149,3):
        t=j/150
        tube(quill,[vane(t,u/4,side)+Vector((0,0,.00024)) for u in range(5)],.00018,quartz if j%2 or t>.72 else nib,n=4)
tube(quill,[spine(t/32)+Vector((0,0,.0013)) for t in range(32)],.00048,paper)

# The original Blender travel and axle rotation stay in the shared room.
existing=set(scene.objects)
bpy.ops.import_scene.gltf(filepath=str(ASSETS/'loom.glb'))
imported=set(scene.objects)-existing
loom=next(o for o in imported if 'Wayfarers_Loom installation' in o.name)
rollers=[o for o in loom.children if 'Traveling scroll' in o.name]
leaflet=next(o for o in loom.children if 'Unfurling' in o.name)
keep={loom,leaflet,*rollers}
for o in rollers: keep.update(o.children_recursive)
for o in imported:
    if o not in keep or 'Gear tooth' in o.name or 'Sliding roller' in o.name or 'Guide pin' in o.name:
        # Only the new import is pruned. Do not disturb the original scene.
        bpy.data.objects.remove(o,do_unlink=True)
        continue
    for c in list(o.users_collection): c.objects.unlink(o)
    col.objects.link(o)
    if o.type=='MESH':
        o.data.materials.clear()
        if 'parchment' in o.name:
            o.data.materials.append(material('vellum',(.88,.67,.39)) if o==leaflet else paper)
        else: o.data.materials.append(wood if 'Walnut' in o.name else brass)
loom.parent=frame
loom.name='ARM-Post scroll'
scale=.27
loom.scale=(scale,scale,scale)
loom.location=point(0,.215-1.32*scale,.047-.18*scale)
for roller in rollers:
    for s in (-1,1):
        for x,w,m in [(.815,.009,brass),(.839,.022,old),(.855,.006,gold),(.91,.008,brass)]:
            ring=turned(roller,0,0,0,[(-w/2,.0612),(0,.062),(w/2,.0612)],m,n=40)
            ring.location.x=x*s
            ring.rotation_euler.y=pi/2
# Pendant on the moving bottom rail. It slips from the clasp to hang below.
bottom=next(o for o in rollers if '-1' in o.name)
pendant=obj('ACT-Pendant seal',None,bottom,(0,.045,.086))
pendant.scale=(1/scale,)*3
signet(pendant,0,0,0,.029)
for f,y in [(54,.045),(69,-.042),(78,-.024),(86,-.03),(124,-.03)]:
    pendant.location.z=y
    pendant.keyframe_insert('location',frame=f)
# Texture coordinates are authored per face, including side walls and returns.
bpy.context.view_layer.update()
for o in col.objects:
    if o.type=='MESH' and not o.data.uv_layers: finish_uv(o)
# Bind the in-room atlas after export. The browser shares the copy it
# already loaded for the cabinet.
def bind_atlas():
    tex=bpy.data.images['05-project-shelf-empty.png']
    for m in (wood,rose,green):
        n=m.node_tree.nodes
        src=n.new('ShaderNodeTexImage');src.image=tex
        m.node_tree.links.new(src.outputs['Color'],n.get('Principled BSDF').inputs['Base Color'])
scene.frame_set(54)
bpy.context.preferences.filepaths.save_version=0
scene.frame_start=54;scene.frame_end=124
scene.render.fps=24
bpy.ops.object.select_all(action='DESELECT')
for o in col.objects:o.select_set(True)
bpy.context.view_layer.objects.active=stand
bpy.ops.export_scene.gltf(filepath=str(ASSETS/'correspondence.glb'),export_format='GLB',use_selection=True,use_active_scene=True,
    export_apply=True,export_vertex_color='ACTIVE',export_animations=True,export_animation_mode='ACTIVE_ACTIONS',
    export_frame_range=True,export_force_sampling=True,export_anim_slide_to_zero=True,
    export_cameras=False,export_lights=False)
bind_atlas()
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Correspondence_Desk.blend'))
print('Correspondence fixture',len(col.objects),scene.frame_start,scene.frame_end)
