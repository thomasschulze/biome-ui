"""
Lets two cushions fall into the armchair of sketch B and keeps how they come to rest.

  python cushions.py <folder with assets> <out.npz>

Each one is two square pieces of cloth sewn at the edge and filled, so folds, dents and thin corners come from the
cloth and not from a drawing. room.py puts the result into the chair; coordinates are those of the chair: x to its
side, y to its back, z up, in metres, its foot in the origin.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ASSETS, OUT = sys.argv[1:3]
CHAIR = 0.85  # The same number stands in room.py.
FRAMES = 90
# side, middle when it starts, tilt back, roll, turn (degrees), pressure of the filling
CUSHIONS = {
    'linen': (0.45, (-0.060, -0.030, 0.715), -16, 4, 3, 1.7),
    'wool': (0.40, (0.095, -0.275, 0.690), -24, -8, -12, 1.6),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, FRAMES
bpy.ops.import_scene.gltf(filepath=f'{ASSETS}/modern_arm_chair_01/modern_arm_chair_01.gltf')
bpy.context.view_layer.update()
chair = [o for o in scene.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in chair for c in o.bound_box]
lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
place = Matrix.Scale(CHAIR, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))
for o in chair:
    o.data.transform(place @ o.matrix_world)
    o.parent, o.matrix_world = None, Matrix()
    o.modifiers.new('less', 'DECIMATE').ratio = 0.35
    o.modifiers.new('hit', 'COLLISION')
    o.collision.thickness_outer, o.collision.cloth_friction = 0.003, 12


def cushion(name, side, at, tilt, roll, turn, filling, n=36):
    v, f, uv, top = [], [], [], {}
    for s in (1, -1):
        for j in range(n + 1):
            for i in range(n + 1):
                edge = i in (0, n) or j in (0, n)
                if s < 0 and edge:
                    continue
                top[s, i, j] = len(v)
                a, b = i / n * 2 - 1, j / n * 2 - 1
                # Sides of a sewn cover run in a little between the corners.
                x, z = a * (1 - 0.035 * (1 - b * b)), b * (1 - 0.035 * (1 - a * a))
                v.append((x * side / 2, -s * 0.022 * (1 - a * a) * (1 - b * b), z * side / 2))
                uv.append((i / n * side, j / n * side))
    at_ = lambda s, i, j: top.get((s, i, j), top[1, i, j])
    for s in (1, -1):
        for j in range(n):
            for i in range(n):
                q = [at_(s, i, j), at_(s, i + 1, j), at_(s, i + 1, j + 1), at_(s, i, j + 1)]
                f.append(q if s > 0 else q[::-1])
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.transform(Matrix.Translation(at) @ Euler([math.radians(q) for q in (tilt, roll, turn)], 'XYZ').to_matrix().to_4x4())
    m = o.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality, s.mass, s.air_damping = 8, 0.00030, 3.0
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness, s.bending_stiffness = 9, 0.55
    s.tension_damping = s.compression_damping = 12
    s.bending_damping = 2
    s.use_pressure, s.uniform_pressure_force = True, filling
    c = m.collision_settings
    c.collision_quality, c.distance_min, c.friction = 5, 0.004, 12
    c.use_self_collision, c.self_distance_min = True, 0.003
    o.modifiers.new('hit', 'COLLISION')
    o.collision.thickness_outer, o.collision.cloth_friction = 0.003, 12
    return o, np.array(f), np.array(uv)


made = {name: cushion(name, *how) for name, how in CUSHIONS.items()}
out = {}
for frame in range(1, FRAMES + 1):
    scene.frame_set(frame)
    if frame in (FRAMES - 10, FRAMES):
        dep = bpy.context.evaluated_depsgraph_get()
        for name, (o, f, uv) in made.items():
            me = o.evaluated_get(dep).to_mesh()
            p = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get('co', p)
            p = p.reshape(-1, 3)
            if frame == FRAMES:
                print(name, 'moved', np.abs(p - out[name]).max(), 'from', p.min(0), 'to', p.max(0))
            out[name] = p
np.savez_compressed(OUT, **{f'{k}_{part}': a.astype(t) for k, (_, f, uv) in made.items() for part, a, t in (('points', out[k], 'f4'), ('faces', f, 'i4'), ('uv', uv, 'f4'))})
