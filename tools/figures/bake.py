# One display figure: import a Sketchfab GLB, keep the parts we want, pose it (figures.json), freeze that
# pose into the mesh (no skeleton left), thin heavy meshes, 1k WebP textures, export GLB.
# blender --background --factory-startup --python bake.py -- <name> <src.glb> <out.glb> [<preview prefix>]
#   <name> is an entry in figures.json. With <out.glb> = "-" it only renders the previews (quick, for posing).
#
# figures.json, per figure (every key optional):
#   keep_armature  keep only the meshes on that skeleton (the Miles file holds four of him)
#   drop_objects   meshes to leave out;  decimate  share of triangles to keep on big meshes
#   relax          meshes that bunch up in a deep bend
#   pose           world axes, metres: x = the figure's left, -y = its front, z = up
#     hips {move, rot}, spine / head [[axis, degrees], ...]
#     armL armR legL legR: wrist or ankle goes "to" a point, or "off" from its own shoulder / hip;
#       "pole" is where the elbow or knee points. Legs: "toe" direction. Arms: "f" where the fingers point,
#       "n" where the palm faces, "spread" of the fingers, "curl" degrees per joint [index, middle, ring, pinky]
import bpy, bmesh, sys, json, math, mathutils, os, re, tempfile
import numpy as np
args = sys.argv[sys.argv.index('--') + 1:]
name, src, out = args[:3]
opt = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'figures.json')))[name]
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

# pose: the same few moves work on both rigs (Auto-Rig Pro and Mixamo), only the bone names differ
V, Q = mathutils.Vector, mathutils.Quaternion
def pose(arm, P):
    mixamo = any('mixamorig' in b.name for b in arm.pose.bones)
    A = arm.matrix_world.to_3x3().normalized()
    def bone(n): return next((b for b in arm.pose.bones if re.fullmatch(re.escape(n) + r'(_\d+)?', b.name)), None)
    def limb(kind, s):
        if mixamo: return bone('mixamorig:' + {'L': 'Left', 'R': 'Right'}[s] + dict(arm='Arm', fore='ForeArm', hand='Hand', thigh='UpLeg', shin='Leg', foot='Foot', toe='ToeBase')[kind])
        return bone(dict(arm='arm_stretch', fore='forearm_stretch', hand='hand', thigh='thigh_stretch', shin='leg_stretch', foot='foot', toe='toes_01')[kind] + '.' + s.lower())
    def finger(f, i, s): return bone(f"mixamorig:{'Left' if s == 'L' else 'Right'}Hand{f.capitalize()}{i}" if mixamo else f'{f}{i}.{s.lower()}')
    at = lambda b: arm.matrix_world @ b.head
    def turn(b, R, pivot=None):                                     # rotate a bone by a world-space matrix about its own joint
        T = mathutils.Matrix.Translation(pivot or b.head)
        b.matrix = T @ (A.transposed() @ R @ A).to_4x4() @ T.inverted() @ b.matrix; bpy.context.view_layer.update()
    def spin(b, steps, k=1):
        for ax, d in steps: turn(b, mathutils.Matrix.Rotation(math.radians(d * k), 3, ax.upper()))
    def basis(u, side):                                             # right-handed frame: along u, leaning to side
        u = u.normalized(); w = (side - u * side.dot(u)).normalized(); return mathutils.Matrix((u, w, u.cross(w))).transposed()
    def orient(b, u0, s0, u1, s1): turn(b, basis(V(u1), V(s1)) @ basis(u0, s0).transposed())
    def aim(b, now, to): turn(b, now.normalized().rotation_difference(V(to).normalized()).to_matrix())

    names = ['mixamorig:Hips', 'mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2', 'mixamorig:Neck', 'mixamorig:Head'] if mixamo else \
            ['root.x', 'spine_01.x', 'spine_02.x', 'spine_03.x', 'neck.x', 'head.x']
    hips, s1, s2, s3, neck, head = map(bone, names)
    h = P.get('hips', {}); front = V((0, -1, 0))
    # the whole skeleton moves from its top bone, pivoting at the hips, so skin tied to the root comes along
    top = hips
    while top.parent: top = top.parent
    for ax, d in h.get('rot', []):
        R = mathutils.Matrix.Rotation(math.radians(d), 3, ax.upper()); turn(top, R, hips.head.copy()); front = R @ front
    top.matrix = mathutils.Matrix.Translation(arm.matrix_world.inverted().to_3x3() @ V(h.get('move', (0, 0, 0)))) @ top.matrix
    bpy.context.view_layer.update()
    for b in (s1, s2, s3): spin(b, P.get('spine', []), 1 / 3)
    for b in (neck, head): spin(b, P.get('head', []), 1 / 2)

    for part in ('legL', 'legR', 'armL', 'armR'):
        if part not in P: continue
        p, s, leg = P[part], part[3], part.startswith('leg')
        up, lo, end = (limb(k, s) for k in (('thigh', 'shin', 'foot') if leg else ('arm', 'fore', 'hand')))
        o, k, e = at(up), at(lo), at(end); a, b = (k - o).length, (e - k).length
        goal = V(p['to']) if 'to' in p else o + V(p['off'])
        d = goal - o; L = min(d.length, (a + b) * 0.995); d.normalize()
        if (goal - o).length > L + 1e-4: print('REACH', part, round((goal - o).length, 3), '>', round(a + b, 3))
        c = max(-1, min(1, (a * a + L * L - b * b) / (2 * a * L)))
        pole = V(p['pole']); pole = (pole - d * pole.dot(d)).normalized()
        knee = o + d * a * c + pole * a * math.sqrt(1 - c * c)
        # a knee points to the front of the thigh; an elbow points away from the way the forearm already bends
        orient(up, k - o, front if leg else -(e - k), knee - o, pole)
        aim(lo, at(end) - at(lo), o + d * L - at(lo))
        if leg:
            aim(end, at(limb('toe', s)) - at(end), p['toe']); continue
        # the hand: fingers along f, palm facing n; half of the twist is taken by the forearm, as in a real arm
        def frame():
            f = at(finger('middle', 1, s)) - at(end); across = at(finger('index', 1, s)) - at(finger('pinky', 1, s))
            return f, (f.cross(across) if s == 'L' else across.cross(f))
        f1, n1 = V(p['f']).normalized(), V(p['n']); n1 = (n1 - f1 * n1.dot(f1)).normalized()
        f, n = frame(); R = (basis(f1, n1) @ basis(f, n).transposed()).to_quaternion()
        ax = (at(end) - at(lo)).normalized(); tw = 2 * math.atan2(V((R.x, R.y, R.z)).dot(ax), R.w)
        tw = (tw + math.pi) % (2 * math.pi) - math.pi
        turn(lo, mathutils.Matrix.Rotation(tw / 2, 3, ax))
        orient(end, *frame(), f1, n1)
        side = f1.cross(n1) * (1 if s == 'R' else -1)               # toward the thumb
        side = -side if side.dot(at(finger('index', 1, s)) - at(finger('pinky', 1, s))) < 0 else side
        for i, (fn, fan) in enumerate((('index', 13), ('middle', 2), ('ring', -8), ('pinky', -20), ('thumb', 48))):
            ang = math.radians(fan * (p.get('spread', 1) if fn != 'thumb' else 1)); base = f1 * math.cos(ang) + side * math.sin(ang)
            curl = p.get('curl', [0] * 4)[i] if fn != 'thumb' else 8
            j = [finger(fn, q, s) for q in (1, 2, 3)]
            for q, bn in enumerate(j):                              # the last joint has no child: it points like the one before
                now = at(j[q + 1]) - at(bn) if q < 2 else (bn.matrix.to_3x3() @ (j[1].matrix.to_3x3().inverted() @ (j[2].head - j[1].head)))
                if q == 2: now = A @ now
                t = math.radians(curl * (q + 1)); aim(bn, now, base * math.cos(t) + n1 * math.sin(t))

for arm in [o for o in bpy.data.objects if o.type == 'ARMATURE']:
    if 'pose' in opt: pose(arm, opt['pose'])

# freeze the pose into the meshes, then drop the skeletons
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys:
        o.select_set(True); bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    rest = [v.co.copy() for v in o.data.vertices]
    for m in list(o.modifiers):
        if m.type == 'ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
    if o.name in opt.get('relax', []):                              # a deep bend leaves a few points sticking out: relax only those
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
        size = max(o.dimensions) / max(o.matrix_world.to_scale())
        hot = {v for e in bm.edges for v in e.verts if e.calc_length() > max(2 * (rest[e.verts[0].index] - rest[e.verts[1].index]).length, size * 0.02)}
        for _ in range(2): hot |= {e.other_vert(v) for v in hot for e in v.link_edges}
        # seams are split points: weld them so the skin can't tear
        bmesh.ops.remove_doubles(bm, verts=list(hot), dist=size * 1e-5); hot = [v for v in hot if v.is_valid]
        for _ in range(60): bmesh.ops.smooth_vert(bm, verts=hot, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        print('RELAXED', o.name, len(hot), 'of', len(bm.verts)); bm.to_mesh(o.data); bm.free()
    if out != '-' and opt.get('decimate') and len(o.data.polygons) > 3000:
        d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = opt['decimate']; bpy.ops.object.modifier_apply(modifier=d.name)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:        # unparent, keeping world placement
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in list(bpy.data.objects):
    if o.type != 'MESH': kill(o)

def slim(img):
    # 1k is plenty for a figure this size on screen. Every image is copied into plain 8-bit RGBA (odd sources, like grey
    # 8-bit PNGs, make the WebP writer fail), through a real PNG on disk: an image made in memory exports blank.
    w, h = img.size
    if not w: return
    if max(w, h) > 1024: k = 1024 / max(w, h); img.scale(max(1, round(w * k)), max(1, round(h * k))); w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
    new = bpy.data.images.new(img.name + '_rgba', w, h, alpha=True); new.pixels.foreach_set(px)
    path = os.path.join(tempfile.gettempdir(), f'fig_{name}_{img.name}.png')
    new.filepath_raw = path; new.file_format = 'PNG'; new.save()
    back = bpy.data.images.load(path); back.colorspace_settings.name = img.colorspace_settings.name; back.alpha_mode = img.alpha_mode
    img.user_remap(back); bpy.data.images.remove(img); bpy.data.images.remove(new)
if out != '-':
    for img in list(bpy.data.images): slim(img)

for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    pts = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
    print('BOX', o.name, len(o.data.polygons), [m.name for m in o.data.materials if m], [round(min(p[i] for p in pts), 2) for i in range(3)], [round(max(p[i] for p in pts), 2) for i in range(3)])
    if o.name in opt.get('drop_objects', []): print('DROPPED', o.name); kill(o)       # a stray prop, found by its BOX line
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('TRIS', tris, 'IMAGES', [(i.name, tuple(i.size)) for i in bpy.data.images])
if out != '-':
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=85,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                              export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)

if preview:
    sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.color_type = 'TEXTURE'
    sc.render.resolution_x = sc.render.resolution_y = 560; sc.display.shading.light = 'STUDIO'
    pts = [o.matrix_world @ mathutils.Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]
    lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(hi - lo) * 1.1; c = (lo + hi) / 2; cam.data.clip_end = 100
    for view, deg in (('front', 0), ('side', 50)):
        t = math.radians(deg); cam.location = (c.x + 20 * math.sin(t), c.y - 20 * math.cos(t), c.z); cam.rotation_euler = (math.pi / 2, 0, t)
        sc.render.filepath = f'{preview}-{view}.png'; bpy.ops.render.render(write_still=True)
