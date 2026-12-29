"""South elevation traced from the 02:26 anniversary frame. Metres, +depth towards plaza."""
import math
import bmesh
from mathutils import Matrix, Vector
from hero_common import create_material, add_text_curve


def build_front(B, font, X, Y):
    for name, color, rough, metal in [
        ("gymGlass", "#19312e", .16, .37), ("gymCurtain", "#478e55", .68, 0),
        ("gymShade", "#24482e", .58, 0), ("gymSign", "#be1529", .39, .13),
        ("gymJoint", "#afa99e", .85, 0), ("gymScreen", "#261e21", .43, .15),
        ("gymFrame", "#b7bbb4", .36, .42), ("gymBack", "#101819", .76, 0)
    ]:
        B.materials[name] = create_material(name, color, rough, metal)

    def box(mat, x0, x1, z0, z1, d0, d1):
        B.box(mat, x0, x1, -Y-d1, -Y-d0, z0, z1)

    def panel(mat, points, rear, front):
        bm = B.bm(mat)
        rings = [[bm.verts.new((x, -Y-d, z)) for x, z in points] for d in (rear, front)]
        faces = [bm.faces.new(r) for r in rings]
        for i in range(len(points)):
            faces.append(bm.faces.new((rings[0][i-1], rings[0][i], rings[1][i], rings[1][i-1])))
        bmesh.ops.recalc_face_normals(bm, faces=faces)

    # Backing, mullions and recessed entrance. Glass continues behind the sloping reveals.
    box("gymBack", -X, X, 0, 23.99, -.84, -.75)
    box("gymGlass", -X, X, 7.03, 23.98, -.71, -.57)
    box("gymShade", -X, X, 7.1, 15.45, -.53, -.5)
    for i in range(-24, 25):
        x = i*1.16
        box("gymFrame", x-.045, x+.045, 7, 23.98, -.29, -.09)
        # Pleated curtains with small gaps and varied drops behind the glass.
        if i == 24 or i in (-6, 6, 15, -19):
            continue
        h = 14.32 + .13*math.sin(i*3.7)
        for j in range(6):
            l = x+.017+j*.187
            panel_pts = ((l,-.47),(l+.085,-.33),(l+.187,-.47))
            bm = B.bm("gymCurtain")
            rows = [[bm.verts.new((u,-Y-v,z)) for u,v in panel_pts] for z in (7.23,h)]
            for k in (0,1):
                bm.faces.new((rows[0][k],rows[0][k+1],rows[1][k+1],rows[1][k]))
    for z in (7.28,8.73,10.18,12.18,13.75,15.18,16.48,18.12,19.68,20.82,22.18,23.62):
        box("gymFrame", -X, X, z-.048, z+.048, -.28, -.07)
    for i in (-5,-2,1,4):
        x = i*1.16
        for u in (x+.1,x+1.06):
            box("windowFrameLight",u-.032,u+.032,16.55,18.06,-.13,-.025)
        for z in (16.59,18.02):
            box("windowFrameLight",x+.07,x+1.09,z-.032,z+.032,-.13,-.025)
    for side in (-1, 1):
        def span(mat, l, r, lo, hi, d0, d1):
            box(mat, side*l, side*r, lo, hi, d0, d1)
        span("tile", 3.8, X, 0, 1.45, -.81, .02)
        span("stone", 3.8, X, 0, .19, -.05, .05)
        span("gymGlass", 3.8, X, 1.44, 6.13, -.65, -.39)
        for z in (1.46,2.95,4.63,5.95):
            span("gymFrame",3.8,X,z-.055,z+.055,-.38,-.12)
        for i in range(16):
            u = 4.02+i*1.54
            span("gymFrame",u-.052,u+.052,1.45,6,-.36,-.1)
            span("gymFrame",u+.72,u+.79,1.46,2.96,-.36,-.1)
        for u,top in ((4.2,21),(11.35,16.7),(18.8,16.7),(27.58,13.2)):
            span("tile",u-.46,u+.46,0,top,-.83,.14)
            for z in (1.4,2.9,4.4,7.4,9,10.6,12.2,13.8,15.4,17,18.6,20.2):
                if z < top:
                    span("gymJoint",u-.46,u+.46,z,z+.017,.14,.152)
        span("tile",19.3,X,0,6,-.72,.07)
        # Stepped lower silhouette of the left and right ceramic wings.
        outline = [(1.23,24.06),(32.33,24.06),(27.94,12.85),(19,12.85),
                   (18.5,16.42),(8.42,16.42),(7.45,20.72),(1.23,20.72)]
        panel("tile",[(side*x,z) for x,z in outline],-.65,1.09)
        for n in range(1,31):
            z = 24.06-n*.365
            right = 32.33-(24.06-z)*4.39/11.21
            left = 1.23 if z>=20.72 else 7.45+(20.72-z)*.97/4.3 if z>=16.42 else 18.5+(16.42-z)*.5/3.57
            span("gymJoint",left,right,z,z+.015,1.089,1.099)
        span("slabConcrete",1.22,32.35,24.05,24.17,-.72,1.14)
    # Canopy and LED cabinet.
    box("slabConcrete",-28.56,28.56,5.93,6.98,-.74,2.06)
    for i in range(-16,17):
        box("gymJoint",i*1.72-.013,i*1.72+.013,5.94,6.98,2.06,2.08)
    box("steelDark",-11.94,11.94,6.98,8.62,.56,1.91)
    box("gymScreen",-11.86,11.86,7.06,8.54,1.91,1.95)
    box("slabConcrete",-3.79,3.79,3.79,4.25,-.75,.03)
    box("gymGlass",-3.73,3.73,.04,3.77,-.61,-.53)
    for i in range(-2,3):
        u=i*1.85
        box("gymFrame",u-.05,u+.05,0,3.78,-.53,-.4)
        if i in (-1,1):
            for x in (u-.13,u+.13):
                box("steelLight",x-.024,x+.024,.85,1.92,-.41,-.22)
    for z in (.09,3.7):
        box("gymFrame",-3.72,3.72,z-.06,z+.06,-.51,-.36)

    # Independent steel frames carry the permanent rooftop motto.
    motto = "为每一个学生的终身发展夯实基础"
    for i, char in enumerate(motto):
        x=(i-(len(motto)-1)/2)*4.04
        for u in (x-.98,x+.98):
            box("steelDark",u-.032,u+.032,24.12,29.45,.14,.21)
            bm = B.bm("steelDark")
            vec = Vector((0,-2.7,3.95))
            transform = Matrix.Translation((u,-Y+1.18,26.07)) @ vec.to_track_quat('Z','Y').to_matrix().to_4x4()
            bmesh.ops.create_cube(bm,size=1,matrix=transform @ Matrix.Diagonal((.065,.065,vec.length,1)))
        for z in (25.97,27.53,29.44):
            box("steelDark",x-1,x+1,z-.03,z+.03,.15,.22)
        letter=add_text_curve(B.collection,B.materials,font,char,"gymSign",2.36,x,-Y-.37,27.72,.044,.009)
        zs=[v.co.z for v in letter.data.vertices]
        mid=(min(zs)+max(zs))/2
        height=max(zs)-min(zs)
        for v in letter.data.vertices:
            v.co.z=27.72+(v.co.z-mid)*(3.64 if char!="一" else .46)/height

