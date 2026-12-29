"""
Build three single-volume teaching buildings as Blender hero assets:
  teach2  (高二教学楼, rect x108..180 y900..1070, 6 floors)
  science (科学楼,     rect x286..350 y730..930, 6 floors)
  bigsteps(大阶梯课室, rect x350..405 y790..850, 2 floors)

Run:
  .tools/blender/blender-5.3.1-windows-x64/blender.exe --background --factory-startup \
      --python blender/scripts/build_teaching_assets.py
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


PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"

ASSETS = [
    {
        "id": "teach2",
        "rect_px": (108, 900, 72, 170),
        "height": 22.0,
        "floors": 6,
        "seed": 62002,
        "sign": {"text": "高二教学楼", "facing": "north", "width": 5.2, "z": 20.2, "along": 0.0},
        "entrance": {"facing": "north", "width": 4.2, "height": 3.4, "along": 0.0},
        "camera_loc": (54.0, 100.0, 33.0),
        "camera_target": (0.0, 0.0, 11.0),
        "lens": 42.0,
    },
    {
        "id": "science",
        "rect_px": (286, 730, 64, 200),
        "height": 18.6,
        "floors": 5,
        "seed": 62003,
        "sign": None,
        "entrance": None,
        "camera_loc": (95.0, -62.0, 34.0),
        "camera_target": (0.0, 0.0, 12.0),
        "lens": 42.0,
    },
    {
        "id": "bigsteps",
        "rect_px": (350, 790, 55, 60),
        "height": 11.0,
        "floors": 2,
        "seed": 62004,
        "sign": {"text": "大阶梯课室", "facing": "south", "width": 4.7, "z": 9.2, "along": 0.0},
        "entrance": {"facing": "south", "width": 4.0, "height": 3.0, "along": 0.0},
        "camera_loc": (31.0, -56.0, 18.0),
        "camera_target": (0.0, 0.0, 5.6),
        "lens": 42.0,
    },
    {
        "id": "teacherOffice",
        "rect_px": (180, 730, 34, 200),
        "height": 21.0,
        "floors": 6,
        "seed": 62005,
        "sign": {"text": "教师办公楼", "facing": "west", "width": 4.5, "z": 19.2, "along": -0.68},
        "entrance": None,
        "camera_loc": (-80.0, -86.0, 32.0),
        "camera_target": (0.0, 0.0, 10.0),
        "lens": 42.0,
    },
    {
        "id": "tansuo",
        "rect_px": (350, 950, 30, 50),
        "height": 18.0,
        "floors": 5,
        "seed": 62006,
        "sign": {"text": "探究楼", "facing": "south", "width": 3.2, "z": 16.2, "along": 0.0},
        "entrance": None,
        "camera_loc": (34.0, -54.0, 24.0),
        "camera_target": (0.0, 0.0, 9.0),
        "lens": 42.0,
    },
]

PANE_W = 1.0
PANE_GAP = 0.16
MARGIN = 1.15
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


def layout_classroom(length, window_h, stair_w, stair_h):
    margin = min(MARGIN, length * 0.16)
    usable = length - 2 * margin
    slots = []
    cursor = 0.0
    item_i = 0
    while cursor < usable - 0.5 and item_i < 64:
        kind, count, gap = CLASSROOM_PATTERN[item_i % len(CLASSROOM_PATTERN)]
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
            group_w = count * PANE_W + (count - 1) * PANE_GAP
            if cursor + group_w > usable + 0.01:
                break
            for p in range(count):
                slots.append(
                    {
                        "along": -length / 2 + margin + cursor + p * (PANE_W + PANE_GAP) + PANE_W / 2,
                        "width": PANE_W,
                        "height": window_h,
                        "stair": False,
                    }
                )
            cursor += group_w + gap
        item_i += 1
    return slots


def add_face_box(B, material, face, surface, along, half_along, d0, d1, z0, z1):
    if face in ("S", "N"):
        sgn = -1.0 if face == "S" else 1.0
        y0, y1 = surface + sgn * d0, surface + sgn * d1
        B.box(material, along - half_along, along + half_along, min(y0, y1), max(y0, y1), z0, z1)
    else:
        sgn = 1.0 if face == "E" else -1.0
        x0, x1 = surface + sgn * d0, surface + sgn * d1
        B.box(material, min(x0, x1), max(x0, x1), along - half_along, along + half_along, z0, z1)


def add_corridor(B, X, Y, floors, floor_h, height, entrance=None):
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
            B.box("steelDark", -X - 0.3, X + 0.3, yrail - 0.03, yrail + 0.03, top_z - 0.032, top_z + 0.032)
            B.box("steelDark", -X - 0.3, X + 0.3, yrail - 0.022, yrail + 0.022, bottom_z - 0.022, bottom_z + 0.022)
        for xrail in (X + 1.1, -X - 1.1):
            B.box("steelDark", xrail - 0.03, xrail + 0.03, -Y - 0.3, Y + 0.3, top_z - 0.032, top_z + 0.032)
            B.box("steelDark", xrail - 0.022, xrail + 0.022, -Y - 0.3, Y + 0.3, bottom_z - 0.022, bottom_z + 0.022)
        long_len = 2 * X + 0.6
        n_long = max(2, round(long_len / 1.25))
        for i in range(n_long):
            px = -long_len / 2 + long_len * i / (n_long - 1)
            for yrail in (-Y - 1.1, Y + 1.1):
                B.box("steelDark", px - 0.025, px + 0.025, yrail - 0.025, yrail + 0.025, slab_top + 0.08, top_z)
        short_len = 2 * Y + 0.6
        n_short = max(2, round(short_len / 1.25))
        for i in range(n_short):
            py = -short_len / 2 + short_len * i / (n_short - 1)
            for xrail in (X + 1.1, -X - 1.1):
                B.box("steelDark", xrail - 0.025, xrail + 0.025, py - 0.025, py + 0.025, slab_top + 0.08, top_z)

    col_size, offset = 0.44, 0.92
    for x in (-X - offset, X + offset):
        for y in (-Y - offset, Y + offset):
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)
    n_long = max(0, round(2 * X / 9) - 1)
    for i in range(n_long):
        x = -X + 2 * X * (i + 1) / (n_long + 1)
        for y in (-Y - offset, Y + offset):
            if entrance and entrance_face in ("S", "N"):
                if (entrance_face == "S" and y < 0) or (entrance_face == "N" and y > 0):
                    if abs(x - entrance.get("along", 0.0)) < entrance["width"] / 2 + 0.75:
                        continue
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)
    n_short = max(0, round(2 * Y / 9) - 1)
    for i in range(n_short):
        y = -Y + 2 * Y * (i + 1) / (n_short + 1)
        for x in (-X - offset, X + offset):
            if entrance and entrance_face in ("E", "W"):
                if (entrance_face == "E" and x > 0) or (entrance_face == "W" and x < 0):
                    if abs(y - entrance.get("along", 0.0)) < entrance["width"] / 2 + 0.75:
                        continue
            B.box("tile", x - col_size / 2, x + col_size / 2, y - col_size / 2, y + col_size / 2, 0.0, height)


def add_ac(B, face, surface, along, zc):
    w, h, d = 0.92, 0.55, 0.38
    add_face_box(B, "acUnit", face, surface, along, w / 2, 0.0, d, zc - h / 2, zc + h / 2)


def add_entrance(B, cfg, X, Y, floor_h, floors):
    entrance = cfg.get("entrance")
    if not entrance:
        return
    face = entrance["facing"][0].upper()
    width = entrance["width"]
    height = entrance["height"]
    along = entrance.get("along", 0.0)
    if face == "S":
        surface = -Y
    elif face == "N":
        surface = Y
    elif face == "E":
        surface = X
    else:
        surface = -X
    # glass door + frame
    add_face_box(B, "windowGlass", face, surface, along, width / 2, 0.02, 0.075, 0.14, height)
    add_face_box(B, "windowFrameLight", face, surface, along - width / 2 - 0.07, 0.07, 0.0, 0.16, 0.06, height + 0.12)
    add_face_box(B, "windowFrameLight", face, surface, along + width / 2 + 0.07, 0.07, 0.0, 0.16, 0.06, height + 0.12)
    add_face_box(B, "windowFrameLight", face, surface, along, width / 2 + 0.14, 0.0, 0.16, height, height + 0.12)
    add_face_box(B, "windowFrameLight", face, surface, along, 0.045, 0.0, 0.14, 0.14, height)
    canopy_h = min(floor_h - 0.25, height + 0.5)
    add_face_box(B, "slabConcrete", face, surface, along, width / 2 + 1.15, 0.0, 2.25, canopy_h, canopy_h + 0.2)
    add_face_box(B, "steelDark", face, surface, along, width / 2 + 1.2, 2.25, 2.31, canopy_h, canopy_h + 0.2)
    if entrance.get("steps", True):
        add_face_box(B, "stone", face, surface, along, width / 2 + 0.7, 0.0, 1.8, 0.0, 0.15)
        add_face_box(B, "stone", face, surface, along, width / 2 + 1.2, 1.8, 2.5, 0.0, 0.08)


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


def add_landmark_signage(B, materials, collection, font, cfg, X, Y):
    """Photo-specific facade details for the central teaching landmark (IMG_20260201_172915)."""
    if cfg["id"] == "science":
        # 红色方块金字的“教学实验楼”；它在照片里位于东立面高处
        chars = "教学实验楼"
        centers = [-5.0, -2.5, 0.0, 2.5, 5.0]
        for ch, cy in zip(chars, centers):
            B.box("plaqueRed", X + 0.05, X + 0.11, cy - 0.675, cy + 0.675, 21.425, 22.775)
            add_text_curve(
                collection,
                materials,
                font,
                ch,
                "brass",
                1.05,
                X + 0.16,
                cy,
                22.1,
                extrude=0.04,
                bevel=0.008,
                facing="east",
            )
    elif cfg["id"] == "bigsteps":
        # 大阶梯课室东墙：蓝色 LED“社会主义核心价值观”和两侧金色“尚学”“创新”
        B.box("steelDark", X + 0.05, X + 0.11, -3.98, 3.98, 6.0, 10.05)
        B.box("ledBlue", X + 0.11, X + 0.16, -3.8, 3.8, 6.12, 9.93)
        add_text_curve(
            collection,
            materials,
            font,
            "社会主义核心价值观",
            "ledWhite",
            6.2,
            X + 0.2,
            0.0,
            8.02,
            extrude=0.03,
            bevel=0.006,
            facing="east",
        )
        for ch, z in (("尚", 8.92), ("学", 7.12)):
            add_text_curve(
                collection,
                materials,
                font,
                ch,
                "brass",
                1.42,
                X + 0.2,
                -4.9,
                z,
                extrude=0.05,
                bevel=0.01,
                facing="east",
            )
        for ch, z in (("创", 8.92), ("新", 7.12)):
            add_text_curve(
                collection,
                materials,
                font,
                ch,
                "brass",
                1.42,
                X + 0.2,
                4.9,
                z,
                extrude=0.05,
                bevel=0.01,
                facing="east",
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
    window_h = min(1.65, floor_h * 0.56)
    stair_w = 0.8
    stair_h = min(2.35, floor_h * 0.62)

    # body + corner pilasters + plinth
    B.box("tile", -X, X, -Y, Y, 0.0, H)
    for x in (-X, X):
        for y in (-Y, Y):
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, H)
    for y in (-Y - 0.15, Y + 0.15):
        B.box("stone", -X - 0.15, X + 0.15, y - 0.15, y + 0.15, 0.0, 0.7)
    for x in (-X - 0.15, X + 0.15):
        B.box("stone", x - 0.15, x + 0.15, -Y - 0.15, Y + 0.15, 0.0, 0.7)

    add_corridor(B, X, Y, floors, floor_h, H, cfg.get("entrance"))

    entrance = cfg.get("entrance")
    entrance_face = entrance["facing"][0].upper() if entrance else None
    entrance_clear = (entrance["width"] / 2 + 0.45) if entrance else 0.0
    faces = (
        ("S", -Y, 2 * X),
        ("N", Y, 2 * X),
        ("E", X, 2 * Y),
        ("W", -X, 2 * Y),
    )
    for face, surface, length in faces:
        slots = layout_classroom(length, window_h, stair_w, stair_h)
        for floor in range(floors):
            zc = (floor + 0.5) * floor_h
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
                        add_ac(B, face, surface, slot["along"], ac_z)

    add_entrance(B, cfg, X, Y, floor_h, floors)
    add_sign(B, materials, collection, font, cfg, X, Y)
    add_landmark_signage(B, materials, collection, font, cfg, X, Y)

    # roof
    B.box("roof", -X - 0.15, X + 0.15, -Y - 0.15, Y + 0.15, H, H + 0.24)
    add_parapet(B, "tile", -X, X, -Y, Y, H + 0.24, 0.78, 0.28)
    # one or two roof units
    B.box("slabConcrete", -X * 0.45, -X * 0.45 + min(6.0, X), -1.5, 2.0, H + 0.24, H + 1.4)
    B.box("steelDark", -X * 0.45 + 0.25, -X * 0.45 + min(6.0, X) - 0.25, -1.25, 1.75, H + 1.4, H + 1.52)
    if floors >= 5:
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

    # preview scene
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
