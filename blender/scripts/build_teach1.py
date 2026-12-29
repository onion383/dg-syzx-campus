"""
Build 高一教学楼 (teach1) — a six-volume teaching complex — as one Blender hero asset.

Volumes from src/data/zones/teaching.ts:
  x180 y686 w170 h44  (north wing, sign + entrance on north)
  x214 y730 w72  h30
  x214 y815 w72  h15
  x214 y880 w72  h50
  x180 y930 w170 h30  (south wing, sign on south)
  x180 y960 w30  h110 (west wing)
All volumes: height 22.5m, 6 floors, white tile, open corridors.
Origin: centre of the overall bounding box = map pixel (265, 878).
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
    add_parapet,
    add_text_curve,
    add_window,
    build_materials,
    create_material,
)
import build_teaching_assets as ta  # noqa: E402


PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BLEND_PATH = os.path.join(PROJECT_ROOT, "blender", "teach1.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "teach1.glb")
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

ORIGIN_PX = (265, 878)
HEIGHT = 22.5
FLOORS = 6
FLOOR_H = HEIGHT / FLOORS

VOLUMES = [
    {
        "name": "north",
        "rect": (180, 686, 170, 44),
        "entrance": {"facing": "north", "width": 5.0, "height": 3.6, "along": 0.0, "steps": False},
    },
    {"name": "link1", "rect": (214, 730, 72, 30), "entrance": None},
    {"name": "link2", "rect": (214, 815, 72, 15), "entrance": None},
    {"name": "link3", "rect": (214, 880, 72, 50), "entrance": None},
    {"name": "south", "rect": (180, 930, 170, 30), "entrance": None},
    {"name": "west", "rect": (180, 960, 30, 110), "entrance": None},
]


def to_local_x(px):
    return (px - ORIGIN_PX[0]) * 0.34


def to_local_y(py):
    return -(py - ORIGIN_PX[1]) * 0.34


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new("Teach1")
    scene.collection.children.link(collection)
    materials = build_materials()
    B = Builder(materials, collection)
    rng = random.Random(61001)
    font = bpy.data.fonts.load(FONT_PATH)
    window_h = min(1.65, FLOOR_H * 0.56)
    stair_w, stair_h = 0.8, min(2.35, FLOOR_H * 0.62)

    for vi, vol in enumerate(VOLUMES):
        px, py, pw, ph = vol["rect"]
        x0, x1 = (px - ORIGIN_PX[0]) * 0.34, (px + pw - ORIGIN_PX[0]) * 0.34
        y0, y1 = to_local_y(py + ph), to_local_y(py)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        X, Y = (x1 - x0) / 2, (y1 - y0) / 2
        B.offset = (cx, cy, 0.0)

        # body, corner pilasters, plinth
        B.box("tile", -X, X, -Y, Y, 0.0, HEIGHT)
        for x in (-X, X):
            for y in (-Y, Y):
                B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, HEIGHT)
        for y in (-Y - 0.15, Y + 0.15):
            B.box("stone", -X - 0.15, X + 0.15, y - 0.15, y + 0.15, 0.0, 0.7)
        for x in (-X - 0.15, X + 0.15):
            B.box("stone", x - 0.15, x + 0.15, -Y - 0.15, Y + 0.15, 0.0, 0.7)

        entrance = vol["entrance"]
        ta.add_corridor(B, X, Y, FLOORS, FLOOR_H, HEIGHT, entrance)

        entrance_face = entrance["facing"][0].upper() if entrance else None
        entrance_clear = entrance["width"] / 2 + 0.45 if entrance else 0.0
        faces = (
            ("S", -Y, 2 * X),
            ("N", Y, 2 * X),
            ("E", X, 2 * Y),
            ("W", -X, 2 * Y),
        )
        for face, surface, length in faces:
            slots = ta.layout_classroom(length, window_h, stair_w, stair_h)
            for floor in range(FLOORS):
                zc = (floor + 0.5) * FLOOR_H
                for slot in slots:
                    if face == entrance_face and floor == 0 and abs(slot["along"]) < entrance_clear:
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
                            ta.add_ac(B, face, surface, slot["along"], ac_z)

        if entrance:
            ta.add_entrance(B, {"entrance": entrance}, X, Y, FLOOR_H, FLOORS)

        # roof + parapet
        B.box("roof", -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, HEIGHT, HEIGHT + 0.24)
        add_parapet(B, "tile", -X, X, -Y, Y, HEIGHT + 0.24, 0.78, 0.28)
        if vi in (0, 4):
            unit_x = min(6.0, X * 0.5)
            B.box("slabConcrete", -unit_x, unit_x, -2.0, 2.0, HEIGHT + 0.24, HEIGHT + 1.5)
            B.box("steelDark", -unit_x + 0.25, unit_x - 0.25, -1.75, 1.75, HEIGHT + 1.5, HEIGHT + 1.62)
        B.offset = (0.0, 0.0, 0.0)

    # Signs on the north wing and south wing
    add_text_curve(
        collection, materials, font, "高一教学楼", "brass", 6.2, 0.0, to_local_y(686) + 0.07, 20.3, facing="north"
    )
    add_text_curve(
        collection, materials, font, "高一教学楼", "brass", 6.2, 0.0, to_local_y(960) - 0.07, 20.3, facing="south"
    )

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

    # preview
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
    target.location = (0.0, 0.0, 9.0)
    scene.collection.objects.link(target)
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (108.0, 188.0, 58.0)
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
