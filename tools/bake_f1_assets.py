#!/usr/bin/env python3
"""
Bake high-detail sculpted 2026 Formula 1 car + CC0 Poly Haven photogrammetry circuit
props (trees, tire barriers, grandstands, FIA start bridge, pit complex, floodlight
towers, valley hills) into a single compact quantized binary pack:
  `demo/formula1/assets/f1-pack.bin`

Matched to `demo/formula1/assets/f1-atlas.jpg` (1024x1024 CC0 PBR albedo atlas).
Pure Python 3 stdlib (zero third-party dependencies).
"""

import json
import math
import os
import struct
from collections import defaultdict

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
F1A_DIR = os.environ.get(
    "F1_ASSETS_DIR",
    "/Users/0x1/.gemini/antigravity/brain/340a2ea6-39ff-4524-aec9-42acaca5c88a/scratch/f1_assets",
)
PH_DIR = os.environ.get(
    "PH_MODELS_DIR",
    "/Users/0x1/.gemini/antigravity/brain/340a2ea6-39ff-4524-aec9-42acaca5c88a/scratch/ph_models",
)
ASSETS_DIR = os.path.join(REPO_ROOT, "demo", "formula1", "assets")
OUT_PACK = os.path.join(ASSETS_DIR, "f1-pack.bin")
OUT_CREDITS = os.path.join(ASSETS_DIR, "CREDITS.txt")

# f1-atlas.jpg (1024x1024) tile boxes (u0, v0, u1, v1) with 4px bleed guard
PAD = 4.0 / 1024.0
TILE_ASPHALT = (0.0, 0.0, 0.5, 0.5)
TILE_GRAVEL = (0.5, 0.0, 1.0, 0.5)
TILE_GRASS = (0.0, 0.5, 0.5, 1.0)
TILE_CONCRETE = (0.5, 0.5, 0.75, 0.75)
TILE_METAL = (0.75, 0.5, 1.0, 0.75)
TILE_TYRE = (0.5, 0.75, 0.75, 1.0)
TILE_BARK = (0.75, 0.75, 0.875, 1.0)
TILE_LEAVES = (0.875, 0.75, 1.0, 1.0)


def clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


def remap_uv(u, v, tile):
    u0, v0, u1, v1 = tile
    cu = clamp(u, 0.0, 1.0)
    cv = clamp(v, 0.0, 1.0)
    return (
        u0 + PAD + cu * (u1 - u0 - 2.0 * PAD),
        v0 + PAD + cv * (v1 - v0 - 2.0 * PAD),
    )


def v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def v_scale(s, a):
    return (a[0] * s, a[1] * s, a[2] * s)


def v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def v_norm(a):
    l = math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
    return (0.0, 1.0, 0.0) if l < 1e-8 else (a[0] / l, a[1] / l, a[2] / l)


def mix3(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def seeded_rng(seed):
    s = seed & 0xFFFFFFFF

    def nxt():
        nonlocal s
        s = (s + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((s ^ (s >> 15)) * (1 | s)) & 0xFFFFFFFF
        t = (t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) ^ t
        t = (t ^ (t >> 14)) & 0xFFFFFFFF
        return t / 4294967296.0

    return nxt


# Exact analytical circuit frame matching `Formula1.purs` (`trackFrame`)!
def track_frame(s_raw):
    s = s_raw - math.floor(s_raw)
    th = s * 6.2831853
    px = 225.0 * math.cos(th) + 54.0 * math.cos(2.0 * th - 0.35) + 24.0 * math.sin(3.0 * th)
    pz = 160.0 * math.sin(th) - 42.0 * math.sin(2.0 * th + 0.22) + 20.0 * math.cos(3.0 * th)
    py = 5.2 * math.sin(2.0 * th + 0.55) + 2.4 * math.cos(3.0 * th - 0.4) + 5.0
    dx = -225.0 * math.sin(th) - 108.0 * math.sin(2.0 * th - 0.35) + 72.0 * math.cos(3.0 * th)
    dz = 160.0 * math.cos(th) - 84.0 * math.cos(2.0 * th + 0.22) - 60.0 * math.sin(3.0 * th)
    dy = 10.4 * math.cos(2.0 * th + 0.55) - 7.2 * math.sin(3.0 * th - 0.4)
    ddx = -225.0 * math.cos(th) - 216.0 * math.cos(2.0 * th - 0.35) - 216.0 * math.sin(3.0 * th)
    ddz = -160.0 * math.sin(th) + 168.0 * math.sin(2.0 * th + 0.22) - 180.0 * math.cos(3.0 * th)
    d1_len = max(1.0, math.sqrt(dx * dx + dy * dy + dz * dz))
    fwd = (dx / d1_len, dy / d1_len, dz / d1_len)
    right = v_norm(v_cross(fwd, (0.0, 1.0, 0.0)))
    up = v_norm(v_cross(right, fwd))
    hs = max(1.0, math.sqrt(dx * dx + dz * dz))
    curv = (dx * ddz - dz * ddx) / (hs * hs * hs)
    return (px, py, pz), fwd, right, up, curv


def load_gltf(gltf_path):
    with open(gltf_path, "r", encoding="utf-8") as f:
        g = json.load(f)
    base_dir = os.path.dirname(gltf_path)
    bufs = []
    for b in g["buffers"]:
        with open(os.path.join(base_dir, b["uri"]), "rb") as bf:
            bufs.append(bf.read())
    fmt_map = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
    size_map = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    n_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def read_acc(idx):
        acc = g["accessors"][idx]
        bv = g["bufferViews"][acc["bufferView"]]
        buf = bufs[bv["buffer"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride", 0)
        ctype = acc["componentType"]
        n = n_map[acc["type"]]
        sz = size_map[ctype] * n
        step = stride if stride else sz
        fmt = "<" + fmt_map[ctype] * n
        unpack = struct.Struct(fmt).unpack_from
        out = []
        for i in range(acc["count"]):
            v = unpack(buf, off + i * step)
            out.append(v[0] if n == 1 else v)
        return out

    return g, read_acc


def weld_mesh(pos, norm, uv, idx, cell, uv_cell=None):
    groups = {}
    remap = [0] * len(pos)
    acc_p, acc_n, acc_uv, acc_c = [], [], [], []
    for i, (p, n, t) in enumerate(zip(pos, norm, uv)):
        if uv_cell is not None:
            key = (
                int(math.floor(p[0] / cell)),
                int(math.floor(p[1] / cell)),
                int(math.floor(p[2] / cell)),
                int(math.floor(t[0] / uv_cell)),
                int(math.floor(t[1] / uv_cell)),
            )
        else:
            key = (
                int(math.floor(p[0] / cell)),
                int(math.floor(p[1] / cell)),
                int(math.floor(p[2] / cell)),
            )
        gid = groups.get(key)
        if gid is None:
            gid = len(acc_p)
            groups[key] = gid
            acc_p.append([p[0], p[1], p[2]])
            acc_n.append([n[0], n[1], n[2]])
            acc_uv.append([t[0], t[1]])
            acc_c.append(1)
        else:
            acc_p[gid][0] += p[0]
            acc_p[gid][1] += p[1]
            acc_p[gid][2] += p[2]
            acc_n[gid][0] += n[0]
            acc_n[gid][1] += n[1]
            acc_n[gid][2] += n[2]
            acc_uv[gid][0] += t[0]
            acc_uv[gid][1] += t[1]
            acc_c[gid] += 1
        remap[i] = gid

    out_p = [(p[0] / c, p[1] / c, p[2] / c) for p, c in zip(acc_p, acc_c)]
    out_n = [v_norm(n) for n in acc_n]
    out_uv = [(t[0] / c, t[1] / c) for t, c in zip(acc_uv, acc_c)]
    out_idx = []
    for i in range(0, len(idx), 3):
        a, b, c = remap[idx[i]], remap[idx[i + 1]], remap[idx[i + 2]]
        if a != b and b != c and a != c:
            out_idx.extend((a, b, c))
    used = {}
    fp, fn, fuv, fi = [], [], [], []
    for vi in out_idx:
        ni = used.get(vi)
        if ni is None:
            ni = len(fp)
            used[vi] = ni
            fp.append(out_p[vi])
            fn.append(out_n[vi])
            fuv.append(out_uv[vi])
        fi.append(ni)
    return fp, fn, fuv, fi


class MeshBuilder:
    def __init__(self):
        self.pos = []
        self.norm = []
        self.uv = []
        self.tint = []
        self.part = []
        self.indices = []

    def add_v(self, p, n, uv, tint=(1.0, 1.0, 1.0), part_id=0):
        idx = len(self.pos)
        self.pos.append(p)
        self.norm.append(n)
        self.uv.append(uv)
        self.tint.append(tint)
        self.part.append(part_id)
        return idx

    def smooth_normals(self, sv, si):
        nv = len(self.pos) - sv
        acc = [[0.0, 0.0, 0.0] for _ in range(nv)]
        for i in range(si, len(self.indices), 3):
            i0, i1, i2 = self.indices[i], self.indices[i + 1], self.indices[i + 2]
            fn = v_cross(v_sub(self.pos[i1], self.pos[i0]), v_sub(self.pos[i2], self.pos[i0]))
            for vi in (i0, i1, i2):
                k = vi - sv
                if 0 <= k < nv:
                    acc[k][0] += fn[0]
                    acc[k][1] += fn[1]
                    acc[k][2] += fn[2]
        for k in range(nv):
            self.norm[sv + k] = v_norm(acc[k])

    def add_quad(self, p0, p1, p2, p3, n, uv0, uv1, uv2, uv3, tint, part_id):
        b = len(self.pos)
        self.add_v(p0, n, uv0, tint, part_id)
        self.add_v(p1, n, uv1, tint, part_id)
        self.add_v(p2, n, uv2, tint, part_id)
        self.add_v(p3, n, uv3, tint, part_id)
        self.indices.extend((b, b + 1, b + 2, b, b + 2, b + 3))

    def add_box(self, cx, cy, cz, sx, sy, sz, part_id, tint=(1.0, 1.0, 1.0), tile=None, yaw=0.0):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        cyw, syw = math.cos(yaw), math.sin(yaw)

        def xf(x, y, z):
            return (cx + x * cyw + z * syw, cy + y, cz - x * syw + z * cyw)

        def nf(x, y, z):
            return (x * cyw + z * syw, y, -x * syw + z * cyw)

        uvs = (
            [remap_uv(0, 0, tile), remap_uv(1, 0, tile), remap_uv(1, 1, tile), remap_uv(0, 1, tile)]
            if tile
            else [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        )
        faces = [
            ((0, 1, 0), [(-hx, hy, -hz), (hx, hy, -hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, -1, 0), [(-hx, -hy, hz), (hx, -hy, hz), (hx, -hy, -hz), (-hx, -hy, -hz)]),
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
        ]
        for nr, pts in faces:
            self.add_quad(xf(*pts[0]), xf(*pts[1]), xf(*pts[2]), xf(*pts[3]), nf(*nr), uvs[0], uvs[1], uvs[2], uvs[3], tint, part_id)

    def add_loft(self, rings, part_id, tint=(1.0, 1.0, 1.0), cap_start=True, cap_end=True, uv_rings=None, flip_winding=False):
        """Loft a smooth closed cross-section sequence `rings` (list of list of (x,y,z))."""
        sv = len(self.pos)
        si = len(self.indices)
        nr = len(rings)
        ns = len(rings[0])
        for r_idx, ring in enumerate(rings):
            v_coord = r_idx / max(1, nr - 1)
            for s_idx in range(ns):
                u_coord = s_idx / ns
                p = ring[s_idx]
                uv = uv_rings[r_idx][s_idx] if uv_rings else (u_coord, v_coord)
                self.add_v(p, (0.0, 1.0, 0.0), uv, tint, part_id)
        for r_idx in range(nr - 1):
            for s_idx in range(ns):
                s_next = (s_idx + 1) % ns
                a = sv + r_idx * ns + s_idx
                b = sv + r_idx * ns + s_next
                c = sv + (r_idx + 1) * ns + s_idx
                d = sv + (r_idx + 1) * ns + s_next
                if flip_winding:
                    self.indices.extend((a, c, b, b, c, d))
                else:
                    self.indices.extend((a, b, c, b, d, c))
        self.smooth_normals(sv, si)

        if cap_start:
            r0 = rings[0]
            cx = sum(p[0] for p in r0) / ns
            cy = sum(p[1] for p in r0) / ns
            cz = sum(p[2] for p in r0) / ns
            c_idx = self.add_v((cx, cy, cz), (0.0, 0.0, -1.0), (0.5, 0.0), tint, part_id)
            cap_sv = len(self.pos)
            for s_idx in range(ns):
                self.add_v(r0[s_idx], (0.0, 0.0, -1.0), (0.5, 0.0), tint, part_id)
            for s_idx in range(ns):
                self.indices.extend((c_idx, cap_sv + (s_idx + 1) % ns, cap_sv + s_idx))
        if cap_end:
            r1 = rings[-1]
            cx = sum(p[0] for p in r1) / ns
            cy = sum(p[1] for p in r1) / ns
            cz = sum(p[2] for p in r1) / ns
            c_idx = self.add_v((cx, cy, cz), (0.0, 0.0, 1.0), (0.5, 1.0), tint, part_id)
            cap_sv = len(self.pos)
            for s_idx in range(ns):
                self.add_v(r1[s_idx], (0.0, 0.0, 1.0), (0.5, 1.0), tint, part_id)
            for s_idx in range(ns):
                self.indices.extend((c_idx, cap_sv + s_idx, cap_sv + (s_idx + 1) % ns))

    def add_tube(self, pts, radii, sides, part_id, tint=(1.0, 1.0, 1.0), closed=False, uv_scale=(1.0, 1.0)):
        sv = len(self.pos)
        si = len(self.indices)
        rc = len(pts)
        prev_r = (1.0, 0.0, 0.0)
        for r in range(rc):
            t = r / max(1, rc - 1)
            p = pts[r]
            p_prev = pts[max(0, r - 1)]
            p_next = pts[min(rc - 1, r + 1)]
            tang = v_norm(v_sub(p_next, p_prev))
            ref = (1.0, 0.0, 0.0) if abs(tang[1]) > 0.92 else (0.0, 1.0, 0.0)
            right = v_cross(tang, ref)
            if r > 0 and (right[0] * prev_r[0] + right[1] * prev_r[1] + right[2] * prev_r[2]) < 0.0:
                right = (-right[0], -right[1], -right[2])
            right = v_norm(right)
            prev_r = right
            up = v_norm(v_cross(right, tang))
            rad = radii[r] if isinstance(radii, (list, tuple)) else radii
            for s in range(sides):
                ang = (s / sides) * math.pi * 2.0
                ca, sa = math.cos(ang), math.sin(ang)
                nx = right[0] * ca + up[0] * sa
                ny = right[1] * ca + up[1] * sa
                nz = right[2] * ca + up[2] * sa
                self.add_v(
                    (p[0] + nx * rad, p[1] + ny * rad, p[2] + nz * rad),
                    (nx, ny, nz),
                    ((s / sides) * uv_scale[0], t * uv_scale[1]),
                    tint,
                    part_id,
                )
        for r in range(rc - 1):
            for s in range(sides):
                sn = (s + 1) % sides
                a = sv + r * sides + s
                b = sv + r * sides + sn
                c = sv + (r + 1) * sides + s
                d = sv + (r + 1) * sides + sn
                self.indices.extend((a, c, b, b, c, d))
        self.smooth_normals(sv, si)

    def add_sphere(self, cx, cy, cz, rx, ry, rz, seg_u, seg_v, part_id, tint=(1.0, 1.0, 1.0)):
        sv = len(self.pos)
        si = len(self.indices)
        for iv in range(seg_v + 1):
            v = iv / seg_v
            phi = v * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for iu in range(seg_u + 1):
                u = iu / seg_u
                th = u * math.pi * 2.0
                dx, dy, dz = sp * math.cos(th), cp, sp * math.sin(th)
                self.add_v((cx + dx * rx, cy + dy * ry, cz + dz * rz), v_norm((dx / rx, dy / ry, dz / rz)), (u, v), tint, part_id)
        st = seg_u + 1
        for iv in range(seg_v):
            for iu in range(seg_u):
                a = sv + iv * st + iu
                b = a + 1
                c = a + st
                d = c + 1
                self.indices.extend((a, b, c, b, d, c))

    def add_airfoil_wing(self, span_pts, chord_fn, thick_fn, sweep_z_fn, y_fn, tilt_fn, part_id, seg_prof=12, tint=(1.0, 1.0, 1.0)):
        """Sculpted aerodynamic airfoil wing extruded smoothly along X span."""
        rings = []
        uv_rings = []
        for si, x in enumerate(span_pts):
            ch = chord_fn(x)
            th = thick_fn(x)
            cz = sweep_z_fn(x)
            cy = y_fn(x)
            tl = tilt_fn(x)
            ct, st = math.cos(tl), math.sin(tl)
            ring = []
            uvr = []
            for k in range(seg_prof):
                a = (k / seg_prof) * math.pi * 2.0
                # Teardrop cambered F1 inverted-airfoil cross-section (downforce!)
                lx = 0.5 * math.cos(a)  # +0.5 leading edge -> -0.5 trailing edge
                camber = -0.14 * (1.0 - (lx * 2.0) ** 2) * ch
                ly = 0.5 * th * math.sin(a) * (0.72 + 0.35 * (lx + 0.5)) + camber
                # Rotate by attack tilt
                rz = lx * ch * ct - ly * st
                ry = lx * ch * st + ly * ct
                ring.append((x, cy + ry, cz + rz))
                uvr.append((si / max(1, len(span_pts) - 1), k / seg_prof))
            rings.append(ring)
            uv_rings.append(uvr)
        self.add_loft(rings, part_id, tint=tint, cap_start=True, cap_end=True, uv_rings=uv_rings, flip_winding=True)


# =============================================================================
# MESH 0: High-Detail Sculpted 2026 Formula 1 Car (~4,800 verts / ~7,800 tris)
# =============================================================================
def build_sculpted_f1_car():
    m = MeshBuilder()

    # 1. Compound-Curved Monocoque Nose Cone -> Cockpit -> Engine Cover (partId = 0)
    #    Sleek 2026 F1 rounded duckbill spoon nose tapering smoothly from curved bulkhead!
    stations = [
        # (z, halfW, yBot, yTop, flatTop, roundness)
        (-1.92, 0.14, 0.22, 0.44, 0.3, 1.6),
        (-1.62, 0.21, 0.18, 0.56, 0.4, 1.7),
        (-1.24, 0.28, 0.16, 0.72, 0.5, 1.8),
        (-0.82, 0.34, 0.15, 0.88, 0.55, 1.9),
        (-0.46, 0.36, 0.14, 0.94, 0.65, 2.0),  # Roll hoop / airbox peak
        (-0.22, 0.35, 0.14, 0.64, 0.85, 2.2),  # Cockpit rear rim
        (0.16,  0.34, 0.14, 0.62, 0.85, 2.2),  # Cockpit mid
        (0.56,  0.33, 0.15, 0.63, 0.80, 2.1),  # Cockpit front bulkhead
        (0.96,  0.28, 0.17, 0.55, 0.75, 2.0),  # Upper nose slope
        (1.42,  0.23, 0.18, 0.44, 0.70, 2.0),  # Mid nose
        (1.88,  0.19, 0.18, 0.33, 0.65, 2.1),  # Front suspension nose
        (2.30,  0.155, 0.16, 0.25, 0.60, 2.2), # Rounded duckbill nose
        (2.50,  0.130, 0.155, 0.215, 0.55, 2.2), # Spoon nose front
        (2.58,  0.075, 0.160, 0.195, 0.50, 2.0),
    ]
    ns = 18
    body_rings = []
    body_uvs = []
    for z, hw, yb, yt, flat_top, rnd in stations:
        ym = 0.5 * (yb + yt)
        hy = 0.5 * (yt - yb)
        ring = []
        uvr = []
        for k in range(ns):
            a = (k / ns) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            # Super-ellipse for realistic flattened belly & sculpted curved top chassis
            sx = math.copysign(abs(ca) ** (2.0 / rnd), ca)
            sy = math.copysign(abs(sa) ** (2.0 / (rnd if sa >= 0 else 2.8)), sa)
            # Carve shallow cockpit depression along top between z=-0.18..+0.48
            cockpit_dip = 0.0
            if -0.24 < z < 0.52 and sy > 0.35 and abs(sx) < 0.72:
                cockpit_dip = -0.14 * math.sin(clamp((z + 0.24) / 0.76, 0.0, 1.0) * math.pi) * (1.0 - abs(sx) / 0.72)
            ring.append((sx * hw, ym + sy * hy + cockpit_dip, z))
            # UV encodes longitudinal z in [0,1] and lateral abs(x) for crisp racing stripes!
            uvr.append(((z + 2.5) / 5.2, sx * 0.5 + 0.5))
        body_rings.append(ring)
        body_uvs.append(uvr)
    m.add_loft(body_rings, part_id=0, cap_start=True, cap_end=True, uv_rings=body_uvs)

    # 2. Deeply Undercut Modern Downwash Sidepods (left & right, partId = 0)
    #    Authentic smooth curved inlets -> wide sculpted shoulder -> deep lower undercut -> coke-bottle taper!
    for side in (-1.0, 1.0):
        sp_stations = [
            # (z, cx, hw, yb, yt, undercut)
            (-1.58, side * 0.34, 0.10, 0.16, 0.32, 0.02),
            (-1.26, side * 0.44, 0.18, 0.15, 0.44, 0.06),
            (-0.88, side * 0.54, 0.24, 0.15, 0.54, 0.10),
            (-0.46, side * 0.60, 0.27, 0.16, 0.59, 0.12),
            (-0.04, side * 0.61, 0.27, 0.19, 0.60, 0.15),
            (0.36,  side * 0.58, 0.25, 0.24, 0.59, 0.18),  # Deep undercut front!
            (0.64,  side * 0.52, 0.21, 0.32, 0.57, 0.12),  # Sidepod lip / inlet brow
            (0.72,  side * 0.48, 0.16, 0.37, 0.54, 0.05),
        ]
        sp_rings = []
        sp_uvs = []
        for z, cx, hw, yb, yt, uc in sp_stations:
            ym = 0.5 * (yb + yt)
            hy = 0.5 * (yt - yb)
            ring = []
            uvr = []
            for k in range(14):
                a = (k / 14.0) * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                # Flatten bottom undercut inward on lower outer edge
                x_off = ca * hw
                if sa < -0.15 and ca * side > 0.0:
                    x_off -= side * uc * (-sa)
                y_off = sa * hy
                ring.append((cx + x_off, ym + y_off, z))
                uvr.append(((z + 2.5) / 5.2, 0.5 + side * (0.25 + 0.25 * ca)))
            sp_rings.append(ring)
            sp_uvs.append(uvr)
        m.add_loft(sp_rings, part_id=0, cap_start=True, cap_end=True, uv_rings=sp_uvs)

        # Dark recessed carbon sidepod radiator intake mouth (partId = 1)
        m.add_box(side * 0.53, 0.46, 0.68, 0.32, 0.16, 0.10, part_id=1)
        # Sidepod aero wing mirrors on thin carbon stalks (partId = 0 & 1)
        m.add_tube([(side * 0.34, 0.60, 0.42), (side * 0.56, 0.68, 0.44)], 0.016, 6, part_id=1)
        m.add_box(side * 0.60, 0.70, 0.44, 0.15, 0.065, 0.09, part_id=0)

    # 3. Sculpted Dorsal Airbox Scoop + Tapered Shark Fin + Broadcast T-Cam (partId = 0, 1, 8)
    fin_stations = [
        (-1.82, 0.022, 0.52, 0.78),
        (-1.35, 0.028, 0.62, 0.88),
        (-0.85, 0.055, 0.72, 0.96),
        (-0.44, 0.115, 0.80, 1.03),
        (-0.24, 0.105, 0.82, 1.02),
    ]
    fin_rings = []
    fin_uvs = []
    for z, hw, yb, yt in fin_stations:
        ym, hy = 0.5 * (yb + yt), 0.5 * (yt - yb)
        fin_rings.append([(math.cos(k / 10.0 * math.pi * 2.0) * hw, ym + math.sin(k / 10.0 * math.pi * 2.0) * hy, z) for k in range(10)])
        fin_uvs.append([(0.10, 0.10) for _ in range(10)])
    m.add_loft(fin_rings, part_id=0, cap_start=True, cap_end=True, uv_rings=fin_uvs)
    # Recessed dark carbon airbox intake opening above driver's helmet
    m.add_sphere(0.0, 0.92, -0.23, 0.085, 0.075, 0.04, 10, 6, part_id=1)
    # Broadcast T-Cam stalk + horizontal camera bar (partId = 1 stalk + partId = 8 yellow/carbon bar)
    m.add_tube([(0.0, 1.01, -0.34), (0.0, 1.15, -0.34)], 0.022, 8, part_id=1)
    m.add_box(0.0, 1.16, -0.34, 0.34, 0.036, 0.065, part_id=8)

    # 4. Sculpted Multi-Element Curved Front Wing + Endplates + Diveplanes (partId = 1 & 0)
    span_fw = [-0.99, -0.82, -0.55, -0.28, 0.0, 0.28, 0.55, 0.82, 0.99]
    # Main carbon lower plane (swept back gently toward tips, raised slightly in center spoon)
    m.add_airfoil_wing(
        span_fw,
        chord_fn=lambda x: 0.42 - 0.06 * abs(x),
        thick_fn=lambda x: 0.042,
        sweep_z_fn=lambda x: 2.50 - 0.18 * (abs(x) ** 1.3),
        y_fn=lambda x: 0.105 + 0.035 * math.exp(-(x * x) * 14.0),
        tilt_fn=lambda x: -0.08,
        part_id=1,
    )
    # Painted upper multi-element cascade flap (team primary/accent color!)
    m.add_airfoil_wing(
        [-0.96, -0.70, -0.40, -0.18, 0.18, 0.40, 0.70, 0.96],
        chord_fn=lambda x: 0.24 - 0.04 * abs(x),
        thick_fn=lambda x: 0.032,
        sweep_z_fn=lambda x: 2.28 - 0.16 * (abs(x) ** 1.2),
        y_fn=lambda x: 0.195 + 0.04 * abs(x),
        tilt_fn=lambda x: -0.26,
        part_id=0,
    )
    # Swept sculpted front wing endplates + outer diveplanes + twin nose pylons
    for side in (-1.0, 1.0):
        ep_rings = []
        ep_uvs = []
        for z_ep, y_top_ep, x_lean in [(2.04, 0.40, 0.04), (2.22, 0.34, 0.02), (2.42, 0.24, 0.0), (2.54, 0.15, -0.02)]:
            cx_ep = side * (0.99 + x_lean)
            ep_rings.append([
                (cx_ep - 0.022, 0.09, z_ep), (cx_ep + 0.022, 0.09, z_ep),
                (cx_ep + 0.018, y_top_ep, z_ep), (cx_ep - 0.018, y_top_ep, z_ep),
            ])
            ep_uvs.append([(0.10, 0.10)] * 4)
        m.add_loft(ep_rings, part_id=0, cap_start=True, cap_end=True, uv_rings=ep_uvs)
        # Outer carbon diveplane
        m.add_box(side * 1.03, 0.24, 2.24, 0.06, 0.022, 0.28, part_id=1)
        # Carbon nose-to-wing mounting pylon
        m.add_box(side * 0.075, 0.15, 2.40, 0.024, 0.10, 0.24, part_id=1)

    # 5. Ground-Effect Carbon Venturi Floor, Edge Winglets & 4-Strake Rear Diffuser (partId = 1)
    #    Tapered organic floor plank matching modern F1 regulations
    floor_stations = [
        (-2.06, 0.56, 0.07, 0.14),
        (-1.62, 0.72, 0.07, 0.13),
        (-1.10, 0.78, 0.07, 0.13),
        (-0.20, 0.80, 0.07, 0.13),
        (0.68,  0.76, 0.07, 0.13),
        (1.06,  0.54, 0.08, 0.13),
        (1.26,  0.26, 0.09, 0.13),
    ]
    fl_rings = []
    for z, hw, yb, yt in floor_stations:
        fl_rings.append([
            (-hw, yb, z), (hw, yb, z), (hw, yt, z), (-hw, yt, z),
        ])
    m.add_loft(fl_rings, part_id=1, cap_start=True, cap_end=True)
    # Raised Venturi floor-edge vortex fences (left & right)
    for side in (-1.0, 1.0):
        m.add_box(side * 0.78, 0.16, 0.15, 0.028, 0.12, 1.48, part_id=1)
        # Front bargeboard floor fences
        m.add_box(side * 0.44, 0.18, 0.92, 0.025, 0.16, 0.36, part_id=1)
        m.add_box(side * 0.60, 0.17, 0.84, 0.025, 0.14, 0.30, part_id=1)
    # Sculpted rear diffuser ramp + 4 vertical diffuser strakes
    diff_rings = [
        [(-0.56, 0.08, -1.62), (0.56, 0.08, -1.62), (0.56, 0.18, -1.62), (-0.56, 0.18, -1.62)],
        [(-0.56, 0.16, -1.94), (0.56, 0.16, -1.94), (0.56, 0.28, -1.94), (-0.56, 0.28, -1.94)],
        [(-0.52, 0.25, -2.14), (0.52, 0.25, -2.14), (0.52, 0.34, -2.14), (-0.52, 0.34, -2.14)],
    ]
    m.add_loft(diff_rings, part_id=1, cap_start=True, cap_end=True)
    for sx in (-0.42, -0.18, 0.18, 0.42):
        m.add_box(sx, 0.20, -1.96, 0.024, 0.18, 0.38, part_id=1)
    # Central titanium exhaust tailpipe (`partId = 10` metallic)
    m.add_tube([(0.0, 0.46, -1.86), (0.0, 0.47, -2.18)], 0.055, 12, part_id=10)

    # 6. Swept Rear Wing Main Plane, Curved Endplates, Twin Swan-Neck Pylons & DRS Flap (partId = 0, 1, 4, 5)
    span_rw = [-0.59, -0.32, 0.0, 0.32, 0.59]
    # Lower beam wing (`partId = 1` carbon)
    m.add_airfoil_wing(
        [-0.48, 0.0, 0.48],
        chord_fn=lambda x: 0.24,
        thick_fn=lambda x: 0.032,
        sweep_z_fn=lambda x: -2.08,
        y_fn=lambda x: 0.46,
        tilt_fn=lambda x: -0.22,
        part_id=1,
    )
    # Upper main plane (`partId = 0` glossy body spoon profile)
    m.add_airfoil_wing(
        span_rw,
        chord_fn=lambda x: 0.34,
        thick_fn=lambda x: 0.044,
        sweep_z_fn=lambda x: -2.12,
        y_fn=lambda x: 0.74 - 0.035 * math.exp(-(x * x) * 6.0),
        tilt_fn=lambda x: -0.16,
        part_id=0,
    )
    # Animated DRS top airfoil flap (`partId = 4` pivots around y=0.86, z=-2.28 in vsCar!)
    m.add_airfoil_wing(
        span_rw,
        chord_fn=lambda x: 0.24,
        thick_fn=lambda x: 0.034,
        sweep_z_fn=lambda x: -2.26,
        y_fn=lambda x: 0.89,
        tilt_fn=lambda x: -0.38,
        part_id=4,
    )
    # Curved rear wing endplates + rear endplate FIA rain LED strips!
    for side in (-1.0, 1.0):
        r_ep = []
        r_ep_uvs = []
        for y_ep, z0_ep, z1_ep, x_off in [
            (0.32, -2.28, -1.94, 0.54),
            (0.54, -2.34, -1.90, 0.58),
            (0.76, -2.38, -1.92, 0.61),
            (0.98, -2.38, -2.06, 0.61),
        ]:
            cx_ep = side * x_off
            r_ep.append([
                (cx_ep - 0.022, y_ep, z0_ep), (cx_ep + 0.022, y_ep, z0_ep),
                (cx_ep + 0.022, y_ep, z1_ep), (cx_ep - 0.022, y_ep, z1_ep),
            ])
            r_ep_uvs.append([(0.10, 0.10)] * 4)
        m.add_loft(r_ep, part_id=0, cap_start=True, cap_end=True, uv_rings=r_ep_uvs)
        # Rear wing endplate vertical red rain LED strip (`partId = 5`)
        m.add_box(side * 0.60, 0.66, -2.37, 0.030, 0.28, 0.026, part_id=5)
        # Curved carbon swan-neck rear wing pylon
        m.add_tube(
            [(side * 0.09, 0.46, -1.86), (side * 0.09, 0.68, -1.96), (side * 0.09, 0.82, -2.06), (side * 0.09, 0.77, -2.14)],
            0.022, 8, part_id=1
        )
    # Central FIA vertical rear crash-structure rain / ERS LED light (`partId = 5`)
    m.add_box(0.0, 0.34, -2.20, 0.095, 0.20, 0.07, part_id=5)

    # 7. Curved 3D Titanium Halo + Cockpit Steering Wheel + Driver Helmet & Mirror Visor (`partId = 1, 6, 8`)
    #    Central front Halo pillar curving smoothly up from nose bulkhead
    m.add_tube([(0.0, 0.58, 0.62), (0.0, 0.76, 0.58), (0.0, 0.88, 0.51)], [0.032, 0.028, 0.032], 10, part_id=1)
    #    Left & right curved titanium Halo hoop wrapping gracefully back to the roll hoop!
    for side in (-1.0, 1.0):
        halo_pts = []
        for k in range(11):
            t = k / 10.0
            ang = t * math.pi * 0.82
            hx = side * 0.30 * math.sin(ang)
            hz = 0.51 - 0.72 * (t ** 1.15)
            hy = 0.88 - 0.14 * (t ** 1.6) + 0.02 * math.sin(t * math.pi)
            halo_pts.append((hx, hy, hz))
        m.add_tube(halo_pts, 0.030, 10, part_id=1)
    # Dark carbon cockpit seat headrest & butterfly F1 steering wheel (`partId = 1`)
    m.add_box(0.0, 0.58, 0.38, 0.24, 0.13, 0.04, part_id=1)
    m.add_box(0.0, 0.63, -0.18, 0.34, 0.16, 0.14, part_id=1)
    # Smooth spherical metallic driver helmet (`partId = 6`) + curved iridescent mirror visor (`partId = 8`)!
    m.add_sphere(0.0, 0.71, 0.05, 0.145, 0.155, 0.175, 16, 12, part_id=6)
    # Aerodynamic helmet chin/crown spoiler
    m.add_box(0.0, 0.76, -0.08, 0.14, 0.045, 0.12, part_id=6)
    # Wrap-around reflective mirror visor (`partId = 8`) cleanly fitted across front of helmet
    v_sv = len(m.pos)
    for iv in range(5):
        v = iv / 4.0
        phi = (0.36 + v * 0.24) * math.pi
        sp, cp = math.sin(phi), math.cos(phi)
        for iu in range(11):
            u = iu / 10.0
            th = (u - 0.5) * 1.85  # centered around +Z (front of helmet!)
            dx = sp * math.sin(th)
            dy = cp
            dz = sp * math.cos(th)
            m.add_v((dx * 0.153, 0.71 + dy * 0.160, 0.05 + dz * 0.183), v_norm((dx, dy, dz)), (u, v), (1, 1, 1), part_id=8)
    for iv in range(4):
        for iu in range(10):
            a = v_sv + iv * 11 + iu
            m.indices.extend((a, a + 11, a + 1, a + 1, a + 11, a + 12))

    # 8. Slender 3D Tubular Double-Wishbone & Pushrod Suspension Arms (front & rear, partId = 1)
    for side in (-1.0, 1.0):
        # Front upper & lower double wishbones + diagonal pushrod
        m.add_tube([(side * 0.17, 0.42, 1.76), (side * 0.74, 0.42, 1.62)], 0.017, 6, part_id=1)
        m.add_tube([(side * 0.19, 0.42, 1.38), (side * 0.74, 0.42, 1.62)], 0.017, 6, part_id=1)
        m.add_tube([(side * 0.15, 0.22, 1.76), (side * 0.74, 0.25, 1.62)], 0.018, 6, part_id=1)
        m.add_tube([(side * 0.17, 0.22, 1.38), (side * 0.74, 0.25, 1.62)], 0.018, 6, part_id=1)
        m.add_tube([(side * 0.20, 0.46, 1.48), (side * 0.72, 0.27, 1.62)], 0.015, 6, part_id=1)  # Pullrod/pushrod
        # Rear upper & lower double wishbones + driveshaft
        m.add_tube([(side * 0.18, 0.44, -1.42), (side * 0.74, 0.44, -1.58)], 0.019, 6, part_id=1)
        m.add_tube([(side * 0.16, 0.44, -1.78), (side * 0.74, 0.44, -1.58)], 0.019, 6, part_id=1)
        m.add_tube([(side * 0.18, 0.23, -1.42), (side * 0.74, 0.26, -1.58)], 0.020, 6, part_id=1)
        m.add_tube([(side * 0.16, 0.23, -1.78), (side * 0.74, 0.26, -1.58)], 0.020, 6, part_id=1)
        m.add_tube([(side * 0.18, 0.36, -1.58), (side * 0.74, 0.37, -1.58)], 0.026, 8, part_id=1)  # Driveshaft

    # 9. Sculpted 32-Segment Rounded-Shoulder Pirelli Slick Tires + 10-Spoke Forged Alloy Rims
    #    + Glowing Carbon-Ceramic Brake Discs + Curved Carbon Wheel-Brow Winglets!
    def add_f1_wheel(cx, cy, cz, r_outer, width, is_front):
        side = 1.0 if cx >= 0 else -1.0
        tire_part = 2 if is_front else 3
        rim_part = 9 if is_front else 10
        segs = 28
        hx = width * 0.5
        r_rim = r_outer * 0.58  # Authentic 18-inch modern F1 low-profile tire proportions!

        # 9a. Smooth rounded-shoulder toroidal Pirelli slick tire profile (10 profile points around tire section!)
        # UV.x encodes normalized radial distance from rim (0=rim bead, 0.5=mid-sidewall Pirelli stripe, 1.0=tread!)
        prof = [
            # (x_local, radius, uv_radial)
            (-hx * 0.72, r_rim, 0.0),
            (-hx * 0.96, r_rim + (r_outer - r_rim) * 0.40, 0.42),
            (-hx * 1.00, r_rim + (r_outer - r_rim) * 0.80, 0.78),
            (-hx * 0.84, r_outer * 0.985, 0.96),
            (-hx * 0.42, r_outer, 1.0),
            (hx * 0.42,  r_outer, 1.0),
            (hx * 0.84,  r_outer * 0.985, 0.96),
            (hx * 1.00,  r_rim + (r_outer - r_rim) * 0.80, 0.78),
            (hx * 0.96,  r_rim + (r_outer - r_rim) * 0.40, 0.42),
            (hx * 0.72,  r_rim, 0.0),
        ]
        sv_t = len(m.pos)
        si_t = len(m.indices)
        for i in range(segs):
            a = (i / segs) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            for xl, rad, uvr in prof:
                # Flip profile x for left vs right so outer sidewall always has uvr in [0.35..0.65] cleanly
                m.add_v(
                    (cx + xl * side, cy + ca * rad, cz + sa * rad),
                    (0.0, ca, sa),
                    (uvr, i / segs),
                    (1, 1, 1),
                    tire_part,
                )
        np_p = len(prof)
        for i in range(segs):
            inext = (i + 1) % segs
            for j in range(np_p - 1):
                a = sv_t + i * np_p + j
                b = sv_t + i * np_p + (j + 1)
                c = sv_t + inext * np_p + j
                d = sv_t + inext * np_p + (j + 1)
                if side > 0:
                    m.indices.extend((a, b, c, b, d, c))
                else:
                    m.indices.extend((a, c, b, b, c, d))
        m.smooth_normals(sv_t, si_t)

        # 9b. Deep-dish 18-inch forged metallic alloy rim barrel + 10 sculpted spokes + center lock nut!
        rim_x_out = cx + side * (hx * 0.68)
        rim_x_in = cx + side * (hx * 0.16)
        # Outer rim lip ring
        sv_r = len(m.pos)
        si_r = len(m.indices)
        for i in range(20):
            a = (i / 20.0) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            m.add_v((rim_x_out, cy + ca * (r_rim * 1.02), cz + sa * (r_rim * 1.02)), (side, ca * 0.3, sa * 0.3), (0.5, 0.5), (1, 1, 1), rim_part)
            m.add_v((rim_x_out - side * 0.04, cy + ca * (r_rim * 0.88), cz + sa * (r_rim * 0.88)), (side, -ca * 0.5, -sa * 0.5), (0.5, 0.5), (1, 1, 1), rim_part)
            m.add_v((rim_x_in, cy + ca * (r_rim * 0.84), cz + sa * (r_rim * 0.84)), (side, -ca * 0.7, -sa * 0.7), (0.5, 0.5), (1, 1, 1), rim_part)
        for i in range(20):
            inext = (i + 1) % 20
            for j in range(2):
                a = sv_r + i * 3 + j
                b = a + 1
                c = sv_r + inext * 3 + j
                d = c + 1
                m.indices.extend((a, b, c, b, d, c))
        # 10 metallic alloy spokes radiating from hub to rim lip
        for spk in range(10):
            a = (spk / 10.0) * math.pi * 2.0
            p0 = (rim_x_in + side * 0.06, cy + math.cos(a) * 0.055, cz + math.sin(a) * 0.055)
            p1 = (rim_x_out - side * 0.03, cy + math.cos(a) * (r_rim * 0.90), cz + math.sin(a) * (r_rim * 0.90))
            m.add_tube([p0, p1], 0.015, 5, part_id=rim_part)
        # Center-lock wheel hub & nut
        m.add_tube([(rim_x_in, cy, cz), (rim_x_out + side * 0.02, cy, cz)], [0.068, 0.046], 10, part_id=rim_part)

        # 9c. Glowing carbon-ceramic brake rotor inside the wheel (`partId = 11` for front / `12` for rear!)
        #     Wait: using `partId = 11` (front brake rotor steers with front wheel!) and `partId = 12` (rear brake rotor)
        brk_part = 11 if is_front else 12
        brk_x = cx + side * (hx * 0.04)
        sv_b = len(m.pos)
        for i in range(16):
            a = (i / 16.0) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            m.add_v((brk_x + side * 0.02, cy + ca * (r_rim * 0.78), cz + sa * (r_rim * 0.78)), (side, 0, 0), (0.8, 0.5), (1, 1, 1), brk_part)
            m.add_v((brk_x + side * 0.02, cy + ca * (r_rim * 0.36), cz + sa * (r_rim * 0.36)), (side, 0, 0), (0.2, 0.5), (1, 1, 1), brk_part)
        for i in range(16):
            inext = (i + 1) % 16
            a = sv_b + i * 2
            b = a + 1
            c = sv_b + inext * 2
            d = c + 1
            m.indices.extend((a, b, c, b, d, c))

        # 9d. Iconic modern F1 curved woven-carbon front wheel-brow aero winglet (`partId = 13` steers with front wheel!)
        if is_front:
            brow_pts = []
            for k in range(7):
                a = -0.35 + (k / 6.0) * 1.45
                by = cy + math.cos(a) * (r_outer + 0.052)
                bz = cz + math.sin(a) * (r_outer + 0.052)
                brow_pts.append((cx - side * (hx * 0.65), by, bz))
            m.add_tube(brow_pts, 0.020, 6, part_id=13)

    add_f1_wheel(0.86, 0.36, 1.62, 0.36, 0.36, True)
    add_f1_wheel(-0.86, 0.36, 1.62, 0.36, 0.36, True)
    add_f1_wheel(0.88, 0.38, -1.58, 0.38, 0.48, False)
    add_f1_wheel(-0.88, 0.38, -1.58, 0.38, 0.48, False)

    # 10. Grounded under-car contact shadow plate matching exact chassis/wheel footprint (`partId = 7`)
    m.add_quad(
        (-0.98, 0.032, -2.26), (0.98, 0.032, -2.26), (0.98, 0.032, 2.48), (-0.98, 0.032, 2.48),
        (0, 1, 0), (0, 0), (1, 0), (1, 1), (0, 1), (1, 1, 1), part_id=7
    )

    print(f"[f1-bake] Sculpted 2026 F1 Car: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 1: Unique World-Space Circuit Architecture (Start Bridge, Pit Complex,
#         Race Control Tower, 12 Covered Multi-Tier Grandstands, Brake Boards, Hills)
# =============================================================================
def build_static_circuit_architecture():
    m = MeshBuilder()

    def place_local_box(pos0, fwd, right, up, lx, ly, lz, sx, sy, sz, part_id, tint, tile):
        """Place an oriented box in a circuit trackFrame basis."""
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5

        def to_w(x, y, z):
            wx = pos0[0] + right[0] * (lx + x) + up[0] * (ly + y) + fwd[0] * (lz + z)
            wy = pos0[1] + right[1] * (lx + x) + up[1] * (ly + y) + fwd[1] * (lz + z)
            wz = pos0[2] + right[2] * (lx + x) + up[2] * (ly + y) + fwd[2] * (lz + z)
            return (wx, wy, wz)

        def to_n(x, y, z):
            return v_norm((
                right[0] * x + up[0] * y + fwd[0] * z,
                right[1] * x + up[1] * y + fwd[1] * z,
                right[2] * x + up[2] * y + fwd[2] * z,
            ))

        uvs = [remap_uv(0.05, 0.05, tile), remap_uv(0.95, 0.05, tile), remap_uv(0.95, 0.95, tile), remap_uv(0.05, 0.95, tile)]
        faces = [
            ((0, 1, 0), [(-hx, hy, -hz), (hx, hy, -hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, -1, 0), [(-hx, -hy, hz), (hx, -hy, hz), (hx, -hy, -hz), (-hx, -hy, -hz)]),
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
        ]
        for nr, pts in faces:
            m.add_quad(to_w(*pts[0]), to_w(*pts[1]), to_w(*pts[2]), to_w(*pts[3]), to_n(*nr), uvs[0], uvs[1], uvs[2], uvs[3], tint, part_id)

    # 1. Iconic FIA Start/Finish Steel-Truss Timing Bridge + 5 Glowing Start Light Pods (`s = 0.0`)
    p0, fwd0, right0, up0, _ = track_frame(0.0)
    # Twin concrete bridge bases + steel lattice columns on left & right of track
    for side in (-1.0, 1.0):
        place_local_box(p0, fwd0, right0, up0, side * 16.4, 1.4, 0.0, 2.2, 2.8, 2.8, 1, (1.0, 1.0, 1.0), TILE_CONCRETE)
        place_local_box(p0, fwd0, right0, up0, side * 16.4, 6.2, -0.9, 0.45, 7.6, 0.45, 2, (0.85, 0.88, 0.94), TILE_METAL)
        place_local_box(p0, fwd0, right0, up0, side * 16.4, 6.2, 0.9, 0.45, 7.6, 0.45, 2, (0.85, 0.88, 0.94), TILE_METAL)
    # Upper & lower horizontal truss chords + fascia banner board
    place_local_box(p0, fwd0, right0, up0, 0.0, 9.4, 0.0, 34.4, 1.9, 2.2, 2, (0.12, 0.14, 0.18), TILE_METAL)
    # Crisp motorsport crimson & white top fascia trim + illuminated sponsor accent strip
    place_local_box(p0, fwd0, right0, up0, 0.0, 10.45, 0.0, 34.8, 0.35, 2.35, 3, (1.15, 0.12, 0.14), TILE_METAL)
    place_local_box(p0, fwd0, right0, up0, 0.0, 8.35, 0.0, 34.8, 0.22, 2.35, 3, (1.18, 1.18, 1.22), TILE_METAL)
    # 5 authentic FIA Start Light Pods suspended cleanly below the bridge (`partId = 5` glowing green/red!)
    for pi in range(5):
        px = -6.0 + pi * 3.0
        place_local_box(p0, fwd0, right0, up0, px, 7.55, -0.25, 0.85, 1.20, 0.55, 2, (0.08, 0.09, 0.11), TILE_METAL)
        place_local_box(p0, fwd0, right0, up0, px, 7.45, -0.58, 0.62, 0.68, 0.12, 5, (0.08, 1.35, 0.52), TILE_METAL)
        place_local_box(p0, fwd0, right0, up0, px, 7.45, 0.08, 0.62, 0.68, 0.12, 5, (0.08, 1.35, 0.52), TILE_METAL)

    # 2. Modern Formula 1 Pit Building Complex & Glass Race Control Tower (along start/finish straight!)
    #    Check curvature at s=0 so we put Pit Complex on the convex outside (`outSide`)!
    p_pit, fwd_p, right_p, up_p, curv_p = track_frame(0.985)
    pit_side = -1.0 if curv_p >= 0.0 else 1.0
    # Race Control Glass Tower right beside Start/Finish bridge
    place_local_box(p0, fwd0, right0, up0, pit_side * 22.5, 6.5, 0.0, 6.5, 13.0, 8.5, 1, (1.08, 1.08, 1.12), TILE_CONCRETE)
    place_local_box(p0, fwd0, right0, up0, pit_side * 22.2, 10.6, 0.0, 7.2, 3.2, 9.2, 6, (0.35, 0.62, 0.92), TILE_METAL)  # Tinted glass control room
    place_local_box(p0, fwd0, right0, up0, pit_side * 22.5, 12.8, 0.0, 8.0, 0.6, 10.2, 2, (0.86, 0.88, 0.92), TILE_METAL)
    # 7 Modular Pit Lane Garage Bays spanning s = 0.935 .. 0.988
    for bi in range(7):
        sb = (0.938 + bi * 0.0085) % 1.0
        pb, fb, rb, ub, _ = track_frame(sb)
        # Main pit building concrete block + upper Paddock Club terrace + cantilevered roof
        place_local_box(pb, fb, rb, ub, pit_side * 25.5, 4.2, 0.0, 9.5, 8.4, 11.8, 1, (1.04, 1.05, 1.08), TILE_CONCRETE)
        place_local_box(pb, fb, rb, ub, pit_side * 24.0, 8.7, 0.0, 12.5, 0.65, 12.2, 2, (0.92, 0.94, 0.98), TILE_METAL)
        place_local_box(pb, fb, rb, ub, pit_side * 20.6, 7.6, 0.0, 0.4, 1.1, 11.8, 3, (1.15, 0.12, 0.14), TILE_METAL)
        # Dark recessed pit garage interior + warm overhead garage ceiling light bar (realistic day & night!)
        place_local_box(pb, fb, rb, ub, pit_side * 20.68, 2.1, 0.0, 0.30, 3.5, 7.6, 2, (0.12, 0.14, 0.17), TILE_METAL)
        place_local_box(pb, fb, rb, ub, pit_side * 20.48, 3.68, 0.0, 0.25, 0.28, 7.2, 5, (1.15, 0.96, 0.68), TILE_METAL)
        # Upper Paddock Club glass windows (`partId = 6`)
        place_local_box(pb, fb, rb, ub, pit_side * 20.65, 5.8, 0.0, 0.35, 2.0, 10.6, 6, (0.28, 0.48, 0.72), TILE_METAL)

    # 3. 14 Multi-Tier Covered Architectural Grandstands placed on convex outsides around the circuit!
    stand_s_list = [0.04, 0.09, 0.15, 0.22, 0.30, 0.38, 0.46, 0.54, 0.62, 0.70, 0.78, 0.85, 0.90, 0.96]
    for idx_st, ss in enumerate(stand_s_list):
        ps, fs, rs, us, cs = track_frame(ss)
        out_side = -1.0 if cs >= 0.0 else 1.0
        # Keep opposite side of pit lane at s=0.96 so grandstand faces pit garages cleanly!
        if ss > 0.93 or ss < 0.02:
            out_side = -pit_side
        lat0 = out_side * 23.5
        stand_len = 26.0
        # Rear concrete concourse wall
        place_local_box(ps, fs, rs, us, lat0 + out_side * 5.8, 4.5, 0.0, 1.2, 9.0, stand_len, 1, (0.92, 0.94, 0.96), TILE_CONCRETE)
        # 5 stepped concrete seating tiers with colorful spectator crowd bands (`partId = 4`!)
        for tier in range(5):
            tl = lat0 + out_side * (-3.0 + tier * 2.0)
            ty = 1.1 + tier * 1.35
            place_local_box(ps, fs, rs, us, tl, ty * 0.5, 0.0, 2.1, ty, stand_len - 0.6, 1, (0.86, 0.88, 0.90), TILE_CONCRETE)
            # Colorful spectator seating strip along each step (`partId = 4` procedural crowd dots!)
            place_local_box(ps, fs, rs, us, tl - out_side * 0.25, ty + 0.32, 0.0, 1.35, 0.64, stand_len - 1.2, 4, (1.0, 1.0, 1.0), TILE_CONCRETE)
        # 4 sleek cantilevered steel canopy columns + sloped corrugated metal roof!
        for z_col in (-11.5, -3.8, 3.8, 11.5):
            place_local_box(ps, fs, rs, us, lat0 + out_side * 5.4, 9.6, z_col, 0.55, 2.8, 0.55, 2, (0.82, 0.86, 0.92), TILE_METAL)
            place_local_box(ps, fs, rs, us, lat0 + out_side * 1.2, 10.6, z_col, 9.2, 0.42, 0.38, 2, (0.84, 0.88, 0.94), TILE_METAL)
        # Canopy roof deck (`corrugated_iron`) + crisp crimson/white accent edge
        place_local_box(ps, fs, rs, us, lat0 + out_side * 0.8, 10.95, 0.0, 11.8, 0.38, stand_len + 1.2, 2, (0.96, 0.98, 1.02), TILE_METAL)
        accent_tint = (1.12, 0.14, 0.16) if (idx_st % 2 == 0) else (0.14, 0.42, 0.98)
        place_local_box(ps, fs, rs, us, lat0 - out_side * 5.0, 10.85, 0.0, 0.42, 0.72, stand_len + 1.4, 3, accent_tint, TILE_METAL)

    # 4. Crisp 150m / 100m / 50m FIA Braking Distance Marker Boards before major braking zones
    for brake_s in (0.12, 0.44, 0.68, 0.84):
        for k, offset_s in enumerate((0.025, 0.016, 0.008)):
            bs = (brake_s - offset_s) % 1.0
            pb, fb, rb, ub, cb = track_frame(bs)
            side = -1.0 if cb >= 0.0 else 1.0
            place_local_box(pb, fb, rb, ub, side * 14.8, 0.85, 0.0, 0.18, 1.1, 1.6, 3, (1.22, 1.22, 1.22), TILE_METAL)
            place_local_box(pb, fb, rb, ub, side * 14.8, 1.45, 0.0, 0.22, 0.22, 1.65, 3, (1.15, 0.12, 0.12), TILE_METAL)

    # 5. Scenic Rolling Alpine/Spa-Francorchamps Circuit Horizon Hills (`r in [340..540m]`, `partId = 7`)
    sv_h = len(m.pos)
    si_h = len(m.indices)
    seg_a, seg_r = 64, 5
    for ir in range(seg_r + 1):
        f = ir / seg_r
        rad = 315.0 + f * 245.0
        for ia in range(seg_a + 1):
            ang = (ia / seg_a) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            ridge = (
                math.sin(ang * 3.0 + 0.5) * 0.42
                + math.cos(ang * 5.0 - 1.1) * 0.30
                + math.sin(ang * 9.0 + 0.3) * 0.16
                + 0.55
            )
            h_env = math.sin(f * math.pi) ** 0.85
            py = -2.0 + ridge * h_env * 62.0
            px, pz = ca * rad, sa * rad
            gu = 1.0 - abs((ia * 0.25) % 2.0 - 1.0)
            gv = 1.0 - abs((f * 2.0) % 2.0 - 1.0)
            tint = mix3((0.68, 0.88, 0.56), (0.48, 0.66, 0.46), f)
            m.add_v((px, py, pz), (0.0, 1.0, 0.0), remap_uv(gu, gv, TILE_GRASS), tint, part_id=7)
    st_h = seg_a + 1
    for ir in range(seg_r):
        for ia in range(seg_a):
            a = sv_h + ir * st_h + ia
            b = a + 1
            c = a + st_h
            d = c + 1
            m.indices.extend((a, b, c, b, d, c))
    m.smooth_normals(sv_h, si_h)

    print(f"[f1-bake] Static Circuit Architecture (Bridge, Pits, 14 Grandstands, Hills): {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 2: Real CC0 Poly Haven Photogrammetry Trackside Tree (`island_tree_02`, ~1,800v)
#         Instanced 96 times around the circuit via `@builtin(instance_index)`!
# =============================================================================
def build_cc0_circuit_tree():
    m = MeshBuilder()
    rng = seeded_rng(19502026)
    g_tree, read_tree = load_gltf(os.path.join(PH_DIR, "island_tree_02", "island_tree_02_1k.gltf"))

    # Trunk (`prim[0]`) welded cleanly to ~420 verts (read fast, looks rich at circuit scale!)
    pt0 = g_tree["meshes"][0]["primitives"][0]
    tp0 = read_tree(pt0["attributes"]["POSITION"])
    tn0 = read_tree(pt0["attributes"]["NORMAL"])
    tu0 = read_tree(pt0["attributes"]["TEXCOORD_0"])
    ti0 = read_tree(pt0["indices"])
    tpw, tnw, tuw, tiw = weld_mesh(tp0, tn0, tu0, ti0, cell=0.11, uv_cell=None)

    base = len(m.pos)
    for p, n, t in zip(tpw, tnw, tuw):
        m.add_v(p, n, remap_uv(t[0], t[1], TILE_BARK), (1.05, 1.00, 0.94), part_id=8)
    for vi in tiw:
        m.indices.append(base + vi)

    # 260 spatially stratified real 3D curved botanical leaves (`prim[1]` reduced 21v -> 5v/4t diamond leaf!)
    # Scaled 5.2x around stem so 260 real 3D leaves fill the entire crown richly while costing only 1,300 verts!
    pt1 = g_tree["meshes"][0]["primitives"][1]
    lp1 = read_tree(pt1["attributes"]["POSITION"])
    ln1 = read_tree(pt1["attributes"]["NORMAL"])
    lu1 = read_tree(pt1["attributes"]["TEXCOORD_0"])
    n_sprigs = len(lp1) // 21

    voxels = defaultdict(list)
    for s in range(n_sprigs):
        p = lp1[s * 21]
        vk = (int(math.floor(p[0] / 0.25)), int(math.floor(p[1] / 0.25)), int(math.floor(p[2] / 0.25)))
        voxels[vk].append(s)

    selected = []
    vkeys = sorted(voxels.keys())
    layer = 0
    while len(selected) < 520:
        added = 0
        for vk in vkeys:
            lst = voxels[vk]
            if layer < len(lst):
                selected.append(lst[layer])
                added += 1
                if len(selected) >= 520:
                    break
        if added == 0:
            break
        layer += 1

    for s in selected:
        b = s * 21
        pts = lp1[b : b + 21]
        nrm = ln1[b : b + 21]
        uvs = lu1[b : b + 21]
        i_tip = min(range(21), key=lambda k: uvs[k][1])
        i_base = max(range(21), key=lambda k: uvs[k][1])
        i_l = min(range(21), key=lambda k: uvs[k][0])
        i_r = max(range(21), key=lambda k: uvs[k][0])
        mid_u = 0.5 * (uvs[i_l][0] + uvs[i_r][0])
        mid_v = 0.5 * (uvs[i_tip][1] + uvs[i_base][1])
        i_mid = min(range(21), key=lambda k: (uvs[k][0] - mid_u) ** 2 + (uvs[k][1] - mid_v) ** 2)
        pick = [i_base, i_l, i_mid, i_r, i_tip]
        stem = pts[i_base]
        lsc = 5.4
        hf = clamp((stem[1] - 1.3) / 2.0, 0.0, 1.0)
        tint = (0.68 + hf * 0.42, 0.86 + hf * 0.36, 0.58 + hf * 0.22)
        bv = len(m.pos)
        for k in pick:
            pk = pts[k]
            wp = (stem[0] + (pk[0] - stem[0]) * lsc, stem[1] + (pk[1] - stem[1]) * lsc, stem[2] + (pk[2] - stem[2]) * lsc)
            m.add_v(wp, nrm[k], remap_uv(uvs[k][0], uvs[k][1], TILE_LEAVES), tint, part_id=9)
        m.indices.extend((bv, bv + 1, bv + 2, bv, bv + 2, bv + 3, bv + 1, bv + 4, bv + 2, bv + 2, bv + 4, bv + 3))

    print(f"[f1-bake] CC0 Instanced Trackside Tree (island_tree_02): {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 3: Detailed Sculpted FIA Stadium Floodlight Tower (instanced 32x!)
# =============================================================================
def build_floodlight_tower():
    m = MeshBuilder()
    # Concrete base plinth
    m.add_box(0.0, 0.55, 0.0, 1.2, 1.1, 1.2, part_id=1, tint=(0.95, 0.95, 0.98), tile=TILE_CONCRETE)
    # Tapered metallic steel light mast rising 15m and curving gracefully over the track edge
    mast_pts = [
        (0.0, 1.0, 0.0), (0.0, 5.5, 0.0), (0.0, 10.5, 0.0),
        (-0.8, 13.8, 0.0), (-2.4, 15.2, 0.0), (-4.2, 15.5, 0.0),
    ]
    mast_rads = [0.28, 0.24, 0.20, 0.17, 0.14, 0.12]
    m.add_tube(mast_pts, mast_rads, 8, part_id=2, tint=(0.82, 0.86, 0.92))
    # Crossbar & 3 Stadium LED Floodlight Pods (`partId = 5` glowing bright white-blue at NightGP!)
    m.add_box(-4.3, 15.35, 0.0, 0.35, 0.35, 3.8, part_id=2, tint=(0.20, 0.22, 0.26), tile=TILE_METAL)
    for zl in (-1.35, 0.0, 1.35):
        m.add_box(-4.3, 15.10, zl, 0.65, 0.42, 0.85, part_id=2, tint=(0.14, 0.16, 0.20), tile=TILE_METAL)
        m.add_box(-4.55, 14.88, zl, 0.52, 0.12, 0.72, part_id=5, tint=(1.28, 1.34, 1.44), tile=TILE_METAL)
    print(f"[f1-bake] Sculpted Stadium Floodlight Tower: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 4: Real CC0 Poly Haven Photogrammetry FIA Tire-Barrier Stack (`old_tyre`, instanced 44x!)
# =============================================================================
def build_cc0_tire_wall():
    m = MeshBuilder()
    g_tyre, read_tyre = load_gltf(os.path.join(F1A_DIR, "old_tyre", "old_tyre_1k.gltf"))
    p = g_tyre["meshes"][0]["primitives"][0]
    tp = read_tyre(p["attributes"]["POSITION"])
    tn = read_tyre(p["attributes"]["NORMAL"])
    tu = read_tyre(p["attributes"]["TEXCOORD_0"])
    ti = read_tyre(p["indices"])
    # Weld cleanly to ~260 verts per photogrammetry tire!
    tpw, tnw, tuw, tiw = weld_mesh(tp, tn, tu, ti, cell=0.055, uv_cell=None)

    # Stack 3 columns x 3 tires high (lying flat!) forming a 3.8m wide FIA apex tire wall!
    # Raw old_tyre lies in XY plane (z in [-0.08..0.08], x/y in [-0.3..0.3]) -> rotate 90 deg around X so it lies flat!
    scale_t = 1.95  # ~1.17m diameter tire stack
    for col_i, cz in enumerate((-1.25, 0.0, 1.25)):
        # Iconic alternating FIA white / crimson / raw-rubber tire stacks
        col_tint = (1.18, 0.18, 0.18) if col_i == 1 else (1.05, 1.05, 1.08)
        for row_i in range(3):
            cy = 0.18 + row_i * 0.34
            base = len(m.pos)
            for pt, nm, uv in zip(tpw, tnw, tuw):
                # Rotate 90 deg around X: (x, y, z) -> (x, z, -y)
                wx = pt[0] * scale_t
                wy = cy + pt[2] * scale_t * 1.05
                wz = cz - pt[1] * scale_t
                wn = v_norm((nm[0], nm[2], -nm[1]))
                m.add_v((wx, wy, wz), wn, remap_uv(uv[0], uv[1], TILE_TYRE), col_tint, part_id=10)
            for vi in tiw:
                m.indices.append(base + vi)
    print(f"[f1-bake] CC0 FIA Tire-Barrier Stack (9x old_tyre): {len(m.pos)}v, {len(m.indices)//3}t")
    return m


def pack_mesh_chunk(m):
    """Quantize a MeshBuilder into a compact binary chunk (40B header + 18B/vert + u16 indices)."""
    vc = len(m.pos)
    ic = len(m.indices)
    assert vc <= 65535, f"Mesh chunk vertex count {vc} > 65535!"
    min_x = min(p[0] for p in m.pos)
    min_y = min(p[1] for p in m.pos)
    min_z = min(p[2] for p in m.pos)
    max_x = max(p[0] for p in m.pos)
    max_y = max(p[1] for p in m.pos)
    max_z = max(p[2] for p in m.pos)
    sx = max(1e-5, max_x - min_x)
    sy = max(1e-5, max_y - min_y)
    sz = max(1e-5, max_z - min_z)

    out = bytearray()
    out += struct.pack("<III6f", vc, ic, 0, min_x, min_y, min_z, max_x, max_y, max_z)
    pv = struct.Struct("<3H2H3bB3BB").pack
    for p, n, uv, tint, pid in zip(m.pos, m.norm, m.uv, m.tint, m.part):
        px = int(clamp((p[0] - min_x) / sx * 65535.0 + 0.5, 0, 65535))
        py = int(clamp((p[1] - min_y) / sy * 65535.0 + 0.5, 0, 65535))
        pz = int(clamp((p[2] - min_z) / sz * 65535.0 + 0.5, 0, 65535))
        uq = int(clamp(uv[0] * 65535.0 + 0.5, 0, 65535))
        vq = int(clamp(uv[1] * 65535.0 + 0.5, 0, 65535))
        nn = v_norm(n)
        nx = int(clamp(round(nn[0] * 127.0), -127, 127))
        ny = int(clamp(round(nn[1] * 127.0), -127, 127))
        nz = int(clamp(round(nn[2] * 127.0), -127, 127))
        tr = int(clamp(tint[0] / 1.5 * 255.0 + 0.5, 0, 255))
        tg = int(clamp(tint[1] / 1.5 * 255.0 + 0.5, 0, 255))
        tb = int(clamp(tint[2] / 1.5 * 255.0 + 0.5, 0, 255))
        out += pv(px, py, pz, uq, vq, nx, ny, nz, pid, tr, tg, tb, 0)
    if len(out) % 4 != 0:
        out += b"\x00" * (4 - (len(out) % 4))
    out += struct.pack(f"<{ic}H", *m.indices)
    if len(out) % 4 != 0:
        out += b"\x00" * (4 - (len(out) % 4))
    return bytes(out)


def main():
    meshes = [
        build_sculpted_f1_car(),
        build_static_circuit_architecture(),
        build_cc0_circuit_tree(),
        build_floodlight_tower(),
        build_cc0_tire_wall(),
    ]
    chunks = [pack_mesh_chunk(m) for m in meshes]
    os.makedirs(ASSETS_DIR, exist_ok=True)
    with open(OUT_PACK, "wb") as f:
        # Pack header: magic 'PWF1' + uint32 meshCount + uint32[meshCount] byteLengths
        f.write(struct.pack(f"<4sI{len(chunks)}I", b"PWF1", len(chunks), *[len(c) for c in chunks]))
        for c in chunks:
            f.write(c)

    print(f"[f1-bake] Wrote {OUT_PACK} ({os.path.getsize(OUT_PACK)/1024:.1f} KB across {len(chunks)} meshes)")

    credits = """Formula 1 Grand Prix 3D Assets Credits (All CC0 1.0 Universal Public Domain)
==========================================================================

The photogrammetry 3D props and PBR diffuse textures baked into
`f1-pack.bin` and `f1-atlas.jpg` are sourced from Poly Haven
(https://polyhaven.com/) under the CC0 1.0 Universal Public Domain license:

- Asphalt Track (`asphalt_track`): https://polyhaven.com/a/asphalt_track
- Gravel Stones (`gravel_stones`): https://polyhaven.com/a/gravel_stones
- Leafy Grass (`leafy_grass`): https://polyhaven.com/a/leafy_grass
- Concrete Road Barrier (`concrete_road_barrier`): https://polyhaven.com/a/concrete_road_barrier
- Corrugated Iron (`corrugated_iron`): https://polyhaven.com/a/corrugated_iron
- Old Tyre (`old_tyre`): https://polyhaven.com/a/old_tyre
- Island Tree 02 (`island_tree_02`): https://polyhaven.com/a/island_tree_02

Sculpted 2026 Formula 1 aero chassis and circuit architecture baked by `tools/bake_f1_assets.py`.
"""
    with open(OUT_CREDITS, "w", encoding="utf-8") as cf:
        cf.write(credits)
    print(f"[f1-bake] Wrote {OUT_CREDITS}")


if __name__ == "__main__":
    main()
