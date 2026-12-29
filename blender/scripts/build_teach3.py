"""
Build 高三教学楼 (teach3) as a Blender hero asset.

Run from project root:
  .tools/blender/blender-5.3.1-windows-x64/blender.exe --background --factory-startup \
      --python blender/scripts/build_teach3.py

Outputs:
  blender/teach3.blend
  public/models/teach3.glb
  blender/previews/teach3.png (separate render command)
"""

import bpy
import math
import os
import random
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from hero_common import (  # noqa: E402
    Builder,
    add_text_curve,
    add_window,
    add_parapet,
    build_materials,
    create_material,
)


PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BLEND_PATH = os.path.join(PROJECT_ROOT, "blender", "teach3.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "teach3.glb")
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

# src/data/zones/teaching.ts: teach3 rect x108..355, y1070..1115, height 22, floors 6
X = 247 * 0.34 / 2       # 41.99 m half width
Y = 45 * 0.34 / 2        # 7.65 m half depth
H = 22.0
FLOORS = 6
FLOOR_H = H / FLOORS

PANE_W = 1.0
PANE_GAP = 0.16
MARGIN = 1.15
WINDOW_H = min(1.65, FLOOR_H * 0.56)
STAIR_W = 0.8
STAIR_H = min(2.35, FLOOR_H * 0.62)

# Mirrors CLASSROOM_PATTERN in src/three/buildings.ts
CLASSROOM_PATTERN = [
    ("group", 3, 1.3),
    ("stair", 1, 1.5),
    ("group", 2, 1.8),
    ("group", 4, 1.4),
    ("group", 3, 2.1),
    ("group", 2, 1.0),
    ("stair", 1, 1.2),
    ("group", 3, 1.6),
    ("group", 4, 1.9),
    ("group", 2, 1.2),
    ("group", 3, 1.7),
]


def layout_classroom(length):
    margin = min(MARGIN, length * 0.16)
    usable = length - 2 * margin
    slots = []
    cursor = 0.0
    item_i = 0
    while cursor < usable - 0.5 and item_i < 64:
        kind, count, gap = CLASSROOM_PATTERN[item_i % len(CLASSROOM_PATTERN)]
        if kind == "stair":
            if cursor + STAIR_W > usable:
                break
            slots.append(
                {
                    "along": -length / 2 + margin + cursor + STAIR_W / 2,
                    "width": STAIR_W,
                    "height": STAIR_H,
                    "stair": True,
                }
            )
            cursor += STAIR_W + gap
        else:
            group_w = count * PANE_W + (count - 1) * PANE_GAP
            if cursor + group_w > usable + 0.01:
                break
            for p in range(count):
                slots.append(
                    {
                        "along": -length / 2 + margin + cursor + p * (PANE_W + PANE_GAP) + PANE_W / 2,
                        "width": PANE_W,
                        "height": WINDOW_H,
                        "stair": False,
                    }
                )
            cursor += group_w + gap
        item_i += 1
    return slots


def add_ac(B, face, surface, along, zc):
    w, h, d = 0.92, 0.55, 0.38
    if face in ("S", "N"):
        sgn = -1.0 if face == "S" else 1.0
        y0, y1 = surface, surface + sgn * d
        B.box("acUnit", along - w / 2, along + w / 2, min(y0, y1), max(y0, y1), zc - h / 2, zc + h / 2)
    else:
        sgn = 1.0 if face == "E" else -1.0
        x0, x1 = surface, surface + sgn * d
        B.box("acUnit", min(x0, x1), max(x0, x1), along - w / 2, along + w / 2, zc - h / 2, zc + h / 2)


def add_corridor(B):
    rail_height = 1.02
    slab_t = 0.14
    for floor in range(1, FLOORS):
        fz = floor * FLOOR_H
        slab_top = fz + slab_t
        # slabs
        B.box("slabConcrete", -X - 0.3, X + 0.3, -Y - 1.1, -Y, fz, slab_top)
        B.box("slabConcrete", -X - 0.3, X + 0.3, Y, Y + 1.1, fz, slab_top)
        B.box("slabConcrete", X, X + 1.1, -Y - 0.3, Y + 0.3, fz, slab_top)
        B.box("slabConcrete", -X - 1.1, -X, -Y - 0.3, Y + 0.3, fz, slab_top)
        # sidewalk/rail top and bottom horizontal bars
        top_z = slab_top + rail_height
        bottom_z = slab_top + 0.13
        # S/N bars
        for yrail in (-Y - 1.1, Y + 1.1):
            B.box("steelDark", -X - 0.3, X + 0.3, yrail - 0.03, yrail + 0.03, top_z - 0.032, top_z + 0.032)
            B.box("steelDark", -X - 0.3, X + 0.3, yrail - 0.022, yrail + 0.022, bottom_z - 0.022, bottom_z + 0.022)
        # E/W bars
        for xrail in (X + 1.1, -X - 1.1):
            B.box("steelDark", xrail - 0.03, xrail + 0.03, -Y - 0.3, Y + 0.3, top_z - 0.032, top_z + 0.032)
            B.box("steelDark", xrail - 0.022, xrail + 0.022, -Y - 0.3, Y + 0.3, bottom_z - 0.022, bottom_z + 0.022)
        # posts
        long_len = 2 * X + 0.6
        long_posts = max(2, round(long_len / 1.25))
        for i in range(long_posts):
            px = -long_len / 2 + long_len * i / (long_posts - 1)
            for yrail in (-Y - 1.1, Y + 1.1):
                B.box("steelDark", px - 0.025, px + 0.025, yrail - 0.025, yrail + 0.025, slab_top + 0.08, top_z)
        short_len = 2 * Y + 0.6
        short_posts = max(2, round(short_len / 1.25))
        for i in range(short_posts):
            py = -short_len / 2 + short_len * i / (short_posts - 1)
            for xrail in (X + 1.1, -X - 1.1):
                B.box("steelDark", xrail - 0.025, xrail + 0.025, py - 0.025, py + 0.025, slab_top + 0.08, top_z)

    # outer-edge support columns (same positions as the Three.js procedural version)
    col_size = 0.44
    offset = 0.92
    for x in (-X - offset, X + offset):
        for y in (-Y - offset, Y + offset):
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, H)

    def interior_count(length):
        return max(0, round(length / 9) - 1)

    n_long = interior_count(2 * X)
    for i in range(n_long):
        x = -X + 2 * X * (i + 1) / (n_long + 1)
        for y in (-Y - offset, Y + offset):
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, H)
    n_short = interior_count(2 * Y)
    for i in range(n_short):
        y = -Y + 2 * Y * (i + 1) / (n_short + 1)
        for x in (-X - offset, X + offset):
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, H)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new("Teach3")
    scene.collection.children.link(collection)
    materials = build_materials()
    B = Builder(materials, collection)
    rng = random.Random(30003)
    font = bpy.data.fonts.load(FONT_PATH)

    # body + corner pilasters + plinth
    B.box("tile", -X, X, -Y, Y, 0.0, H)
    for x in (-X, X):
        for y in (-Y, Y):
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, H)
    for y in (-Y - 0.15, Y + 0.15):
        B.box("stone", -X - 0.15, X + 0.15, y - 0.15, y + 0.15, 0.0, 0.7)
    for x in (-X - 0.15, X + 0.15):
        B.box("stone", x - 0.15, x + 0.15, -Y - 0.15, Y + 0.15, 0.0, 0.7)

    # open corridors + railings + supports
    add_corridor(B)

    # windows on all four facades and all floors
    faces = (
        ("S", -Y, 2 * X),
        ("N", Y, 2 * X),
        ("E", X, 2 * Y),
        ("W", -X, 2 * Y),
    )
    for face, surface, length in faces:
        slots = layout_classroom(length)
        for floor in range(FLOORS):
            zc = (floor + 0.5) * FLOOR_H
            for slot in slots:
                # keep the south ground-floor entrance clear
                if face == "S" and floor == 0 and abs(slot["along"]) < 2.95:
                    continue
                is_curtain = (not slot["stair"]) and rng.random() < 0.27
                glass = "windowGlassCurtain" if is_curtain else "windowGlass"
                add_window(
                    B,
                    face,
                    surface,
                    slot["along"],
                    zc,
                    slot["width"],
                    slot["height"],
                    glass,
                    "windowFrameLight",
                    frame_depth=0.15,
                    frame_t=0.07,
                    mullions=not slot["stair"],
                )
                if not slot["stair"]:
                    ac_z = zc - slot["height"] / 2 - 0.48
                    if ac_z > 1.25 and rng.random() < 0.09:
                        add_ac(B, face, surface, slot["along"], ac_z)

    # roof slab + parapet
    B.box("roof", -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, H, H + 0.24)
    add_parapet(B, "tile", -X, X, -Y, Y, H + 0.24, 0.78, 0.28)
    # roof equipment
    for x0, x1, y0, y1, h in ((-28.0, -21.0, -1.5, 2.5, 1.5), (16.0, 20.5, 1.0, 4.0, 1.1)):
        B.box("slabConcrete", x0, x1, y0, y1, H + 0.24, H + 0.24 + h)
        B.box("steelDark", x0 + 0.25, x1 - 0.25, y0 + 0.25, y1 - 0.25, H + 0.24 + h, H + 0.24 + h + 0.12)
    B.cylinder("steelDark", 30.0, -3.0, H + 0.24, H + 4.2, 0.06, 0.04, 8)

    # south entrance: glass doors, canopy (below 2F corridor), steps
    door_w, door_h = 2.3, 3.1
    B.box("windowGlass", -door_w, door_w, -Y - 0.075, -Y - 0.025, 0.14, door_h)
    for x in (-door_w - 0.08, -0.05, door_w):
        B.box("windowFrameLight", x, x + 0.1 if x >= 0 else x + 0.08, -Y - 0.16, -Y, 0.08, door_h + 0.1)
    B.box("windowFrameLight", -door_w - 0.1, door_w + 0.1, -Y - 0.16, -Y, door_h, door_h + 0.1)
    # canopy and underside trim
    B.box("slabConcrete", -3.7, 3.7, -Y - 2.25, -Y, 3.25, 3.45)
    B.box("steelDark", -3.75, 3.75, -Y - 2.3, -Y - 2.25, 3.25, 3.45)
    # steps
    B.box("stone", -3.0, 3.0, -Y - 1.8, -Y, 0.0, 0.15)
    B.box("stone", -3.5, 3.5, -Y - 2.5, -Y - 1.8, 0.0, 0.08)

    # high gold sign "高三教学楼" on the south facade
    add_text_curve(collection, materials, font, "高三教学楼", "brass", 5.7, -0.5, -Y - 0.07, 20.25)

    # long banner on 2F corridor railings (south facade); photo IMG_20240803_153849
    banner_text = "社会主义核心价值观　富强 民主 文明 和谐 自由 平等 公正 法治 爱国 敬业 诚信 友善"
    banner_width, banner_height = 24.0, 0.95
    banner_cx, banner_z = -6.7, FLOOR_H * 1.85
    banner_y = -Y - 1.28
    B.box("slabConcrete", banner_cx - banner_width / 2, banner_cx + banner_width / 2, banner_y - 0.035, banner_y, banner_z - banner_height / 2, banner_z + banner_height / 2)
    add_text_curve(
        collection,
        materials,
        font,
        banner_text,
        "redFlag",
        22.8,
        banner_cx,
        banner_y - 0.045,
        banner_z,
        extrude=0.025,
        bevel=0.006,
    )

    B.finalize()

    # export GLB (Draco compressed)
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
    ground_mesh.materials.append(create_material("previewGround", "#767a70", 0.95))

    target = bpy.data.objects.new("PreviewTarget", None)
    target.location = (0.0, 0.0, 10.5)
    scene.collection.objects.link(target)
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (96.0, -128.0, 35.0)
    cam_data.lens = 42.0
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
