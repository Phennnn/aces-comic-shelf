# One display figure: import a Sketchfab GLB, keep the parts we want, drop the arms to the sides,
# freeze that pose into the mesh (no skeleton left), thin heavy meshes, 1k WebP textures, export GLB.
# blender --background --factory-startup --python bake.py -- <src.glb> <out.glb> <json options> [<preview.png>]
#
# The four on the shelf (Sketchfab downloads, GLB format):
#   miles    '{"keep_armature":"GLTF_created_0"}'                      the file has four Miles; this is the masked, relaxed one
#   amazing  '{"arms":["mixamorig:LeftArm","mixamorig:RightArm"],"drop":32,"decimate":0.25,"drop_objects":["Object_94"]}'
#   symbiote '{"arms":["arm_stretch","arm_twist"],"drop":45}'
#   gauntlet '{}'
# Options: arms = bone-name prefixes of the upper arms, drop = degrees to lower them; decimate = keep this share of
# triangles on big meshes; keep_armature = keep only the meshes on that skeleton; drop_objects = meshes to leave out.
import bpy, sys, json, math, mathutils, os, tempfile
import numpy as np
args = sys.argv[sys.argv.index('--') + 1:]
src, out, opt = args[0], args[1], json.loads(args[2])
preview = args[3] if len(args) > 3 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

def kill(o): bpy.data.objects.remove(o, do_unlink=True)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'): kill(o)                      # helper spheres from the original scene
keep = opt.get('keep_armature')                                    # Miles: four copies, keep one
if keep:
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            arm = next((m.object for m in o.modifiers if m.type == 'ARMATURE' and m.object), None)
            if arm is None or arm.name != keep: kill(o)
    for o in list(bpy.data.objects):
        if o.type == 'ARMATURE' and o.name != keep: kill(o)

# arms down: rotate each upper-arm bone about the world front-back axis, around its own shoulder joint
# (+angle about +Y turns +X down, so each side gets the sign of its shoulder's x)
for arm in [o for o in bpy.data.objects if o.type == 'ARMATURE']:
    turned = set()
    for name in opt.get('arms', []):
        for pb in [p for p in arm.pose.bones if p.name.startswith(name)]:
            if any(a.name in turned for a in pb.parent_recursive): continue   # already carried by its parent
            head_w = arm.matrix_world @ pb.head
            axis_a = (arm.matrix_world.inverted().to_3x3() @ mathutils.Vector((0, 1, 0))).normalized()
            deg = opt['drop'] * (1 if head_w.x > 0 else -1)
            R = mathutils.Matrix.Translation(pb.head) @ mathutils.Matrix.Rotation(math.radians(deg), 4, axis_a) @ mathutils.Matrix.Translation(-pb.head)
            pb.matrix = R @ pb.matrix; bpy.context.view_layer.update(); turned.add(pb.name)
    print('TURNED', arm.name, sorted(turned))

# freeze the pose into the meshes, then drop the skeletons
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys:
        o.select_set(True); bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for m in list(o.modifiers):
        if m.type == 'ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
    if opt.get('decimate') and len(o.data.polygons) > 3000:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = opt['decimate']; bpy.ops.object.modifier_apply(modifier=d.name)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:        # unparent, keeping world placement
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type != 'MESH': kill(o)

for img in bpy.data.images:                                         # 1k is plenty for a figure this size on screen
    if img.size[0] > 1024 or img.size[1] > 1024:
        k = 1024 / max(img.size); img.scale(max(1, round(img.size[0] * k)), max(1, round(img.size[1] * k)))
# copy every image into plain 8-bit RGBA: odd sources
for img in list(bpy.data.images):                                   # (grey 8-bit PNGs) make the WebP writer fail
    w, h = img.size
    if not w: continue
    px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    new = bpy.data.images.new(img.name + '_rgba', w, h, alpha=True); new.pixels.foreach_set(px)
    # written to a real PNG and loaded back: an image made
    path = os.path.join(tempfile.gettempdir(), f'fig_{abs(hash(src)) % 99999}_{img.name}.png')  # in memory exports blank
    new.filepath_raw = path; new.file_format = 'PNG'; new.save()
    back = bpy.data.images.load(path); back.colorspace_settings.name = img.colorspace_settings.name; back.alpha_mode = img.alpha_mode
    img.user_remap(back); bpy.data.images.remove(img); bpy.data.images.remove(new)

for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    pts = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    print('BOX', o.name, len(o.data.polygons), [m.name for m in o.data.materials if m], [round(min(p[i] for p in pts), 2) for i in range(3)], [round(max(p[i] for p in pts), 2) for i in range(3)])
    if o.name in opt.get('drop_objects', []): print('DROPPED', o.name); kill(o)       # a stray prop, found by its BOX line
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('TRIS', tris, 'IMAGES', [(i.name, tuple(i.size)) for i in bpy.data.images])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=85,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)

if preview:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x = 500; sc.render.resolution_y = 700
    pts = [o.matrix_world @ mathutils.Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
    lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = (hi - lo).z * 1.15; c = (lo + hi) / 2
    cam.location = (c.x, c.y - 20, c.z); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.clip_end = 100
    sc.render.filepath = preview; bpy.ops.render.render(write_still=True)
