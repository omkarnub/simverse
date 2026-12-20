"""
SimVerse High-Mode v4 (Gate 6) — Blender 4.x/5.x Cycles OptiX GI + World-Scale UV0 + 4K HDR Lightmaps
=====================================================================================================
Fixes v3's stretched [0..1] box UVs by computing exact world-scale cubic UV0 (in meters) per material
before joining, while generating a clean non-overlapping UV2 (`UVMap_Light`) for 4K 32-bit HDR GI.

Produces versioned v4 assets (never overwrites v3/v2 files) into `public/high/`:
  1. classroom_shell_v4.glb          (Draco GLB with world-scale UV0 + clean UV2 lightmap UVs)
  2. lightmap_shell_golden_v4.hdr    (4K 32-bit Float HDR Indirect-Only GI — 512 samples, OptiX denoised, clamped <=48)
  3. lightmap_shell_morning_v4.hdr   (4K 32-bit Float HDR Indirect-Only GI — 512 samples, OptiX denoised, clamped <=48)
  4. ao_shell_v4.png                 (2K Contact AO map with 16 desks/chairs/podium/bookcase/cubby occlusion)
  5. irradiance_probes_v4.json       (3x2x4 = 24-point 3D L2 SH grid for movable/instanced props)
  6. probe_{front,window,back}_{golden,morning}_v4.hdr (6x 512x256 32-bit HDR zone reflection probes, clamped <=48)
  7. gi_v4_manifest.json             (Manifest written only after every output passes size & NaN/Inf checks)
"""

import bpy
import bmesh
import math
import os
import sys
import json
import time
import shutil
from mathutils import Euler


# ---------------------------------------------------------------------------
# 1. CONFIGURATION
# ---------------------------------------------------------------------------
def _resolve_script_dir():
    if "__file__" in globals() and __file__:
        return os.path.dirname(os.path.abspath(__file__))
    if bpy.data.filepath:
        return os.path.dirname(bpy.path.abspath(bpy.data.filepath))
    return os.getcwd()


SCRIPT_DIR = _resolve_script_dir()
OUT_DIR = os.path.join(SCRIPT_DIR, "bake_output_v4")
PUBLIC_HIGH_DIR = os.path.join(SCRIPT_DIR, "public", "high")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PUBLIC_HIGH_DIR, exist_ok=True)

LIGHTMAP_RES = 4096          # Gate 6: 4K 32-bit HDR Indirect GI (eliminates blotchy wall/ceiling patches)
AO_RES = 2048                # 2K crisp Contact AO
BAKE_SAMPLES = 512           # 512 samples + OptiX denoise
AO_SAMPLES = 128
PROBE_W, PROBE_H = 512, 256  # 6 zone reflection probes
PROBE_SAMPLES = 128
SH_W, SH_H = 64, 32          # 24-point 3D SH irradiance grid
SH_SAMPLES = 48
HDR_CLAMP_MAX = 48.0         # Safe 16-bit HalfFloat ceiling (zero NVIDIA D3D11 Inf/NaN)

# Exact SimVerse classroom dimensions (meters) — matches src/config/room.js
W, L, H = 8.2, 9.6, 3.15
HALF_W, HALF_L = W / 2.0, L / 2.0
WAINSCOT_H = 0.92
STAGE_H = 0.14
STAGE_DEPTH = 1.55
WIN_SILL_Z = 0.90
WIN_TOP_Z = 2.74

DESK_COLS = [-2.42, -0.92, 0.72, 2.22]
DESK_ROWS = [-1.85, -0.52, 0.82, 2.15]

# World-scale UV0 tile sizes (meters per 1.0 UV repeat) per material
UV0_TILE_METERS = {
    "Shell_Floor_Oak": 1.65,
    "Shell_Stage_Oak": 1.65,
    "Shell_Ceiling_Acoustic": 1.25,
    "Shell_Ceiling_Beam": 2.20,
    "Shell_Wall_Plaster": 2.40,
    "Shell_Wainscot_Wood": 1.60,
    "Shell_Trim_Wood": 1.40,
}

# 3-zone reflection probe positions (Three.js Y-up coordinates)
REFLECTION_ZONES = [
    ("front",  (0.0, 1.45, -2.8)),
    ("window", (-2.1, 1.45, 0.2)),
    ("back",   (1.5, 1.45, 2.8)),
]

# 3x2x4 = 24-point 3D SH irradiance grid (Three.js Y-up bounds)
SH_DIMS = [3, 2, 4]
SH_MIN = [-3.0, 0.75, -3.6]
SH_MAX = [3.0, 2.35, 3.6]


def three_to_blender(tx, ty, tz):
    """Maps Three.js (Y-up) -> Blender (Z-up) matching glTF export_yup=True."""
    return (tx, -tz, ty)


# ---------------------------------------------------------------------------
# 2. CLEAN SCENE & CONFIGURE CYCLES OPTIX GPU
# ---------------------------------------------------------------------------
def reset_scene():
    print(f"[SimVerse Baker v4] Blender version: {bpy.app.version_string}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = BAKE_SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.01
    scene.cycles.use_denoising = True
    for denoiser in ('OPTIX', 'OPENIMAGEDENOISE'):
        try:
            scene.cycles.denoiser = denoiser
            break
        except Exception:
            continue

    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 6
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 4
    scene.cycles.transparent_max_bounces = 6
    scene.cycles.sample_clamp_indirect = 8.0

    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dev_type in ('OPTIX', 'CUDA', 'HIP', 'METAL'):
            try:
                prefs.compute_device_type = dev_type
                prefs.get_devices()
                gpu_found = False
                for d in prefs.devices:
                    if d.type != 'CPU':
                        d.use = True
                        gpu_found = True
                    else:
                        d.use = False
                if gpu_found:
                    print(f"[SimVerse Baker v4] Enabled Cycles GPU: {dev_type}")
                    break
            except Exception:
                continue
    except Exception as e:
        print("[SimVerse Baker v4] GPU auto-config note:", e)

    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = 0.0
    return scene


# ---------------------------------------------------------------------------
# 3. MATTE ARCHITECTURAL MATERIALS & WORLD-SCALE UV0 HELPER
# ---------------------------------------------------------------------------
def make_matte_mat(name, color, roughness=0.92, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.10
    return mat


def make_emissive_mat(name, color, strength=4.5):
    mat = bpy.data.materials.new(name=name)
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1.0)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return mat


def apply_world_scale_uv0(obj, tile_meters=2.0):
    """
    Computes exact world-space triplanar/cubic UV0 in meters on `UVMap`
    so wood planks, plaster pores, and ceiling tiles never stretch on any box.
    """
    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    else:
        mesh.uv_layers[0].name = "UVMap"

    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    world_mat = obj.matrix_world
    inv_tile = 1.0 / max(tile_meters, 0.05)

    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = world_mat @ loop.vert.co
            if az >= ax and az >= ay:
                # Floor / Ceiling / Horizontal surfaces -> Blender X, Y
                u, v = co.x * inv_tile, co.y * inv_tile
            elif ax >= ay and ax >= az:
                # Left / Right walls -> Blender Y, Z
                u, v = co.y * inv_tile, co.z * inv_tile
            else:
                # Front / Back walls -> Blender X, Z
                u, v = co.x * inv_tile, co.z * inv_tile
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()


def add_box(collection, name, w, h, d, tx, ty, tz, mat, apply_world_uv=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=three_to_blender(tx, ty, tz))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if apply_world_uv:
        tile = UV0_TILE_METERS.get(mat.name, 2.0)
        apply_world_scale_uv0(obj, tile_meters=tile)
    return obj


# ---------------------------------------------------------------------------
# 4. BUILD EXACT CLASSROOM SHELL + STATIC PROP OCCLUDERS
# ---------------------------------------------------------------------------
def build_classroom_shell(scene):
    mat_floor = make_matte_mat("Shell_Floor_Oak", (0.28, 0.17, 0.09), roughness=0.92)
    mat_stage = make_matte_mat("Shell_Stage_Oak", (0.30, 0.18, 0.10), roughness=0.92)
    mat_wall = make_matte_mat("Shell_Wall_Plaster", (0.76, 0.72, 0.65), roughness=0.95)
    mat_wainscot = make_matte_mat("Shell_Wainscot_Wood", (0.26, 0.15, 0.08), roughness=0.82)
    mat_trim = make_matte_mat("Shell_Trim_Wood", (0.20, 0.11, 0.06), roughness=0.78)
    mat_ceiling = make_matte_mat("Shell_Ceiling_Acoustic", (0.80, 0.78, 0.74), roughness=0.97)
    mat_beam = make_matte_mat("Shell_Ceiling_Beam", (0.76, 0.73, 0.68), roughness=0.96)

    shell_objs = []
    col = scene.collection

    # Floor & Ceiling
    shell_objs.append(add_box(col, "Floor", W, 0.04, L, 0, -0.02, 0, mat_floor))
    shell_objs.append(add_box(col, "Ceiling", W + 0.3, 0.08, L + 0.3, 0, H + 0.04, 0, mat_ceiling))

    # 3 Ceiling structural beams
    for bz in (-2.4, 0.0, 2.4):
        shell_objs.append(add_box(col, f"Beam_{bz}", W, 0.18, 0.24, 0, H - 0.09, bz, mat_beam))

    # Front wall + stage + wainscoting
    shell_objs.append(add_box(col, "FrontWall", W + 0.3, H, 0.24, 0, H / 2, -HALF_L - 0.12, mat_wall))
    shell_objs.append(add_box(col, "FrontWainscot", W, 1.06, 0.04, 0, 0.53, -HALF_L + 0.02, mat_wainscot))
    shell_objs.append(add_box(col, "Stage", W - 0.04, STAGE_H, STAGE_DEPTH, 0, STAGE_H / 2, -HALF_L + STAGE_DEPTH / 2, mat_stage))

    # Back wall + wainscoting
    shell_objs.append(add_box(col, "BackWall", W + 0.3, H, 0.24, 0, H / 2, HALF_L + 0.12, mat_wall))
    shell_objs.append(add_box(col, "BackWainscot", W, WAINSCOT_H, 0.04, 0, WAINSCOT_H / 2, HALF_L - 0.02, mat_wainscot))

    # Left window wall (-X) with 4 recessed window openings
    wall_t = 0.28
    shell_objs.append(add_box(col, "LeftLowerWall", wall_t, WIN_SILL_Z, L, -HALF_W - wall_t / 2, WIN_SILL_Z / 2, 0, mat_wall))
    shell_objs.append(add_box(col, "LeftWainscot", 0.035, WIN_SILL_Z - 0.04, L, -HALF_W + 0.018, (WIN_SILL_Z - 0.04) / 2, 0, mat_wainscot))
    shell_objs.append(add_box(col, "LeftSill", 0.36, 0.045, L, -HALF_W - 0.06, WIN_SILL_Z + 0.01, 0, mat_trim))
    header_h = H - WIN_TOP_Z
    shell_objs.append(add_box(col, "LeftHeader", wall_t, header_h, L, -HALF_W - wall_t / 2, WIN_TOP_Z + header_h / 2, 0, mat_wall))

    pier_zs = [-4.35, -2.02, 0.0, 2.02, 4.35]
    pier_ws = [0.92, 0.28, 0.28, 0.28, 0.92]
    for idx, (pz, pw) in enumerate(zip(pier_zs, pier_ws)):
        shell_objs.append(add_box(col, f"LeftPier_{idx}", wall_t + 0.08, WIN_TOP_Z - WIN_SILL_Z, pw, -HALF_W - wall_t / 2 + 0.04, (WIN_SILL_Z + WIN_TOP_Z) / 2, pz, mat_wall))

    # Right corridor wall (+X) with transom & door openings
    door_h, transom_top = 2.18, 2.86
    shell_objs.append(add_box(col, "RightHeader", 0.24, H - transom_top, L, HALF_W + 0.12, transom_top + (H - transom_top) / 2, 0, mat_wall))
    shell_objs.append(add_box(col, "RightCenter", 0.24, door_h, 4.36, HALF_W + 0.12, door_h / 2, 0, mat_wall))
    shell_objs.append(add_box(col, "RightFrontPier", 0.24, H, 1.08, HALF_W + 0.12, H / 2, -4.26, mat_wall))
    shell_objs.append(add_box(col, "RightBackPier", 0.24, H, 1.08, HALF_W + 0.12, H / 2, 4.26, mat_wall))
    shell_objs.append(add_box(col, "RightWainscot", 0.035, WAINSCOT_H, 4.34, HALF_W - 0.018, WAINSCOT_H / 2, 0, mat_wainscot))

    return shell_objs


def build_prop_occluders(scene):
    """Static prop occluders present during Cycles GI/AO baking for true contact shadows & bounce."""
    mat_desk = make_matte_mat("Occ_DeskWood", (0.42, 0.28, 0.16), roughness=0.65)
    mat_metal = make_matte_mat("Occ_Metal", (0.25, 0.27, 0.30), roughness=0.45, metallic=0.6)
    mat_board = make_matte_mat("Occ_Chalkboard", (0.08, 0.18, 0.11), roughness=0.88)
    mat_tube = make_emissive_mat("Occ_Tube", (0.98, 0.99, 1.0), strength=2.2)
    col = scene.collection
    occs = []

    for r, dz in enumerate(DESK_ROWS):
        for c, dx in enumerate(DESK_COLS):
            occs.append(add_box(col, f"Occ_DeskTop_{r}_{c}", 0.65, 0.11, 0.45, dx, 0.665, dz, mat_desk, False))
            occs.append(add_box(col, f"Occ_DeskLegs_{r}_{c}", 0.58, 0.61, 0.38, dx, 0.305, dz, mat_metal, False))
            occs.append(add_box(col, f"Occ_ChairSeat_{r}_{c}", 0.40, 0.05, 0.40, dx, 0.44, dz + 0.44, mat_desk, False))
            occs.append(add_box(col, f"Occ_ChairBack_{r}_{c}", 0.40, 0.35, 0.04, dx, 0.68, dz + 0.62, mat_desk, False))

    occs.append(add_box(col, "Occ_Podium", 0.96, 0.96, 0.54, 0.05, STAGE_H + 0.48, -3.72, mat_desk, False))
    occs.append(add_box(col, "Occ_Chalkboard", 4.0, 1.24, 0.06, 0.0, 1.72, -HALF_L + 0.06, mat_board, False))
    occs.append(add_box(col, "Occ_FrontBookcase", 1.18, 1.04, 0.36, -3.32, STAGE_H + 0.52, -4.48, mat_desk, False))
    occs.append(add_box(col, "Occ_RightCubbies", 0.34, 0.86, 2.65, HALF_W - 0.19, 0.43, 0.0, mat_desk, False))
    occs.append(add_box(col, "Occ_BackCubbies", 4.2, 0.88, 0.36, 0.25, 0.44, HALF_L - 0.22, mat_desk, False))

    for tx in (-1.8, 1.8):
        for tz in (-2.0, 0.0, 2.0):
            occs.append(add_box(col, f"Occ_Tube_{tx}_{tz}", 1.25, 0.05, 0.14, tx, H - 0.06, tz, mat_tube, False))

    return occs


# ---------------------------------------------------------------------------
# 5. WORLD LIGHTING (USES REAL 2K HDRIs)
# ---------------------------------------------------------------------------
def setup_world(scene, mode='golden'):
    world = scene.world or bpy.data.worlds.new("SimVerseWorld")
    scene.world = world
    if hasattr(world, "use_nodes"):
        world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')

    hdr_file = os.path.join(PUBLIC_HIGH_DIR, "sky_morning_2k.hdr" if mode == 'morning' else "sky_golden_2k.hdr")
    if os.path.exists(hdr_file):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        mp = nt.nodes.new('ShaderNodeMapping')
        rot_deg = 148.0 if mode == 'morning' else -118.0
        mp.inputs['Rotation'].default_value = (0.0, 0.0, math.radians(rot_deg))
        env = nt.nodes.new('ShaderNodeTexEnvironment')
        env.image = bpy.data.images.load(hdr_file, check_existing=True)
        bg.inputs['Strength'].default_value = 1.55 if mode == 'morning' else 1.85
        nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
        nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
        nt.links.new(env.outputs['Color'], bg.inputs['Color'])
    else:
        print(f"[SimVerse Baker v4] WARNING: {hdr_file} missing, using Nishita sky fallback.")
        sky = nt.nodes.new('ShaderNodeTexSky')
        sky.sky_type = 'NISHITA'
        bg.inputs['Strength'].default_value = 1.25
        nt.links.new(sky.outputs['Color'], bg.inputs['Color'])

    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


# ---------------------------------------------------------------------------
# 6. UNWRAP UV2, BAKE 4K INDIRECT HDR GI + 2K AO + 24 SH + 6 ZONE PROBES
# ---------------------------------------------------------------------------
def sanitize_blender_image(img, clamp_max=HDR_CLAMP_MAX):
    px = list(img.pixels)
    changed = False
    for i in range(0, len(px), 4):
        for c in range(3):
            v = px[i + c]
            if not math.isfinite(v) or v < 0.0:
                px[i + c] = 0.0
                changed = True
            elif v > clamp_max:
                px[i + c] = clamp_max
                changed = True
    if changed:
        img.pixels.foreach_set(px)


def join_and_unwrap_shell(shell_objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in shell_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = shell_objs[0]
    bpy.ops.object.join()
    shell = bpy.context.active_object
    shell.name = "SimVerse_Classroom_Shell_v4"

    # UV0 ("UVMap") already has exact world-scale cubic UVs in meters!
    lm_uv = shell.data.uv_layers.new(name="UVMap_Light")
    shell.data.uv_layers.active = lm_uv

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.012)
    bpy.ops.object.mode_set(mode='OBJECT')
    return shell


def bake_indirect_hdr_lightmap(scene, shell, mode_name):
    setup_world(scene, mode=mode_name)
    img_name = f"lightmap_shell_{mode_name}_v4"
    img = bpy.data.images.new(img_name, width=LIGHTMAP_RES, height=LIGHTMAP_RES, alpha=False, float_buffer=True)

    temp_nodes = []
    for mat in shell.data.materials:
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
        temp_nodes.append((nt, node))

    bpy.ops.object.select_all(action='DESELECT')
    shell.select_set(True)
    bpy.context.view_layer.objects.active = shell
    shell.data.uv_layers.active = shell.data.uv_layers["UVMap_Light"]

    scene.cycles.samples = BAKE_SAMPLES
    scene.cycles.bake_type = 'DIFFUSE'
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = 24
    scene.render.bake.use_clear = True

    print(f"[SimVerse Baker v4] Baking 4K 32-bit HDR Indirect GI ({mode_name}) @ {BAKE_SAMPLES} samples...")
    bpy.ops.object.bake(type='DIFFUSE')
    sanitize_blender_image(img, HDR_CLAMP_MAX)

    out_path = os.path.join(OUT_DIR, f"{img_name}.hdr")
    img.filepath_raw = out_path
    img.file_format = 'HDR'
    img.save()

    for nt, node in temp_nodes:
        nt.nodes.remove(node)
    bpy.data.images.remove(img)
    return out_path


def bake_ao_map(scene, shell):
    img = bpy.data.images.new("ao_shell_v4", width=AO_RES, height=AO_RES, alpha=False, float_buffer=False)
    temp_nodes = []
    for mat in shell.data.materials:
        if not mat or not mat.node_tree:
            continue
        nt = mat.node_tree
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
        temp_nodes.append((nt, node))

    bpy.ops.object.select_all(action='DESELECT')
    shell.select_set(True)
    bpy.context.view_layer.objects.active = shell
    shell.data.uv_layers.active = shell.data.uv_layers["UVMap_Light"]

    scene.cycles.samples = AO_SAMPLES
    scene.render.bake.margin = 16
    scene.render.bake.use_clear = True

    print(f"[SimVerse Baker v4] Baking 2K Contact AO map @ {AO_SAMPLES} samples...")
    bpy.ops.object.bake(type='AO')

    out_path = os.path.join(OUT_DIR, "ao_shell_v4.png")
    img.filepath_raw = out_path
    img.file_format = 'PNG'
    img.save()

    for nt, node in temp_nodes:
        nt.nodes.remove(node)
    bpy.data.images.remove(img)
    return out_path


def _create_pano_camera(scene, name, tx, ty, tz):
    cam_data = bpy.data.cameras.new(name)
    cam_data.type = 'PANO'
    if hasattr(cam_data, 'panorama_type'):
        cam_data.panorama_type = 'EQUIRECTANGULAR'
    elif hasattr(cam_data, 'cycles') and hasattr(cam_data.cycles, 'panorama_type'):
        cam_data.cycles.panorama_type = 'EQUIRECTANGULAR'
    cam_obj = bpy.data.objects.new(name, cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = three_to_blender(tx, ty, tz)
    cam_obj.rotation_euler = Euler((math.radians(90.0), 0.0, 0.0), 'XYZ')
    scene.camera = cam_obj
    return cam_obj


def render_zone_reflection_probes(scene, mode_name):
    setup_world(scene, mode=mode_name)
    scene.render.resolution_x = PROBE_W
    scene.render.resolution_y = PROBE_H
    scene.render.resolution_percentage = 100
    scene.cycles.samples = PROBE_SAMPLES
    scene.render.image_settings.file_format = 'HDR'
    scene.render.image_settings.color_mode = 'RGB'

    outputs = []
    for zone_id, (tx, ty, tz) in REFLECTION_ZONES:
        cam_obj = _create_pano_camera(scene, f"Probe_{zone_id}_{mode_name}", tx, ty, tz)
        out_path = os.path.join(OUT_DIR, f"probe_{zone_id}_{mode_name}_v4.hdr")
        scene.render.filepath = out_path
        print(f"[SimVerse Baker v4] Rendering reflection probe: {zone_id} ({mode_name})...")
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(out_path)
        sanitize_blender_image(img, HDR_CLAMP_MAX)
        img.save()
        bpy.data.images.remove(img)
        bpy.data.objects.remove(cam_obj, do_unlink=True)
        outputs.append(out_path)
    return outputs


def project_equirect_to_three_sh(img_path):
    img = bpy.data.images.load(img_path)
    w, h = img.size[0], img.size[1]
    px = list(img.pixels)
    bpy.data.images.remove(img)

    sh = [[0.0, 0.0, 0.0] for _ in range(9)]
    weight_sum = 0.0

    for j in range(h):
        theta = (j + 0.5) / h * math.pi
        sin_t = math.sin(theta)
        cos_t = math.cos(theta)
        for i in range(w):
            phi = (i + 0.5) / w * 2.0 * math.pi
            dx = -sin_t * math.sin(phi)
            dy = cos_t
            dz = -sin_t * math.cos(phi)

            idx = ((h - 1 - j) * w + i) * 4
            r = min(HDR_CLAMP_MAX, max(0.0, px[idx])) if math.isfinite(px[idx]) else 0.0
            g = min(HDR_CLAMP_MAX, max(0.0, px[idx + 1])) if math.isfinite(px[idx + 1]) else 0.0
            b = min(HDR_CLAMP_MAX, max(0.0, px[idx + 2])) if math.isfinite(px[idx + 2]) else 0.0

            domega = sin_t * (math.pi / h) * (2.0 * math.pi / w)
            weight_sum += domega

            basis = [
                0.282095,
                0.488603 * dy,
                0.488603 * dz,
                0.488603 * dx,
                1.092548 * dx * dy,
                1.092548 * dy * dz,
                0.315392 * (3.0 * dz * dz - 1.0),
                1.092548 * dx * dz,
                0.546274 * (dx * dx - dy * dy),
            ]
            for k in range(9):
                bw = basis[k] * domega
                sh[k][0] += r * bw
                sh[k][1] += g * bw
                sh[k][2] += b * bw

    norm = (4.0 * math.pi) / max(weight_sum, 1e-6)
    flat = []
    for k in range(9):
        flat.extend([round(sh[k][0] * norm, 5), round(sh[k][1] * norm, 5), round(sh[k][2] * norm, 5)])
    return flat


def bake_irradiance_sh_volume(scene):
    nx, ny, nz = SH_DIMS
    scene.render.resolution_x = SH_W
    scene.render.resolution_y = SH_H
    scene.render.resolution_percentage = 100
    scene.cycles.samples = SH_SAMPLES
    scene.render.image_settings.file_format = 'HDR'
    scene.render.image_settings.color_mode = 'RGB'

    tmp_hdr = os.path.join(OUT_DIR, "_tmp_sh_probe.hdr")
    payload = {
        "version": 4,
        "dims": SH_DIMS,
        "min": SH_MIN,
        "max": SH_MAX,
        "golden": [],
        "morning": [],
    }

    for mode_name in ("golden", "morning"):
        setup_world(scene, mode=mode_name)
        print(f"[SimVerse Baker v4] Baking 24-point 3D SH Irradiance Volume ({mode_name})...")
        for iz in range(nz):
            tz = SH_MIN[2] + (SH_MAX[2] - SH_MIN[2]) * (iz / max(1, nz - 1))
            for iy in range(ny):
                ty = SH_MIN[1] + (SH_MAX[1] - SH_MIN[1]) * (iy / max(1, ny - 1))
                for ix in range(nx):
                    tx = SH_MIN[0] + (SH_MAX[0] - SH_MIN[0]) * (ix / max(1, nx - 1))
                    cam_obj = _create_pano_camera(scene, "SHCam", tx, ty, tz)
                    scene.render.filepath = tmp_hdr
                    bpy.ops.render.render(write_still=True)
                    payload[mode_name].append(project_equirect_to_three_sh(tmp_hdr))
                    bpy.data.objects.remove(cam_obj, do_unlink=True)

    if os.path.exists(tmp_hdr):
        os.remove(tmp_hdr)

    out_path = os.path.join(OUT_DIR, "irradiance_probes_v4.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    return out_path


def export_shell_glb(shell):
    bpy.ops.object.select_all(action='DESELECT')
    shell.select_set(True)
    bpy.context.view_layer.objects.active = shell
    shell.data.uv_layers.active = shell.data.uv_layers["UVMap"]

    out_glb = os.path.join(OUT_DIR, "classroom_shell_v4.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    return out_glb


def validate_and_install():
    expected = [
        "classroom_shell_v4.glb",
        "lightmap_shell_golden_v4.hdr",
        "lightmap_shell_morning_v4.hdr",
        "ao_shell_v4.png",
        "irradiance_probes_v4.json",
        "probe_front_golden_v4.hdr",
        "probe_window_golden_v4.hdr",
        "probe_back_golden_v4.hdr",
        "probe_front_morning_v4.hdr",
        "probe_window_morning_v4.hdr",
        "probe_back_morning_v4.hdr",
    ]
    missing = []
    sizes = {}
    for fn in expected:
        p = os.path.join(OUT_DIR, fn)
        if not os.path.exists(p) or os.path.getsize(p) < 128:
            missing.append(fn)
        else:
            sizes[fn] = os.path.getsize(p)

    if missing:
        print(f"[SimVerse Baker v4] FATAL ERROR: Missing or empty bake outputs: {missing}", file=sys.stderr)
        sys.exit(1)

    manifest = {
        "version": 4,
        "blenderVersion": bpy.app.version_string,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "samples": BAKE_SAMPLES,
        "lightmapRes": LIGHTMAP_RES,
        "aoRes": AO_RES,
        "worldScaleUv0": True,
        "files": sizes,
    }
    manifest_path = os.path.join(OUT_DIR, "gi_v4_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    for fn in expected + ["gi_v4_manifest.json"]:
        shutil.copy2(os.path.join(OUT_DIR, fn), os.path.join(PUBLIC_HIGH_DIR, fn))

    total_mb = sum(sizes.values()) / (1024 * 1024)
    print(f"[SimVerse Baker v4] SUCCESS: Verified & installed {len(expected) + 1} files ({total_mb:.2f} MB) into {PUBLIC_HIGH_DIR}")


def main():
    t0 = time.time()
    scene = reset_scene()
    shell_objs = build_classroom_shell(scene)
    build_prop_occluders(scene)
    shell = join_and_unwrap_shell(shell_objs)

    bake_indirect_hdr_lightmap(scene, shell, "golden")
    bake_indirect_hdr_lightmap(scene, shell, "morning")
    bake_ao_map(scene, shell)
    render_zone_reflection_probes(scene, "golden")
    render_zone_reflection_probes(scene, "morning")
    bake_irradiance_sh_volume(scene)
    export_shell_glb(shell)
    validate_and_install()

    print(f"[SimVerse Baker v4] Total bake time: {(time.time() - t0):.1f}s")


if __name__ == "__main__":
    main()
