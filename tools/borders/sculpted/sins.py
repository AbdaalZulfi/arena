# The sins' borders, sculpted: blender -b -P sins.py -- <out dir> <size> <frames> <name...>   (frames 1: a still)
# The face is the circle of radius 1, the box is 1.36; x right, y up, z toward you.
import bpy, bmesh, sys, math, random, os
import numpy as np
from mathutils import Matrix, Vector, noise
T = math.tau; args = sys.argv[sys.argv.index('--') + 1:]; OUT, SIZE, N, names = args[0], int(args[1]), int(args[2]), args[3:]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
S = bpy.context.scene; MATS = {}
def mat(name, col=(1, 1, 1), rough=.5, metal=0, coat=0, emit=None, power=0, vert=False, bump=0, scale=20, sss=0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.1, .03, .02)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = power
    if vert:
        a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'Col'; n.links.new(a.outputs['Color'], b.inputs['Base Color'])
        if power: n.links.new(a.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = power
    if bump:
        t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 6; c = n.nodes.new('ShaderNodeTexCoord'); u = n.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .05
        n.links.new(c.outputs['Object'], t.inputs['Vector']); n.links.new(t.outputs['Fac'], u.inputs['Height']); n.links.new(u.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = m; return m
def obj(name, me, m, M=None, smooth=True):
    if len(me.materials) == 0: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    if M is not None: o.matrix_world = M
    return o
def grid(name, P, m, wrapu=False, wrapv=False, col=None, M=None, smooth=True):
    """P: (nu, nv, 3) points."""
    nu, nv = P.shape[:2]; me = bpy.data.meshes.new(name); iu = np.arange(nu if wrapu else nu - 1); iv = np.arange(nv if wrapv else nv - 1); a, b = np.meshgrid(iu, iv, indexing='ij'); a2, b2 = (a + 1) % nu, (b + 1) % nv
    f = np.stack([a * nv + b, a2 * nv + b, a2 * nv + b2, a * nv + b2], -1).reshape(-1, 4)
    me.from_pydata(P.reshape(-1, 3).tolist(), [], f.tolist())
    if col is not None: me.attributes.new('Col', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.concatenate([col, np.ones((nu, nv, 1))], -1).astype(np.float32).ravel())
    me.update(); return obj(name, me, m, M, smooth)
def sweep(name, C, rad, m, closed=False, seg=20, bumpf=None, col=None, flat=1.0):
    """A tube along the curve C (n, 3), radius rad (n,). bumpf(u index array, angle array) adds to the radius."""
    C = np.asarray(C, float); n = len(C); tg = np.roll(C, -1, 0) - np.roll(C, 1, 0)
    if not closed: tg[0] = C[1] - C[0]; tg[-1] = C[-1] - C[-2]
    tg /= np.linalg.norm(tg, axis=1, keepdims=True); up = np.array([0, 0, 1.0]); side = np.cross(tg, up); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9; nn = np.cross(side, tg)
    an = np.linspace(0, T, seg, endpoint=False); r = np.broadcast_to(np.asarray(rad, float).reshape(-1, 1), (n, seg)).copy()
    if bumpf is not None: r = r + bumpf(np.arange(n)[:, None], an[None, :])
    P = C[:, None] + side[:, None] * (np.cos(an)[None, :, None] * r[..., None]) + nn[:, None] * (np.sin(an)[None, :, None] * r[..., None] * flat)
    return grid(name, P, m, closed, True, col)
def pol(a, r, z=0): return np.array([r * math.cos(a), r * math.sin(a), z])
def circle(r, z=0, n=200): a = np.linspace(0, T, n, endpoint=False); return np.stack([r * np.cos(a), r * np.sin(a), np.full(n, z)], 1)
def at(a, r, z=0, turn=0, s=1): return Matrix.Translation(pol(a, r, z)) @ Matrix.Rotation(a - math.pi / 2 + turn, 4, 'Z') @ Matrix.Scale(s, 4) # local y points outward
def ball(name, r, p, m, scale=(1, 1, 1)):
    me = bpy.data.meshes.new(name); b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=4, radius=r); b.to_mesh(me); b.free(); return obj(name, me, m, Matrix.Translation(p) @ Matrix.Diagonal((*scale, 1)))
def hull(name, pts, m, M, bevel=.0):
    b = bmesh.new(); vs = [b.verts.new(p) for p in pts]; bmesh.ops.convex_hull(b, input=vs); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); o = obj(name, me, m, M, False)
    if bevel: q = o.modifiers.new('b', 'BEVEL'); q.width = bevel; q.segments = 2
    return o
def trim(m, r=1.012, w=.016, z=.02): sweep('Trim', circle(r, z), np.full(200, w), m, True, 12)
ease = lambda x: x * x * (3 - 2 * x)

def wrath(t):
    rnd = random.Random(7); rock = mat('Basalt', (.030, .026, .028), .62, .15, bump=.9, scale=9); hot = .8 + .2 * math.sin(T * t)
    b = mat('Magma', (1, .1, .01), .6, emit=(1, .085, .006), power=9); b.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.9 * hot + .4
    if 'heat' not in b:
        b['heat'] = 1; nt = b.node_tree; x = nt.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 7; x.inputs['Detail'].default_value = 5; rp = nt.nodes.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements; e[0].position = .36; e[0].color = (.05, .002, .001, 1); e[1].position = .72; e[1].color = (1, .30, .03, 1); q = e.new(.52); q.color = (.75, .030, .004, 1)
        c = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Object'], x.inputs['Vector']); nt.links.new(x.outputs['Fac'], rp.inputs['Fac']); nt.links.new(rp.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Emission Color']); nt.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .01, .01, 1)
    sweep('Magma', circle(1.115, -.06), np.full(200, .100), b, True, 16)
    trim(mat('Iron', (.06, .05, .05), .4, .9))
    n = 30
    for i in range(n):
        a = T * (i + rnd.uniform(-.22, .22)) / n + .1; top = max(0, math.sin(a)) ** 3; w, h = rnd.uniform(.135, .165), rnd.uniform(.105, .125); pts = [(rnd.uniform(-1, 1) * w, rnd.uniform(-1, 1) * h, rnd.uniform(-.6, 1) * .11) for _ in range(16)]
        if i % 2 == 0: pts += [(rnd.uniform(-.05, .05) - .05 * math.cos(a), h + .05 + .11 * top + rnd.uniform(0, .03), .05)] # a shard standing out
        r = 1.125 + .007 * math.sin(T * (t + i * .37)); hull('Rock', pts, rock, at(a, r, .02, rnd.uniform(-.15, .15)), .006)
    for q in (-1, 1): # two horns of rock over the top
        c = np.array([pol(math.pi / 2 + q * (.62 - .47 * u), 1.12 + .17 * math.sin(u * 1.9), .10 + .06 * math.sin(u * 3)) for u in np.linspace(0, 1, 40)])
        sweep('Horn', c, .075 * (1 - np.linspace(0, 1, 40)) ** .75 + .002, mat('Horn', (.05, .035, .032), .38, .2, .3), False, 20, lambda i, an: .007 * np.sin(i * 1.15) * (1 - i / 40))

def greed(t):
    rnd = random.Random(21); ms = [mat('Copper', (.80, .36, .17), .24, 1), mat('Rose', (.86, .50, .34), .2, 1), mat('Silver', (.50, .44, .44), .28, 1)]; dk = mat('Dark copper', (.20, .075, .035), .4, .9)
    sweep('Bed', circle(1.14, -.10), np.full(200, .12), dk, True, 16); trim(ms[0], 1.014, .02, .03)
    def coin(m):
        q = [(0, .018), (.62, .018), (.66, .008), (.80, .008), (.84, .034), (.97, .034), (1, .02), (1, -.02), (.97, -.034), (0, -.034)]; an = np.linspace(0, T, 40, endpoint=False); P = np.array([[(x * math.cos(a), x * math.sin(a), z * 2.1) for x, z in q] for a in an]); o = grid('Coin', P, m, True, False); o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons))
        s = hull('Mark', [(.42 * math.cos(a), .42 * math.sin(a), z) for a in np.arange(4) * T / 4 for z in (.03, .085)], m, Matrix()); s.parent = o; return o
    n = 74
    for i in range(n):
        a = T * (i + rnd.uniform(-.3, .3)) / n; s = rnd.uniform(.100, .132); r = rnd.uniform(1.075, 1.345 - s); up = rnd.random(); spin = math.sin(T * (t + rnd.random())) * .10
        coin(ms[[0, 1, 0, 1, 0, 1, 2][i % 7]]).matrix_world = Matrix.Translation(pol(a, r, .0 + .10 * up)) @ Matrix.Rotation(rnd.uniform(0, T), 4, 'Z') @ Matrix.Rotation(rnd.uniform(-.55, .55) + spin, 4, 'X') @ Matrix.Rotation(rnd.uniform(0, T), 4, 'Z') @ Matrix.Scale(s, 4)
    def gem(a, r, s, c, name, z=.17):
        g = mat(name, c, .04, .25, 1, emit=c, power=.55); k = 8; pts = [(math.cos(T * j / k) * x, math.sin(T * j / k) * x, h) for j in range(k) for x, h in ((1, 0), (.62, .42))] + [(0, 0, -.5)]; hull('Gem', pts, g, at(a, r, z, .2, s))
        sweep('Claw', [Vector(pol(a, r, z - .01)) + Vector((math.cos(u) * s * 1.06, math.sin(u) * s * 1.06, 0)) for u in np.linspace(0, T, 40, endpoint=False)], np.full(40, s * .14), ms[1], True, 10)
    gem(math.pi / 2, 1.165, .15, (.02, .55, .16), 'Emerald', .2)
    for a, c, nme in ((math.radians(205), (.55, .01, .05), 'Ruby'), (math.radians(335), (.24, .03, .62), 'Amethyst'), (math.radians(270), (.02, .22, .70), 'Sapphire')): gem(a, 1.175, .098, c, nme)

def envy(t):
    L = 1.42; n = 1500; u = np.linspace(0, 1, n); a = math.pi / 2 - .16 - u * L * T # from behind the head, clockwise
    r = 1.125 + .020 * np.sin(u * T * 5 - T * t) ; over = np.clip((u - .66) / .12, 0, 1); over = over * over * (3 - 2 * over); r = r + over * (.145 + .03 * np.sin(u * 60)); z = .0 + over * .07 + .02 * np.sin(u * 40)
    rad = .104 * np.minimum(1, .74 + u * 4) * np.where(u < .5, 1, 1 - ((u - .5) / .5) ** 1.25 * .93); seg = 48; rows = 118
    C = np.stack([r * np.cos(a), r * np.sin(a), z], 1); s = u * rows + t * 6; ang = np.linspace(0, T, seg, endpoint=False); cols = 12
    row = np.floor(s)[:, None]; fs = s[:, None] - row; v = ang[None] / T * cols + .5 * (row % 2); fv = v - np.floor(v) - .5
    def dome(f, g): return np.clip(1 - (np.abs(g) * 2) ** 2 - ((f - .35) * 1.15) ** 2, 0, 1)
    h1 = dome(fs, fv); h = h1 ** .6; top = np.clip(np.sin(ang)[None], 0, 1); band = .5 + .5 * np.sin(s[:, None] * T / 12 - 1)
    lo, mid, hi = np.array([.002, .020, .010]), np.array([.010, .24, .055]), np.array([.34, .74, .08]); w = (h * (.35 + .65 * top))[..., None]; col = lo + (mid - lo) * w + (hi - mid) * (w ** 2) * (band ** 5)[..., None] * .95
    sweep('Snake', C, rad, mat('Scales', rough=.27, metal=.35, coat=.7, vert=True), False, seg, lambda i, an: rad[:, None] * .17 * h, col)
    # The head: lofted, facing left over the top, its chin on its own tail.
    M = at(math.pi / 2 - .02, 1.155, .13, math.pi / 2 - .10 + .03 * math.sin(T * t)); nn = 60; q = np.linspace(0, 1, nn); wd = np.interp(q, [0, .18, .42, .62, .85, .96, 1], [.090, .140, .178, .142, .096, .058, .004]); ht = np.interp(q, [0, .3, .55, .85, .97, 1], [.085, .105, .095, .062, .04, .004]); L2 = .53
    an = np.linspace(0, T, 40, endpoint=False); ca, sa = np.cos(an), np.sin(an); sq = lambda x, p: np.sign(x) * np.abs(x) ** p
    P = np.stack([wd[:, None] * sq(ca, .8)[None], np.broadcast_to((q * L2)[:, None], (nn, 40)), ht[:, None] * sq(sa, .8)[None]], -1); ridge = np.exp(-((np.abs(ca) - .62) / .2) ** 2)[None] * np.exp(-((q - .55) / .16) ** 2)[:, None] * np.clip(sa, 0, 1)[None]; P[..., 2] += ridge * .030
    c2 = mid * .75 + (hi - mid) * (np.clip(sa, 0, 1)[None, :, None] * (np.exp(-(ca / .25) ** 2)[None, :, None]) * .55 + ridge[..., None] * .8); c2 = np.broadcast_to(c2, (nn, 40, 3)); grid('Head', P, mat('Skin', rough=.3, metal=.3, coat=.7, vert=True, bump=.5, scale=38), False, True, c2, M)
    blink = 1 if t < .9 else .25
    for e in (-1, 1):
        o = ball('Eye', .039, (0, 0, 0), mat('Eye', (1, .8, .05), .1, 0, 1, emit=(1, .72, .02), power=3.2), (1, 1.25, 1)); o.matrix_world = M @ Matrix.Translation((e * .095, .305, .072)) @ Matrix.Diagonal((1, 1.25, blink, 1)); p = ball('Slit', .016, (0, 0, 0), mat('Slit', (0, 0, 0), .2)); p.matrix_world = M @ Matrix.Translation((e * .101, .305, .099)) @ Matrix.Diagonal((.5, 2.2, .8, 1))
        ball('Nostril', .009, (0, 0, 0), mat('Slit')).matrix_world = M @ Matrix.Translation((e * .033, .480, .047))
    f = max(0, math.sin(T * t * 2)) ** .5 * .13 # the tongue, twice a loop
    if f > .01:
        for e in (-1, 1): sweep('Tongue', [tuple(M @ Vector((e * max(0, x - .5) * .09, L2 - .02 + f * x, -.01))) for x in np.linspace(0, 1, 16)], np.linspace(.011, .004, 16), mat('Tongue', (.75, .02, .06), .3, 0, .5, emit=(.8, .01, .05), power=.8), False, 8)
    trim(mat('Old silver', (.16, .22, .17), .35, 1), 1.006, .014)

def pride(t):
    vio = np.array([.16, .03, .55]); m = mat('Feather', rough=.28, metal=.55, coat=.5, vert=True, power=.35)
    def feather(a, r, s, z, ph, turn=0):
        nu, nv = 60, 60; x = np.linspace(-1, 1, nu)[:, None]; v = np.linspace(0, 1, nv)[None]; w = np.sin(np.clip(v, 0, 1) ** 1.6 * math.pi) ** .62 * .56 + .03; X = x * w; Y = v * 1.5 - .75; ey = Y - .24; d = np.sqrt((X / .9) ** 2 + (ey / 1.05) ** 2); streak = .5 + .5 * np.sin((np.abs(x) * 9 - v * 26))
        glow = .65 + .55 * math.sin(T * (t - ph)) ** 2
        C = np.zeros((nu, nv, 3)); edge = np.array([.03, .30, .30]); bronze = np.array([.50, .11, .62]); teal = np.array([.01, .62, .78]); navy = np.array([.015, .010, .16])
        C[:] = edge; C *= (.35 + .75 * streak)[..., None]; C[d < .44] = bronze * .9; C[d < .345] = vio * 1.3; C[d < .27] = teal * (glow * 1.35); heart = np.sqrt((X / .75) ** 2 + ((ey + .03) / .8) ** 2) < .155; C[heart] = navy
        Z = .10 * (1 - x ** 2) + .012 * streak - .10 * (1 - v) + .05 * (d < .30) * (1 - d / .30); P = np.stack([X, np.broadcast_to(Y, X.shape), Z], -1); grid('Feather', P, m, False, False, C, at(a, r, z, turn, s))
        sweep('Quill', [tuple(at(a, r, z, turn, s) @ Vector((0, y, .10))) for y in np.linspace(-.75, -.05, 10)], np.linspace(.010, .004, 10), mat('Quill', (.62, .60, .75), .3, .8), False, 8)
    n = 24
    for k, (r, s, z, off) in enumerate(((1.165, .258, 0, 0), (1.085, .215, .06, .5))):
        for i in range(n):
            a = math.pi / 2 + T * (i + off) / n; top = max(0, math.cos(a - math.pi / 2)) ** 2; feather(a, r, s * (1 + .0 * top), z + .004 * (i % 2), (i + off) / n, .035 * math.sin(T * (t + 2 * i / n)))
    sil = mat('Violet silver', (.42, .36, .62), .22, 1); trim(sil, 1.014, .022, .10); g = mat('Pride gem', (.20, .02, .75), .05, .2, 1, emit=(.28, .05, 1), power=1.2)
    for a, s in ((math.pi / 2, .075),): hull('Jewel', [(math.cos(T * j / 8) * x * .8, math.sin(T * j / 8) * x * 1.15, h) for j in range(8) for x, h in ((1, 0), (.6, .5))], g, at(a, 1.045, .15, 0, s))

def rose(M, R, t, m, seed=0):
    k = 17
    for i in range(k):
        f = i / (k - 1); ph = i * 2.3999 + seed; rr = R * (.13 + .87 * f ** .85); nu, nv = 15, 9; u = np.linspace(-1, 1, nu)[:, None]; v = np.linspace(0, 1, nv)[None]; open_ = .10 + .9 * f; an = ph + u * (1.15 - .25 * f)
        rho = rr * (.55 + .45 * v ** 1.2) * (1 - .10 * np.abs(u) ** 3); Z = R * ((1 - f) * .75 + .10 + .36 * np.sin(v * math.pi * (.55 + .25 * open_)) - .16 * f) * 1.0 - .12 * R * np.abs(u) ** 2 * f
        P = np.stack([rho * np.cos(an), rho * np.sin(an), np.broadcast_to(Z, rho.shape)], -1); c0, c1 = np.array([.10, .001, .014]), np.array([.86, .030, .13]); C = c0 + (c1 - c0) * (v ** 1.6)[..., None] * np.ones((nu, 1, 1)) * (.55 + .45 * f); o = grid('Petal', P, m, False, False, C, M); q = o.modifiers.new('s', 'SOLIDIFY'); q.thickness = R * .035
def lust(t):
    beat = lambda x: math.exp(-((x % 1 - .10) / .045) ** 2) + .6 * math.exp(-((x % 1 - .26) / .05) ** 2); pulse = beat(t * 3); vine = mat('Vine', (.075, .020, .035), .35, .5, .3); m = mat('Petals', rough=.42, coat=.25, vert=True, sss=.15)
    for j in range(3):
        a = np.linspace(0, T, 300, endpoint=False); C = np.stack([(1.12 + .05 * np.cos(a * 9 + j * T / 3)) * np.cos(a), (1.12 + .05 * np.cos(a * 9 + j * T / 3)) * np.sin(a), .045 * np.sin(a * 9 + j * T / 3)], 1); sweep('Vine', C, np.full(300, .023), vine, True, 10)
    rnd = random.Random(4)
    for i in range(34):
        a = T * (i + rnd.uniform(-.3, .3)) / 34; b = np.linspace(0, 1, 8); M = at(a, 1.15, .03, rnd.uniform(-.7, .7)); sweep('Thorn', [tuple(M @ Vector((.02 * x * x, .11 * x, .01))) for x in b], .016 * (1 - b) + .001, vine, False, 8)
    leaf = mat('Leaf', (.010, .050, .030), .35, .1, .5)
    spots = [(270, .185), (237, .165), (303, .165), (208, .150), (332, .150), (183, .130), (357, .130), (161, .112), (19, .112), (141, .092), (39, .092), (124, .070), (56, .070)]
    for i, (d, R) in enumerate(spots):
        a = math.radians(d); br = 1 + .03 * math.sin(T * (t + i * .2)); rose(at(a, min(1.165, 1.345 - R), .07, i * 1.3, br), R, t, m, i)
        for q in (-1, 1):
            x = np.linspace(-1, 1, 9)[:, None]; v = np.linspace(0, 1, 14)[None]; w = np.sin(v * math.pi) ** .8 * .34; P = np.stack([x * w, v * np.ones_like(x), .12 * np.abs(x) + .1 * np.sin(v * 3)], -1); grid('Leaf', P, leaf, False, False, None, at(a + q * R * .75, 1.13, .04, q * -1.15, R * 1.15))
    s = np.linspace(0, 1, 14)[:, None]; h = np.linspace(0, T, 90, endpoint=False)[None]; X, Y = 16 * np.sin(h) ** 3 / 17, (13 * np.cos(h) - 5 * np.cos(2 * h) - 2 * np.cos(3 * h) - np.cos(4 * h)) / 17; k = np.cos(s * math.pi / 2) ** .62; P = np.stack([X * k, Y * k, np.sin(s * math.pi / 2) * .62 * np.ones_like(h)], -1)
    g = mat('Heart', (.80, .010, .10), .07, .1, 1, emit=(1, .02, .16), power=1); g.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .5 + 1.8 * pulse; M = at(math.pi / 2, 1.165, .10, 0, .185 * (1 + .09 * pulse)); grid('Heart', P, g, False, True, None, M)
    sweep('Heart rim', [tuple(M @ Vector((x, y, 0))) for x, y in zip(X[0] * 1.05, Y[0] * 1.05)], np.full(90, .013), mat('Rose silver', (.80, .48, .52), .2, 1), True, 10); trim(mat('Rose silver'), 1.01, .015)

def gluttony(t):
    bite = .5 - .5 * math.cos(T * 2 * t); bite = ease(bite); gum = mat('Gum', (.50, .060, .075), .2, 0, .9, bump=.35, scale=14, sss=.25); lip = mat('Lip', (.235, .014, .030), .26, 0, .9, bump=.35, scale=9, sss=.2); ivory = mat('Ivory', (.86, .76, .56), .25, 0, .6, sss=.1)
    a = np.linspace(0, T, 360, endpoint=False); lump = .012 * np.sin(a * 11) + .010 * np.sin(a * 17 + 1); C = np.stack([(1.225 + lump * .5) * np.cos(a), (1.225 + lump * .5) * np.sin(a), np.full(360, .0)], 1); sweep('Lip', C, .098 + lump, lip, True, 24, lambda i, an: .006 * np.sin(i * .9 + 3 * np.sin(an)))
    C = np.stack([1.115 * np.cos(a), 1.115 * np.sin(a), .02 + 0 * a], 1); sweep('Gum', C, .068 + .010 * np.abs(np.sin(a * 15)), gum, True, 20)
    rnd = random.Random(9); n = 30
    for i in range(n):
        x = T * (i + .5) / n; v = abs(math.sin(x)); upper = math.sin(x) > 0; big = (i % 15) in (4, 10); ln = (.125 + .03 * rnd.random() + (.075 if big else 0)); wd = .050 if not big else .056; mv = (.030 * bite) * v; q = np.linspace(0, 1, 16)[:, None]; an = np.linspace(0, T, 16, endpoint=False)[None]; pr = (1 - q ** 2.1) ** .62 * np.where(q < .25, .80 + q * .8, 1)
        P = np.stack([wd * pr * np.cos(an), -ln * q * np.ones_like(an) + .0, .045 * pr * np.sin(an) + .055 * (1 - q) + .03], -1); grid('Tooth', P, ivory, False, True, None, at(x, 1.118 - mv + .01, .025, rnd.uniform(-.09, .09)))
    for i in range(22): ball('Wart', rnd.uniform(.010, .020), pol(rnd.uniform(0, T), rnd.uniform(1.21, 1.30), .075), lip)
    # The tongue licks along the lower lip.
    c = -math.pi / 2 + .62 * math.sin(T * t); u = np.linspace(0, 1, 50); th = c + .42 * (u - .5) * 1.0; rr = 1.03 + .20 * np.sin(u * math.pi * .86) ; C = np.stack([rr * np.cos(th), rr * np.sin(th), .03 + .17 * np.sin(u * math.pi * .8)], 1)
    sweep('Tongue', C, .068 * np.sqrt(np.clip(1 - u ** 5, 0, 1)) + .002, mat('Tongue g', (.62, .060, .10), .2, 0, 1, bump=.5, scale=45, sss=.3), False, 20, None, None, .7)

SINS = [(1, .10, .05), (.96, .38, .07), (.80, .42, .22), (.10, .85, .20), (.15, .60, 1), (.45, .20, 1), (1, .15, .50)]
def original(t):
    bark = mat('Bark', (.022, .017, .020), .55, .25, .25, bump=1, scale=12)
    for j in range(3):
        a = np.linspace(0, T, 500, endpoint=False); w = .05 + .012 * np.sin(a * 5 + j); r = 1.13 + w * np.cos(a * 6 + j * T / 3) ; C = np.stack([r * np.cos(a), r * np.sin(a), .05 * np.sin(a * 6 + j * T / 3)], 1); sweep('Branch', C, .040 + .010 * np.sin(a * 13 + j * 2), bark, True, 14, lambda i, an: .006 * np.sin(an * 5 + i * .06))
    rnd = random.Random(12)
    for i in range(20): # twigs with thorny ends
        a = T * (i + rnd.uniform(-.3, .3)) / 20; M = at(a, 1.14, .02, rnd.choice((-1, 1)) * rnd.uniform(.5, 1.1)); u = np.linspace(0, 1, 14); sweep('Twig', [tuple(M @ Vector((.05 * math.sin(x * 3), .20 * x, .03 * x))) for x in u], .020 * (1 - u) + .002, bark, False, 8)
    leaf = mat('Dead leaf', (.060, .012, .018), .4, .1, .4)
    for i in range(22):
        a = T * (i + rnd.uniform(-.3, .3)) / 22; x = np.linspace(-1, 1, 9)[:, None]; v = np.linspace(0, 1, 14)[None]; w = np.sin(v ** .8 * math.pi) ** .9 * .33; P = np.stack([x * w, v * np.ones_like(x), .2 * np.abs(x) + .15 * np.sin(v * 3)], -1); grid('Leaf', P, leaf, False, False, None, at(a, rnd.uniform(1.08, 1.17), .07, rnd.uniform(-1.6, 1.6) + .06 * math.sin(T * (t + i * .3)), rnd.uniform(.12, .165)))
    for i, c in enumerate(SINS): # the seven, each lit in turn
        a = -math.pi / 2 + (i - 3) * T / 8.6; on = max(0, math.cos(T * (t - i / 7))) ** 6; c = tuple(x ** 1.8 for x in c); m = mat(f'Fruit{i}', c, .08, .1, 1, emit=c, power=1); m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .7 + 3.5 * on; ball('Fruit', .060, pol(a, 1.15, .11), m)
        sweep('Cup', [Vector(pol(a, 1.15, .09)) + Vector((math.cos(x) * .063, math.sin(x) * .063, 0)) for x in np.linspace(0, T, 40, endpoint=False)], np.full(40, .012), mat('Black steel', (.10, .10, .13), .25, 1), True, 8)
    # The apple, bitten.
    q = np.linspace(.0, math.pi, 50)[:, None]; an = np.linspace(0, T, 80, endpoint=False)[None]; rr = .97 + .13 * np.cos(q); P = np.stack([rr * np.sin(q) * np.cos(an), (np.cos(q) * 1.02 - np.where(q < math.pi / 2, .34, .16) * np.exp(-(np.sin(q) / .36) ** 2) * np.sign(np.cos(q))) * np.ones_like(an), rr * np.sin(q) * np.sin(an)], -1)
    M = at(math.pi / 2, 1.125, .15, .10 * math.sin(T * t), .158); o = grid('Apple', P, mat('Apple', (.62, .004, .012), .10, .1, 1, emit=(.8, .005, .015), power=.35), False, True, None, M)
    flesh = mat('Flesh', (.92, .80, .58), .5, sss=.2); bpy.context.view_layer.update(); o.data.materials.append(flesh)
    for p in ((.92, .26, .52), (.98, -.10, .50), (.72, .05, .86)):
        c = ball('Bite', .36, (0, 0, 0), flesh); c.matrix_world = M @ Matrix.Translation(p); c.hide_render = True; b = o.modifiers.new('bite', 'BOOLEAN'); b.object = c; b.operation = 'DIFFERENCE'; b.solver = 'EXACT'; b.material_mode = 'TRANSFER'
    sweep('Stem', [tuple(M @ Vector((.10 * x * x * 2, .66 + .62 * x, 0))) for x in np.linspace(0, 1, 10)], np.linspace(.012, .016, 10), bark, False, 8)
    x = np.linspace(-1, 1, 9)[:, None]; v = np.linspace(0, 1, 14)[None]; w = np.sin(v * math.pi) ** .8 * .28; grid('Leaf', np.stack([x * w, v * np.ones_like(x), .2 * np.abs(x) + 0 * v], -1), mat('Green leaf', (.03, .16, .05), .3, 0, .5), False, False, None, M @ Matrix.Translation((.08, .95, .15)) @ Matrix.Rotation(-1.05, 4, 'Z') @ Matrix.Scale(.72, 4)); trim(mat('Black steel'), 1.008, .015)

def lamp(loc, energy, size, col=(1, 1, 1)):
    l = bpy.data.lights.new('L', 'AREA'); l.energy = energy; l.size = size; l.color = col; o = bpy.data.objects.new('L', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
lights = [lamp((-3, 4, 5), 190, 2.2), lamp((4, 1, 2), 90, 2, (.80, .86, 1)), lamp((-1, -5, 2.5), 60, 2.5, (.75, .8, 1)), lamp((.5, 1, 8), 50, 4)]
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); S.collection.objects.link(cam); cam.location = (0, 0, 8); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.72; S.camera = cam; keep = {*lights, cam}
w = bpy.data.worlds.new('W'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .33, .40, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
for d in p.devices: d.use = d.type == 'OPTIX'
S.cycles.device = 'GPU'; S.cycles.samples = 48; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPTIX'; S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = SIZE; S.view_settings.view_transform = 'Standard'; S.render.image_settings.color_mode = 'RGBA'; S.render.use_persistent_data = False
for name in names:
    os.makedirs(f'{OUT}/{name}', exist_ok=True)
    for i in range(N):
        for o in list(bpy.data.objects):
            if o not in keep: bpy.data.objects.remove(o)
        for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
        globals()[name](i / N if N > 1 else .13); S.render.filepath = f'{OUT}/{name}/f{i:04d}.png'; bpy.ops.render.render(write_still=True)
    print('DONE', name)
