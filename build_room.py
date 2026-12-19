"""Build the comic-shelf room, bake its lighting, export room.glb + unit2.glb (+ room.blend).

Modern look: charcoal walls, a walnut slat panel, floating black shelves with warm LED
strips underneath (the underglow), two vertical light lines in the wall, concrete floor.

Run:  blender --background --python build_room.py        (SAMPLES=32 for a quick test bake)
Coordinates are written in three.js space (x right, y up, z toward camera) and
converted with T(); the glTF exporter converts back, so numbers match index.html.
"""
import bpy, math, os, json
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = int(os.environ.get('SAMPLES', 256))  # bake quality; raise for less noise, lower for speed
T = lambda x, y, z: Vector((x, -z, y))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = SAMPLES
scene.cycles.device = 'CPU'
world = bpy.data.worlds.new('World'); scene.world = world
world.color = (0.002, 0.002, 0.003)

def mat(name, color, rough=0.7, emit=None, strength=4):
    m = bpy.data.materials.new(name)
    if hasattr(m, 'use_nodes'): m.use_nodes = True  # no-op on Blender 5, needed on 4.x
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = strength
    return m

srgb = lambda h: tuple(((int(h[i:i+2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5))
LED = (1.0, 0.72, 0.45)                                   # warm white, ~2700K
WALL = mat('wall', srgb('#2b2c31'), rough=0.95)
FELT = mat('felt', srgb('#0e0e10'), rough=1.0)
WALNUT = mat('walnut', srgb('#5a3a24'), rough=0.6)
SHELF = mat('shelf', srgb('#141416'), rough=0.5)
FLOOR = mat('floor', srgb('#3a3a3d'), rough=0.8)
STRIP = mat('strip', (1, 0.9, 0.8), emit=LED, strength=3)  # the visible LED bars; real light comes from area lights
SLIT = mat('slit', (1, 0.9, 0.8), emit=LED, strength=12)   # the light lines also light the wall around them
PROXY = mat('proxy', srgb('#d8cfc0'), rough=0.8)

def cube(name, m, size, center):
    bpy.ops.mesh.primitive_cube_add(location=T(*center), size=1)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(m)
    w, h, d = size; o.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)
    return o

def plane(name, m, center, size, rot):
    bpy.ops.mesh.primitive_plane_add(location=T(*center), size=1)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(m)
    o.scale = (*size, 1); o.rotation_euler = rot
    bpy.ops.object.transform_apply(scale=True, rotation=True)  # built-in UVs fill 0..1
    return o

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    objs[0].name = name; return objs[0]

FLOOR_Y, WALL_Z = -1.4, -0.45

# ---------- baked surfaces ----------
wall = plane('baked_wall', WALL, (0, 1, WALL_Z), (24, 10), (math.pi / 2, 0, 0))
floor = plane('baked_floor', FLOOR, (0, FLOOR_Y, 3), (24, 10), (0, 0, 0))
# Two bookcases side by side. The second (x + UNIT) is only shown in the page when the first fills up;
# it's baked into its own file, unit2.glb, with itself hidden while the wall and the first case bake,
# so room.glb looks exactly as if it weren't there.
UNIT = 5.3                                        # keep in sync with UNIT in index.html
PANEL_W, PANEL_TOP = 4.4, 3.2
SHELVES = {'baked_shelf_cap': 2.02, 'baked_shelf_top': 0.895, 'baked_shelf_low': -0.275}
unit_objs = [[], []]                              # everything that belongs to each case (meshes, lights, proxies)

def strip_light(name, x, y, z, power):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size = 3.3; d.size_y = 0.03
    d.energy = power; d.color = LED
    o = bpy.data.objects.new(name, d); scene.collection.objects.link(o)
    o.location = T(x, y, z)            # area lights shine down their -Z, which is already "down" here
    return o

def build_unit(k):
    """walnut slat panel (black felt backing + vertical slats), floating shelves, their LED strips"""
    ox, sfx = UNIT * k, '_2' if k else ''
    backing = cube('backing', FELT, (PANEL_W, PANEL_TOP - FLOOR_Y, 0.012), (ox, (PANEL_TOP + FLOOR_Y) / 2, WALL_Z + 0.006))
    slats, x = [], -PANEL_W / 2 + 0.025
    while x < PANEL_W / 2:
        slats.append(cube('slat', WALNUT, (0.042, PANEL_TOP - FLOOR_Y, 0.03), (ox + x, (PANEL_TOP + FLOOR_Y) / 2, WALL_Z + 0.027)))
        x += 0.072
    baked = [join([backing] + slats, 'baked_slats' + sfx)]
    # floating shelves (books stand on 0.92 and -0.25; the cap above gives the top row its light)
    baked += [cube(n + sfx, SHELF, (3.5, 0.05, 0.8), (ox, y, 0)) for n, y in SHELVES.items()]
    emit = [cube('emit_strip' + sfx, STRIP, (3.3, 0.008, 0.014), (ox, y - 0.03, 0.34)) for y in SHELVES.values()]
    for sx in ((-2.65, 2.65) if k == 0 else (2.65,)):  # the light line between the cases is shared
        emit.append(cube('emit_slit' + sfx, SLIT, (0.035, 4.6, 0.01), (ox + sx, 0.9, WALL_Z + 0.005)))
    lights = []
    for n, y in SHELVES.items():
        lights.append(strip_light(n + sfx + '_front', ox, y - 0.035, 0.34, 140))   # onto the books below
        lights.append(strip_light(n + sfx + '_back', ox, y - 0.035, -0.36, 90))    # grazes the slats: the glow behind the books
    unit_objs[k] += baked + emit + lights
    return baked, emit

room_baked, room_emit = build_unit(0)
unit2_baked, unit2_emit = build_unit(1)
room_baked = [wall, floor] + room_baked

# ---------- proxies: stand in for the three.js comics so their shadows get baked ----------
# laid out like index.html does it (layout()); re-run this script after adding comics.
def spine_size(c):  # keep in sync with spineSize() in index.html
    if c.get('format') == 'single':
        return (0.026, 0.96, 0.64)
    return (0.08 + c['pages'] * 0.00035, 0.8, 0.55) if c.get('format') == 'compact' else (0.08 + c['pages'] * 0.00035, 0.96, 0.66)
COMICS = json.load(open(os.path.join(HERE, 'comics.json'), encoding='utf-8'))
def shelve(list_, x0, ends, base_y):
    """a book that won't fit before ends[unit] starts the next case. Returns (case, x) after the last book."""
    k, x = 0, x0
    for c in list_:
        w, h, d = spine_size(c)
        if k == 0 and x + w > ends[0]: k, x = 1, x0  # ponytail: two cases; the second just runs long if it overfills
        unit_objs[k].append(cube('proxy_comic', PROXY, (w, h, d), (UNIT * k + x + w / 2, base_y + h / 2, 0.33 - d / 2)))
        x += w + 0.012
    return k, x
shelve([c for c in COMICS if c['status'] != 'wishlist'], -1.58, (0.68, 1.55), 0.92)  # top: your collection (the plaque ends case 1)
wk, wx = shelve([c for c in COMICS if c['status'] == 'wishlist'], -1.6, (1.55, 1.55), -0.25)  # bottom: wishlist
# ponytail: the filler comics after the wishlist are one block of their average size per case
for k in range(wk, 2):                            # after the wishlist, then the whole bottom shelf of case 2
    fx = wx + 0.04 if k == wk else -1.6
    unit_objs[k].append(cube('proxy_filler', PROXY, (1.55 - fx, 0.88, 0.6), (UNIT * k + (fx + 1.55) / 2, -0.25 + 0.44, 0.03)))

d = bpy.data.lights.new('room_fill', 'AREA'); d.size = 6; d.energy = 60; d.color = (0.85, 0.88, 1.0)
o = bpy.data.objects.new('room_fill', d); scene.collection.objects.link(o)
o.location = T(0, 3.4, 2.5); o.rotation_euler = (math.radians(35), 0, 0)  # soft cool ceiling bounce, tipped toward the wall

# ---------- bake: one image per surface, sized by area ----------
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_diffuse = True
scene.render.bake.use_pass_glossy = False
scene.render.bake.use_pass_transmission = False
scene.render.bake.use_pass_emit = True
scene.render.bake.margin = 8
SIZES = {'baked_wall': (4096, 1712), 'baked_floor': (2048, 1024), 'baked_slats': (2048, 2048),
         'baked_shelf_cap': (1024, 512), 'baked_shelf_top': (1024, 512), 'baked_shelf_low': (1024, 512)}

def bake(objs):
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if o not in (wall, floor):
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(island_margin=0.004)
            bpy.ops.object.mode_set(mode='OBJECT')
        img = bpy.data.images.new(o.name + '_light', *SIZES[o.name.removesuffix('_2')])
        nodes = []
        for i, src in enumerate(o.data.materials):      # joined meshes (slats + felt) bake into one shared image
            m = src.copy(); o.data.materials[i] = m
            node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = img
            m.node_tree.nodes.active = node; nodes.append((m, node))
        print('baking', o.name, flush=True)
        bpy.ops.object.bake(type='COMBINED')
        img.pack()
        for m, node in nodes:                           # export: the baked image as base colour; shown unlit
            m.node_tree.links.new(node.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])

def set_hidden(objs, hidden):
    for o in objs: o.hide_render = hidden

set_hidden(unit_objs[1], True); bake(room_baked)      # the room and case 1, as if case 2 weren't there
set_hidden(unit_objs[1], False); bake(unit2_baked)    # case 2, lit by itself and the room

# ---------- export ----------
def export(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, name), export_format='GLB', use_selection=True,
                              export_apply=True, export_lights=False, export_cameras=False)
export(room_baked + room_emit, 'room.glb')
export(unit2_baked + unit2_emit, 'unit2.glb')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'room.blend'))
print('done', flush=True)
