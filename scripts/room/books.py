"""
The books on the sideboard of B, each on its own, and the sideboard and wall around them, sharper than the rest of the room.

  python books.py <folder with assets> <out> <job> [samples] [pixels per degree]

room.py builds the room; its set of books is left out and a row of our own order stands there instead: 16 volumes of the
same set and four books of ours, which the browser draws itself. What cannot be seen from the eyes, but is needed once a
book has moved, comes from rendering things that cast their shadow without being seen:

  room_day, room_lamp, room_albedo   sideboard and wall; the whole row only casts its shadow
  row_day, row_lamp, row_albedo      the volumes; our four books only cast theirs
  ..._overcast, ..._evening          the same for the weather in the window, where room.py knows these layers
  open_room, open_row                day once more, with an open book leaning in front of the row, for its shadow alone
  probe_day, probe_lamp              a white ball in front of the row: the light that reaches it from every side
  geometry                           books.bin (the volumes) and row.json (where our books stand)
"""
import json
import math
import os
import sys

ASSETS, OUT, JOB = sys.argv[1:4]
SAMPLES = sys.argv[4] if len(sys.argv) > 4 else '24'
DENSITY = float(sys.argv[5]) if len(sys.argv) > 5 else 62
# Degrees seen from the eyes: left, right, down, up. They also stand in src/licht/books/light.ts.
ROOM, ROW, BALL = (-15, 18, -19.5, -3), (1.5, 11.5, -13.5, -7.5), (4, 9, -12.5, -7.5)
WHAT, LAYER = (JOB.split('_') + ['day'])[:2]
LAYER = 'day' if WHAT == 'open' else LAYER
SEEN = {'room': ROOM, 'row': ROW, 'open': ROOM if JOB == 'open_room' else ROW, 'probe': BALL}.get(WHAT, ROOM)

HERE = os.path.dirname(os.path.abspath(__file__))
__file__ = f'{HERE}/room.py'
code = open(__file__).read()
for old, new in (('VIEW = (-64, 52, -50, 34)', f'VIEW = {SEEN}'), ("model('book_encyclopedia_set_01'", "0 and model('book_encyclopedia_set_01'"),
                 ("if LAYER == 'geometry':", 'if False:'), ('bpy.ops.render.render(write_still=True)', '')):
    assert old in code, old
    code = code.replace(old, new)
sys.argv = ['room.py', ASSETS, OUT, 'b', 'geometry' if JOB == 'geometry' else LAYER, SAMPLES, str(round((SEEN[1] - SEEN[0]) * DENSITY))]
exec(compile(code, __file__, 'exec'))

BOARD, FRONT, LEFT = 0.445, 3.5265, 0.158
# Thickness, height and depth of our books, and the order they stand in between the volumes.
OURS = {'grimm': (0.036, 0.222, 0.150), 'eichendorff': (0.027, 0.200, 0.132), 'rilke': (0.024, 0.206, 0.136), 'morgenstern': (0.025, 0.194, 0.130)}
ORDER = [2, 3, 4, 'eichendorff', 5, 6, 7, 8, 'grimm', 9, 10, 11, 12, 'rilke', 14, 16, 18, 'morgenstern', 19, 20]

before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=f'{ASSETS}/book_encyclopedia_set_01/book_encyclopedia_set_01.gltf')
bpy.context.view_layer.update()
volumes = {int(o.name.split('book')[-1][:2]): o for o in bpy.data.objects if o not in before and o.type == 'MESH'}
volumes = {k: o for k, o in volumes.items() if k in ORDER or bpy.data.objects.remove(o)}
row, ours, places, x = [], [], {}, LEFT
for who in ORDER:
    if isinstance(who, int):
        o = volumes[who]
        w = Matrix.Scale(0.9, 4) @ o.matrix_world
        pts = [w @ Vector(c) for c in o.bound_box]
        lo, hi = (Vector([f(p[i] for p in pts) for i in range(3)]) for f in (min, max))
        o.parent = None
        o.matrix_world = Matrix.Translation((x - lo.x, FRONT - lo.y, BOARD - lo.z)) @ w
        row.append(o)
        x += hi.x - lo.x + 0.0006
    else:
        t, h, d = OURS[who]
        ours.append(box(f'our_{who}', (x, FRONT, BOARD), (x + t, FRONT + d, BOARD + h), material(who, None, (0.4, 0.36, 0.3), rough=0.9), 0.002))
        places[who] = dict(x=round(x + t / 2, 5), t=t, h=h, d=d)
        x += t + 0.0008
print('row', LEFT, x)

if JOB == 'geometry':
    P, NR, I, base = [], [], [], 0
    dep = bpy.context.evaluated_depsgraph_get()
    for o in row:
        d = o.modifiers.new('less', 'DECIMATE')
        d.ratio = 0.25
        dep.update()
        me = o.evaluated_get(dep).to_mesh()
        me.transform(o.matrix_world)
        me.calc_loop_triangles()
        nt = len(me.loop_triangles)
        co, lv, nn = np.empty(len(me.vertices) * 3, 'f4'), np.empty(nt * 3, 'i4'), np.empty(nt * 9, 'f4')
        me.vertices.foreach_get('co', co)
        me.loop_triangles.foreach_get('vertices', lv)
        me.loop_triangles.foreach_get('split_normals', nn)
        # Tenths of a millimetre, from the corner of the row: the set is fine and is seen from near.
        at = (co.reshape(-1, 3)[lv] - [LEFT, FRONT, BOARD]) * 10000
        u, inv = np.unique(np.concatenate([np.round(at), np.round(nn.reshape(-1, 3) * 127)], 1).astype('i2'), axis=0, return_inverse=True)
        P.append(u[:, [0, 2, 1]] * [1, 1, -1]); NR.append(u[:, [3, 5, 4]] * [1, 1, -1]); I.append(inv.reshape(-1) + base); base += len(u)
    P, NR, I = np.concatenate(P).astype('<i2'), np.concatenate(NR).astype('i1'), np.concatenate(I).astype('<u2' if base < 65536 else '<u4')
    assert base < 65536
    with open(f'{OUT}/books.bin', 'wb') as f:
        f.write(np.array([len(P), len(I)], '<u4').tobytes() + P.tobytes() + I.tobytes() + NR.tobytes())
    json.dump(dict(left=LEFT, right=round(x, 5), front=-FRONT, board=BOARD, books=places), open(f'{OUT}/row.json', 'w'))
    print('books', len(P), len(I) // 3)
    sys.exit()

hidden = {'room': row + ours, 'row': ours, 'open': ours + (row if JOB == 'open_room' else []), 'probe': ours}[WHAT]
if WHAT == 'open':
    # Two halves as thick as boards and leaves are enough for a shadow. The same pose as the open book in src/licht/books/pose.ts:
    # it leans back 18 degrees with its foot on the board and its back at the row; the halves are lifted by 4 and 7 degrees.
    halves = []
    for s in (-1, 1):
        h = box('half', (0.002, -0.012, 0), (0.138, 0.003, 0.206), ours[0].data.materials[0], 0)
        turn = -4 if s > 0 else 7
        side = Matrix.Scale(s, 4, (1, 0, 0))
        foot = FRONT - 0.0041 - 0.206 * math.sin(math.radians(18))
        h.matrix_world = Matrix.Translation((0.42, foot, BOARD)) @ Matrix.Rotation(math.radians(-18), 4, 'X') @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ side
        halves.append(h)
    hidden += halves
for o in hidden:
    o.visible_camera = False
if WHAT == 'probe':
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.09, location=(0.42, 3.38, 0.60))
    ball = bpy.context.object
    bpy.ops.object.shade_smooth()
    ball.data.materials.append(material('white', None, (0.8, 0.8, 0.8), rough=1))
    ball.visible_diffuse = ball.visible_glossy = ball.visible_shadow = ball.visible_transmission = False
r.filepath = f'{OUT}/{JOB}.exr'
bpy.ops.render.render(write_still=True)
