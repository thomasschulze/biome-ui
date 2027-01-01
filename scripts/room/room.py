"""
Builds the room of the sketches and renders its light, offline, with Blender's bpy (Cycles on the CPU).

  python room.py <folder with assets> <out> <look: a|b|c> <layer: day|overcast|evening|lamp|albedo|geometry> [samples] [width]

A person sits still, so the room is rendered once from the eyes as a part of a panorama and projected back
onto its real geometry in the browser. `day` is everything but the lamp, `lamp` the lamp alone in white: light
adds up, so the browser can change colour and strength of the lamp and stays physically right. For the weather in the
window of B, `overcast` is the day under a grey sky and `evening` the low sun alone, in white.
"""
import math
import os
import random
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import guitar

ASSETS, OUT, LOOK, LAYER = sys.argv[1:5]
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 64
WIDTH = int(sys.argv[6]) if len(sys.argv) > 6 else 2320
EYE = (0, 0, 1.2)
# Degrees seen by the panorama: left, right, down, up. The same numbers stand in src/room/Room.tsx.
VIEW = (-64, 52, -50, 34)

W, E, N, S, H = -2.5, 2.4, 3.9, -1.8, 2.65
LAMP = Vector((-1.35, 2.15, 0.52))
rnd = random.Random(4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

LOOKS = {
    # wall, wall tint, floor, floor tint, table, table tint, fabric tint
    'a': dict(wall='clay_plaster', wt=(0.13, 0.26, 0.22), floor='dark_planks', ft=(0.75, 0.62, 0.5),
              wood='natural_walnut_veneer', wood_t=(0.62, 0.45, 0.36), cloth=(0.20, 0.10, 0.07), curtain=(0.30, 0.34, 0.30)),
    'b': dict(wall='white_plaster_02', wt=(1.05, 1.03, 1.0), floor='wood_floor', ft=(1.25, 1.2, 1.12),
              wood='oak_veneer_01', wood_t=(1.1, 1.05, 1.0), cloth=(0.62, 0.60, 0.55), curtain=(0.9, 0.9, 0.88)),
    'c': dict(wall='clay_plaster', wt=(1.05, 0.88, 0.74), floor='plank_flooring_02', ft=(1.0, 0.9, 0.8),
              wood='natural_walnut_veneer', wood_t=(0.85, 0.56, 0.38), cloth=(0.45, 0.30, 0.20), curtain=(0.8, 0.7, 0.58)),
}
L = LOOKS[LOOK]


def material(name, tex=None, tint=(1, 1, 1), scale=1.0, rough=0.6, bump=0.15, rot=0.0, box=True):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, k = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    if not tex:
        p.inputs['Base Color'].default_value = (*tint, 1)
        return m
    co = n.new('ShaderNodeNewGeometry')
    mp = n.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale,) * 3
    mp.inputs['Rotation'].default_value = (0, 0, rot)
    k.new(co.outputs['Position'], mp.inputs['Vector'])

    def image(kind, colour):
        path = f'{ASSETS}/tex/{tex}_{kind}.jpg'
        if not os.path.exists(path):
            return None
        i = n.new('ShaderNodeTexImage')
        i.image = bpy.data.images.load(path, check_existing=True)
        if not colour:
            i.image.colorspace_settings.name = 'Non-Color'
        if box:
            i.projection = 'BOX'
            i.projection_blend = 0.2
        k.new(mp.outputs['Vector'], i.inputs['Vector'])
        return i

    d = image('diff', True)
    mix = n.new('ShaderNodeVectorMath')
    mix.operation = 'MULTIPLY'
    mix.inputs[1].default_value = tint
    k.new(d.outputs['Color'], mix.inputs[0])
    k.new(mix.outputs[0], p.inputs['Base Color'])
    r = image('rough', False)
    if r:
        k.new(r.outputs['Color'], p.inputs['Roughness'])
    # A height from the picture itself is enough at this distance.
    b = n.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = bump
    b.inputs['Distance'].default_value = 0.01
    k.new(d.outputs['Color'], b.inputs['Height'])
    k.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def fabric(name, tex, colour, size):
    """Woven cloth: the threads come from the picture, which covers `size` metres, the colour is ours."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, k = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    p.inputs['Roughness'].default_value = 0.95
    p.inputs['Sheen Weight'].default_value = 0.25
    uv, mp, grey, mul = n.new('ShaderNodeUVMap'), n.new('ShaderNodeMapping'), n.new('ShaderNodeRGBToBW'), n.new('ShaderNodeVectorMath')
    mp.inputs['Scale'].default_value = (1 / size,) * 3
    k.new(uv.outputs[0], mp.inputs[0])
    d, h = n.new('ShaderNodeTexImage'), n.new('ShaderNodeTexImage')
    for i, kind in ((d, 'diff'), (h, 'nor')):
        i.image = bpy.data.images.load(f'{ASSETS}/tex/{tex}_{kind}.jpg', check_existing=True)
        k.new(mp.outputs[0], i.inputs[0])
    h.image.colorspace_settings.name = 'Non-Color'
    k.new(d.outputs[0], grey.inputs[0])
    px = np.empty(len(d.image.pixels), 'f4')
    d.image.pixels.foreach_get(px)
    px = px.reshape(-1, 4)[::97, :3]
    mean = float((np.where(px < 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4) @ (0.2126, 0.7152, 0.0722)).mean())
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = [c / mean for c in colour]
    k.new(grey.outputs[0], mul.inputs[0])
    k.new(mul.outputs[0], p.inputs['Base Color'])
    b = n.new('ShaderNodeNormalMap')
    k.new(h.outputs[0], b.inputs['Color'])
    k.new(b.outputs[0], p.inputs['Normal'])
    return m


def cushions(at, turn):
    """The cushions as cushions.py left them in the chair, with a piped seam."""
    place = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z')
    data = np.load(f'{HERE}/cushions.npz')
    for name, mat in (('linen', fabric('linen', 'rough_linen', (0.60, 0.545, 0.455), 0.27)), ('wool', fabric('wool', 'poly_wool_herringbone', (0.235, 0.25, 0.205), 0.27))):
        p, uv = data[f'{name}_points'], data[f'{name}_uv']
        me = bpy.data.meshes.new(name)
        me.from_pydata(p.tolist(), [], data[f'{name}_faces'].tolist())
        layer = me.uv_layers.new()
        layer.data.foreach_set('uv', uv[[l.vertex_index for l in me.loops]].reshape(-1))
        me.materials.append(mat)
        me.shade_smooth()
        o = bpy.data.objects.new(name, me)
        o.matrix_world = place
        scene.collection.objects.link(o)
        if LAYER != 'geometry':
            d = o.modifiers.new('fine', 'SUBSURF')
            d.levels = d.render_levels = 2
        # The seam: the edge of the square that the front is made of.
        c = round(float(uv.max() / (uv[1, 0] - uv[0, 0]))) + 1
        line = [i for i in range(c)] + [c * i + c - 1 for i in range(1, c)] + [c * c - 1 - i for i in range(1, c)] + [c * (c - 1 - i) for i in range(1, c - 1)]
        q = p[line]
        q = (np.roll(q, 1, 0) + 2 * q + np.roll(q, -1, 0)) / 4
        along = np.roll(q, -1, 0) - np.roll(q, 1, 0)
        v, f, steps = [], [], 8
        for a, t in zip(q, along):
            m = Vector(t).to_track_quat('Z', 'Y').to_matrix()
            v += [Vector(a) + m @ Vector((math.cos(w) * 0.0032, math.sin(w) * 0.0032, 0)) for w in np.linspace(0, math.tau, steps, endpoint=False)]
        # Neighbouring rings are joined at the points that lie nearest, as their start may turn.
        for i in range(len(q)):
            j = (i + 1) % len(q)
            s = min(range(steps), key=lambda s: sum((v[i * steps + e] - v[j * steps + (e + s) % steps]).length for e in range(steps)))
            f += [(i * steps + e, i * steps + (e + 1) % steps, j * steps + (e + 1 + s) % steps, j * steps + (e + s) % steps) for e in range(steps)]
        me = bpy.data.meshes.new('piping')
        me.from_pydata(v, [], f)
        me.uv_layers.new()
        me.materials.append(mat)
        me.shade_smooth()
        o = bpy.data.objects.new('piping', me)
        o.matrix_world = place
        scene.collection.objects.link(o)


def box(name, lo, hi, mat, bevel=0.004):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((lo[i] + (v.co[i] + 0.5) * (hi[i] - lo[i]) for i in range(3)))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=0.6)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    me.materials.append(mat)
    scene.collection.objects.link(o)
    return o


def lathe(name, profile, at, mat, steps=72, wobble=0.0):
    v, f = [], []
    for i, (r, z) in enumerate(profile):
        for j in range(steps):
            a = j / steps * math.tau
            q = r * (1 + wobble * math.sin(a * 3 + z * 9))
            v.append((at[0] + q * math.cos(a), at[1] + q * math.sin(a), at[2] + z))
    for i in range(len(profile) - 1):
        for j in range(steps):
            j2 = (j + 1) % steps
            f.append((i * steps + j, i * steps + j2, (i + 1) * steps + j2, (i + 1) * steps + j))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.materials.append(mat)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def model(name, at, turn=0.0, scale=1.0, pick=None, tint=None, lean=0.0):
    path = f'{ASSETS}/{name}/{name}.gltf'
    if not os.path.exists(path):
        print('missing', name)
        return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    if pick is not None:
        for o in meshes:
            if o.name.split('.')[0] not in pick:
                bpy.data.objects.remove(o)
        meshes = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(p[i] for p in pts) for i in range(3)))
    hi = Vector((max(p[i] for p in pts) for i in range(3)))
    m = (Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(lean), 4, 'Y') @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(scale, 4)
         @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
    placed = [(o, m @ o.matrix_world) for o in meshes]
    for o, w in placed:
        o.parent = None
        o.matrix_world = w
    if tint:
        for o in meshes:
            for s in o.material_slots:
                p = s.material.node_tree.nodes.get('Principled BSDF')
                k = p.inputs['Base Color'].links
                if not k:
                    continue
                mul = s.material.node_tree.nodes.new('ShaderNodeVectorMath')
                mul.operation = 'MULTIPLY'
                mul.inputs[1].default_value = tint
                src = k[0].from_socket
                s.material.node_tree.links.new(src, mul.inputs[0])
                s.material.node_tree.links.new(mul.outputs[0], p.inputs['Base Color'])


# --- the shell -------------------------------------------------------------------------------------------------
wall = material('wall', L['wall'], L['wt'], 0.45, 0.9, 0.25) if LOOK != 'b' else material('wall', None, (0.80, 0.79, 0.76), rough=0.9)
floor = material('floor', L['floor'], L['ft'], 0.5, 0.45, 0.2, rot=0 if LOOK == 'b' else math.pi / 2)
wood = material('wood', L['wood'], L['wood_t'], 0.9, 0.4, 0.08)
paint = material('paint', None, (0.62, 0.61, 0.58) if LOOK == 'b' else (0.10, 0.13, 0.12) if LOOK == 'a' else (0.42, 0.31, 0.23), rough=0.45)
ceiling = material('ceiling', None, tuple(min(0.8, c * 0.6) for c in L['wt']) if LOOK != 'b' else (0.8, 0.8, 0.79), rough=0.95)

box('floor', (W, S, -0.1), (E, N + 2.5, 0), floor, 0)
box('ceiling', (W, S, H), (E, N, H + 0.1), ceiling, 0)
box('wall_w', (W - 0.2, S, 0), (W, N, H), wall, 0)
box('wall_e', (E, S, 0), (E + 0.2, N + 2.5, H), wall, 0)
box('wall_s', (W, S - 0.2, 0), (E, S, H), wall, 0)
# The wall in front, with a window and a door.
WIN = (-0.62, 0.92, 0.82, 2.18)
DOOR = (1.38, 2.2, 0, 2.06)
D = 0.22
for a, b in (((W, N, 0), (WIN[0], N + D, H)), ((WIN[0], N, 0), (WIN[1], N + D, WIN[2])), ((WIN[0], N, WIN[3]), (WIN[1], N + D, H)),
             ((WIN[1], N, 0), (DOOR[0], N + D, H)), ((DOOR[0], N, DOOR[3]), (DOOR[1], N + D, H)), ((DOOR[1], N, 0), (E, N + D, H))):
    box('wall_n', a, b, wall, 0)
for lo, hi in (((W, N - 0.015, 0), (DOOR[0] - 0.07, N, 0.09)), ((W, S, 0), (W + 0.015, N, 0.09)), ((E - 0.015, S, 0), (E, N, 0.09))):
    box('skirting', lo, hi, paint)
# Window: frame, a bar, a deep sill. Faces that lie exactly in one another render black, so in B they part a little.
T = 0.004 if LOOK == 'b' else 0
for i, (lo, hi) in enumerate((((WIN[0], WIN[2]), (WIN[1], WIN[2] + 0.06)), ((WIN[0], WIN[3] - 0.06), (WIN[1], WIN[3])), ((WIN[0], WIN[2]), (WIN[0] + 0.06, WIN[3])),
               ((WIN[1] - 0.06, WIN[2]), (WIN[1], WIN[3])), (((WIN[0] + WIN[1]) / 2 - 0.035, WIN[2]), ((WIN[0] + WIN[1]) / 2 + 0.035, WIN[3])),
               ((WIN[0], 1.78), (WIN[1], 1.82)))):
    box('window', (lo[0], N + 0.10 - T * i / 2, lo[1]), (hi[0], N + 0.16 - T * i / 2, hi[1]), paint)
box('sill', (WIN[0] - 0.05, N - 0.10, WIN[2] - 0.035), (WIN[1] + 0.05, N + 0.12, WIN[2] + T), wood)
# Door: frame, leaf half open into the hall, a hall behind it.
for lo, hi in (((DOOR[0] - 0.07, 0), (DOOR[0] + T, DOOR[3] + 0.07)), ((DOOR[1] - T, 0), (DOOR[1] + 0.07, DOOR[3] + 0.07)), ((DOOR[0], DOOR[3] - T), (DOOR[1], DOOR[3] + 0.07))):
    box('door_frame', (lo[0], N - 0.025, lo[1]), (hi[0], N + D + T, hi[1]), paint)
leaf = [box('door', (0, -0.02, 0.01), (0.81, 0.02, 2.05), paint)]
for z0, z1 in ((0.2, 0.9), (1.05, 1.9)):
    for s in (-1, 1):
        leaf.append(box('door', (0.12, s * 0.02 - 0.008, z0), (0.69, s * 0.02 + 0.008, z1), paint, 0.007))
leaf.append(box('door', (0.72, -0.07, 1.0), (0.78, 0.07, 1.02), material('brass', None, (0.6, 0.42, 0.2), rough=0.3)))
for o in leaf:
    o.matrix_world = Matrix.Translation((DOOR[1], N + D - 0.03, 0)) @ Matrix.Rotation(math.radians(98), 4, 'Z')
# The hall reaches behind the window, where nobody sees it. For light from there it has to be as narrow as it looks.
HALL = DOOR[0] - (0.10 if LAYER in ('overcast', 'evening') else 0.75)
box('hall', (HALL + 0.05, N + 2.4, 0), (E, N + 2.5, H), wall, 0)
box('hall', (HALL, N + D, 0), (HALL + 0.05, N + 2.5, H), wall, 0)
box('hall', (HALL, N, H), (E + 0.2, N + 2.5, H + 0.1), ceiling, 0)

# Curtains: thin cloth that lets light through.
cloth = bpy.data.materials.new('curtain')
cloth.use_nodes = True
n, k = cloth.node_tree.nodes, cloth.node_tree.links
n.clear()
out, add = n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeMixShader')
dif, tra = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeBsdfTranslucent')
dif.inputs[0].default_value = tra.inputs[0].default_value = (*L['curtain'], 1)
add.inputs[0].default_value = 0.55
k.new(dif.outputs[0], add.inputs[1]); k.new(tra.outputs[0], add.inputs[2]); k.new(add.outputs[0], out.inputs[0])
for x0, x1 in ((WIN[0] - 0.28, WIN[0] + 0.14), (WIN[1] - 0.12, WIN[1] + 0.26)):
    v, f, c, r = [], [], 90, 14
    for j in range(r + 1):
        for i in range(c + 1):
            u, t = i / c, j / r
            fold = 0.030 * math.sin(u * 31 + 0.5 * math.sin(t * 3)) + 0.012 * math.sin(u * 71 + t * 2)
            v.append((x0 + (x1 - x0) * (u + 0.02 * math.sin(t * 5 + u * 9)), N - 0.10 + fold * (0.6 + 0.4 * (1 - t)), 0.03 + t * 2.32))
    for j in range(r):
        for i in range(c):
            a = j * (c + 1) + i
            f.append((a, a + 1, a + c + 2, a + c + 1))
    me = bpy.data.meshes.new('curtain')
    me.from_pydata(v, [], f); me.materials.append(cloth); me.shade_smooth()
    scene.collection.objects.link(bpy.data.objects.new('curtain', me))
box('rail', (WIN[0] - 0.35, N - 0.11, 2.345), (WIN[1] + 0.33, N - 0.09, 2.365), paint)

# --- furniture ---------------------------------------------------------------------------------------------------
TABLE = (-0.78, 0.78, 1.12, 1.96, 0.46)
box('tabletop', (TABLE[0], TABLE[2], TABLE[4] - 0.04), (TABLE[1], TABLE[3], TABLE[4]), wood, 0.006)
for x in (TABLE[0] + 0.1, TABLE[1] - 0.15):
    for y in (TABLE[2] + 0.09, TABLE[3] - 0.14):
        box('leg', (x, y, 0), (x + 0.05, y + 0.05, TABLE[4] - 0.04), wood)
rug = material('rug', None, {'a': (0.09, 0.035, 0.03), 'b': (0.60, 0.56, 0.49), 'c': (0.30, 0.20, 0.14)}[LOOK], rough=1.0)
box('rug', (-1.15, 0.75, 0), (0.98, 2.5, 0.014), rug, 0.006)
lathe('side_table', [(0, 0.5), (0.22, 0.5), (0.225, 0.51), (0.22, 0.52), (0, 0.52)], (LAMP.x, LAMP.y, 0), wood)
lathe('side_table', [(0.13, 0), (0.12, 0.02), (0.022, 0.035), (0.02, 0.5)], (LAMP.x, LAMP.y, 0), paint)

if LOOK == 'b':
    model('modern_arm_chair_01', (-1.32, 3.05, 0), 28, 0.85)  # The model is made 1.02 m high; so the seat is at 0.47.
    cushions((-1.32, 3.05, 0), 28)
else:
    model('mid_century_lounge_chair', (-1.32, 3.05, 0), 28, 1.0, tint=(0.8, 0.7, 0.6))
    model('throw_pillows_01', (-1.30, 3.02, 0.46), 28, 0.55)
model('modern_wooden_cabinet', (0.15, 3.62, 0), 0, 0.62)
if LOOK == 'b':
    # Its body is as white as the wall: what stands on it seemed to float. In wood, with a top board, it is a sideboard.
    for o in [o for o in scene.objects if o.name.startswith('modern_wooden_cabinet_body')]:
        o.data.materials.clear()
        o.data.materials.append(wood)
    box('board', (-0.635, 3.435, 0.420), (0.935, 3.775, 0.445), wood, 0.004)
    box('plinth', (-0.55, 3.50, 0), (0.85, 3.76, 0.105), wood)
    box('back', (-0.55, 3.72, 0.1), (0.85, 3.76, 0.421), wood)
    for x in (WIN[0] - 0.30, WIN[1] + 0.28):
        box('bracket', (x - 0.008, N - 0.10, 2.345), (x + 0.008, N, 2.36), paint, 0)
model('potted_plant_01', (-2.1, 3.45, 0), 20, 1.05)
model('potted_plant_04', (0.72, 3.88, 0.82 + T), 0, 1.0)
if LOOK != 'b':
    model('ceramic_vase_03', (-0.40, 3.90, 0.82), 0, 0.7)
BACK = 0.019 if LOOK == 'b' else 0  # In B the picture touches the wall.
model('hanging_picture_frame_01', (-1.86, 3.87 + BACK, 1.18), 0, 1.0)
if LOOK != 'b':  # In B this piece of wall is kept free for the light that lives on it.
    model('hanging_picture_frame_02', (-1.22, 3.87, 1.36), 0, 0.8)
# The frames come empty: quiet prints of our own, bands like a horizon.
for x, z, w, h in ((-1.86, 1.60, 0.50, 0.74), (-1.22, 1.56, 0.50, 0.29))[:1 if LOOK == 'b' else 2]:
    box('print', (x - w / 2, 3.845 + BACK, z - h / 2), (x + w / 2, 3.858 + BACK, z + h / 2), material('paper', None, (0.72, 0.68, 0.60) if LOOK != 'a' else (0.25, 0.23, 0.18), rough=0.9), 0)
    for i in range(5):
        c = [(0.20, 0.30, 0.33), (0.45, 0.42, 0.33), (0.55, 0.30, 0.18), (0.16, 0.20, 0.18), (0.62, 0.55, 0.42)][i]
        y = z - h * 0.32 + i * h * 0.10
        box('print', (x - w * 0.36, 3.842 + BACK, y), (x + w * 0.36, 3.847 + BACK, y + h * (0.03 + 0.012 * i)), material('ink', None, c if LOOK != 'a' else tuple(q * 0.5 for q in c), rough=0.9), 0)
model('book_encyclopedia_set_01', (0.35, 3.6, 0.445 if LOOK == 'b' else 0.42), 0, 0.9)
model('jug_01', (-0.62, 1.84, 0.46), 40, 0.75)
model('wooden_bowl_01', (0.60, 1.80, 0.46), 0, 0.7)
if LOOK == 'b':
    guitar.lean_on(guitar.build(ASSETS), E - 0.001, 3.27, 25, 15)
else:
    model('wicker_basket_01', (2.08, 2.85, 0), 10, 0.9)
    model('Ukulele_01', (2.2, 3.3, 0), -70, 1.0)
model('wooden_stool_01', (2.1, 2.3, 0), 15, 0.9)

# --- the lamp ------------------------------------------------------------------------------------------------------
clay = material('clay', None, {'a': (0.10, 0.17, 0.16), 'b': (0.55, 0.60, 0.58), 'c': (0.33, 0.17, 0.10)}[LOOK], rough=0.25)
lathe('lamp_foot', [(0, 0), (0.075, 0), (0.085, 0.01), (0.10, 0.06), (0.112, 0.12), (0.10, 0.19), (0.06, 0.25), (0.03, 0.285), (0.022, 0.31), (0.022, 0.36)], LAMP, clay)
shade = cloth.copy()
shade.name = 'shade'
for q in shade.node_tree.nodes:
    if q.type in ('BSDF_DIFFUSE', 'BSDF_TRANSLUCENT'):
        q.inputs[0].default_value = (0.86, 0.82, 0.74, 1)
lathe('shade', [(0.195 - 0.055 * (i / 12) ** 1.3, 0.345 + 0.25 * i / 12) for i in range(13)], LAMP, shade, 96)

# --- light ---------------------------------------------------------------------------------------------------------
world = bpy.data.worlds.new('world')
scene.world = world
world.use_nodes = True
n, k = world.node_tree.nodes, world.node_tree.links
bg = n['Background']
bg.inputs[1].default_value = 0
if LAYER == 'day':
    hdri, turn, power, tint = {'a': ('evening_road_01', 200, 0.32, (0.42, 0.75, 1.0)), 'b': ('tree_lined_driveway', 90, 2.6, (1, 1, 1)),
                               'c': ('suburban_field_01', 200, 1.1, (1.0, 0.80, 0.60))}[LOOK]
    path = f'{ASSETS}/hdri/{hdri}.hdr'
    e, c, m, t = n.new('ShaderNodeTexEnvironment'), n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'), n.new('ShaderNodeVectorMath')
    e.image = bpy.data.images.load(path)
    m.inputs['Rotation'].default_value = (0, 0, math.radians(turn))
    t.operation = 'MULTIPLY'
    t.inputs[1].default_value = tint
    k.new(c.outputs['Generated'], m.inputs[0]); k.new(m.outputs[0], e.inputs[0]); k.new(e.outputs[0], t.inputs[0]); k.new(t.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = power
if LAYER == 'overcast':
    # Grey above, brightest overhead, and the dark green of the meadow below.
    c, sep, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.49, (0.07, 0.085, 0.05, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.51, (0.62, 0.70, 0.80, 1)
    ramp.color_ramp.elements.new(1.0).color = (1.0, 1.08, 1.18, 1)
    half = n.new('ShaderNodeMapRange')
    half.inputs['From Min'].default_value = -1
    k.new(c.outputs['Generated'], sep.inputs[0]); k.new(sep.outputs[2], half.inputs[0]); k.new(half.outputs[0], ramp.inputs[0]); k.new(ramp.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 2.0


def light(kind, at, aim, energy, colour, **more):
    d = bpy.data.lights.new(kind.lower(), kind)
    d.energy, d.color = energy, colour
    for key, value in more.items():
        setattr(d, key, value)
    o = bpy.data.objects.new(d.name, d)
    o.location = at
    o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)
    return o


# Where the low sun stands: degrees to the right and up. The same numbers stand in src/licht/hours.ts.
EVENING = (9, 11)
if LAYER == 'evening':
    a, b = (math.radians(q) for q in EVENING)
    light('SUN', (math.sin(a) * math.cos(b), math.cos(a) * math.cos(b), math.sin(b)), (0, 0, 0), 7, (1, 1, 1), angle=0.012)
if LAYER in ('day', 'overcast'):
    portal = light('AREA', ((WIN[0] + WIN[1]) / 2, N + 0.24, 1.5), ((WIN[0] + WIN[1]) / 2, 0, 1.5), 1, (1, 1, 1), shape='RECTANGLE', size=1.54, size_y=1.36)
    portal.data.cycles.is_portal = True
    hall = {'a': (9, (1.0, 0.50, 0.18)), 'b': (26, (1, 0.97, 0.92)), 'c': (16, (1.0, 0.72, 0.42))}[LOOK]
    light('AREA', (1.5, N + 1.6, 2.5), (1.6, N + 1.2, 0), *hall, size=0.7)
    sun = {'b': (7.0, (1, 0.93, 0.82), (0.15, 3.9, 1.95), (0.06, 1.5, 0.46)), 'c': (5.0, (1, 0.62, 0.32), (0.75, 3.9, 1.75), (-1.2, 1.2, 0.2))}.get(LOOK)
    if sun and LAYER == 'day':
        light('SUN', sun[2], sun[3], sun[0], sun[1], angle=0.012)
    # The part of the home behind the person: a weak, wide light, as from another window.
    fill = {'a': (1.2, (0.4, 0.75, 0.9)), 'b': (38, (0.95, 0.98, 1)), 'c': (9, (1, 0.86, 0.72))}[LOOK]
    light('AREA', (-0.4, S + 0.1, 2.0), (0, 3, 0.8), *fill, size=2.6)
if LAYER == 'lamp':
    light('POINT', LAMP + Vector((0, 0, 0.45)), (0, 0, 0), 14, (1, 1, 1), shadow_soft_size=0.035)

os.makedirs(OUT, exist_ok=True)

if LAYER == 'geometry':
    # Position (mm), normal and one byte per vertex that says which thing it belongs to. Axes as in three.js.
    KIND = {'tabletop': 1, 'leg': 1, 'floor': 2, 'rug': 3, 'shade': 4, 'lamp_foot': 5, 'wall_n': 6, 'wall_w': 6, 'wall_e': 6, 'door': 7, 'curtain': 8}
    # Thinner than the millimetres the browser counts in: these it sees painted on what lies behind them.
    FINE = {'string', 'fret', 'dot'}
    P, NR, K, I, base = [], [], [], [], 0
    dep = bpy.context.evaluated_depsgraph_get()
    for o in [o for o in scene.objects if o.type == 'MESH' and o.name.split('.')[0] not in FINE]:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        if tris > 9000:
            d = o.modifiers.new('less', 'DECIMATE')
            d.ratio = max(9000 / tris, 0.12)
        dep.update()
        me = o.evaluated_get(dep).to_mesh()
        me.transform(o.matrix_world)
        me.calc_loop_triangles()
        nt = len(me.loop_triangles)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co)
        lv = np.empty(nt * 3, 'i4'); me.loop_triangles.foreach_get('vertices', lv)
        nn = np.empty(nt * 9, 'f4'); me.loop_triangles.foreach_get('split_normals', nn)
        data = np.concatenate([co.reshape(-1, 3)[lv], nn.reshape(-1, 3)], 1)
        q = np.concatenate([np.round(data[:, :3] * 1000), np.round(data[:, 3:] * 127)], 1).astype('i2')
        u, inv = np.unique(q, axis=0, return_inverse=True)
        P.append(u[:, [0, 2, 1]] * [1, 1, -1]); NR.append(u[:, [3, 5, 4]] * [1, 1, -1])
        K.append(np.full(len(u), KIND.get(o.name.split('.')[0], 0))); I.append(inv.reshape(-1) + base); base += len(u)
    P, NR, K, I = np.concatenate(P).astype('<i2'), np.concatenate(NR).astype('i1'), np.concatenate(K).astype('u1'), np.concatenate(I).astype('<u4')
    with open(f'{OUT}/room.bin', 'wb') as f:
        f.write(np.array([len(P), len(I)], '<u4').tobytes() + I.tobytes() + P.tobytes() + NR.tobytes() + K.tobytes())
    print('geometry', len(P), len(I) // 3)
    sys.exit()

if LAYER == 'albedo':
    # The colour of the things without any light: each one glows in its own colour.
    for m in bpy.data.materials:
        if not m.node_tree:
            continue
        n, k = m.node_tree.nodes, m.node_tree.links
        out = next((q for q in n if q.type == 'OUTPUT_MATERIAL'), None)
        src = next((q for q in n if q.type in ('BSDF_PRINCIPLED', 'BSDF_DIFFUSE')), None)
        if not out or not src:
            continue
        glow = n.new('ShaderNodeEmission')
        if src.inputs[0].links:
            k.new(src.inputs[0].links[0].from_socket, glow.inputs[0])
        else:
            glow.inputs[0].default_value = src.inputs[0].default_value
        k.new(glow.outputs[0], out.inputs[0])

cam = bpy.data.cameras.new('eye')
eye = bpy.data.objects.new('eye', cam)
eye.location, eye.rotation_euler = EYE, (math.pi / 2, 0, 0)
scene.collection.objects.link(eye)
scene.camera = eye
cam.type = 'PANO'
where = cam if hasattr(cam, 'panorama_type') else cam.cycles
where.panorama_type = 'EQUIRECTANGULAR'
for key, value in zip(('longitude_min', 'longitude_max', 'latitude_min', 'latitude_max'), VIEW):
    setattr(where, key, math.radians(value))
r = scene.render
r.engine = 'CYCLES'
r.resolution_x, r.resolution_y = WIDTH, round(WIDTH * (VIEW[3] - VIEW[2]) / (VIEW[1] - VIEW[0]))
r.threads_mode, r.threads = 'FIXED', int(os.environ.get('THREADS', 10))
c = scene.cycles
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = SAMPLES, True, 0.03
c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
c.max_bounces, c.diffuse_bounces, c.sample_clamp_indirect = 8, 5, 6
c.caustics_reflective = c.caustics_refractive = False
r.image_settings.file_format = 'OPEN_EXR_MULTILAYER' if hasattr(r.image_settings, 'media_type') is False else r.image_settings.file_format
if hasattr(r.image_settings, 'media_type'):
    r.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'
r.filepath = f'{OUT}/{LOOK}_{LAYER}.exr'
bpy.ops.render.render(write_still=True)
