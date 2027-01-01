"""
A full-size steel-string guitar for the room of sketch B, 1.03 m long, built from the usual measures of such guitars:
scale 645 mm, body 500 x 388 x 105 mm with 14 frets clear of it, nut 44 mm, 20 frets, three pegs on each side.

Its own coordinates: x to its right as one looks at it, y into the body, z from the bottom to the head, in metres.
The wood is the oak and walnut veneer of Poly Haven (CC0), stretched along the grain.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SCALE = 0.645
NUT = 0.858
SADDLE = NUT - SCALE
HOLE, HOLE_R = 0.345, 0.050
DEPTH = 0.105
END = 0.408  # Where the fingerboard ends on the body.
HEAD = 0.172
TILT = math.radians(13)
HALF = [(0, 0), (0.065, 0.007), (0.137, 0.037), (0.183, 0.092), (0.194, 0.150), (0.177, 0.215), (0.146, 0.270), (0.131, 0.312), (0.134, 0.352),
        (0.144, 0.395), (0.143, 0.437), (0.120, 0.475), (0.075, 0.495), (0.03, 0.500)]


def spline(points, count):
    """A closed smooth line through the points, evenly spaced."""
    p = np.array(points, float)
    n = len(p)
    line = []
    for i in range(n):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        for t in np.linspace(0, 1, 24, endpoint=False):
            line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    line = np.array(line + line[:1])
    way = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    at = np.linspace(0, way[-1], count, endpoint=False)
    return np.stack([np.interp(at, way, line[:, k]) for k in (0, 1)], 1)


def fret(i):
    return NUT - SCALE * (1 - 2 ** (-i / 12))


def half_width(z):
    """Half of the fingerboard: 44 mm at the nut, 56 mm at its end."""
    return 0.022 + (NUT - z) / (NUT - END) * 0.006


def wood(name, image, size, tint, rough, turned=False):
    """Veneer whose grain runs along v; `size` is how many metres one picture covers across and along it."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, k = m.node_tree.nodes, m.node_tree.links
    p = n['Principled BSDF']
    p.inputs['Roughness'].default_value = rough
    uv, mp, im, mul = n.new('ShaderNodeUVMap'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexImage'), n.new('ShaderNodeVectorMath')
    mp.inputs['Scale'].default_value = (1 / size[0], 1 / size[1], 1)
    mp.inputs['Rotation'].default_value = (0, 0, math.pi / 2 if turned else 0)
    im.image = bpy.data.images.load(image, check_existing=True)
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = tint
    k.new(uv.outputs[0], mp.inputs[0])
    k.new(mp.outputs[0], im.inputs[0])
    k.new(im.outputs[0], mul.inputs[0])
    k.new(mul.outputs[0], p.inputs['Base Color'])
    return m


def plain(name, colour, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*colour, 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    return m


def build(assets):
    """Builds the guitar upright in the origin and returns its parts."""
    oak, walnut = f'{assets}/tex/oak_veneer_01_diff.jpg', f'{assets}/tex/natural_walnut_veneer_diff.jpg'
    # The walnut picture has its grain from left to right.
    top = wood('spruce', oak, (0.16, 1.6), (1.45, 1.38, 1.22), 0.28)
    side = wood('rosewood', walnut, (0.9, 0.30), (0.42, 0.22, 0.14), 0.25, True)
    neck = wood('mahogany', walnut, (1.2, 0.30), (0.62, 0.34, 0.20), 0.35, True)
    dark = wood('ebony', walnut, (0.9, 0.12), (0.10, 0.075, 0.06), 0.4, True)
    cream, black = plain('binding', (0.78, 0.70, 0.54), 0.35), plain('black', (0.012, 0.010, 0.009), 0.4)
    steel, nickel = plain('steel', (0.72, 0.70, 0.66), 0.3, 0.9), plain('nickel', (0.66, 0.64, 0.60), 0.22, 0.9)
    bronze, shell = plain('bronze', (0.62, 0.44, 0.24), 0.35, 0.8), plain('tortoise', (0.055, 0.018, 0.009), 0.18)
    parts = []

    def add(name, v, f, mat, smooth=False, bevel=0.0):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(map(float, q)) for q in v], [], [tuple(map(int, q)) for q in f])
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=0.6)
        uv = bm.loops.layers.uv.new()
        for face in bm.faces:
            across = abs(face.normal.x) > 0.7
            for loop in face.loops:
                c = loop.vert.co
                loop[uv].uv = (c.y if across else c.x, c.z)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        if smooth:
            me.shade_smooth()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        parts.append(o)
        return o

    def rings(rows, closed=True, ends=False):
        """Faces between rows of points of the same length."""
        n, v, f = len(rows[0]), [q for row in rows for q in row], []
        for i in range(len(rows) - 1):
            for j in range(n if closed else n - 1):
                a, b = i * n + j, i * n + (j + 1) % n
                f.append((a, b, b + n, a + n))
        if ends:
            f += [tuple(range(n)), tuple(range(len(v) - n, len(v)))]
        return v, f

    def rod(name, a, b, r, mat, steps=10, r2=None):
        a, b = Vector(a), Vector(b)
        turn = (b - a).to_track_quat('Z', 'Y').to_matrix()
        circle = [turn @ Vector((math.cos(t), math.sin(t), 0)) for t in np.linspace(0, math.tau, steps, endpoint=False)]
        return add(name, *rings([[a + c * r for c in circle], [b + c * (r2 or r) for c in circle]], ends=True), mat, steps > 14)

    def slab(name, outline, y0, y1, mat, bevel=0.0):
        """A flat piece: an outline in x and z between two depths."""
        return add(name, *rings([[(x, y0, z) for x, z in outline], [(x, y1, z) for x, z in outline]], ends=True), mat, bevel=bevel)

    # --- body: top with a real hole, sides, back, binding
    edge = spline(HALF + [(0, 0.5005)] + [(-x, z) for x, z in HALF[:0:-1]], 180)
    turn = np.arctan2(edge[:, 1] - HOLE, edge[:, 0])
    hole = np.stack([np.cos(turn), HOLE + 0 * turn], 1) * (HOLE_R, 1) + np.stack([0 * turn, np.sin(turn) * HOLE_R], 1)
    face = lambda y, a, b, rows: rings([[(x, y, z) for x, z in a + (b - a) * t] for t in np.linspace(0, 1, rows)])
    add('guitar_top', *face(0, hole, edge, 8), top)
    add('guitar_hole', *face(0.003, hole, hole * 1.0 + (edge - hole) * 0.05, 2), black)
    add('guitar_hole', *rings([[(x, y, z) for x, z in hole] for y in (0, 0.003)]), top, True)
    add('guitar_inside', *face(DEPTH - 0.004, hole * 0 + (0, HOLE), edge * (0.985, 0.985) + (0, 0.004), 3), neck)
    add('guitar_side', *rings([[(x, y, z) for x, z in edge] for y in (0.0, 0.05, DEPTH)]), side, True)
    add('guitar_back', *face(DEPTH, hole * 0 + (0, HOLE), edge, 4), side)
    out = np.roll(edge, -1, 0) - np.roll(edge, 1, 0)
    out = np.stack([out[:, 1], -out[:, 0]], 1) / np.hypot(*out.T)[:, None]
    for y, s in ((0, 1), (DEPTH, -1)):
        # Cream binding around the edge, on the front with a dark line beside it.
        row = lambda d, h: [(x, y + s * h, z) for x, z in edge + out * d]
        add('guitar_binding', *rings([row(0.0006, 0.0065), row(0.0006, 0.0004), row(0.0002, -0.0005), row(-0.0032, -0.0005), row(-0.0032, 0.0005)]), cream)
    add('guitar_purfling', *rings([[(x, -0.0004, z) for x, z in edge - out * d] for d in (0.0032, 0.0048)]), black)
    round_ = np.stack([np.cos(np.linspace(0, math.tau, 96, endpoint=False)), np.sin(np.linspace(0, math.tau, 96, endpoint=False))], 1)
    for a, b, mat in ((0.0535, 0.0550, black), (0.0550, 0.0565, cream), (0.0565, 0.0615, side), (0.0615, 0.0630, cream), (0.0630, 0.0645, black)):
        add('guitar_rosette', *rings([[(x, -0.0005, HOLE + z) for x, z in round_ * d] for d in (a, b)]), mat)
    guard = spline([(0.030, 0.397), (0.0665, 0.356), (0.064, 0.318), (0.040, 0.291), (0.052, 0.262), (0.086, 0.248), (0.113, 0.270), (0.112, 0.318), (0.086, 0.362)], 60)
    away = guard - (0, HOLE)
    far = np.hypot(*away.T)[:, None]
    slab('guitar_guard', (0, HOLE) + away / far * np.maximum(far, 0.0655), -0.0013, 0.0002, shell)

    # --- bridge, saddle, pins
    b = SADDLE - 0.006
    shape = spline([(-0.078, b - 0.010), (-0.05, b - 0.012), (-0.02, b - 0.017), (0.02, b - 0.017), (0.05, b - 0.012), (0.078, b - 0.010),
                    (0.080, b + 0.008), (0.05, b + 0.013), (0, b + 0.013), (-0.05, b + 0.013), (-0.080, b + 0.008)], 64)
    slab('guitar_bridge', shape, -0.0085, 0.0005, dark)
    add('guitar_saddle', *box((-0.037, -0.0125, SADDLE - 0.0015), (0.037, -0.008, SADDLE + 0.0015)), cream)
    string_at = lambda i, half: (i / 5 * 2 - 1) * half
    for i in range(6):
        rod('guitar_pin', (string_at(i, 0.027), -0.0125, b - 0.009), (string_at(i, 0.027), -0.008, b - 0.009), 0.0030, cream, 12, 0.0024)

    # --- neck: rounded behind, flat in front, with a heel at the body
    rows = []
    for z in (0.499, 0.504, 0.512, 0.524, 0.540, 0.565, 0.62, 0.70, 0.78, 0.84, NUT + 0.004):
        w = half_width(z)
        heel = max(0, 1 - (z - 0.499) / 0.05)
        d = 0.0215 - (z - 0.5) * 0.006 + 0.070 * heel ** 2.2
        rows.append([(w * math.copysign(abs(math.cos(t)) ** 0.85, math.cos(t)), -0.0004 + d * math.sin(t) ** 0.9 if 0 < t < math.pi else -0.0004, z) for t in np.linspace(0, math.pi, 21)])
    add('guitar_neck', *rings(rows, ends=True), neck, True)
    board = [(-half_width(END), END), (half_width(END), END), (0.022, NUT), (-0.022, NUT)]
    slab('guitar_board', board, -0.0065, -0.0006, dark, 0.0006)
    for s in (-1, 1):
        rod('guitar_binding', (s * (half_width(END) + 0.0003), -0.0045, END), (s * 0.0223, -0.0045, NUT), 0.0012, cream, 8)
    add('guitar_nut', *box((-0.022, -0.0092, NUT - 0.0002), (0.022, -0.0005, NUT + 0.005)), cream)
    for i in range(1, 21):
        w = half_width(fret(i)) - 0.0004
        rod('fret', (-w, -0.0066, fret(i)), (w, -0.0066, fret(i)), 0.0011, steel, 8)
    for i, xs in ((3, (0,)), (5, (0,)), (7, (0,)), (9, (0,)), (12, (-0.011, 0.011)), (15, (0,)), (17, (0,))):
        for x in xs:
            z = (fret(i) + fret(i - 1)) / 2
            rod('dot', (x, -0.0070, z), (x, -0.0060, z), 0.0031, cream, 20)

    # --- head: leant back, pegs on both sides
    lean = Matrix.Translation((0, 0.0, NUT + 0.003)) @ Matrix.Rotation(-TILT, 4, 'X')
    before = len(parts)
    shape = [(-0.0225, -0.002), (0.0225, -0.002), (0.0235, 0.012), (0.0345, 0.032), (0.0385, HEAD - 0.006), (0.030, HEAD), (0.012, HEAD - 0.005),
             (0, HEAD - 0.002), (-0.012, HEAD - 0.005), (-0.030, HEAD), (-0.0385, HEAD - 0.006), (-0.0345, 0.032), (-0.0235, 0.012)]
    slab('guitar_head', shape, 0.0012, 0.0155, neck, 0.0008)
    slab('guitar_veneer', shape, -0.0006, 0.0014, side, 0.0004)
    posts = []
    for s in (-1, 1):
        for i in range(3):
            z = 0.050 + i * 0.040
            x = s * 0.0225
            rod('guitar_peg', (x, -0.0022, z), (x, -0.0006, z), 0.0052, nickel, 20)
            rod('guitar_peg', (x, -0.0135, z), (x, -0.0020, z), 0.0031, nickel, 16)
            rod('guitar_peg', (x, 0.0156, z), (x, 0.0245, z), 0.0085, nickel, 20, 0.007)
            rod('guitar_peg', (x, 0.0200, z - 0.004), (s * 0.0505, 0.0200, z - 0.004), 0.0020, nickel, 12)
            # The button: a flat oval one turns.
            ball = bmesh.new()
            bmesh.ops.create_uvsphere(ball, u_segments=20, v_segments=12, radius=1)
            q = [(s * 0.0575 + c.co.x * 0.0085, 0.0200 + c.co.y * 0.0036, z - 0.004 + c.co.z * 0.0092) for c in ball.verts]
            add('guitar_peg', q, [[c.index for c in face.verts] for face in ball.faces], nickel, True)
            ball.free()
            posts.append((s, i, Vector((x - s * 0.0030, -0.0085, z))))
    for o in parts[before:]:
        o.data.transform(lean)

    # --- strings: wound and brown in the bass (left), plain steel in the treble; the middle ones reach the far pegs
    order = [(-1, 0), (-1, 1), (-1, 2), (1, 2), (1, 1), (1, 0)]
    for i, r in enumerate((0.00068, 0.00056, 0.00044, 0.00034, 0.00024, 0.00020)):
        mat = bronze if i < 4 else steel
        pin, saddle, nut = (string_at(i, 0.027), -0.0098, b - 0.007), (string_at(i, 0.027), -0.0127, SADDLE), (string_at(i, 0.0185), -0.0094, NUT + 0.001)
        post = lean @ next(p for s, k, p in posts if (s, k) == order[i])
        for p, q in ((pin, saddle), (saddle, nut), (nut, post)):
            rod('string', p, q, r, mat, 6)
        rod('string', post + Vector((0, -0.001, 0)), post + Vector((0, 0.002, 0)), 0.0042, mat, 16)
    return parts


def box(lo, hi):
    v = [(x, y, z) for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]
    return v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def lean_on(parts, wall, y, turn, lean):
    """Stands it on the floor and leans it back until it touches the wall, its front `turn` degrees off the wall's own direction."""
    m = Matrix.Rotation(math.radians(turn - 90), 4, 'Z') @ Matrix.Rotation(math.radians(-lean), 4, 'X')
    for o in parts:
        o.data.transform(m)
    p = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in parts])
    shift = Matrix.Translation((wall - p[:, 0].max(), y - (p[:, 1].min() + p[:, 1].max()) / 2, -p[:, 2].min()))
    for o in parts:
        o.data.transform(shift)
    p = p + np.array(shift.translation)
    print('guitar from', p.min(0).round(3), 'to', p.max(0).round(3))
