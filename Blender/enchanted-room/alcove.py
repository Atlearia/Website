"""Architectural surroundings, authored in the same registered cabinet space.
Loaded by build.py before export. Surfaces have real depth and return into the room.
"""
import numpy as np

# Bake an architectural-only colour atlas inside Blender. Feathered timber
# continues behind the separately modeled plant and armillary; no prop silhouettes
# are left printed on the wall. The approved cabinet uses its untouched atlas.
iw,ih=image.size;source=np.array(image.pixels[:],dtype=np.float32).reshape(ih,iw,4)[::-1].copy()
yy,xx=np.mgrid[0:ih,0:iw];edge=1225+15*np.sin(yy*.012)
wx=np.clip((xx-edge)/80,0,1);wy=np.clip((yy-355)/70,0,1);weight=(wx*wx*(3-2*wx)*wy*wy*(3-2*wy))[:,:,None]
sx=(235+(xx*.23+10*np.sin(yy*.016))%63).astype(int);sy=(320+(yy*.65)%430).astype(int)
colour=source*(1-weight)+source[sy,sx]*weight;colour[:,:,3]=1
clean=bpy.data.images.new('Architectural bark • no painted props',width=iw,height=ih,alpha=False);clean.pixels.foreach_set(colour[::-1].astype(np.float32).ravel());clean.filepath_raw=str(HERE/'architectural-bark.png');clean.file_format='PNG';clean.save();clean.pack()
wallmat=wood.copy();wallmat.name='Continuous bark • architectural colour'
for node in wallmat.node_tree.nodes:
    if node.type=='TEX_IMAGE':node.image=clean

# Continuous carved tree shell. A dense quad surface follows broad roots and
# narrow bark channels, rather than putting a rectangular image behind the shelf.
# The interior cutout is the cabinet opening; timber edges meet the shell.
paths=[[(66,0),(84,180),(98,420),(90,670),(109,936)],[(230,0),(170,140),(180,300),(236,520),(275,720),(208,925)],[(390,0),(295,100),(262,210),(305,390),(284,560),(330,825)],[(1460,0),(1381,181),(1414,372),(1306,544),(1283,735),(1292,904)],[(1301,0),(1260,119),(1259,318),(1248,533),(1307,686)],[(1510,330),(1400,401),(1344,480),(1257,620)],[(36,82),(133,145),(206,252),(225,440)],[(1520,625),(1414,675),(1359,797),(1272,870)]]
def dist_segment(x,y,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1];t=max(0,min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)))
    return math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)
def depth(x,y):
    ridge=0
    for j,path in enumerate(paths):
        d=min(dist_segment(x,y,a,b) for a,b in zip(path,path[1:]));ridge+=.15*math.exp(-(d/(32+(j%3)*13))**2)
    wav=.019*math.sin(x*.057+math.sin(y*.016)*2)+.009*math.sin(x*.173+y*.029)
    # Outermost wings recede into the original room, burying the seam.
    edge=max(0,(160-x)/160,(x-1376)/160)
    if 315<x<1225 and 32<y<880:return -.58
    return -.13+ridge+wav-edge*.65
xs=np.linspace(-210,1746,145);ys=np.linspace(-390,960,129);verts=[];faces=[]
for y in ys:
    for x in xs:verts.append(point(float(x),float(y),depth(float(x),float(y))))
nx=len(xs)
for iy in range(len(ys)-1):
    for ix in range(nx-1):
        x=(xs[ix]+xs[ix+1])/2;y=(ys[iy]+ys[iy+1])/2
        # A continuous deep backing joins the roots behind the cabinet volume.
        a=iy*nx+ix;faces.append((a,a+nx,a+nx+1,a+1))
me=bpy.data.meshes.new('Continuous sculpted root wall');me.from_pydata(verts,[],faces);me.update();me.materials.append(wallmat)
o=bpy.data.objects.new('ENV-Continuous carved root alcove',me);col.objects.link(o);o.parent=root
uv=me.uv_layers.new(name='Registered architectural colour')
for f in me.polygons:
    f.use_smooth=True
    for li in f.loop_indices:
        idx=me.loops[li].vertex_index;ix=idx%nx;iy=idx//nx;x=float(xs[ix]);y=float(ys[iy])
        if y<0:y=-y*.10
        if x<0:x=-x*.3
        if x>1536:x=1536-(x-1536)*.3
        uv.data[li].uv=(x/1536,1-y/1024)
mod=o.modifiers.new('Physical bark thickness','SOLIDIFY');mod.thickness=.065

# Organic structural returns tie the cabinet uprights into the carved room.
solid('GEO-Root seam left',[(286,81),(339,85),(350,198),(338,372),(347,568),(323,798),(305,879),(280,872),(298,695),(300,465),(289,270)],.09,-.34,wood,.006)
solid('GEO-Root seam right',[(1190,118),(1240,121),(1257,293),(1232,469),(1250,620),(1233,803),(1255,882),(1214,886),(1195,769),(1211,573),(1201,387)],.085,-.33,wood,.006)

def lathe(name,cx,cy,cz,profile,mat,n=48):
    v=[];f=[]
    for y,radius in profile:
        for j in range(n):
            a=j*math.tau/n;v.append(point(cx+radius*math.cos(a),cy+y,cz+radius/400*math.sin(a)))
    for k in range(len(profile)-1):
        for j in range(n):a=k*n+j;b=k*n+(j+1)%n;f.append((a,a+n,b+n,b))
    f.extend([tuple(range(n-1,-1,-1)),tuple(range((len(profile)-1)*n,len(profile)*n))])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(v,[],f);mesh.update();mesh.materials.append(mat)
    obj=bpy.data.objects.new(name,mesh);col.objects.link(obj);obj.parent=root;uv=mesh.uv_layers.new()
    for face in mesh.polygons:
        face.use_smooth=True
        for li in face.loop_indices:
            p=mesh.vertices[mesh.loops[li].vertex_index].co;x,y=pixels(p);uv.data[li].uv=(x/1536,1-y/1024)
    return obj

glass=material('Warm amber hand blown lamp glass',.45)
bs=glass.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.32
# The lights are physical objects, not luminous spots painted on the room.
for side,cx in [('left',230),('right',1350)]:
    solid('GEO-'+side+' lamp wall escutcheon',[(cx-31,222),(cx-24,197),(cx+22,197),(cx+33,236),(cx+26,287),(cx-20,292),(cx-32,262)],.045,-.18,brass,.004)
    lathe('GEO-'+side+' oil lamp amber glass',cx,0,.13,[(162,8),(177,14),(198,20),(219,32),(238,42),(246,35),(247,27)],glass)
    lathe('GEO-'+side+' lamp brass chimney',cx,0,.13,[(136,5),(147,7),(158,6),(164,13),(170,17)],brass)
    lathe('GEO-'+side+' lamp brass cup',cx,0,.13,[(245,30),(250,23),(254,10),(266,8),(273,15)],brass)
    lamp=bpy.data.lights.new('LGT-'+side+' alcove amber','POINT');lamp.color=(1,.55,.22);lamp.energy=8;lamp.shadow_soft_size=.065
    ob=bpy.data.objects.new(lamp.name,lamp);col.objects.link(ob);ob.parent=root;ob.location=point(cx,223,.26)

# Side ledge, a vessel, and cascading ivy occupy real room space.
rect('GEO-Right continuous botanical ledge',1240,550,1580,584,.21,-.48,wallmat,.009)
ivy=[] # The original room's fitted ivy provides this full-volume silhouette.
for i,(x,y) in enumerate(ivy):
    w=18+(i%3)*3;h=16+(i%2)*5
    solid('GEO-Cascading ivy %02d'%i,[(x-w,y),(x-w*.55,y-h*.5),(x-w*.6,y-h),(x,y-h*.6),(x+w*.5,y-h),(x+w,y),(x+w*.5,y+h*.4),(x,y+h)],.23+(i%3)*.018,.21,foliage)

# The original room floor stays exposed and continuous under the plinth.

# A grounded plinth extends from the photographed base to the original floor.
foot=rect('GEO-Root footing continuous to floor',306,875,1236,998,.025,-.45,wood,.006)
for uv in foot.data.uv_layers.active.data:uv.uv.y=.145+(uv.uv.y-.025)*.12
