"""
Gate 10 — Optimize public/high/props/thermos.glb (7.22 MB) -> public/high/props/thermos_v2.glb (< 0.8 MB).
Never overwrites thermos.glb (Rule A3.3). Tested syntax for Blender 4.x & 5.x.
Run via: RUN_OPTIMIZE_THERMOS.bat
"""
import os
import sys
import bpy

print(f"[Gate 10] Blender version: {bpy.app.version_string}")

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
IN_GLB = os.path.join(ROOT, "public", "high", "props", "thermos.glb")
OUT_GLB = os.path.join(ROOT, "public", "high", "props", "thermos_v2.glb")

if not os.path.exists(IN_GLB):
    print(f"[Gate 10] ERROR: Input not found: {IN_GLB}")
    sys.exit(1)

# Clean empty scene
bpy.ops.wm.read_factory_settings(use_empty=True)

# Import original thermos.glb
bpy.ops.import_scene.gltf(filepath=IN_GLB)

total_before = 0
total_after = 0
for obj in list(bpy.data.objects):
    if obj.type != "MESH":
        continue
    poly_count = len(obj.data.polygons)
    total_before += poly_count
    if poly_count > 3000:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new(name="Gate10Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = 0.15
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    total_after += len(obj.data.polygons)

print(f"[Gate 10] Thermos polygons: {total_before:,} -> {total_after:,}")

# Export versioned Draco-compressed GLB (never touches thermos.glb)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_image_format="WEBP",
    export_image_quality=85,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

in_mb = os.path.getsize(IN_GLB) / (1024 * 1024)
out_mb = os.path.getsize(OUT_GLB) / (1024 * 1024)
print(f"[Gate 10] DONE: {in_mb:.2f} MB -> {out_mb:.2f} MB ({OUT_GLB})")
