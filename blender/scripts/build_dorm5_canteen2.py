"""
Blender 5.3 headless builder: 5号学生宿舍塔楼 + 2号学生饭堂裙楼.

Run from the project root:
  .tools/blender/blender-5.3.1-windows-x64/blender.exe --background --factory-startup \
      --python blender/scripts/build_dorm5_canteen2.py

Outputs:
  public/models/dorm5-canteen2.glb
  blender/dorm5-canteen2.blend

Local coordinates match the Three.js world after glTF export:
  X east, Z south, Y up.  In Blender: X east, Y north, Z up.
  Origin = centre of the combined footprint at map pixel (538, 156).
"""

import bpy
import bmesh
import math
import os
import random


PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND_PATH = os.path.join(PROJECT_ROOT, "blender", "dorm5-canteen2.blend")
GLB_PATH = os.path.join(PROJECT_ROOT, "public", "models", "dorm5-canteen2.glb")
FONT_PATH = r"C:\Windows\Fonts\simhei.ttf"
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)

# ---------------------------------------------------------------- dimensions
# From src/data/zones/dorms.ts (map pixels * 0.34 m/px); local origin at (538,156)
CANTEEN_X = 29.24
CANTEEN_Y = 8.50
CANTEEN_H = 11.0
CANTEEN_FLOORS = 3
TOWER_X = 23.12
TOWER_Y = 7.14
TOWER_Z0 = 11.0
TOWER_H = 50.0
TOWER_Z1 = 61.0
TOWER_FLOORS = 16
TOWER_FLOOR_H = TOWER_H / TOWER_FLOORS
CENTER_W = max(3.6, 2 * TOWER_X * 0.105)  # central recess/shaft
CANTEEN_FLOOR_H = CANTEEN_H / CANTEEN_FLOORS


def create_material(name, hex_color, roughness, metallic=0.0):
    """Material name is the key used by the Three.js material mapper."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    c = hex_color.lstrip("#")
    r, g, b = (int(c[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    # Blender node colors are linear
    def lin(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (lin(r), lin(g), lin(b), 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    mat.diffuse_color = (lin(r), lin(g), lin(b), 1.0)
    return mat


def build_materials():
    return {
        "tile": create_material("tile", "#e6e3dc", 0.52),
        "stonePaint": create_material("stonePaint", "#d8c59c", 0.9),
        "windowFrame": create_material("windowFrame", "#2a3034", 0.45, 0.5),
        "windowFrameLight": create_material("windowFrameLight", "#d8d8d2", 0.46, 0.3),
        "windowGlass": create_material("windowGlass", "#16252f", 0.1, 0.55),
        "windowGlassCurtain": create_material("windowGlassCurtain", "#c9c1b0", 0.9),
        "steelDark": create_material("steelDark", "#2a3034", 0.5, 0.55),
        "steelLight": create_material("steelLight", "#b9bcc0", 0.45, 0.6),
        "slabConcrete": create_material("slabConcrete", "#d9d6ce", 0.85),
        "roof": create_material("roof", "#575b60", 0.9, 0.08),
        "blueRoof": create_material("blueRoof", "#3a7ea5", 0.74, 0.06),
        "glassCurtain": create_material("glassCurtain", "#2e6e63", 0.16, 0.35),
        "acUnit": create_material("acUnit", "#d6d3ca", 0.62, 0.12),
        "recess": create_material("recess", "#24282b", 0.92),
        "stone": create_material("stone", "#8f8c86", 0.94),
        "redFlag": create_material("redFlag", "#b02823", 0.7),
        "brass": create_material("brass", "#c5a05a", 0.36, 0.78),
    }


UV_SCALE = {
    "tile": 1.0,
    "stonePaint": 2.0,
    "glassCurtain": 4.0,
}

BEVEL_WIDTHS = {
    "tile": 0.018,
    "slabConcrete": 0.012,
    "blueRoof": 0.02,
    "roof": 0.02,
    "steelDark": 0.01,
    "steelLight": 0.01,
    "windowFrame": 0.006,
    "windowFrameLight": 0.006,
    "acUnit": 0.012,
    "stone": 0.015,
}


class Builder:
    def __init__(self, materials, collection):
        self.materials = materials
        self.collection = collection
        self.bms = {}

    def bm(self, material):
        if material not in self.bms:
            self.bms[material] = bmesh.new()
        return self.bms[material]

    def box(self, material, x0, x1, y0, y1, z0, z1):
        if abs(x1 - x0) < 1e-5 or abs(y1 - y0) < 1e-5 or abs(z1 - z0) < 1e-5:
            return
        bm = self.bm(material)
        ret = bmesh.ops.create_cube(bm, size=1.0)
        cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
        sx, sy, sz = abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)
        for v in ret["verts"]:
            v.co.x = v.co.x * sx + cx
            v.co.y = v.co.y * sy + cy
            v.co.z = v.co.z * sz + cz

    def cylinder(self, material, cx, cy, z0, z1, r0, r1, segments=10):
        bm = self.bm(material)
        ret = bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=r0,
            radius2=r1,
            depth=z1 - z0,
        )
        for v in ret["verts"]:
            v.co.x += cx
            v.co.y += cy
            v.co.z += (z0 + z1) / 2

    def finalize(self):
        objects = []
        for material, bm in self.bms.items():
            if len(bm.faces) == 0:
                continue
            bm.normal_update()
            uv_layer = bm.loops.layers.uv.new("UVMap")
            unit_uv = material == "windowGlassCurtain"
            scale = UV_SCALE.get(material, 1.0)
            for face in bm.faces:
                n = face.normal
                if unit_uv:
                    axes = (0, 2) if abs(n.y) >= max(abs(n.x), abs(n.z)) else ((1, 2) if abs(n.x) >= abs(n.z) else (0, 1))
                    ucoords = [loop.vert.co[axes[0]] for loop in face.loops]
                    vcoords = [loop.vert.co[axes[1]] for loop in face.loops]
                    umin, umax = min(ucoords), max(ucoords)
                    vmin, vmax = min(vcoords), max(vcoords)
                    du = max(umax - umin, 1e-4)
                    dv = max(vmax - vmin, 1e-4)
                    for loop in face.loops:
                        loop[uv_layer].uv = (
                            (loop.vert.co[axes[0]] - umin) / du,
                            (loop.vert.co[axes[1]] - vmin) / dv,
                        )
                else:
                    if abs(n.z) >= max(abs(n.x), abs(n.y)):
                        for loop in face.loops:
                            loop[uv_layer].uv = (loop.vert.co.x / scale, loop.vert.co.y / scale)
                    elif abs(n.x) >= abs(n.y):
                        for loop in face.loops:
                            loop[uv_layer].uv = (loop.vert.co.y / scale, loop.vert.co.z / scale)
                    else:
                        for loop in face.loops:
                            loop[uv_layer].uv = (loop.vert.co.x / scale, loop.vert.co.z / scale)
            mesh = bpy.data.meshes.new(f"hero_{material}")
            bm.to_mesh(mesh)
            bm.free()
            obj = bpy.data.objects.new(f"hero_{material}", mesh)
            self.collection.objects.link(obj)
            mesh.materials.append(self.materials[material])
            bevel = BEVEL_WIDTHS.get(material)
            if bevel:
                mod = obj.modifiers.new("Bevel", "BEVEL")
                mod.width = bevel
                mod.segments = 1
                mod.limit_method = "ANGLE"
                mod.angle_limit = math.radians(35)
            objects.append(obj)
        self.bms.clear()
        return objects


def add_text_curve(collection, materials, font, body, material, target_width, cx, y, cz):
    """Create extruded 3D text on a south-facing facade. Default text faces +Z; rotate +X 90° -> faces -Y."""
    curve = bpy.data.curves.new("hero_text_curve", type="FONT")
    curve.body = body
    curve.font = font
    curve.size = 1.0
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.extrude = 0.05
    curve.bevel_depth = 0.012
    curve.bevel_resolution = 1
    temp = bpy.data.objects.new("hero_text_tmp", curve)
    collection.objects.link(temp)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    depsgraph.update()
    mesh = bpy.data.meshes.new_from_object(temp.evaluated_get(depsgraph))
    bpy.data.objects.remove(temp, do_unlink=True)
    bpy.data.curves.remove(curve)
    xs = [v.co.x for v in mesh.vertices]
    width = max(xs) - min(xs)
    factor = target_width / max(width, 1e-4)
    from mathutils import Matrix

    transform = (
        Matrix.Translation((cx, y, cz))
        @ Matrix.Rotation(math.radians(90), 4, "X")
        @ Matrix.Scale(factor, 4)
    )
    mesh.transform(transform)
    mesh.update()
    obj = bpy.data.objects.new("hero_text_slogan", mesh)
    collection.objects.link(obj)
    mesh.materials.append(materials[material])
    return obj


def add_window(
    B,
    face,
    surface,
    along,
    zc,
    w,
    h,
    glass_mat,
    frame_mat,
    frame_depth=0.18,
    frame_t=0.085,
    mullions=True,
    sill=True,
    sill_mat="tile",
):
    """Window with protruding 3D frame, mullions and sill. Face S/N uses x=along; E/W uses y=along."""

    def fx(material, lo, hi, d_lo, d_hi, z0, z1):
        # facade in x direction at y=surface, outward = +/-y
        sgn = -1.0 if face == "S" else 1.0
        y0 = surface + sgn * d_lo
        y1 = surface + sgn * d_hi
        B.box(material, lo, hi, min(y0, y1), max(y0, y1), z0, z1)

    def fy(material, y0, y1, d_lo, d_hi, z0, z1):
        # facade at x=surface, outward = +/-x
        sgn = 1.0 if face == "E" else -1.0
        x0 = surface + sgn * d_lo
        x1 = surface + sgn * d_hi
        B.box(material, min(x0, x1), max(x0, x1), y0, y1, z0, z1)

    def wb(material, span0, span1, d_lo, d_hi, z0, z1):
        if face in ("S", "N"):
            fx(material, span0, span1, d_lo, d_hi, z0, z1)
        else:
            fy(material, span0, span1, d_lo, d_hi, z0, z1)

    # glass just in front of wall plane
    wb(glass_mat, along - w / 2, along + w / 2, 0.015, 0.04, zc - h / 2, zc + h / 2)
    # outer frame
    wb(frame_mat, along - w / 2 - frame_t, along - w / 2, 0.0, frame_depth, zc - h / 2 - frame_t, zc + h / 2 + frame_t)
    wb(frame_mat, along + w / 2, along + w / 2 + frame_t, 0.0, frame_depth, zc - h / 2 - frame_t, zc + h / 2 + frame_t)
    wb(frame_mat, along - w / 2, along + w / 2, 0.0, frame_depth, zc + h / 2, zc + h / 2 + frame_t)
    wb(frame_mat, along - w / 2, along + w / 2, 0.0, frame_depth, zc - h / 2 - frame_t, zc - h / 2)
    if mullions:
        # vertical centre mullion
        wb(frame_mat, along - 0.03, along + 0.03, 0.04, frame_depth * 0.65, zc - h / 2, zc + h / 2)
        # horizontal transom at 60% height
        wb(
            frame_mat,
            along - w / 2,
            along + w / 2,
            0.04,
            frame_depth * 0.65,
            zc + h * 0.08,
            zc + h * 0.08 + 0.05,
        )
    if sill:
        wb(sill_mat, along - w / 2 - 0.16, along + w / 2 + 0.16, 0.0, 0.24, zc - h / 2 - frame_t - 0.09, zc - h / 2 - frame_t)


PUBLIC_PATTERN = [
    (2, 1.7),
    (3, 2.2),
    (2, 1.2),
    (4, 2.4),
    (2, 1.6),
    (3, 1.9),
]


def layout_windows(length, margin, pane_w, pane_gap):
    """Return window-centre offsets along a facade, grouped like the Three.js PUBLIC pattern."""
    usable = length - margin * 2
    offsets = []
    cursor = 0.0
    item_i = 0
    while cursor < usable - 0.5 and item_i < 64:
        panes, gap = PUBLIC_PATTERN[item_i % len(PUBLIC_PATTERN)]
        group_w = panes * pane_w + (panes - 1) * pane_gap
        if cursor + group_w > usable + 0.01:
            break
        for p in range(panes):
            offsets.append(-length / 2 + margin + cursor + p * (pane_w + pane_gap) + pane_w / 2)
        cursor += group_w + gap
        item_i += 1
    return offsets


def even_positions(start, end, count):
    if count <= 1:
        return [(start + end) / 2]
    return [start + (end - start) * i / (count - 1) for i in range(count)]


def tower_side_positions(length):
    margin = 1.2
    center_gap = 4.6 if length > 30 else 2.3
    half = (length - margin * 2 - center_gap) / 2
    per_group = 3 if half > 14 else 2 if half > 8 else 1
    positions = []
    for gc in (-length / 2 + margin + half / 2, length / 2 - margin - half / 2):
        half_span = max(1.24, half - 1.24 * 0.5 - 0.6) / 2
        if per_group == 1:
            positions.append(gc)
        else:
            positions.extend(gc - half_span + 2 * half_span * i / (per_group - 1) for i in range(per_group))
    return positions


def add_parapet(B, material, x0, x1, y0, y1, z0, height, thickness=0.28):
    B.box(material, x0, x1, y0 - thickness, y0, z0, z0 + height)
    B.box(material, x0, x1, y1, y1 + thickness, z0, z0 + height)
    B.box(material, x0 - thickness, x0, y0, y1, z0, z0 + height)
    B.box(material, x1, x1 + thickness, y0, y1, z0, z0 + height)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    collection = bpy.data.collections.new("Dorm5_Canteen2")
    scene.collection.children.link(collection)
    materials = build_materials()
    B = Builder(materials, collection)
    rng = random.Random(20261226)

    # ------------------------------------------------------------------ podium
    # Main white tile volume
    B.box("tile", -CANTEEN_X, CANTEEN_X, -CANTEEN_Y, CANTEEN_Y, 0.0, CANTEEN_H)

    # Corner pilasters
    for x in (-CANTEEN_X, CANTEEN_X):
        for y in (-CANTEEN_Y, CANTEEN_Y):
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, 0.0, CANTEEN_H)

    # South green glass curtain wall (z 0.65..8.05, x +-25.15)
    B.box("glassCurtain", -25.15, 25.15, -8.56, -8.50, 0.65, 8.05)
    # mullions
    for i in range(29):
        x = -25.15 + i * (50.3 / 28)
        B.box("steelDark", x - 0.035, x + 0.035, -8.66, -8.54, 0.65, 8.05)
    for z in (0.65, 4.35, 8.05):
        B.box("steelDark", -25.15, 25.15, -8.66, -8.54, z - 0.04, z + 0.04)
    # white tile band framing the glass
    B.box("tile", -25.55, 25.55, -8.64, -8.50, 0.30, 0.65)
    B.box("tile", -25.55, 25.55, -8.64, -8.50, 8.05, 8.30)
    B.box("tile", -25.55, -25.15, -8.64, -8.50, 0.65, 8.05)
    B.box("tile", 25.15, 25.55, -8.64, -8.50, 0.65, 8.05)

    # Entrance: glass doors + canopy + steps
    B.box("windowGlass", -2.9, 2.9, -8.585, -8.53, 0.16, 3.55)
    B.box("windowFrameLight", -3.0, -2.9, -8.66, -8.53, 0.1, 3.66)
    B.box("windowFrameLight", 2.9, 3.0, -8.66, -8.53, 0.1, 3.66)
    B.box("windowFrameLight", -3.0, 3.0, -8.66, -8.53, 3.55, 3.66)
    B.box("windowFrameLight", -0.05, 0.05, -8.66, -8.53, 0.16, 3.55)
    B.box("slabConcrete", -4.9, 4.9, -10.3, -8.5, 4.15, 4.40)
    B.box("windowFrameLight", -4.95, 4.95, -10.35, -10.3, 4.15, 4.40)
    B.box("stone", -4.6, 4.6, -9.25, -8.5, 0.0, 0.16)
    B.box("stone", -5.1, 5.1, -9.85, -9.25, 0.0, 0.08)

    # Red slogan, 3D text on white wall above glass
    font = bpy.data.fonts.load(FONT_PATH)
    add_text_curve(collection, materials, font, "为学生的终身发展奠基", "redFlag", 26.0, 0.0, -8.515, 9.35)

    # Podium windows (north/east/west), 3 floors
    pane_w, pane_gap, win_h = 1.2, 0.18, 2.0
    for face, surface, length in (("N", CANTEEN_Y, 2 * CANTEEN_X), ("E", CANTEEN_X, 2 * CANTEEN_Y), ("W", -CANTEEN_X, 2 * CANTEEN_Y)):
        offsets = layout_windows(length, 1.4, pane_w, pane_gap)
        for floor in range(CANTEEN_FLOORS):
            zc = (floor + 0.5) * CANTEEN_FLOOR_H
            for along in offsets:
                glass = "windowGlassCurtain" if rng.random() < 0.12 else "windowGlass"
                add_window(B, face, surface, along, zc, pane_w, win_h, glass, "windowFrameLight")

    # Blue podium roof + low white parapet + roof equipment
    B.box("blueRoof", -CANTEEN_X - 0.3, CANTEEN_X + 0.3, -CANTEEN_Y - 0.3, CANTEEN_Y + 0.3, 11.0, 11.22)
    add_parapet(B, "tile", -CANTEEN_X, CANTEEN_X, -CANTEEN_Y, CANTEEN_Y, 11.22, 0.56, 0.26)
    # a couple of roof hatches / units on the blue roof away from the tower
    for x0, x1, y0, y1, h in (
        (-24.0, -19.0, 2.0, 5.0, 1.1),
        (-23.5, -19.5, -5.5, -2.5, 0.8),
        (19.5, 23.0, 3.0, 5.5, 0.9),
    ):
        B.box("slabConcrete", x0, x1, y0, y1, 11.22, 11.22 + h)
        B.box("steelDark", x0 + 0.25, x1 - 0.25, y0 + 0.25, y1 - 0.25, 11.22 + h, 11.22 + h + 0.12)

    # ---------------------------------------------------------------- tower core
    # Core is set back from the south bay fronts to create a real 0.99 m deep central recess.
    B.box("tile", -TOWER_X, TOWER_X, -6.15, TOWER_Y, TOWER_Z0, TOWER_Z1)
    # South bay fronts (left and right of the recess)
    B.box("tile", -TOWER_X, -CENTER_W / 2, -TOWER_Y, -6.15, TOWER_Z0, TOWER_Z1)
    B.box("tile", CENTER_W / 2, TOWER_X, -TOWER_Y, -6.15, TOWER_Z0, TOWER_Z1)

    # corner pilasters
    for x in (-TOWER_X, TOWER_X):
        for y in (-TOWER_Y, TOWER_Y):
            B.box("tile", x - 0.28, x + 0.28, y - 0.28, y + 0.28, TOWER_Z0, TOWER_Z1)

    # dark central recess panel
    B.box("recess", -CENTER_W / 2, CENTER_W / 2, -6.19, -6.14, TOWER_Z0 + 0.2, TOWER_Z1 - 0.4)

    # horizontal white spandrel bands on the south bay fronts (per floor boundary)
    for floor in range(1, TOWER_FLOORS):
        z = TOWER_Z0 + floor * TOWER_FLOOR_H
        B.box("tile", -TOWER_X, -CENTER_W / 2, -TOWER_Y - 0.18, -TOWER_Y, z - 0.08, z + 0.08)
        B.box("tile", CENTER_W / 2, TOWER_X, -TOWER_Y - 0.18, -TOWER_Y, z - 0.08, z + 0.08)

    # bands around north / east / west faces
    for floor in range(1, TOWER_FLOORS):
        z = TOWER_Z0 + floor * TOWER_FLOOR_H
        B.box("tile", -TOWER_X - 0.14, TOWER_X + 0.14, TOWER_Y, TOWER_Y + 0.22, z - 0.08, z + 0.08)
        B.box("tile", TOWER_X, TOWER_X + 0.22, -TOWER_Y, TOWER_Y, z - 0.08, z + 0.08)
        B.box("tile", -TOWER_X - 0.22, -TOWER_X, -TOWER_Y, TOWER_Y, z - 0.08, z + 0.08)

    # white vertical fins flanking the recess (on the south face)
    fin_w = 0.78
    for sign in (-1, 1):
        x = sign * (CENTER_W / 2 + fin_w / 2 + 0.15)
        B.box("tile", x - fin_w / 2, x + fin_w / 2, -TOWER_Y - 0.50, -TOWER_Y, TOWER_Z0, TOWER_Z1)

    # white balcony slabs in the central recess, one per floor boundary
    for floor in range(1, TOWER_FLOORS):
        z = TOWER_Z0 + floor * TOWER_FLOOR_H
        B.box("slabConcrete", -CENTER_W / 2 - 0.28, CENTER_W / 2 + 0.28, -TOWER_Y, -6.28, z - 0.07, z + 0.07)

    # Tower south windows: 5号 = left 3 + right 4 (counted from aerial crop)
    win_w, win_h = 1.24, 1.55
    left_start = -TOWER_X + 1.1 + win_w / 2
    left_end = -CENTER_W / 2 - 1.05 - win_w / 2
    right_start = CENTER_W / 2 + 1.05 + win_w / 2
    right_end = TOWER_X - 1.1 - win_w / 2
    south_positions = even_positions(left_start, left_end, 3) + even_positions(right_start, right_end, 4)
    side_n = tower_side_positions(2 * TOWER_X)
    side_e = tower_side_positions(2 * TOWER_Y)
    for floor in range(TOWER_FLOORS):
        zc = TOWER_Z0 + (floor + 0.5) * TOWER_FLOOR_H
        for i, along in enumerate(south_positions):
            glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
            add_window(B, "S", -TOWER_Y, along, zc, win_w, win_h, glass, "windowFrame")
        for i, along in enumerate(side_n):
            glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
            add_window(B, "N", TOWER_Y, along, zc, win_w, win_h, glass, "windowFrame")
        for face, surface, positions in (("E", TOWER_X, side_e), ("W", -TOWER_X, side_e)):
            for i, along in enumerate(positions):
                glass = "windowGlassCurtain" if rng.random() < 0.18 else "windowGlass"
                along_y = -along  # TS along = world z; Blender y = -z
                add_window(B, face, surface, along_y, zc, win_w, win_h, glass, "windowFrame")

    # Tower roof, parapet, penthouse, antenna
    B.box("roof", -TOWER_X - 0.12, TOWER_X + 0.12, -TOWER_Y - 0.12, TOWER_Y + 0.12, TOWER_Z1, TOWER_Z1 + 0.24)
    add_parapet(B, "tile", -TOWER_X, TOWER_X, -TOWER_Y, TOWER_Y, TOWER_Z1 + 0.24, 0.85, 0.28)
    B.box("tile", 5.55 - 4.5, 5.55 + 4.5, 1.43 - 3.0, 1.43 + 3.0, TOWER_Z1 + 0.24, TOWER_Z1 + 2.94)
    B.cylinder("steelDark", -5.55, -1.714, TOWER_Z1 + 0.24, TOWER_Z1 + 4.44, 0.065, 0.045, 8)

    B.finalize()

    # ------------------------------------------------------------------- export
    # Export every mesh (no cameras/lights exist yet)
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
        print("GLTF export with modifiers failed, retrying without export_apply:", exc)
        bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format="GLB")
    print("WROTE", GLB_PATH, os.path.getsize(GLB_PATH), "bytes")

    # ------------------------------------------------- preview camera / sun (not exported)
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
    target.empty_display_size = 2.0
    target.location = (0.0, 0.0, 31.0)
    scene.collection.objects.link(target)

    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (104.0, -172.0, 50.0)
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
