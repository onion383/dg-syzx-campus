"""
Build the single-volume public buildings (no open corridors) as Blender hero assets:
  clinic   (医务室, kind medical, 2 floors)
  gym      (体育馆, 1 floor, large high windows)
  library  (图书馆, 5 floors)
  admin    (行政办公楼, 8 floors)
  art      (艺术楼, 4 floors)

Run:
  .tools/blender/blender-5.3.1-windows-x64/blender.exe --background --factory-startup \
      --python blender/scripts/build_public_assets.py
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
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"

PUBLIC_PATTERN = [(2, 1.7), (3, 2.2), (2, 1.2), (4, 2.4), (2, 1.6), (3, 1.9)]
ADMIN_PATTERN = [(1, 1.4), (2, 1.9), (1, 1.1), (2, 2.2), (1, 1.6)]
GYM_PATTERN = [(3, 2.6), (2, 1.8), (3, 3.0)]

ASSETS = [
    {
        "id": "clinic",
        "rect_px": (380, 950, 75, 50),
        "height": 8.0,
        "floors": 2,
        "seed": 70001,
        "pattern": PUBLIC_PATTERN,
        "pane_width": 1.2,
        "pane_gap": 0.18,
        "margin": 1.4,
        "window_height": 1.35,
        "curtain_ratio": 0.22,
        "ac_chance": 0.08,
        "sign": {"text": "医务室", "facing": "south", "width": 4.0, "z": 6.4, "along": -0.17},
        "entrance": {"facing": "south", "width": 2.6, "height": 2.7, "along": -0.17, "steps": False},
        "roof_units": [(-4.0, 0.0, -1.5, 1.5, 0.9)],
        "camera_loc": (27.0, -47.0, 15.0),
        "camera_target": (0.0, 0.0, 4.2),
        "lens": 42.0,
    },
    {
        "id": "gym",
        "rect_px": (450, 236, 165, 236),
        "height": 23.0,
        "floors": 1,
        "seed": 70002,
        "pattern": GYM_PATTERN,
        "pane_width": 2.2,
        "pane_gap": 0.2,
        "margin": 2.5,
        "window_height": 3.2,
        "curtain_ratio": 0.1,
        "ac_chance": 0.0,
        "roof_units": [(-20.0, -8.0, -12.0, -5.0, 1.5), (12.0, 20.0, 8.0, 14.0, 1.2)],
        "camera_loc": (92.0, -132.0, 47.0),
        "camera_target": (0.0, 0.0, 9.0),
        "lens": 42.0,
    },
    {
        "id": "library",
        "rect_px": (218, 540, 110, 115),
        "height": 19.5,
        "floors": 5,
        "seed": 70003,
        "pattern": PUBLIC_PATTERN,
        "pane_width": 1.15,
        "pane_gap": 0.18,
        "margin": 1.4,
        "window_height": 1.6,
        "curtain_ratio": 0.22,
        "ac_chance": 0.06,
        "sign": {"text": "图书馆", "facing": "east", "width": 5.0, "z": 17.3, "along": 7.65},
        "entrance": {"facing": "east", "width": 4.2, "height": 3.2, "along": 3.23, "steps": False},
        "roof_units": [(-3.0, 3.0, -2.0, 2.0, 1.4)],
        "camera_loc": (76.0, -58.0, 35.0),
        "camera_target": (0.0, 0.0, 10.0),
        "lens": 42.0,
    },
    {
        "id": "admin",
        "rect_px": (386, 540, 46, 110),
        "height": 29.0,
        "floors": 8,
        "seed": 70004,
        "pattern": ADMIN_PATTERN,
        "pane_width": 0.95,
        "pane_gap": 0.15,
        "margin": 1.25,
        "window_height": 1.55,
        "curtain_ratio": 0.2,
        "ac_chance": 0.07,
        "sign": {"text": "行政办公楼", "facing": "east", "width": 5.5, "z": 26.8, "along": 3.74},
        "entrance": {"facing": "east", "width": 3.4, "height": 3.2, "along": -3.74, "steps": False},
        "roof_units": [(-2.0, 2.0, -1.5, 1.5, 1.2)],
        "camera_loc": (57.0, -48.0, 42.0),
        "camera_target": (0.0, 0.0, 14.0),
        "lens": 42.0,
    },
    {
        "id": "art",
        "rect_px": (355, 652, 104, 48),
        "height": 15.0,
        "floors": 4,
        "seed": 70005,
        "pattern": PUBLIC_PATTERN,
        "pane_width": 1.15,
        "pane_gap": 0.18,
        "margin": 1.4,
        "window_height": 1.6,
        "curtain_ratio": 0.22,
        "ac_chance": 0.06,
        "sign": {"text": "艺术楼", "facing": "south", "width": 5.0, "z": 13.2, "along": 0.0},
        "entrance": {"facing": "south", "width": 4.2, "height": 3.4, "along": 0.0, "steps": False},
        "roof_units": [(-4.0, 3.0, -1.0, 2.0, 1.1)],
        "camera_loc": (49.0, -67.0, 29.0),
        "camera_target": (0.0, 0.0, 8.0),
        "lens": 42.0,
    },
    {
        "id": "canteen1",
        "rect_px": (625, 740, 165, 160),
        "height": 11.0,
        "floors": 2,
        "seed": 70006,
        "pattern": PUBLIC_PATTERN,
        "pane_width": 1.2,
        "pane_gap": 0.18,
        "margin": 1.4,
        "window_height": 2.0,
        "curtain_ratio": 0.12,
        "ac_chance": 0.06,
        "sign": {"text": "1号学生饭堂", "facing": "west", "width": 5.0, "z": 9.2, "along": 0.0},
        "entrance": {"facing": "west", "width": 6.4, "height": 4.0, "along": 0.0, "steps": False},
        "roof_units": [(-18.0, -8.0, -10.0, -3.0, 1.5), (10.0, 18.0, 6.0, 12.0, 1.2)],
        "camera_loc": (-82.0, -76.0, 36.0),
        "camera_target": (0.0, 0.0, 5.5),
        "lens": 42.0,
    },
]


def layout_groups(length, pattern, pane_w, pane_gap, margin):
    margin = min(margin, length * 0.16)
    usable = length - 2 * margin
    slots = []
    cursor = 0.0
    item_i = 0
    while cursor < usable - 0.5 and item_i < 64:
        panes, gap = pattern[item_i % len(pattern)]
        group_w = panes * pane_w + (panes - 1) * pane_gap
        if cursor + group_w > usable + 0.01:
            break
        for p in range(panes):
            slots.append(
                {
                    "along": -length / 2 + margin + cursor + p * (pane_w + pane_gap) + pane_w / 2,
                    "width": pane_w,
                }
            )
        cursor += group_w + gap
        item_i += 1
    return slots


def add_bands(B, X, Y, floors, floor_h):
    if floors <= 1:
        return
    for floor in range(1, floors):
        z = floor * floor_h
        for y in (-Y - 0.11, Y + 0.11):
            B.box("tile", -X - 0.17, X + 0.17, y - 0.11, y + 0.11, z - 0.08, z + 0.08)
        for x in (-X - 0.11, X + 0.11):
            B.box("tile", x - 0.11, x + 0.11, -Y - 0.17, Y + 0.17, z - 0.08, z + 0.08)


def add_sign(B, materials, collection, font, cfg, X, Y):
    sign = cfg.get("sign")
    if not sign:
        return
    facing = sign["facing"]
    along = sign.get("along", 0.0)
    z = sign["z"]
    if facing == "south":
        pos = (along, -Y - 0.07, z)
    elif facing == "north":
        pos = (along, Y + 0.07, z)
    elif facing == "east":
        pos = (X + 0.07, along, z)
    else:
        pos = (-X - 0.07, along, z)
    add_text_curve(
        collection,
        materials,
        font,
        sign["text"],
        "brass",
        sign["width"],
        pos[0],
        pos[1],
        pos[2],
        facing=facing,
    )


def build_asset(cfg):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new(cfg["id"])
    scene.collection.children.link(collection)
    materials = build_materials()
    B = Builder(materials, collection)
    rng = random.Random(cfg["seed"])
    font = bpy.data.fonts.load(FONT_PATH)

    px, py, pw, ph = cfg["rect_px"]
    X = pw * 0.34 / 2
    Y = ph * 0.34 / 2
    H = cfg["height"]
    floors = cfg["floors"]
    floor_h = H / floors
    window_h = min(cfg["window_height"], floor_h * 0.56)

    # body + corner pilasters + plinth
    gym = cfg["id"] == "gym"
    if gym:
        from gym_front import build_front
        build_front(B, font, X, Y)
    B.box("tile", -X, X, -Y + (0.85 if gym else 0), Y, 0.0, H)
    for x in (-X, X):
        for y in (-Y, Y):
            if gym and y < 0:
                continue
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, H)
    for y in (-Y - 0.15, Y + 0.15):
        if gym and y < 0:
            continue
        B.box("stone", -X - 0.15, X + 0.15, y - 0.15, y + 0.15, 0.0, 0.7)
    for x in (-X - 0.15, X + 0.15):
        B.box("stone", x - 0.15, x + 0.15, -Y - 0.15, Y + 0.15, 0.0, 0.7)

    add_bands(B, X, Y, floors, floor_h)

    entrance = cfg.get("entrance")
    entrance_face = entrance["facing"][0].upper() if entrance else None
    entrance_clear = entrance["width"] / 2 + 0.45 if entrance else 0.0
    faces = (
        ("S", -Y, 2 * X),
        ("N", Y, 2 * X),
        ("E", X, 2 * Y),
        ("W", -X, 2 * Y),
    )
    for face, surface, length in faces:
        if gym and face == "S":
            continue
        slots = layout_groups(
            length, cfg["pattern"], cfg["pane_width"], cfg["pane_gap"], cfg["margin"]
        )
        for floor in range(floors):
            zc = (floor + 0.5) * floor_h
            for slot in slots:
                if face == entrance_face and floor == 0 and abs(slot["along"]) < entrance_clear:
                    continue
                is_curtain = rng.random() < cfg["curtain_ratio"]
                glass = "windowGlassCurtain" if is_curtain else "windowGlass"
                add_window(
                    B,
                    face,
                    surface,
                    slot["along"],
                    zc,
                    slot["width"],
                    window_h,
                    glass,
                    "windowFrameLight",
                    frame_depth=0.15,
                    frame_t=0.07,
                )
                ac_z = zc - window_h / 2 - 0.48
                if ac_z > 1.25 and rng.random() < cfg["ac_chance"]:
                    ta.add_ac(B, face, surface, slot["along"], ac_z)

    if entrance:
        ta.add_entrance(B, {"entrance": entrance}, X, Y, floor_h, floors)
    add_sign(B, materials, collection, font, cfg, X, Y)

    # roof and equipment
    B.box("roof", -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, H, H + 0.24)
    add_parapet(B, "tile", -X, X, -Y, Y, H + 0.24, 0.78, 0.28)
    for x0, x1, y0, y1, h in cfg.get("roof_units", []):
        B.box("slabConcrete", x0, x1, y0, y1, H + 0.24, H + 0.24 + h)
        B.box("steelDark", x0 + 0.22, x1 - 0.22, y0 + 0.22, y1 - 0.22, H + 0.24 + h, H + 0.24 + h + 0.12)
    if H >= 18 and not gym:
        B.cylinder("steelDark", X * 0.6, -Y * 0.3, H + 0.24, H + 4.0, 0.06, 0.04, 8)

    B.finalize()

    glb_path = os.path.join(PROJECT_ROOT, "public", "models", f"{cfg['id']}.glb")
    blend_path = os.path.join(PROJECT_ROOT, "blender", f"{cfg['id']}.blend")
    try:
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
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
        bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_apply=True)
    print("WROTE", glb_path, os.path.getsize(glb_path), "bytes")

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
    target.location = cfg["camera_target"]
    scene.collection.objects.link(target)
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = cfg["camera_loc"]
    cam_data.lens = cfg["lens"]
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
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("WROTE", blend_path)


def main():
    for cfg in ASSETS:
        build_asset(cfg)


if __name__ == "__main__":
    main()
