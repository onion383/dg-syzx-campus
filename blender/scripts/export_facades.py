"""Extract local, metre-scale facade modules from the Blender sources without changing them.
Run blender -b --factory-startup --disable-autoexec --python blender/scripts/export_facades.py
"""
import json
import sys
from pathlib import Path
import bpy
import numpy as np

root = Path(__file__).resolve().parents[2]
out = root / 'public/models/facades.json'
only = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
result = json.loads(out.read_text(encoding='utf-8')) if only else {}
for source in sorted((root / 'blender').glob('*.blend')):
    if only and source.stem not in only:
        continue
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    asset = {}
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH' or not obj.name.startswith('hero_'):
            continue
        name = obj.data.materials[0].name
        if name not in ('windowGlass', 'windowGlassCurtain', 'acUnit', 'slabConcrete', 'tile', 'stonePaint'):
            continue
        # The hero builders append independent BMesh cubes before bevel modifiers.
        coords = np.empty(len(obj.data.vertices)*3, dtype=np.float32)
        obj.data.vertices.foreach_get('co', coords)
        for cube in coords[:len(coords)//24*24].reshape(-1,8,3):
            lo, hi = cube.min(axis=0), cube.max(axis=0)
            if not np.all((cube == lo) | (cube == hi)):
                continue
            w,d,h = hi-lo
            x,y,z = (lo+hi)/2
            if name in ('tile','stonePaint'):
                if min(w,d,h)<3:
                    continue
                key = 'blocks'
            elif name == 'slabConcrete':
                if max(w,d)<5 or abs(min(w,d)-1.1)>.015 or abs(h-.14)>.01:
                    continue
                key = 'decks'
            elif name == 'acUnit':
                key = 'ac'
            else:
                key = 'curtains' if name.endswith('Curtain') else 'windows'
            asset.setdefault(key, []).append([round(float(v),4) for v in (x,z,-y,w,h,d)])
    result[source.stem] = asset
    print(source.stem, {k:len(v) for k,v in asset.items()})
out.write_text(json.dumps(result,separators=(',',':')),encoding='utf-8')
print(out, out.stat().st_size)
