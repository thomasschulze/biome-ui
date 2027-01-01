"""
Makes the two cushions in the armchair of sketch B and keeps them for room.py.

  python cushions.py <folder with assets> <out.npz>

Each one is two square pieces of cloth sewn at the edge and filled, so thin corners and folds come from a cloth
simulation and not from a drawing. Then it is put into the chair: pushed down onto the seat and back against what it
leans on, a little too far, and dented by as much. Coordinates are those of the chair: x to its side, y to its back,
z up, in metres, its foot in the origin.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree

ASSETS, OUT = sys.argv[1:3]
CHAIR = 0.85  # The same number stands in room.py.
FRAMES = 30
N = 40
SEAT, BACK = 0.034, 0.022  # How deep a cushion is pressed into the seat and into what is behind it.
# side, pressure of the filling, place on the seat from left to right, lean, roll, turn in degrees
CUSHIONS = {
    'linen': (0.45, 1.6, -0.045, -25, 2.5, 2),
    'wool': (0.40, 1.5, 0.070, -31, -6, -7),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, FRAMES
scene.gravity = (0, 0, -1.5)
rnd = np.random.default_rng(7)
bpy.ops.import_scene.gltf(filepath=f'{ASSETS}/modern_arm_chair_01/modern_arm_chair_01.gltf')
bpy.context.view_layer.update()
chair = [o for o in scene.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in chair for c in o.bound_box]
lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
place = Matrix.Scale(CHAIR, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))
V, F = [], []
for o in chair:
    F += [[i + len(V) for i in p.vertices] for p in o.data.polygons]
    V += [place @ o.matrix_world @ v.co for v in o.data.vertices]
    bpy.data.objects.remove(o)
seat = BVHTree.FromPolygons(V, F)


def sewn(name, side, filling, n=N):
    """A filled cover on its own, upright, its front to -y. The first (n + 1)² points are the front with the seam."""
    v, f, uv, at = [], [], [], {}
    wave = rnd.uniform(-1, 1, (2, 5, 5))
    for s in (1, -1):
        for j in range(n + 1):
            for i in range(n + 1):
                if s < 0 and (i in (0, n) or j in (0, n)):
                    continue
                at[s, i, j] = len(v)
                a, b = i / n * 2 - 1, j / n * 2 - 1
                soft = (1 - a * a) * (1 - b * b)
                # Cloth is never quite even: without this all folds would come out mirrored.
                odd = sum(wave[(s + 1) // 2, p, q] * math.sin((p + 1) * 1.7 * a + q) * math.cos((q + 1) * 1.6 * b + p) for p in range(5) for q in range(5))
                v.append((a * side / 2, -s * 0.03 * soft + 0.005 * odd * soft, b * side / 2))
                uv.append((i / n * side, j / n * side))
    get = lambda s, i, j: at.get((s, i, j), at[1, i, j])
    for s in (1, -1):
        for j in range(n):
            for i in range(n):
                q = [get(s, i, j), get(s, i + 1, j), get(s, i + 1, j + 1), get(s, i, j + 1)]
                f.append(q if s > 0 else q[::-1])
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    hold = o.vertex_groups.new(name='hold')
    hold.add([at[1, n // 2, n // 2]], 1, 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.vertex_group_mass = 'hold'
    s.quality, s.mass, s.air_damping = 6, 0.0003, 3
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness, s.bending_stiffness = 9, 0.15
    s.tension_damping = s.compression_damping = 12
    s.bending_damping = 2
    s.use_pressure, s.uniform_pressure_force = True, filling
    m.collision_settings.use_collision = False
    for frame in range(1, FRAMES + 1):
        scene.frame_set(frame)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    p = np.array([q.co for q in me.vertices])
    bpy.data.objects.remove(o)
    p -= (p.min(0) + p.max(0)) / 2
    return p, np.array(f), np.array(uv), [get(-1, i, j) for j in range(n + 1) for i in range(n + 1)]


def blur(a, times):
    for _ in range(times):
        a = np.pad(a, 1, 'edge')
        a = (a[1:-1, 1:-1] * 2 + a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:]) / 6
    return a


def into(tree, p, way, far=0.3):
    """How deep each point is inside, seen along `way`; negative is the gap. The seat itself does not count."""
    hits = (tree.ray_cast(Vector(q) - way * far, way) for q in p)
    return np.array([far - h[3] if h[0] and q[2] > 0.5 else -1 for h, q in zip(hits, p)])


def floor(p):
    """The height of the seat under each point, also where the back of the chair hangs over it."""
    return np.array([(seat.ray_cast(Vector((q[0], min(q[1], 0.09), 0.535)), Vector((0, 0, -1)))[0] or Vector((0, 0, 0))).z for q in p])


out, behind = {}, seat
for name, (side, filling, x, *turn) in CUSHIONS.items():
    p, f, uv, rear = sewn(name, side, filling)
    # The filling sinks a little.
    low = p[:, 2] / side
    p[:, 1] *= 1 - 0.28 * low
    p[:, 2] -= 0.010 * np.cos(low * math.pi) * (low > -0.5)
    r = np.array(Euler([math.radians(q) for q in turn], 'XYZ').to_matrix())
    p = p @ r.T + (x, -0.10, 0.75)
    way = Vector((r[0, 1], r[1, 1], 0)).normalized()
    for _ in range(4):
        p[:, 2] -= (p[:, 2] - floor(p)).min() + SEAT
        p[:, 1] += -into(behind, p[rear], way).max() + BACK
    # Dents: the back of it takes the shape of what it leans on, the front follows by half, all of it softly.
    deep = np.clip(into(behind, p[rear], way), 0, 0.06).reshape(N + 1, N + 1)
    follow = blur(deep, 12) * 0.5
    front = np.arange((N + 1) ** 2)
    inner = np.setdiff1d(rear, front)
    push = np.zeros(len(p))
    push[rear] = np.maximum(deep, blur(deep, 5)).reshape(-1)
    seam = np.intersect1d(rear, front)
    keep = push[seam]
    push[front] = follow.reshape(-1)
    push[seam] = np.maximum(keep, push[seam])
    p -= push[:, None] * np.array(way)
    under = np.clip(floor(p) - p[:, 2], 0, 1)
    p[:, 2] += under
    print(name, 'from', p.min(0).round(3), 'to', p.max(0).round(3), 'thick', round(float(np.ptp((p - p.mean(0)) @ r[:, 1])), 3),
          'on the seat', int((under > 0).sum()), 'leaning', int((deep > 0).sum()), 'of', len(p),
          'left inside', into(behind, p[inner], way).max().round(4), 'seat gap', (p[:, 2] - floor(p)).min().round(4))
    out |= {f'{name}_points': p.astype('f4'), f'{name}_faces': f.astype('i4'), f'{name}_uv': uv.astype('f4')}
    # The next one leans on this one.
    F += (f + len(V)).tolist()
    V += [Vector(q) for q in p]
    behind = BVHTree.FromPolygons(V, F)
np.savez_compressed(OUT, **out)
