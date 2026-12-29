"""
Build 教师公寓 (teacherDorm) as a Blender hero asset.

Data: src/data/zones/dorms.ts — rect x626..774, y131..179, height 54, floors 17.
Origin: map pixel (700, 155) at ground level.
South facade window count from the aerial crop: left 3 + recess + right 3 per floor.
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
    add_window,
    build_materials,
    create_material,
)


PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
BLEND_PATH = os.path.join(PROJECT_ROOT, "blender", "teacher-dorm.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "teacher-dorm.glb")
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

X = 148 * 0.34 / 2   # 25.16 m half width
Y = 48 * 0.34 / 2    # 8.16 m half depth
H = 54.0
FLOORS = 17
FLOOR_H = H / FLOORS
Z0 = 0.0
Z1 = H
CENTER_W = max(3.6, 2 * X * 0.105)
SETBACK = 0.99
CORE_FRONT = -Y + SETBACK
WIN_W, WIN_H = 1.24, 1.55


def even_positions(start, end, count):
    if count <= 1:
        return [(start + end) / 2]
    return [start + (end - start) * i / (count - 1) for i in range(count)]


def side_positions(length):
    margin = 1.2
    center_gap = 4.6 if length > 30 else 2.3
    half = (length - margin * 2 - center_gap) / 2
    per_group = 3 if half > 14 else 2 if half > 8 else 1
    result = []
    for gc in (-length / 2 + margin + half / 2, length / 2 - margin - half / 2):
        half_span = max(WIN_W, half - WIN_W * 0.5 - 0.6) / 2
        if per_group == 1:
            result.append(gc)
        else:
            result.extend(gc - half_span + 2 * half_span * i / (per_group - 1) for i in range(per_group))
    return result


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new("TeacherDorm")
    scene.collection.children.link(collection)
    materials = build_materials()
    B = Builder(materials, collection)
    rng = random.Random(17049)

    # core (set back at the south side)
    B.box("tile", -X, X, CORE_FRONT, Y, Z0, Z1)
    # south bay fronts
    B.box("tile", -X, -CENTER_W / 2, -Y, CORE_FRONT, Z0, Z1)
    B.box("tile", CENTER_W / 2, X, -Y, CORE_FRONT, Z0, Z1)
    # corner pilasters
    for x in (-X, X):
        for y in (-Y, Y):
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, Z0, Z1)

    # dark centre recess
    B.box("recess", -CENTER_W / 2, CENTER_W / 2, CORE_FRONT - 0.04, CORE_FRONT + 0.01, 0.2, Z1 - 0.4)
    # white spandrel bands on the south bay fronts
    for floor in range(1, FLOORS):
        z = floor * FLOOR_H
        B.box("tile", -X, -CENTER_W / 2, -Y - 0.18, -Y, z - 0.08, z + 0.08)
        B.box("tile", CENTER_W / 2, X, -Y - 0.18, -Y, z - 0.08, z + 0.08)
    # bands around the other three sides
    for floor in range(1, FLOORS):
        z = floor * FLOOR_H
        B.box("tile", -X - 0.14, X + 0.14, Y, Y + 0.22, z - 0.08, z + 0.08)
        B.box("tile", X, X + 0.22, -Y, Y, z - 0.08, z + 0.08)
        B.box("tile", -X - 0.22, -X, -Y, Y, z - 0.08, z + 0.08)
    # fins flanking the recess
    fin_w = 0.78
    for sign in (-1, 1):
        x = sign * (CENTER_W / 2 + fin_w / 2 + 0.15)
        B.box("tile", x - fin_w / 2, x + fin_w / 2, -Y - 0.5, -Y, Z0, Z1)
    # white balcony slabs inside the recess
    for floor in range(1, FLOORS):
        z = floor * FLOOR_H
        B.box("slabConcrete", -CENTER_W / 2 - 0.28, CENTER_W / 2 + 0.28, -Y, CORE_FRONT - 0.13, z - 0.07, z + 0.07)

    # south windows: 3 left + 3 right per floor
    left_start = -X + 1.1 + WIN_W / 2
    left_end = -CENTER_W / 2 - 1.05 - WIN_W / 2
    right_start = CENTER_W / 2 + 1.05 + WIN_W / 2
    right_end = X - 1.1 - WIN_W / 2
    south_positions = even_positions(left_start, left_end, 3) + even_positions(right_start, right_end, 3)
    side_n = side_positions(2 * X)
    side_e = side_positions(2 * Y)
    for floor in range(FLOORS):
        zc = (floor + 0.5) * FLOOR_H
        for along in south_positions:
            glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
            add_window(B, "S", -Y, along, zc, WIN_W, WIN_H, glass, "windowFrame")
        for along in side_n:
            glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
            add_window(B, "N", Y, along, zc, WIN_W, WIN_H, glass, "windowFrame")
        for face, surface in (("E", X), ("W", -X)):
            for along in side_e:
                glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
                add_window(B, face, surface, -along, zc, WIN_W, WIN_H, glass, "windowFrame")

    # simple dark-glazed entrance in the ground-floor recess
    B.box("windowGlass", -1.5, 1.5, CORE_FRONT - 0.09, CORE_FRONT - 0.04, 0.12, 2.75)
    B.box("windowFrameLight", -1.62, -1.5, CORE_FRONT - 0.16, CORE_FRONT, 0.08, 2.85)
    B.box("windowFrameLight", 1.5, 1.62, CORE_FRONT - 0.16, CORE_FRONT, 0.08, 2.85)
    B.box("windowFrameLight", -1.62, 1.62, CORE_FRONT - 0.16, CORE_FRONT, 2.75, 2.85)
    B.box("windowFrameLight", -0.04, 0.04, CORE_FRONT - 0.16, CORE_FRONT, 0.12, 2.75)

    # roof, parapet, lift machine room, antenna
    B.box("roof", -X - 0.12, X + 0.12, -Y - 0.12, Y + 0.12, Z1, Z1 + 0.24)
    add_parapet(B, "tile", -X, X, -Y, Y, Z1 + 0.24, 0.85, 0.28)
    B.box("tile", -1.0, 8.0, 1.0, 6.0, Z1 + 0.24, Z1 + 2.94)
    B.cylinder("steelDark", -6.0, -2.2, Z1 + 0.24, Z1 + 4.44, 0.065, 0.045, 8)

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
    target.location = (0.0, 0.0, 27.0)
    scene.collection.objects.link(target)
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (76.0, -124.0, 43.0)
    cam_data.lens = 44.0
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
