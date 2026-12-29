"""Shared helpers for the Blender hero-asset builders."""

import bpy
import bmesh
import math
from mathutils import Matrix


UV_SCALE = {
    "tile": 1.0,
    "stonePaint": 2.0,
    "glassCurtain": 4.0,
}

BEVEL_WIDTHS = {
    "tile": 0.018,
    "stonePaint": 0.018,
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


def create_material(name, hex_color, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    c = hex_color.lstrip("#")
    r, g, b = (int(c[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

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
        "hedge": create_material("hedge", "#4c7a3d", 0.95),
        "gateCream": create_material("gateCream", "#dedbd2", 0.72),
        "gateRed": create_material("gateRed", "#743c33", 0.86, 0.02),
        "yellowPaint": create_material("yellowPaint", "#d9ae35", 0.86, 0.02),
        "plaqueRed": create_material("plaqueRed", "#ad211b", 0.55, 0.02),
        "ledBlue": create_material("ledBlue", "#1d5fa9", 0.34, 0.05),
        "ledWhite": create_material("ledWhite", "#f1f4f0", 0.42, 0.0),
        "gateYellow": create_material("gateYellow", "#b89a46", 0.9, 0.02),
        "woodBrown": create_material("woodBrown", "#7a5536", 0.85, 0.0),
    }


class Builder:
    def __init__(self, materials, collection):
        self.materials = materials
        self.collection = collection
        self.bms = {}
        # 多体量资产用偏移量把“以原点为中心”的单体构造平移到各自位置
        self.offset = (0.0, 0.0, 0.0)

    def bm(self, material):
        if material not in self.bms:
            self.bms[material] = bmesh.new()
        return self.bms[material]

    def box(self, material, x0, x1, y0, y1, z0, z1):
        if abs(x1 - x0) < 1e-5 or abs(y1 - y0) < 1e-5 or abs(z1 - z0) < 1e-5:
            return
        bm = self.bm(material)
        ret = bmesh.ops.create_cube(bm, size=1.0)
        cx, cy, cz = (x0 + x1) / 2 + self.offset[0], (y0 + y1) / 2 + self.offset[1], (z0 + z1) / 2 + self.offset[2]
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
            v.co.x += cx + self.offset[0]
            v.co.y += cy + self.offset[1]
            v.co.z += (z0 + z1) / 2 + self.offset[2]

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
                    axes = (
                        (0, 2)
                        if abs(n.y) >= max(abs(n.x), abs(n.z))
                        else ((1, 2) if abs(n.x) >= abs(n.z) else (0, 1))
                    )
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
    frame_depth=0.16,
    frame_t=0.075,
    mullions=True,
    sill=True,
    sill_mat="tile",
):
    """Window with protruding frame; face S/N uses x=along, E/W uses y=along."""

    def fx(material, lo, hi, d_lo, d_hi, z0, z1):
        sgn = -1.0 if face == "S" else 1.0
        y0 = surface + sgn * d_lo
        y1 = surface + sgn * d_hi
        B.box(material, lo, hi, min(y0, y1), max(y0, y1), z0, z1)

    def fy(material, y0, y1, d_lo, d_hi, z0, z1):
        sgn = 1.0 if face == "E" else -1.0
        x0 = surface + sgn * d_lo
        x1 = surface + sgn * d_hi
        B.box(material, min(x0, x1), max(x0, x1), y0, y1, z0, z1)

    def wb(material, span0, span1, d_lo, d_hi, z0, z1):
        if face in ("S", "N"):
            fx(material, span0, span1, d_lo, d_hi, z0, z1)
        else:
            fy(material, span0, span1, d_lo, d_hi, z0, z1)

    wb(glass_mat, along - w / 2, along + w / 2, 0.015, 0.04, zc - h / 2, zc + h / 2)
    wb(frame_mat, along - w / 2 - frame_t, along - w / 2, 0.0, frame_depth, zc - h / 2 - frame_t, zc + h / 2 + frame_t)
    wb(frame_mat, along + w / 2, along + w / 2 + frame_t, 0.0, frame_depth, zc - h / 2 - frame_t, zc + h / 2 + frame_t)
    wb(frame_mat, along - w / 2, along + w / 2, 0.0, frame_depth, zc + h / 2, zc + h / 2 + frame_t)
    wb(frame_mat, along - w / 2, along + w / 2, 0.0, frame_depth, zc - h / 2 - frame_t, zc - h / 2)
    if mullions and w >= 0.9:
        wb(frame_mat, along - 0.03, along + 0.03, 0.04, frame_depth * 0.65, zc - h / 2, zc + h / 2)
        wb(
            frame_mat,
            along - w / 2,
            along + w / 2,
            0.04,
            frame_depth * 0.65,
            zc + h * 0.08,
            zc + h * 0.08 + 0.045,
        )
    if sill:
        wb(sill_mat, along - w / 2 - 0.16, along + w / 2 + 0.16, 0.0, 0.22, zc - h / 2 - frame_t - 0.09, zc - h / 2 - frame_t)


def add_parapet(B, material, x0, x1, y0, y1, z0, height, thickness=0.28):
    B.box(material, x0, x1, y0 - thickness, y0, z0, z0 + height)
    B.box(material, x0, x1, y1, y1 + thickness, z0, z0 + height)
    B.box(material, x0 - thickness, x0, y0, y1, z0, z0 + height)
    B.box(material, x1, x1 + thickness, y0, y1, z0, z0 + height)


def add_text_curve(
    collection,
    materials,
    font,
    body,
    material,
    target_width,
    cx,
    y,
    cz,
    extrude=0.05,
    bevel=0.012,
    facing="south",
):
    """Extruded 3D Chinese text on a facade. `cx, y, cz` is the text centre in Blender coords."""
    curve = bpy.data.curves.new("hero_text_curve", type="FONT")
    curve.body = body
    curve.font = font
    curve.size = 1.0
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.extrude = extrude
    curve.bevel_depth = bevel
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
    basis = {
        "south": ((1, 0, 0), (0, 0, 1), (0, -1, 0)),
        "north": ((-1, 0, 0), (0, 0, 1), (0, 1, 0)),
        "east": ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
        "west": ((0, -1, 0), (0, 0, 1), (-1, 0, 0)),
    }[facing]
    right, up, normal = basis
    rotation = Matrix(
        (
            (right[0], up[0], normal[0], 0.0),
            (right[1], up[1], normal[1], 0.0),
            (right[2], up[2], normal[2], 0.0),
            (0.0, 0.0, 0.0, 1.0),
        )
    )
    transform = Matrix.Translation((cx, y, cz)) @ rotation @ Matrix.Scale(factor, 4)
    mesh.transform(transform)
    mesh.update()
    obj = bpy.data.objects.new("hero_text", mesh)
    collection.objects.link(obj)
    mesh.materials.append(materials[material])
    return obj
