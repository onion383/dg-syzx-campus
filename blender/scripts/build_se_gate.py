"""
Build the southeast main gate (东南门) as a Blender hero asset.

References:
  photos/raw/大门/大门微微斜视图.jpg
  photos/raw/大门/大门人工辅助画线.jpg

The gate is a tall maroon wedge-shaped pylon + white cantilevered beam + six
gold calligraphic characters, with a white-tiled guardhouse on the right and
a vertical-bar folding gate retracted to the left.

Outputs: blender/se-gate.blend, public/models/se-gate.glb
Origin: map pixel (515, 1160), the centre of the gate opening at ground level.
Blender: X east, Y north, Z up; south (outside campus) faces -Y.
"""

import bpy
import bmesh
import math
import os
import sys
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from hero_common import (  # noqa: E402
    Builder,
    add_text_curve,
    build_materials,
    create_material,
)


PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BLEND_PATH = os.path.join(PROJECT_ROOT, "blender", "se-gate.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "se-gate.glb")
FONT_PATH = r"C:\Windows\Fonts\simkai.ttf"
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

# Dimensions taken from the two reference photos.  The gate's total footprint
# is kept near the 29 px boundary gate on the campus map, but the clear driving
# opening is moderately narrowed (15.4m) so the pylon / guardhouse proportions
# match the 2026 photos better than the old, too-wide v0 estimate.
EDGE = 7.7
PYLON_TOP_W, PYLON_BASE_W = 4.7, 7.8
BLOCK_H, BLOCK_D = 10.2, 1.4
BLOCK_RIGHT = -EDGE
BLOCK_TOP_LEFT = BLOCK_RIGHT - PYLON_TOP_W
BLOCK_BASE_LEFT = BLOCK_RIGHT - PYLON_BASE_W

GUARD_W, GUARD_H, GUARD_D = 5.8, 5.35, 4.6
GUARD_X = EDGE + GUARD_W / 2
GUARD_Y = 0.3
GUARD_FRONT = GUARD_Y - GUARD_D / 2
GUARD_BACK = GUARD_Y + GUARD_D / 2

# 支撑横梁的白色方柱落在门卫室平面内、靠西/南角，只从门卫室屋顶上方露出，
# 不再是一根立在车道前面的独立柱子（按用户 2026-12-29 标注）。
COLUMN_X, COLUMN_Y = GUARD_X - 1.6, GUARD_FRONT + 0.8
COLUMN_W, COLUMN_D = 0.85, 0.95

BEAM_LEFT = BLOCK_TOP_LEFT + 0.8
BEAM_RIGHT = EDGE + GUARD_W - 0.5
BEAM_W = BEAM_RIGHT - BEAM_LEFT
BEAM_H, BEAM_D = 1.45, 4.4
BEAM_CENTER_X = (BEAM_LEFT + BEAM_RIGHT) / 2
BEAM_BOTTOM = 8.15
BEAM_TOP = BEAM_BOTTOM + BEAM_H

TRACK_Y = -0.42
# Looking in from outside: vehicle lane | planter + divider | footway | guardhouse.
PILLAR_X, PILLAR_Y = 4.45, -1.45
WOOD_X0, WOOD_X1 = 2.52, 4.10
WOOD_Y0, WOOD_Y1 = -2.05, -1.35


def pylon_left_at(z):
    return BLOCK_BASE_LEFT + (BLOCK_TOP_LEFT - BLOCK_BASE_LEFT) * (z / BLOCK_H)


def add_trapezoid_prism(B, material, top_left, top_right, base_left, base_right, y0, y1, z0, z1):
    """A prism whose front/back faces are trapezoids (left side slanted)."""
    bm = B.bm(material)
    ox, oy, oz = B.offset

    def vert(x, y, z):
        return bm.verts.new((x + ox, y + oy, z + oz))

    v0 = vert(top_left, y0, z1)
    v1 = vert(top_right, y0, z1)
    v2 = vert(base_right, y0, z0)
    v3 = vert(base_left, y0, z0)
    v4 = vert(top_left, y1, z1)
    v5 = vert(top_right, y1, z1)
    v6 = vert(base_right, y1, z0)
    v7 = vert(base_left, y1, z0)
    faces = [
        bm.faces.new((v0, v1, v2, v3)),  # front (south)
        bm.faces.new((v4, v7, v6, v5)),  # back (north)
        bm.faces.new((v0, v4, v5, v1)),  # top
        bm.faces.new((v3, v2, v6, v7)),  # bottom
        bm.faces.new((v0, v3, v7, v4)),  # slanted left face
        bm.faces.new((v1, v5, v6, v2)),  # right face
    ]
    bmesh.ops.recalc_face_normals(bm, faces=faces)


def add_bush(B, material, cx, cy, cz, sx, sy, sz, subdivisions=2):
    """A clipped round shrub (dense sphere with slightly flattened proportions)."""
    bm = B.bm(material)
    ret = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    ox, oy, oz = B.offset
    for v in ret["verts"]:
        v.co.x = v.co.x * sx + cx + ox
        v.co.y = v.co.y * sy + cy + oy
        v.co.z = v.co.z * sz + cz + oz


def add_globe_lamp(B, x, y, base_z=0.0):
    """A dark slender post with a cluster of white spherical lamps."""
    B.cylinder("steelDark", x, y, base_z, base_z + 2.25, 0.035, 0.035, 8)
    B.box("steelDark", x - 0.26, x + 0.26, y - 0.022, y + 0.022, base_z + 2.16, base_z + 2.19)
    for dx, dy, dz in ((-0.22, 0.0, 2.18), (0.22, 0.0, 2.18), (0.0, -0.18, 2.42), (0.0, 0.18, 2.42)):
        add_bush(B, "gateCream", x + dx, y + dy, base_z + dz, 0.14, 0.14, 0.14, 2)


def strut(B, material, start, end, width):
    a, b = Vector(start), Vector(end)
    v = b - a
    transform = Matrix.Translation((a + b) / 2) @ v.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.create_cube(B.bm(material), size=1,
                         matrix=transform @ Matrix.Diagonal((width, width, v.length, 1)))


def add_plaque(B, material, x, z, w, h, y_front):
    B.box("gateReveal", x-w/2-.025, x+w/2+.025, y_front-.04, y_front, z-h/2-.025, z+h/2+.025)
    B.box(material, x - w / 2, x + w / 2, y_front - 0.06, y_front - 0.018, z - h / 2, z + h / 2)
    for s in (-1, 1):
        u, v = x+s*(w/2-.024), z+s*(h/2-.024)
        B.box(material, u-.009,u+.009,y_front-.074,y_front-.06,z-h/2,z+h/2)
        B.box(material, x-w/2,x+w/2,y_front-.074,y_front-.06,v-.009,v+.009)
        for k in (-1,1):
            add_bush(B,"steelLight",x+s*(w/2-.055),y_front-.064,z+k*(h/2-.055),.012,.009,.012,1)


def add_letter_frame(B, x, z_text):
    """Dark steel mounting rack behind one of the six roof-top characters."""
    y = -BEAM_D / 2 + 0.16
    for dx in (-0.56, 0.56):
        B.box("steelDark", x + dx - 0.025, x + dx + 0.025, y, y + 0.06, BEAM_TOP, z_text + 0.92)
    for zz in (z_text - 0.62, z_text + 0.72):
        B.box("steelDark", x - 0.63, x + 0.63, y + 0.01, y + 0.065, zz - 0.025, zz + 0.025)
    # a small diagonal brace on each side, echoing the brackets in the photo
    for side in (-1, 1):
        u = x + side * .56
        strut(B,"steelDark",(u,y+.05,z_text+.68),(u,y+1.63,BEAM_TOP+.04),.045)
        B.box("steelDark",u-.08,u+.08,y,y+1.72,BEAM_TOP,BEAM_TOP+.05)


def add_flag(B, x, y, z):
    B.cylinder("steelDark", x, y, z, z + 2.62, 0.022, 0.016, 6)
    bm = B.bm("redFlag")
    last = None
    for i in range(13):
        t = i/12
        edge = [bm.verts.new((x+.35*t+.04*math.sin(8*t+k), y+.1*math.sin(10*t+x),
                              z+2.58-1.23*t-k*.45*(1-.55*t))) for k in (0,1)]
        if last:
            bm.faces.new((last[0],last[1],edge[1],edge[0]))
        last = edge


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new("SoutheastGate")
    scene.collection.children.link(collection)
    materials = build_materials()
    materials["gateReveal"] = create_material("gateReveal","#382322",.71)
    materials["gateTrim"] = create_material("gateTrim","#a19e94",.66)
    materials["gateGold"] = create_material("gateGold","#e3b460",.28,.62)
    materials["gateGlazing"] = create_material("gateGlazing","#385050",.2,.28)
    B = Builder(materials, collection)
    materials["gatePorcelain"] = create_material("gatePorcelain","#e4dfd5",.48)
    font = bpy.data.fonts.load(FONT_PATH)

    # ------------------------------------------------------------------ pylon
    add_trapezoid_prism(
        B,
        "gateRed",
        BLOCK_TOP_LEFT,
        BLOCK_RIGHT,
        BLOCK_BASE_LEFT,
        BLOCK_RIGHT,
        -BLOCK_D / 2,
        BLOCK_D / 2,
        0.0,
        BLOCK_H,
    )
    # dark maroon cap and shallow horizontal panel joints on the front face
    B.box("gateRed", BLOCK_TOP_LEFT - 0.05, BLOCK_RIGHT + 0.05, -BLOCK_D / 2 - 0.045, BLOCK_D / 2 + 0.045, BLOCK_H, BLOCK_H + 0.10)
    for i in range(1, 12):
        z = BLOCK_H * i / 12
        B.box("gateReveal", pylon_left_at(z), BLOCK_RIGHT, -.708, -.699, z-.009, z+.009)
    for i in range(1, 7):
        x = BLOCK_RIGHT - i*1.17
        end = min(BLOCK_H, (x-BLOCK_BASE_LEFT)*BLOCK_H/(BLOCK_TOP_LEFT-BLOCK_BASE_LEFT))
        B.box("gateReveal", x-.006,x+.006,-.707,-.699,0,end)

    # white awards board + 3 rows of mixed metal plaques
    add_plaque(B, "gateCream", -10.78, 6.18, 1.58, 0.52, -BLOCK_D / 2)
    row_materials = [
        ("steelDark", "brass", "steelLight", "brass"),
        ("steelLight", "brass", "gateCream", "steelLight"),
        ("brass", "steelLight", "gateCream", "steelLight"),
    ]
    for row, mats in enumerate(row_materials):
        z = 5.32 - row * 0.80
        for col, material in enumerate(mats):
            x = -10.78 + (col - 1.5) * 1.36
            assert pylon_left_at(z+.30) < x-.63 and x+.63 < BLOCK_RIGHT
            add_plaque(B, material, x, z, 1.18, 0.56, -BLOCK_D / 2)

    # clipped hedge and round shrubs in front of the pylon
    B.box("stone", BLOCK_BASE_LEFT + 0.25, BLOCK_RIGHT - 0.35, -BLOCK_D / 2 - 1.10, -BLOCK_D / 2 - 0.58, 0.0, 0.14)
    B.box("hedge", BLOCK_BASE_LEFT + 0.35, BLOCK_RIGHT - 0.45, -BLOCK_D / 2 - 1.13, -BLOCK_D / 2 - 0.24, 0.06, 0.81)
    add_bush(B, "hedge", -11.85, -BLOCK_D / 2 - 0.78, 1.04, 1.02, 0.75, 1.02, 3)
    add_bush(B, "hedge", -13.55, -BLOCK_D / 2 - 0.70, 0.47, 0.43, 0.42, 0.42)
    # a clipped shrub at the outer right corner of the guardhouse
    add_bush(B, "hedge", EDGE + GUARD_W + 0.55, GUARD_Y + 0.5, 0.46, 0.48, 0.48, 0.46)

    # Recess the southern window bay behind the projecting stone notice pier.
    west, east = EDGE, EDGE+GUARD_W
    face, pier, soffit = GUARD_FRONT+.68, EDGE+3.37, GUARD_H-.79
    def box(mat, x0, x1, y0, y1, z0, z1):
        B.box(mat, x0, x1, y0, y1, z0, z1)

    # Solid returns around the glazing. The reveals are open to a dark inner cavity.
    left, right, sill, head = west+.52, pier-.39, 1.43, 3.97
    box("gatePorcelain", pier,east,GUARD_FRONT,GUARD_BACK,0,soffit)
    box("gatePorcelain", west,pier,face,GUARD_BACK,0,.12)
    box("gatePorcelain", west,pier,face,face+.35,.12,sill)
    box("gatePorcelain", west,left,face,face+.35,sill,head)
    box("gatePorcelain", right,pier,face,face+.35,sill,head)
    box("gatePorcelain", west,pier,face,face+.35,head,soffit)
    box("gatePorcelain", west,pier,GUARD_BACK-.78,GUARD_BACK,.12,soffit)
    box("gateReveal", west+.43,pier,face+.54,GUARD_BACK-.77,.12,soffit)
    box("gateTrim",west-.04,pier,face-.06,face+.38,0,.13)
    box("gateTrim",pier,east,GUARD_FRONT-.035,GUARD_FRONT,0,.13)
    # One continuous deep fascia, cantilevered over the vehicle lane.
    x0, x1, y0, y1 = west-1.72, east+.10, GUARD_FRONT-.13, GUARD_BACK+.17
    box("gatePorcelain",x0,x1,y0,y1,soffit,GUARD_H+.14)
    box("gateTrim",x0+.07,x1-.06,y0+.07,y1-.06,soffit-.028,soffit)
    box("gatePorcelain",x0-.025,x1+.025,y0-.025,y1+.025,GUARD_H+.14,GUARD_H+.19)
    for i in range(1,10):
        x=x0+(x1-x0)*i/10
        box("gateTrim",x-.008,x+.008,y0-.008,y0,soffit,GUARD_H+.14)
    for i in range(1,6):
        y=y0+(y1-y0)*i/6
        box("gateTrim",x0-.008,x0,y-.008,y+.008,soffit,GUARD_H+.14)
    for i in range(1,6):
        z=soffit*i/6
        box("gateTrim",pier,east,GUARD_FRONT-.012,GUARD_FRONT,z-.009,z+.009)
        box("gateTrim",pier-.01,pier,GUARD_FRONT,face,z-.009,z+.009)
    for i in (1,2):
        x=pier+i*(east-pier)/3
        box("gateTrim",x-.008,x+.008,GUARD_FRONT-.01,GUARD_FRONT,0,soffit)
    for y in (-.5,1.28):
        B.cylinder("steelLight",west-.81,y,soffit-.066,soffit-.024,.145,.145,20)
        B.cylinder("gateCream",west-.81,y,soffit-.074,soffit-.066,.12,.12,20)

    # Front service window with transom, two sliding lights and projecting sill.
    box("gateGlazing",left,right,face+.14,face+.17,sill,head)
    for x in (left,(left+right)/2,right):
        box("windowFrameLight",x-.04,x+.04,face+.027,face+.19,sill,head)
    for z in (sill,3.25,head):
        box("windowFrameLight",left-.035,right+.035,face+.02,face+.19,z-.042,z+.042)
    box("gateTrim",left-.09,right+.09,face-.105,face+.21,sill-.09,sill)
    for x in ((left+right)/2-.09,(left+right)/2+.09):
        box("steelDark",x-.014,x+.014,face-.011,face+.04,2.04,2.24)
    sign_x = pier+.71
    box("gateTrim",sign_x-.46,sign_x+.46,GUARD_FRONT-.068,GUARD_FRONT,2.97,3.66)
    box("gateCream",sign_x-.43,sign_x+.43,GUARD_FRONT-.081,GUARD_FRONT-.068,3,3.63)
    for text,z,w in (("东莞实验中学",3.44,.74),("门卫室",3.17,.49)):
        add_text_curve(collection,materials,font,text,"steelDark",w,sign_x,GUARD_FRONT-.09,z,extrude=.01,bevel=.002)
    for i,mat in enumerate(("steelDark","brass")):
        add_plaque(B,mat,pier+.66+i*.94,2.31,.81,.59,GUARD_FRONT)

    # Lane-facing glazed lobby and service hatch around the corner.
    a,b = face+.35,GUARD_BACK-.78
    box("gatePorcelain",west,west+.42,a,b,3.73,soffit)
    box("gateGlazing",west+.14,west+.17,a,b,.12,3.73)
    for y in (a,a+.75,a+1.5,a+2.15,b):
        box("windowFrameLight",west+.015,west+.2,y-.04,y+.04,.12,3.73)
    for z in (.14,.45,2.91,3.69):
        box("windowFrameLight",west+.01,west+.21,a,b,z-.04,z+.04)
    box("gatePorcelain",west,west+.25,a+1.5,b,.12,1.17)
    box("gateTrim",west-.18,west+.21,a+1.42,b,1.17,1.245)
    box("slabConcrete",west-.4,west+.18,a-.16,a+1.56,0,.14)
    for y in (a+.65,a+.85):
        B.cylinder("steelLight",west-.09,y,1,1.5,.021,.021)
        for z in (1.04,1.46):
            box("steelLight",west-.11,west+.15,y-.017,y+.017,z-.018,z+.018)
    # Folded pedestrian wicket and its striped lower panel.
    for i in range(8):
        x=west-.78+i*.096
        box("steelLight",x-.018,x+.018,face-.24,face-.17,.08,2.35)
    for z in (.13,1.08,2.31):
        box("steelDark",west-.82,west-.07,face-.25,face-.16,z-.029,z+.029)
    for i in range(6):
        z=.15+i*.15
        strut(B,"gateRed",(west-.76,face-.27,z),(west-.13,face-.27,z+.21),.054)
    box("gateRed",PILLAR_X-.21,PILLAR_X+.21,PILLAR_Y-.25,PILLAR_Y+.25,1.91,2.67)
    box("gateTrim",PILLAR_X-.24,PILLAR_X+.24,PILLAR_Y-.29,PILLAR_Y+.29,2.67,2.74)
    # -------------------------------------- maroon column above the guardhouse
    # The reference shows a short maroon column between the guardhouse roof and
    # the white beam.  It is not a freestanding full-height white post on the lane.
    B.box("gateRed", COLUMN_X - COLUMN_W / 2, COLUMN_X + COLUMN_W / 2, COLUMN_Y - COLUMN_D / 2, COLUMN_Y + COLUMN_D / 2, GUARD_H, BEAM_BOTTOM)
    B.box("gateRed", COLUMN_X - COLUMN_W / 2 - 0.05, COLUMN_X + COLUMN_W / 2 + 0.05, COLUMN_Y - COLUMN_D / 2 - 0.05, COLUMN_Y + COLUMN_D / 2 + 0.05, GUARD_H + 0.26, GUARD_H + 0.36)

    # ------------------------------------------ retracted folding gate + post
    track_min_x = -EDGE + 0.03
    panel_w, panel_gap, panel_h = 0.76, 0.035, 1.76
    panel_x0 = -EDGE + 0.14
    n_panels = 3
    B.box("steelDark", track_min_x, panel_x0 + n_panels * (panel_w + panel_gap) + 0.22, TRACK_Y - 0.055, TRACK_Y + 0.055, 0.015, 0.075)
    for i in range(n_panels):
        x0 = panel_x0 + i * (panel_w + panel_gap)
        x1 = x0 + panel_w
        yc = TRACK_Y + (0.10 if i % 2 == 0 else -0.10)
        for u,v in ((.19,1.61),(1.61,.19)):
            strut(B,"steelLight",(x0,yc+.06,u),(x1,yc+.06,v),.032)
        for h in (.35,1.46):
            B.box("steelLight",x0-.04,x0+.04,TRACK_Y-.14,TRACK_Y+.14,h-.04,h+.04)
        B.box("steelDark", x0, x1, yc - 0.035, yc + 0.035, 0.10, 0.15)
        B.box("steelDark", x0, x1, yc - 0.035, yc + 0.035, panel_h - 0.04, panel_h + 0.02)
        for x in (x0 + 0.035, x1 - 0.035):
            B.box("steelLight", x - 0.022, x + 0.022, yc - 0.028, yc + 0.028, 0.10, panel_h + 0.11)
            B.cylinder("steelLight", x, yc, panel_h + 0.11, panel_h + 0.17, 0.04, 0.025, 8)
        for j in range(1, 6):
            xx = x0 + panel_w * j / 6
            B.box("steelLight", xx - 0.016, xx + 0.016, yc - 0.022, yc + 0.022, 0.13, panel_h - 0.03)
        for wheel_x in (x0 + 0.13, x1 - 0.24):
            B.box("steelDark", wheel_x, wheel_x + 0.11, yc - 0.075, yc + 0.075, 0.015, 0.115)

    stack_end = panel_x0 + n_panels * (panel_w + panel_gap) - panel_gap
    post_x = stack_end + 0.28
    # red / white striped guard post at the gate's leading edge
    n_bands = 6
    for k in range(n_bands):
        z0 = k * 0.19
        material = "gateRed" if k % 2 == 0 else "gateCream"
        B.box(material, post_x - 0.105, post_x + 0.105, TRACK_Y - 0.10, TRACK_Y + 0.10, z0, z0 + 0.19)
    B.box("steelDark", post_x - 0.12, post_x + 0.12, TRACK_Y - 0.11, TRACK_Y + 0.11, 1.14, 1.20)
    # yellow warning sign above the striped post
    sign_cx = post_x
    for i in range(7):
        h = .085 + i*.15
        strut(B,"gateRed",(post_x-.086,TRACK_Y-.112,h+.072),(post_x+.086,TRACK_Y-.112,h-.064),.047)
    B.box("steelDark",post_x-.036,post_x+.036,TRACK_Y-.035,TRACK_Y+.035,1.15,1.48)
    B.box("gateYellow", sign_cx - 0.28, sign_cx + 0.28, TRACK_Y - 0.045, TRACK_Y + 0.045, 1.26, 1.84)
    for zz in (1.30, 1.80):
        B.box("steelLight", sign_cx - 0.30, sign_cx + 0.30, TRACK_Y - 0.055, TRACK_Y - 0.045, zz - 0.02, zz + 0.02)
    for zz in (1.47, 1.60, 1.71):
        B.box("steelDark", sign_cx - 0.17, sign_cx + 0.17, TRACK_Y - 0.058, TRACK_Y - 0.045, zz - 0.016, zz + 0.016)

    # ---------------------------------- gate pillar, timber planter and reader
    # The photo has a tall maroon pillar and a timber planter beside the
    # guardhouse, but no raised boom arm; the earlier boom arm was removed.
    B.box("stone", PILLAR_X - 0.27, PILLAR_X + 0.27, PILLAR_Y - 0.32, PILLAR_Y + 0.32, 0.0, 0.09)
    B.box("gateRed", PILLAR_X - 0.19, PILLAR_X + 0.19, PILLAR_Y - 0.25, PILLAR_Y + 0.25, 0.09, 1.80)
    B.box("gateRed", PILLAR_X - 0.24, PILLAR_X + 0.24, PILLAR_Y - 0.30, PILLAR_Y + 0.30, 1.80, 1.92)
    B.box("gateCream", PILLAR_X - 0.12, PILLAR_X + 0.12, PILLAR_Y - 0.30, PILLAR_Y - 0.25, 1.30, 1.46)
    B.box("steelLight", WOOD_X0 - 0.06, WOOD_X1 + 0.06, WOOD_Y0 - 0.06, WOOD_Y1 + 0.06, 0.0, 0.10)
    B.box("woodBrown", WOOD_X0, WOOD_X1, WOOD_Y0, WOOD_Y1, 0.10, 0.60)
    for i in range(13):
        u = WOOD_X0+i*(WOOD_X1-WOOD_X0)/13
        B.box("woodBrown",u,u+.111,WOOD_Y0-.038,WOOD_Y0,.1,.62)
    for h in (.14,.57):
        B.box("gateReveal",WOOD_X0-.02,WOOD_X1+.02,WOOD_Y0-.045,WOOD_Y1+.02,h,h+.027)
    B.box("hedge", WOOD_X0 + 0.10, WOOD_X1 - 0.10, WOOD_Y0 + 0.10, WOOD_Y1 - 0.10, 0.60, 0.81)

    # two small white globe lamps on the campus side, as in the reference
    add_globe_lamp(B, -EDGE + 1.0, 0.92)
    add_globe_lamp(B, PILLAR_X-.43, 0.86)

    # -------------------------------------------------------------------- beam
    B.box("gateCream", BEAM_LEFT, BEAM_RIGHT, -BEAM_D / 2, BEAM_D / 2, BEAM_BOTTOM, BEAM_TOP)
    # front fascia lips and vertical panel seams
    B.box("gateCream", BEAM_LEFT - 0.04, BEAM_RIGHT + 0.04, -BEAM_D / 2 - 0.04, -BEAM_D / 2, BEAM_BOTTOM, BEAM_BOTTOM + 0.12)
    B.box("gateCream", BEAM_LEFT - 0.04, BEAM_RIGHT + 0.04, -BEAM_D / 2 - 0.04, -BEAM_D / 2, BEAM_TOP - 0.12, BEAM_TOP)
    for i in range(1, 20):
        x = BEAM_LEFT + BEAM_W * i / 20
        B.box("gateTrim", x-.011,x+.011,-BEAM_D/2-.016,-BEAM_D/2,BEAM_BOTTOM+.12,BEAM_TOP-.12)
        B.box("gateTrim", x-.007,x+.007,-BEAM_D/2+.06,BEAM_D/2-.06,BEAM_BOTTOM-.009,BEAM_BOTTOM)
    for y in (-1.91,1.91):
        B.box("gateCream",BEAM_LEFT,BEAM_RIGHT,y-.12,y+.12,BEAM_BOTTOM-.29,BEAM_BOTTOM)
    B.box("gateCream",BEAM_LEFT,BEAM_RIGHT,-.11,.11,BEAM_BOTTOM-.22,BEAM_BOTTOM)
    # the wide canopy has exactly three exposed cross-beams underneath
    for i in range(1, 4):
        x = BEAM_LEFT + BEAM_W * i / 4
        B.box("gateCream", x - 0.13, x + 0.13, -BEAM_D / 2 + 0.28, BEAM_D / 2 - 0.28, BEAM_BOTTOM - 0.24, BEAM_BOTTOM)
    # small pendant fixtures under the soffit
    for i in range(4):
        x = BEAM_LEFT + BEAM_W * (i + 0.5) / 4
        B.box("steelDark", x - 0.065, x + 0.065, -0.12, 0.12, BEAM_BOTTOM - 0.42, BEAM_BOTTOM - 0.15)
        B.box("gateCream", x - 0.045, x + 0.045, -0.09, 0.09, BEAM_BOTTOM - 0.47, BEAM_BOTTOM - 0.42)

    # -------------------------------------- six gold calligraphic characters
    chars = ["东", "莞", "实", "验", "中", "学"]
    char_w = 1.85
    spacing = min(3.15, (BEAM_W - char_w - 1.4) / 5)
    text_z = BEAM_TOP + 1.55
    for i, ch in enumerate(chars):
        x = BEAM_CENTER_X + (i - 2.5) * spacing
        add_text_curve(
            collection,
            materials,
            font,
            ch,
            "gateGold",
            char_w,
            x,
            -BEAM_D / 2 - 0.065,
            text_z,
            extrude=0.047,
            bevel=0.012,
        )
        add_letter_frame(B, x, text_z)
    # small flagpoles between the character racks
    for k in range(5):
        xf = BEAM_CENTER_X + (k - 2) * spacing
        add_flag(B, xf, -BEAM_D / 2 + 0.48, BEAM_TOP)

    # ---------------------------------------------------------- forecourt grid
    band_min_x, band_max_x = -15.0, 14.0
    band_min_z, band_max_z = 2.2, 26.0
    band_w = band_max_x - band_min_x
    band_d = band_max_z - band_min_z
    for i in range(9):
        zc = band_min_z + band_d * i / 8
        B.box("gateYellow", band_min_x, band_max_x, -zc - 0.055, -zc + 0.055, 0.018, 0.021)
    for i in range(11):
        xc = band_min_x + band_w * i / 10
        B.box("gateYellow", xc - 0.055, xc + 0.055, -band_max_z, -band_min_z, 0.018, 0.022)

    B.finalize()

    try:
        bpy.ops.export_scene.gltf(
            filepath=GLB_PATH,
            export_format="GLB",
            export_apply=True,
            export_yup=True,
            export_texcoords=True,
            export_materials="EXPORT",
            export_cameras=False,
            export_lights=False,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
        )
    except Exception as exc:
        print("GLTF export with Draco failed, retrying without compression:", exc)
        bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format="GLB", export_apply=True)
    print("WROTE", GLB_PATH, os.path.getsize(GLB_PATH), "bytes")

    # preview scene (not exported)
    ground_mesh = bpy.data.meshes.new("PreviewGround")
    ground_mesh.from_pydata(
        [(-200, -200, 0), (200, -200, 0), (200, 200, 0), (-200, 200, 0)],
        [],
        [(0, 1, 2, 3)],
    )
    ground_mesh.update()
    ground = bpy.data.objects.new("PreviewGround", ground_mesh)
    scene.collection.objects.link(ground)
    ground_mesh.materials.append(create_material("previewGround", "#7b7d78", 0.95))
    target = bpy.data.objects.new("PreviewTarget", None)
    target.location = (0.0, 0.0, 5.7)
    scene.collection.objects.link(target)
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    # 从西南侧看，能同时看到朝车道的门卫室西面（门/窗）和正面校名。
    cam.location = (-18.0, -56.0, 15.0)
    cam_data.lens = 40.0
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    scene.camera = cam
    sun_data = bpy.data.lights.new("PreviewSun", type="SUN")
    sun_data.energy = 3.0
    sun_data.angle = math.radians(2.0)
    sun = bpy.data.objects.new("PreviewSun", sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(52.0), 0.0, math.radians(-38.0))
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.72, 0.86, 1.0)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    scene.world = world
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1000
    scene.view_settings.look = "AgX - Medium High Contrast"
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    print("WROTE", BLEND_PATH)


if __name__ == "__main__":
    build()
