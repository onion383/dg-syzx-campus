"""
Build the remaining student dormitories as Blender hero assets:
  dorm1, dorm2, dorm3 : beige stone-paint H-shaped 7-storey dormitories
  dorm4               : long 12-storey white-tile dormitory

Run:
  .tools/blender/blender-5.3.1-windows-x64/blender.exe --background --factory-startup \
      --python blender/scripts/build_dorm_assets.py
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

# (kind, gap) items; mirrors DORM_PATTERN in src/three/buildings.ts
DORM_PATTERN = [
    ("group", 2, 1.4),
    ("group", 3, 2.1),
    ("group", 2, 0.9),
    ("stair", 1, 1.3),
    ("group", 2, 2.2),
    ("group", 3, 1.4),
    ("group", 2, 1.6),
    ("group", 2, 1.1),
]

ASSETS = [
    {
        "id": "dorm1",
        "origin_px": (708.5, 646),
        "height": 22.5,
        "floors": 7,
        "wall": "stonePaint",
        "rail": "steelLight",
        "seed": 80001,
        "volumes": [
            {"rect": (648, 590, 34, 112), "entrance": None},
            {"rect": (735, 590, 34, 112), "entrance": None},
            {
                "rect": (682, 634, 53, 24),
                "entrance": {"facing": "south", "width": 3.6, "height": 3.0, "along": -1.19},
            },
        ],
        "sign": {"text": "1号学生宿舍楼", "width": 5.6, "x": -1.19, "y": -4.08, "z": 20.3},
        "camera_loc": (46.0, -66.0, 32.0),
        "camera_target": (0.0, 0.0, 10.0),
        "lens": 42.0,
    },
    {
        "id": "dorm2",
        "origin_px": (709.5, 471),
        "height": 22.5,
        "floors": 7,
        "wall": "stonePaint",
        "rail": "steelLight",
        "seed": 80002,
        "volumes": [
            {"rect": (650, 410, 34, 122), "entrance": None},
            {"rect": (735, 410, 34, 122), "entrance": None},
            {"rect": (684, 458, 51, 26), "entrance": None},
        ],
        "sign": {"text": "2号学生宿舍楼", "width": 5.6, "x": -1.53, "y": -4.42, "z": 20.3},
        "camera_loc": (46.0, -66.0, 32.0),
        "camera_target": (0.0, 0.0, 10.0),
        "lens": 42.0,
    },
    {
        "id": "dorm3",
        "origin_px": (705, 314),
        "height": 22.5,
        "floors": 7,
        "wall": "stonePaint",
        "rail": "steelLight",
        "seed": 80003,
        "volumes": [
            {"rect": (682, 301, 48, 26), "entrance": None},
            {"rect": (648, 250, 34, 128), "entrance": None},
            {"rect": (730, 250, 32, 128), "entrance": None},
        ],
        "sign": {"text": "3号学生宿舍楼", "width": 5.6, "x": -13.6, "y": -21.76, "z": 20.3},
        "camera_loc": (46.0, -66.0, 32.0),
        "camera_target": (0.0, 0.0, 10.0),
        "lens": 42.0,
    },
    {
        "id": "dorm4",
        "origin_px": (290, 151.5),
        "height": 38.0,
        "floors": 12,
        "wall": "tile",
        "rail": "steelLight",
        "seed": 80004,
        "volumes": [
            {
                "rect": (160, 118, 260, 67),
                "entrance": {"facing": "south", "width": 5.0, "height": 3.0, "along": 0.0},
            }
        ],
        "sign": {"text": "4号学生宿舍楼", "width": 8.0, "x": 0.0, "y": -11.39, "z": 35.2},
        "tower": True,
        "camera_loc": (96.0, -92.0, 55.0),
        "camera_target": (0.0, 0.0, 17.0),
        "lens": 42.0,
    },
]


def layout_dorm(length, window_h, stair_w, stair_h):
    pane_w, pane_gap, margin = 1.03, 0.16, 1.25
    margin = min(margin, length * 0.16)
    usable = length - 2 * margin
    slots = []
    cursor = 0.0
    item_i = 0
    while cursor < usable - 0.5 and item_i < 64:
        kind, count, gap = DORM_PATTERN[item_i % len(DORM_PATTERN)]
        if kind == "stair":
            if cursor + stair_w > usable:
                break
            slots.append(
                {
                    "along": -length / 2 + margin + cursor + stair_w / 2,
                    "width": stair_w,
                    "height": stair_h,
                    "stair": True,
                }
            )
            cursor += stair_w + gap
        else:
            group_w = count * pane_w + (count - 1) * pane_gap
            if cursor + group_w > usable + 0.01:
                break
            for p in range(count):
                slots.append(
                    {
                        "along": -length / 2 + margin + cursor + p * (pane_w + pane_gap) + pane_w / 2,
                        "width": pane_w,
                        "height": window_h,
                        "stair": False,
                    }
                )
            cursor += group_w + gap
        item_i += 1
    return slots


def add_corridor(B, X, Y, floors, floor_h, height, entrance, wall, rail):
    entrance_face = entrance["facing"][0].upper() if entrance else None
    rail_height = 1.02
    slab_t = 0.14
    for floor in range(1, floors):
        fz = floor * floor_h
        slab_top = fz + slab_t
        B.box("slabConcrete", -X - 0.3, X + 0.3, -Y - 1.1, -Y, fz, slab_top)
        B.box("slabConcrete", -X - 0.3, X + 0.3, Y, Y + 1.1, fz, slab_top)
        B.box("slabConcrete", X, X + 1.1, -Y - 0.3, Y + 0.3, fz, slab_top)
        B.box("slabConcrete", -X - 1.1, -X, -Y - 0.3, Y + 0.3, fz, slab_top)
        top_z = slab_top + rail_height
        bottom_z = slab_top + 0.13
        for yrail in (-Y - 1.1, Y + 1.1):
            B.box(rail, -X - 0.3, X + 0.3, yrail - 0.03, yrail + 0.03, top_z - 0.032, top_z + 0.032)
            B.box(rail, -X - 0.3, X + 0.3, yrail - 0.022, yrail + 0.022, bottom_z - 0.022, bottom_z + 0.022)
        for xrail in (X + 1.1, -X - 1.1):
            B.box(rail, xrail - 0.03, xrail + 0.03, -Y - 0.3, Y + 0.3, top_z - 0.032, top_z + 0.032)
            B.box(rail, xrail - 0.022, xrail + 0.022, -Y - 0.3, Y + 0.3, bottom_z - 0.022, bottom_z + 0.022)
        long_len = 2 * X + 0.6
        n_long = max(2, round(long_len / 1.25))
        for i in range(n_long):
            px = -long_len / 2 + long_len * i / (n_long - 1)
            for yrail in (-Y - 1.1, Y + 1.1):
                B.box(rail, px - 0.025, px + 0.025, yrail - 0.025, yrail + 0.025, slab_top + 0.08, top_z)
        short_len = 2 * Y + 0.6
        n_short = max(2, round(short_len / 1.25))
        for i in range(n_short):
            py = -short_len / 2 + short_len * i / (n_short - 1)
            for xrail in (X + 1.1, -X - 1.1):
                B.box(rail, xrail - 0.025, xrail + 0.025, py - 0.025, py + 0.025, slab_top + 0.08, top_z)

    col_size, offset = 0.44, 0.92
    for x in (-X - offset, X + offset):
        for y in (-Y - offset, Y + offset):
            B.box(wall, x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)
    n_long = max(0, round(2 * X / 9) - 1)
    for i in range(n_long):
        x = -X + 2 * X * (i + 1) / (n_long + 1)
        for y in (-Y - offset, Y + offset):
            if entrance and entrance_face in ("S", "N"):
                if (entrance_face == "S" and y < 0) or (entrance_face == "N" and y > 0):
                    if abs(x - entrance.get("along", 0.0)) < entrance["width"] / 2 + 0.75:
                        continue
            B.box(wall, x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)
    n_short = max(0, round(2 * Y / 9) - 1)
    for i in range(n_short):
        y = -Y + 2 * Y * (i + 1) / (n_short + 1)
        for x in (-X - offset, X + offset):
            if entrance and entrance_face in ("E", "W"):
                if (entrance_face == "E" and x > 0) or (entrance_face == "W" and x < 0):
                    if abs(y - entrance.get("along", 0.0)) < entrance["width"] / 2 + 0.75:
                        continue
            B.box(wall, x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)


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

    ox, oy = cfg["origin_px"]
    H = cfg["height"]
    floors = cfg["floors"]
    floor_h = H / floors
    window_h = min(1.45, floor_h * 0.56)
    stair_w, stair_h = 0.8, min(2.35, floor_h * 0.62)
    wall = cfg["wall"]
    rail = cfg["rail"]

    for vol in cfg["volumes"]:
        px, py, pw, ph = vol["rect"]
        x0, x1 = (px - ox) * 0.34, (px + pw - ox) * 0.34
        y0, y1 = -(py + ph - oy) * 0.34, -(py - oy) * 0.34
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        X, Y = (x1 - x0) / 2, (y1 - y0) / 2
        B.offset = (cx, cy, 0.0)
        B.box(wall, -X, X, -Y, Y, 0.0, H)
        for x in (-X, X):
            for y in (-Y, Y):
                B.box(wall, x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, H)
        for y in (-Y - 0.15, Y + 0.15):
            B.box("stone", -X - 0.15, X + 0.15, y - 0.15, y + 0.15, 0.0, 0.7)
        for x in (-X - 0.15, X + 0.15):
            B.box("stone", x - 0.15, x + 0.15, -Y - 0.15, Y + 0.15, 0.0, 0.7)

        entrance = vol["entrance"]
        add_corridor(B, X, Y, floors, floor_h, H, entrance, wall, rail)

        entrance_face = entrance["facing"][0].upper() if entrance else None
        entrance_clear = entrance["width"] / 2 + 0.45 if entrance else 0.0
        faces = (
            ("S", -Y, 2 * X),
            ("N", Y, 2 * X),
            ("E", X, 2 * Y),
            ("W", -X, 2 * Y),
        )
        for face, surface, length in faces:
            slots = layout_dorm(length, window_h, stair_w, stair_h)
            for floor in range(floors):
                zc = (floor + 0.5) * floor_h
                for slot in slots:
                    if face == entrance_face and floor == 0 and abs(slot["along"]) < entrance_clear:
                        continue
                    is_curtain = (not slot["stair"]) and rng.random() < 0.32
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
                        if ac_z > 1.25 and rng.random() < 0.14:
                            ta.add_ac(B, face, surface, slot["along"], ac_z)
        if entrance:
            ta.add_entrance(B, {"entrance": entrance}, X, Y, floor_h, floors)

        B.box("roof", -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, H, H + 0.24)
        add_parapet(B, wall, -X, X, -Y, Y, H + 0.24, 0.78, 0.28)
        B.offset = (0.0, 0.0, 0.0)

    # dorm4 roof machine room + antenna
    if cfg.get("tower"):
        Xd, Yd = 260 * 0.34 / 2, 67 * 0.34 / 2
        B.box("tile", Xd * 0.12 - 4.5, Xd * 0.12 + 4.5, 2.278 - 3.0, 2.278 + 3.0, H + 0.24, H + 2.94)
        B.cylinder("steelDark", -Xd * 0.24, -Yd * 0.12, H + 0.24, H + 4.44, 0.065, 0.045, 8)

    # sign
    sign = cfg["sign"]
    add_text_curve(
        collection,
        materials,
        font,
        sign["text"],
        "brass",
        sign["width"],
        sign["x"],
        sign["y"],
        sign["z"],
        facing="south",
    )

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
