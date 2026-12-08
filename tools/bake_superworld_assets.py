#!/usr/bin/env python3
"""
Bake Switch-style 2.5D platformer 3D meshes (`demo/super-world/assets/world-pack.bin`)
AND matching collision/entity layout (`demo/super-world/level-data.js`) from one
single source of truth, matched to `demo/super-world/assets/world-atlas.jpg`.

Pure Python 3 stdlib (zero third-party dependencies).
"""

import json
import math
import os
import struct
from collections import defaultdict

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PH_DIR = os.environ.get(
    "PH_MODELS_DIR",
    "/Users/0x1/.gemini/antigravity/brain/340a2ea6-39ff-4524-aec9-42acaca5c88a/scratch/ph_models",
)
DEMO_DIR = os.path.join(REPO_ROOT, "demo", "super-world")
ASSETS_DIR = os.path.join(DEMO_DIR, "assets")
OUT_PACK = os.path.join(ASSETS_DIR, "world-pack.bin")
OUT_LEVEL_JS = os.path.join(DEMO_DIR, "level-data.js")
OUT_CREDITS = os.path.join(ASSETS_DIR, "CREDITS.txt")

# world-atlas.jpg (1024x1024) tile boxes (u0, v0, u1, v1) with 4px bleed guard
PAD = 4.0 / 1024.0
TILE_GRASS = (0.0, 0.0, 0.5, 0.5)
TILE_BRICK = (0.5, 0.0, 1.0, 0.5)
TILE_CASTLE = (0.0, 0.5, 0.25, 0.75)
TILE_EARTH = (0.25, 0.5, 0.5, 0.75)
TILE_WOOD = (0.5, 0.5, 0.75, 0.75)
TILE_BARK = (0.75, 0.5, 1.0, 0.75)
TILE_LEAVES = (0.0, 0.75, 0.5, 1.0)
TILE_QBLOCK = (0.5, 0.75, 0.75, 1.0)
TILE_USED = (0.75, 0.75, 1.0, 1.0)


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


def v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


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


def weld_mesh(pos, norm, uv, idx, cell):
    groups = {}
    remap = [0] * len(pos)
    acc_p, acc_n, acc_uv, acc_c = [], [], [], []
    for i, (p, n, t) in enumerate(zip(pos, norm, uv)):
        key = (int(math.floor(p[0] / cell)), int(math.floor(p[1] / cell)), int(math.floor(p[2] / cell)))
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

    def add_box(self, cx, cy, cz, sx, sy, sz, tint, part_id, tile=None, tile_repeat=None):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5

        def fuv(w, h, force_unit=False):
            if not tile:
                return [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
            if force_unit or tile_repeat is None:
                return [
                    remap_uv(0.0, 1.0, tile),
                    remap_uv(1.0, 1.0, tile),
                    remap_uv(1.0, 0.0, tile),
                    remap_uv(0.0, 0.0, tile),
                ]
            # Subdivide tiled faces cleanly? Keep inside [0..1] for single quad
            return [
                remap_uv(0.0, 1.0, tile),
                remap_uv(1.0, 1.0, tile),
                remap_uv(1.0, 0.0, tile),
                remap_uv(0.0, 0.0, tile),
            ]

        faces = [
            ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)], fuv(sx, sz)),
            ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], fuv(sx, sz)),
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], fuv(sx, sy)),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)], fuv(sx, sy)),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)], fuv(sz, sy)),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)], fuv(sz, sy)),
        ]
        for nr, pts, uvs in faces:
            self.add_quad(
                (cx + pts[0][0], cy + pts[0][1], cz + pts[0][2]),
                (cx + pts[1][0], cy + pts[1][1], cz + pts[1][2]),
                (cx + pts[2][0], cy + pts[2][1], cz + pts[2][2]),
                (cx + pts[3][0], cy + pts[3][1], cz + pts[3][2]),
                nr, uvs[0], uvs[1], uvs[2], uvs[3], tint, part_id
            )

    def add_beveled_block(self, cx, cy, cz, sx, sy, sz, bev, tint, part_id, tile):
        """Plump Nintendo Switch beveled 3D block with crisp top/front/side faces and chamfered edges!"""
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        ix, iy, iz = hx - bev, hy - bev, hz - bev
        u0, u1 = 0.0, 1.0
        # 6 main recessed faces mapped cleanly to the full tile (v=0 is top of image!)
        uv_face = [remap_uv(u0, u1, tile), remap_uv(u1, u1, tile), remap_uv(u1, u0, tile), remap_uv(u0, u0, tile)]
        uv_edge = [remap_uv(0.08, 0.08, tile)] * 4
        # Front (+Z), Back (-Z), Right (+X), Left (-X), Top (+Y), Bottom (-Y)
        self.add_quad((cx-ix, cy-iy, cz+hz), (cx+ix, cy-iy, cz+hz), (cx+ix, cy+iy, cz+hz), (cx-ix, cy+iy, cz+hz), (0,0,1), *uv_face, tint, part_id)
        self.add_quad((cx+ix, cy-iy, cz-hz), (cx-ix, cy-iy, cz-hz), (cx-ix, cy+iy, cz-hz), (cx+ix, cy+iy, cz-hz), (0,0,-1), *uv_face, tint, part_id)
        self.add_quad((cx+hx, cy-iy, cz+iz), (cx+hx, cy-iy, cz-iz), (cx+hx, cy+iy, cz-iz), (cx+hx, cy+iy, cz+iz), (1,0,0), *uv_face, tint, part_id)
        self.add_quad((cx-hx, cy-iy, cz-iz), (cx-hx, cy-iy, cz+iz), (cx-hx, cy+iy, cz+iz), (cx-hx, cy+iy, cz-iz), (-1,0,0), *uv_face, tint, part_id)
        self.add_quad((cx-ix, cy+hy, cz+iz), (cx+ix, cy+hy, cz+iz), (cx+ix, cy+hy, cz-iz), (cx-ix, cy+hy, cz-iz), (0,1,0), *uv_face, tint, part_id)
        self.add_quad((cx-ix, cy-hy, cz-iz), (cx+ix, cy-hy, cz-iz), (cx+ix, cy-hy, cz+iz), (cx-ix, cy-hy, cz+iz), (0,-1,0), *uv_face, tint, part_id)
        # 12 crisp 45-degree chamfered bevel strips catching bright Switch highlights!
        bev_t = (tint[0] * 1.06, tint[1] * 1.06, tint[2] * 1.06)
        # Top 4 bevels
        self.add_quad((cx-ix, cy+iy, cz+hz), (cx+ix, cy+iy, cz+hz), (cx+ix, cy+hy, cz+iz), (cx-ix, cy+hy, cz+iz), v_norm((0,1,1)), *uv_edge, bev_t, part_id)
        self.add_quad((cx+ix, cy+iy, cz-hz), (cx-ix, cy+iy, cz-hz), (cx-ix, cy+hy, cz-iz), (cx+ix, cy+hy, cz-iz), v_norm((0,1,-1)), *uv_edge, bev_t, part_id)
        self.add_quad((cx+hx, cy+iy, cz+iz), (cx+hx, cy+iy, cz-iz), (cx+ix, cy+hy, cz-iz), (cx+ix, cy+hy, cz+iz), v_norm((1,1,0)), *uv_edge, bev_t, part_id)
        self.add_quad((cx-hx, cy+iy, cz-iz), (cx-hx, cy+iy, cz+iz), (cx-ix, cy+hy, cz+iz), (cx-ix, cy+hy, cz-iz), v_norm((-1,1,0)), *uv_edge, bev_t, part_id)
        # Bottom 4 bevels
        self.add_quad((cx-ix, cy-hy, cz+iz), (cx+ix, cy-hy, cz+iz), (cx+ix, cy-iy, cz+hz), (cx-ix, cy-iy, cz+hz), v_norm((0,-1,1)), *uv_edge, tint, part_id)
        self.add_quad((cx+ix, cy-hy, cz-iz), (cx-ix, cy-hy, cz-iz), (cx-ix, cy-iy, cz-hz), (cx+ix, cy-iy, cz-hz), v_norm((0,-1,-1)), *uv_edge, tint, part_id)
        self.add_quad((cx+ix, cy-hy, cz+iz), (cx+ix, cy-hy, cz-iz), (cx+hx, cy-iy, cz-iz), (cx+hx, cy-iy, cz+iz), v_norm((1,-1,0)), *uv_edge, tint, part_id)
        self.add_quad((cx-ix, cy-hy, cz-iz), (cx-ix, cy-hy, cz+iz), (cx-hx, cy-iy, cz+iz), (cx-hx, cy-iy, cz-iz), v_norm((-1,-1,0)), *uv_edge, tint, part_id)
        # 4 vertical side bevels
        self.add_quad((cx+ix, cy-iy, cz+hz), (cx+hx, cy-iy, cz+iz), (cx+hx, cy+iy, cz+iz), (cx+ix, cy+iy, cz+hz), v_norm((1,0,1)), *uv_edge, bev_t, part_id)
        self.add_quad((cx-hx, cy-iy, cz+iz), (cx-ix, cy-iy, cz+hz), (cx-ix, cy+iy, cz+hz), (cx-hx, cy+iy, cz+iz), v_norm((-1,0,1)), *uv_edge, bev_t, part_id)
        self.add_quad((cx+hx, cy-iy, cz-iz), (cx+ix, cy-iy, cz-hz), (cx+ix, cy+iy, cz-hz), (cx+hx, cy+iy, cz-iz), v_norm((1,0,-1)), *uv_edge, tint, part_id)
        self.add_quad((cx-ix, cy-iy, cz-hz), (cx-hx, cy-iy, cz-iz), (cx-hx, cy+iy, cz-iz), (cx-ix, cy+iy, cz-hz), v_norm((-1,0,-1)), *uv_edge, tint, part_id)

    def add_tiled_slab(self, x0, x1, y0, y1, z0, z1, tile, tile_size, tint, part_id):
        """Subdivided textured slab so world-space grass/earth/castle brick tiles crisply without stretching!"""
        nx = max(1, int(round((x1 - x0) / tile_size)))
        ny = max(1, int(round((y1 - y0) / tile_size)))
        nz = max(1, int(round((z1 - z0) / tile_size)))
        uv_unit = [remap_uv(0.0, 1.0, tile), remap_uv(1.0, 1.0, tile), remap_uv(1.0, 0.0, tile), remap_uv(0.0, 0.0, tile)]
        # Top (+Y)
        for ix in range(nx):
            xa = x0 + (x1 - x0) * ix / nx
            xb = x0 + (x1 - x0) * (ix + 1) / nx
            for iz in range(nz):
                za = z0 + (z1 - z0) * iz / nz
                zb = z0 + (z1 - z0) * (iz + 1) / nz
                self.add_quad((xa, y1, zb), (xb, y1, zb), (xb, y1, za), (xa, y1, za), (0, 1, 0), *uv_unit, tint, part_id)
        # Front (+Z) & Back (-Z)
        for ix in range(nx):
            xa = x0 + (x1 - x0) * ix / nx
            xb = x0 + (x1 - x0) * (ix + 1) / nx
            for iy in range(ny):
                ya = y0 + (y1 - y0) * iy / ny
                yb = y0 + (y1 - y0) * (iy + 1) / ny
                self.add_quad((xa, ya, z1), (xb, ya, z1), (xb, yb, z1), (xa, yb, z1), (0, 0, 1), *uv_unit, tint, part_id)
                self.add_quad((xb, ya, z0), (xa, ya, z0), (xa, yb, z0), (xb, yb, z0), (0, 0, -1), *uv_unit, tint, part_id)
        # Left (-X) & Right (+X)
        for iz in range(nz):
            za = z0 + (z1 - z0) * iz / nz
            zb = z0 + (z1 - z0) * (iz + 1) / nz
            for iy in range(ny):
                ya = y0 + (y1 - y0) * iy / ny
                yb = y0 + (y1 - y0) * (iy + 1) / ny
                self.add_quad((x1, ya, zb), (x1, ya, za), (x1, yb, za), (x1, yb, zb), (1, 0, 0), *uv_unit, tint, part_id)
                self.add_quad((x0, ya, za), (x0, ya, zb), (x0, yb, zb), (x0, yb, za), (-1, 0, 0), *uv_unit, tint, part_id)

    def add_sphere(self, cx, cy, cz, rx, ry, rz, seg_u, seg_v, tint, part_id, tile=None):
        sv = len(self.pos)
        for iv in range(seg_v + 1):
            v = iv / seg_v
            phi = v * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for iu in range(seg_u + 1):
                u = iu / seg_u
                th = u * math.pi * 2.0
                dx, dy, dz = sp * math.cos(th), cp, sp * math.sin(th)
                uv = remap_uv(1.0 - abs(u * 2.0 - 1.0), v, tile) if tile else (u, v)
                self.add_v((cx + dx * rx, cy + dy * ry, cz + dz * rz), v_norm((dx / rx, dy / ry, dz / rz)), uv, tint, part_id)
        st = seg_u + 1
        for iv in range(seg_v):
            for iu in range(seg_u):
                a = sv + iv * st + iu
                b = a + 1
                c = a + st
                d = c + 1
                self.indices.extend((a, b, c, b, d, c))

    def add_capsule(self, p0, p1, r0, r1, segs, tint, part_id):
        """Smooth rounded capsule from p0 to p1 for expressive character limbs, torso, and mustache!"""
        dv = v_sub(p1, p0)
        length = math.sqrt(dv[0] ** 2 + dv[1] ** 2 + dv[2] ** 2)
        if length < 1e-5:
            self.add_sphere(p0[0], p0[1], p0[2], r0, r0, r0, segs, 6, tint, part_id)
            return
        ax = (dv[0] / length, dv[1] / length, dv[2] / length)
        ref = (1.0, 0.0, 0.0) if abs(ax[1]) > 0.92 else (0.0, 1.0, 0.0)
        u_vec = v_norm(v_cross(ax, ref))
        v_vec = v_norm(v_cross(ax, u_vec))

        # Hemispherical endcaps + cylinder rings
        rings = []
        for k in range(4):
            a = -math.pi * 0.5 + (k / 3.0) * (math.pi * 0.5)
            rings.append((p0, math.cos(a) * r0, math.sin(a) * r0))
        for k in range(4):
            a = (k / 3.0) * (math.pi * 0.5)
            rings.append((p1, math.cos(a) * r1, math.sin(a) * r1))

        sv = len(self.pos)
        si = len(self.indices)
        for center, rad, axial_off in rings:
            for s in range(segs):
                th = (s / segs) * math.pi * 2.0
                ct, st = math.cos(th), math.sin(th)
                px = center[0] + ax[0] * axial_off + (u_vec[0] * ct + v_vec[0] * st) * rad
                py = center[1] + ax[1] * axial_off + (u_vec[1] * ct + v_vec[1] * st) * rad
                pz = center[2] + ax[2] * axial_off + (u_vec[2] * ct + v_vec[2] * st) * rad
                self.add_v((px, py, pz), (0, 1, 0), (s / segs, 0.5), tint, part_id)
        for r in range(len(rings) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                a = sv + r * segs + s
                b = sv + r * segs + sn
                c = sv + (r + 1) * segs + s
                d = sv + (r + 1) * segs + sn
                self.indices.extend((a, b, c, b, d, c))
        self.smooth_normals(sv, si)

    def add_cylinder_y(self, cx, y0, y1, cz, r0, r1, segs, tint, part_id, cap_top=True, cap_bot=False, tile=None):
        sv = len(self.pos)
        for r_idx, (y, rad) in enumerate(((y0, r0), (y1, r1))):
            for s in range(segs + 1):
                u = s / segs
                a = u * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                uv = remap_uv(1.0 - abs(u * 2.0 - 1.0), 1.0 - r_idx, tile) if tile else (u, float(r_idx))
                self.add_v((cx + ca * rad, y, cz + sa * rad), v_norm((ca, (r0 - r1) / max(0.01, y1 - y0), sa)), uv, tint, part_id)
        st = segs + 1
        for s in range(segs):
            a = sv + s
            b = a + 1
            c = a + st
            d = c + 1
            self.indices.extend((a, c, b, b, c, d))
        if cap_top and r1 > 1e-4:
            ct = self.add_v((cx, y1, cz), (0, 1, 0), remap_uv(0.5, 0.5, tile) if tile else (0.5, 0.5), tint, part_id)
            ts = len(self.pos)
            for s in range(segs + 1):
                a = (s / segs) * math.pi * 2.0
                self.add_v((cx + math.cos(a) * r1, y1, cz + math.sin(a) * r1), (0, 1, 0), remap_uv(0.5, 0.5, tile) if tile else (0.5, 0.5), tint, part_id)
            for s in range(segs):
                self.indices.extend((ct, ts + s + 1, ts + s))
        if cap_bot and r0 > 1e-4:
            cb = self.add_v((cx, y0, cz), (0, -1, 0), (0.5, 0.5), tint, part_id)
            bs = len(self.pos)
            for s in range(segs + 1):
                a = (s / segs) * math.pi * 2.0
                self.add_v((cx + math.cos(a) * r0, y0, cz + math.sin(a) * r0), (0, -1, 0), (0.5, 0.5), tint, part_id)
            for s in range(segs):
                self.indices.extend((cb, bs + s, bs + s + 1))

    def add_warp_pipe(self, cx, y_base, height, cz, radius=0.82):
        """Iconic glossy emerald ceramic Nintendo warp pipe with thick beveled collar & hollow black rim!"""
        pipe_green = (0.06, 0.72, 0.18)
        collar_green = (0.10, 0.82, 0.22)
        dark_inside = (0.02, 0.04, 0.03)
        segs = 28
        y_top = y_base + height
        collar_h = 0.62
        r_col = radius * 1.16
        # Profile revolution around Y axis (outer shaft -> bevel under collar -> collar -> rounded top lip -> dark inner well!)
        prof = [
            (radius, y_base, pipe_green),
            (radius, y_top - collar_h, pipe_green),
            (r_col * 0.98, y_top - collar_h + 0.04, collar_green),
            (r_col, y_top - collar_h + 0.10, collar_green),
            (r_col, y_top - 0.08, collar_green),
            (r_col * 0.96, y_top, collar_green),
            (radius * 0.80, y_top, collar_green),
            (radius * 0.78, y_top - 0.55, dark_inside),
        ]
        sv = len(self.pos)
        si = len(self.indices)
        for rad, y, col in prof:
            for s in range(segs):
                a = (s / segs) * math.pi * 2.0
                self.add_v((cx + math.cos(a) * rad, y, cz + math.sin(a) * rad), (math.cos(a), 0.1, math.sin(a)), (s / segs, 0.5), col, part_id=2)
        for r in range(len(prof) - 1):
            for s in range(segs):
                sn = (s + 1) % segs
                a = sv + r * segs + s
                b = sv + r * segs + sn
                c = sv + (r + 1) * segs + s
                d = sv + (r + 1) * segs + sn
                self.indices.extend((a, c, b, b, c, d))
        self.smooth_normals(sv, si)
        # Dark hollow disk inside top of pipe
        self.add_cylinder_y(cx, y_top - 0.56, y_top - 0.50, cz, radius * 0.78, radius * 0.78, 16, dark_inside, part_id=2, cap_top=True)


# =============================================================================
# SINGLE SOURCE OF TRUTH: Handcrafted World 1-1 ("Meadow Kingdom", x in [-6..126])
# =============================================================================
def define_world_1_1():
    # Ground terrain slabs: {x0, x1, yTop} (earth extends down to y=-10)
    grounds = [
        {"x0": -8.0, "x1": 36.0, "y": 0.0},      # Opening sunny meadow
        {"x0": 39.5, "x1": 62.0, "y": 0.0},      # Mid-level canyon ridge & brick run
        {"x0": 62.0, "x1": 74.0, "y": 1.5},      # Elevated grassy terrace!
        {"x0": 83.0, "x1": 128.0, "y": 0.0},     # Finale staircase, flagpole & Kingdom Castle!
    ]

    # Glossy Emerald Warp Pipes: {x, yBase, h, r} (solid collision cylinder/box)
    pipes = [
        {"x": 15.0, "yBase": 0.0, "h": 2.0, "r": 0.85},
        {"x": 23.0, "yBase": 0.0, "h": 2.8, "r": 0.85},
        {"x": 31.0, "yBase": 0.0, "h": 3.4, "r": 0.85},
        {"x": 52.0, "yBase": 0.0, "h": 2.4, "r": 0.85},
        {"x": 86.5, "yBase": 0.0, "h": 2.2, "r": 0.85},
    ]

    # Solid staircase stone steps near the castle finale: {x, y} (1x1 beveled stone cubes)
    stairs = []
    # Ascending pyramid (x = 92..97)
    for step in range(5):
        for row in range(step + 1):
            stairs.append({"x": 92.5 + step * 1.0, "y": 0.5 + row * 1.0})
    # Final tall jump staircase right before flagpole (x = 100..105)
    for step in range(5):
        for row in range(step + 1):
            stairs.append({"x": 100.5 + step * 1.0, "y": 0.5 + row * 1.0})

    # Interactive Blocks (`?` Question Blocks with coin or mushroom, and Brick Blocks!):
    # type: 'q_coin', 'q_mush', 'brick'
    blocks = [
        # Opening iconic Mario cluster (x = 6..11, y = 3.2)
        {"x": 6.0,  "y": 3.2, "kind": "q_coin"},
        {"x": 8.0,  "y": 3.2, "kind": "brick"},
        {"x": 9.0,  "y": 3.2, "kind": "q_mush"},  # Super Mushroom power-up!
        {"x": 10.0, "y": 3.2, "kind": "brick"},
        {"x": 11.0, "y": 3.2, "kind": "q_coin"},
        {"x": 12.0, "y": 3.2, "kind": "brick"},
        {"x": 10.0, "y": 6.4, "kind": "q_coin"},  # High secret `?` block!
        # Mid-section brick bridge & bonus coins (x = 42..49)
        {"x": 42.0, "y": 3.2, "kind": "brick"},
        {"x": 43.0, "y": 3.2, "kind": "q_coin"},
        {"x": 44.0, "y": 3.2, "kind": "brick"},
        {"x": 45.0, "y": 3.2, "kind": "brick"},
        {"x": 46.0, "y": 6.2, "kind": "brick"},
        {"x": 47.0, "y": 6.2, "kind": "q_coin"},
        {"x": 48.0, "y": 6.2, "kind": "q_coin"},
        {"x": 49.0, "y": 6.2, "kind": "brick"},
        # Elevated terrace `?` trio (x = 65..69, y = 4.7)
        {"x": 65.5, "y": 4.7, "kind": "q_coin"},
        {"x": 67.0, "y": 4.7, "kind": "q_mush"},
        {"x": 68.5, "y": 4.7, "kind": "q_coin"},
        # Pre-staircase brick cluster (x = 89..91)
        {"x": 89.0, "y": 3.2, "kind": "brick"},
        {"x": 90.0, "y": 3.2, "kind": "q_coin"},
        {"x": 91.0, "y": 3.2, "kind": "brick"},
    ]

    # Gliding Wood Platforms spanning the scenic canyon gap (x = 74..83) and high bonus road!
    movers = [
        {"x": 76.2, "y": 2.4, "w": 3.0, "ampX": 1.6, "ampY": 0.0, "speed": 1.35, "phase": 0.0},
        {"x": 80.4, "y": 3.6, "w": 3.0, "ampX": 0.0, "ampY": 1.25, "speed": 1.45, "phase": 1.5},
        {"x": 37.7, "y": 2.1, "w": 2.6, "ampX": 0.0, "ampY": 0.9, "speed": 1.6, "phase": 0.7},
    ]

    # Patrolling Mushroom Enemies (Goomba-style): {x, y, dir, minX, maxX}
    enemies = [
        {"x": 11.5, "y": 0.0, "dir": -1, "minX": 3.0,  "maxX": 13.8},
        {"x": 19.2, "y": 0.0, "dir": -1, "minX": 16.2, "maxX": 21.8},
        {"x": 27.0, "y": 0.0, "dir": -1, "minX": 24.2, "maxX": 29.8},
        {"x": 44.5, "y": 0.0, "dir": -1, "minX": 40.5, "maxX": 50.8},
        {"x": 48.0, "y": 0.0, "dir":  1, "minX": 40.5, "maxX": 50.8},
        {"x": 57.5, "y": 0.0, "dir": -1, "minX": 53.2, "maxX": 61.2},
        {"x": 67.5, "y": 1.5, "dir": -1, "minX": 62.6, "maxX": 73.2},
        {"x": 70.5, "y": 1.5, "dir":  1, "minX": 62.6, "maxX": 73.2},
        {"x": 89.5, "y": 0.0, "dir": -1, "minX": 87.6, "maxX": 91.6},
    ]

    # Spinning Gold Star Coins placed in enticing jump arcs!
    coins = [
        # Intro arc
        {"x": 3.0, "y": 1.6}, {"x": 4.2, "y": 2.2}, {"x": 5.4, "y": 1.6},
        # Above warp pipes
        {"x": 18.0, "y": 3.6}, {"x": 19.2, "y": 4.2}, {"x": 20.4, "y": 3.6},
        {"x": 26.0, "y": 4.4}, {"x": 27.2, "y": 4.9}, {"x": 28.4, "y": 4.4},
        # Over first gap
        {"x": 36.8, "y": 3.2}, {"x": 37.8, "y": 3.8}, {"x": 38.8, "y": 3.2},
        # High brick bonus line
        {"x": 46.0, "y": 7.7}, {"x": 47.0, "y": 8.0}, {"x": 48.0, "y": 8.0}, {"x": 49.0, "y": 7.7},
        # Ramp up to terrace
        {"x": 59.5, "y": 2.0}, {"x": 60.8, "y": 2.8}, {"x": 62.2, "y": 3.2},
        # Over canyon moving platforms
        {"x": 75.5, "y": 4.4}, {"x": 77.2, "y": 4.8}, {"x": 79.8, "y": 5.5}, {"x": 81.2, "y": 5.2},
        # Finale staircase jump arc toward flagpole!
        {"x": 97.5, "y": 6.4}, {"x": 98.8, "y": 7.0}, {"x": 106.2, "y": 7.6}, {"x": 107.4, "y": 8.2},
    ]

    return {
        "grounds": grounds,
        "pipes": pipes,
        "stairs": stairs,
        "blocks": blocks,
        "movers": movers,
        "enemies": enemies,
        "coins": coins,
        "flagX": 109.5,
        "flagTopY": 9.6,
        "castleX": 117.5,
    }


# =============================================================================
# MESH 0: Static World 1-1 Diorama (Lush Terraced Earth, Warp Pipes, Stairs,
#         Fairytale Castle, Flagpole, Crystal Brook, Picket Fences, Hills & CC0 Trees!)
# =============================================================================
def build_static_world(lvl):
    m = MeshBuilder()
    rng = seeded_rng(19852026)

    # 1. Lush Rounded Terraced Grass & Warm Earth Ground Slabs (`partId = 0` grass, `1` earth)
    for g in lvl["grounds"]:
        x0, x1, y = g["x0"], g["x1"], g["y"]
        # Earth cliff foundation (`z in [-2.6, +2.6]`, `y in [-10.0, y - 0.34]`)
        m.add_tiled_slab(x0 + 0.14, x1 - 0.14, -10.0, y - 0.32, -2.55, 2.55, TILE_EARTH, 3.2, (1.12, 1.02, 0.90), part_id=1)
        # Thick plump overhanging bright emerald Nintendo turf cap (`z in [-2.82, +2.82]`, `y in [y - 0.36, y]`)
        m.add_tiled_slab(x0, x1, y - 0.36, y, -2.80, 2.80, TILE_GRASS, 2.6, (1.10, 1.16, 0.92), part_id=0)
        # Sculpted rounded grass overhang scallops along the front lip (`z = +2.78`)
        n_sc = max(2, int((x1 - x0) / 1.8))
        for k in range(n_sc):
            sx = x0 + 0.9 + k * ((x1 - x0 - 1.8) / max(1, n_sc - 1))
            m.add_sphere(sx, y - 0.30, 2.68, 0.95, 0.24, 0.24, 8, 5, (1.06, 1.16, 0.88), part_id=0, tile=TILE_GRASS)
            # Occasional mossy pebble embedded in the front cliff wall!
            if k % 2 == 0:
                m.add_sphere(sx + 0.3, y - 1.4 - (k % 3) * 0.7, 2.52, 0.42, 0.30, 0.20, 7, 5, (1.02, 0.96, 0.84), part_id=1, tile=TILE_EARTH)

    # 2. Shimmering Crystal-Blue Brook under the canyon gaps (`partId = 5` animated water!)
    for wx0, wx1 in ((34.0, 42.0), (71.0, 86.0)):
        m.add_quad(
            (wx0, -2.2, 6.0), (wx1, -2.2, 6.0), (wx1, -2.2, -16.0), (wx0, -2.2, -16.0),
            (0, 1, 0), (0, 0), (1, 0), (1, 1), (0, 1), (0.20, 0.76, 1.05), part_id=5
        )

    # 3. Glossy Emerald Ceramic Warp Pipes (`partId = 2`)
    for p in lvl["pipes"]:
        m.add_warp_pipe(p["x"], p["yBase"], p["h"], 0.0, radius=p["r"])

    # 4. Beveled Warm Limestone Staircase Blocks (`partId = 1` castle stone)
    for st in lvl["stairs"]:
        m.add_beveled_block(st["x"], st["y"], 0.0, 1.0, 1.0, 1.4, 0.08, (1.16, 1.14, 1.10), part_id=1, tile=TILE_CASTLE)

    # 5. End-of-Level Metallic Flagpole & Beveled Stone Pedestal (`x = 109.5`)
    fx = lvl["flagX"]
    m.add_beveled_block(fx, 0.5, 0.0, 1.1, 1.0, 1.1, 0.09, (1.18, 1.14, 1.08), part_id=1, tile=TILE_CASTLE)
    m.add_cylinder_y(fx, 1.0, lvl["flagTopY"], 0.0, 0.11, 0.09, 14, (0.92, 0.96, 1.02), part_id=3)
    # Gleaming golden orb finial atop flagpole!
    m.add_sphere(fx, lvl["flagTopY"] + 0.34, 0.0, 0.36, 0.36, 0.36, 14, 10, (1.28, 1.02, 0.18), part_id=3)

    # 6. Fairytale Switch-Style Kingdom Castle (`x = 117.5`)!
    cx = lvl["castleX"]
    # Lower main fortress keep (`castle_brick_01`) + warm terracotta stone plinth
    m.add_tiled_slab(cx - 4.2, cx + 4.2, 0.0, 5.2, -3.6, 2.2, TILE_CASTLE, 2.6, (1.16, 1.13, 1.08), part_id=1)
    # Upper central tower keep
    m.add_tiled_slab(cx - 2.4, cx + 2.4, 5.2, 8.8, -2.6, 1.4, TILE_CASTLE, 2.4, (1.18, 1.15, 1.10), part_id=1)
    # Iconic recessed dark arched castle doorway (`z = +2.22`) framed by beveled limestone arch + golden crest!
    m.add_box(cx, 1.45, 2.21, 2.0, 2.9, 0.08, (0.03, 0.03, 0.05), part_id=2)
    # Flat semicircular dark arch fan (no bulging sphere!)
    ac_idx = m.add_v((cx, 2.90, 2.255), (0, 0, 1), (0.5, 0.5), (0.03, 0.03, 0.05), part_id=2)
    arch_segs = 14
    a_start = len(m.pos)
    for k in range(arch_segs + 1):
        ang = (k / arch_segs) * math.pi
        m.add_v((cx + math.cos(ang) * 1.00, 2.90 + math.sin(ang) * 0.95, 2.255), (0, 0, 1), (0.5, 0.5), (0.03, 0.03, 0.05), part_id=2)
    for k in range(arch_segs):
        m.indices.extend((ac_idx, a_start + k, a_start + k + 1))
    # Limestone arch voussoir stones framing the castle entrance + golden royal emblem!
    for k in range(9):
        ang = (k / 8.0) * math.pi
        m.add_beveled_block(cx + math.cos(ang) * 1.18, 2.90 + math.sin(ang) * 1.12, 2.28, 0.36, 0.34, 0.24, 0.04, (1.18, 1.14, 1.06), part_id=1, tile=TILE_CASTLE)
    for sy in (0.45, 1.15, 1.85, 2.55):
        m.add_beveled_block(cx - 1.18, sy, 2.28, 0.34, 0.66, 0.24, 0.04, (1.18, 1.14, 1.06), part_id=1, tile=TILE_CASTLE)
        m.add_beveled_block(cx + 1.18, sy, 2.28, 0.34, 0.66, 0.24, 0.04, (1.18, 1.14, 1.06), part_id=1, tile=TILE_CASTLE)
    # Golden royal crest medallion above doorway
    m.add_sphere(cx, 4.45, 2.30, 0.34, 0.34, 0.14, 12, 8, (1.02, 0.80, 0.14), part_id=3)
    # Castle crenellations (battlements along lower & upper roofs)
    for bx in (-3.6, -2.2, -0.8, 0.8, 2.2, 3.6):
        m.add_beveled_block(cx + bx, 5.55, 2.0, 0.78, 0.72, 0.62, 0.05, (1.20, 1.16, 1.10), part_id=1, tile=TILE_CASTLE)
    for bx in (-1.8, -0.6, 0.6, 1.8):
        m.add_beveled_block(cx + bx, 9.15, 1.2, 0.70, 0.68, 0.56, 0.05, (1.20, 1.16, 1.10), part_id=1, tile=TILE_CASTLE)
    # Twin fairytale round castle turrets with glossy royal-crimson conical roofs + golden spires!
    for tx, tz, th, tr in ((cx - 4.1, 1.6, 6.8, 1.25), (cx + 4.1, 1.6, 6.8, 1.25), (cx, -0.6, 9.6, 1.55)):
        m.add_cylinder_y(tx, 0.0, th, tz, tr, tr * 0.96, 18, (1.18, 1.15, 1.10), part_id=1, tile=TILE_CASTLE)
        # Glossy royal-crimson fairytale spire cone (`partId = 3` glossy enamel)
        m.add_cylinder_y(tx, th - 0.1, th + tr * 2.35, tz, tr * 1.28, 0.03, 20, (0.94, 0.10, 0.14), part_id=3)
        m.add_sphere(tx, th + tr * 2.35, tz, 0.24, 0.24, 0.24, 10, 8, (1.02, 0.80, 0.14), part_id=3)
    # Warm glowing castle windows (`partId = 6`)
    for wx, wy in ((cx - 1.1, 7.0), (cx + 1.1, 7.0), (cx - 4.1, 4.4), (cx + 4.1, 4.4)):
        m.add_box(wx, wy, 1.65 if wy > 6 else 2.85, 0.65, 1.05, 0.25, (1.32, 1.08, 0.52), part_id=6)

    # 7. White Picket Fences, Wooden Signposts & Lush Puffball Bushes along the background edge (`z = -2.2`)
    for fx0 in (1.5, 18.0, 41.5, 64.0, 84.5):
        for k in range(5):
            px = fx0 + k * 0.72
            py = 1.5 if 62.0 <= px <= 74.0 else 0.0
            m.add_box(px, py + 0.52, -2.25, 0.16, 1.04, 0.10, (1.22, 1.20, 1.15), part_id=1, tile=TILE_WOOD)
        py = 1.5 if 62.0 <= fx0 <= 74.0 else 0.0
        m.add_box(fx0 + 1.44, py + 0.34, -2.22, 3.2, 0.12, 0.08, (1.20, 1.18, 1.14), part_id=1, tile=TILE_WOOD)
        m.add_box(fx0 + 1.44, py + 0.76, -2.22, 3.2, 0.12, 0.08, (1.20, 1.18, 1.14), part_id=1, tile=TILE_WOOD)

    # Cozy plump rounded Nintendo Switch background bushes & colorful meadow flowers!
    bush_spots = [
        (3.5, 0.0, -2.1), (12.5, 0.0, -2.2), (26.5, 0.0, -2.1), (34.0, 0.0, -2.2),
        (46.0, 0.0, -2.2), (56.5, 0.0, -2.1), (66.5, 1.5, -2.2), (71.5, 1.5, -2.1),
        (88.5, 0.0, -2.2), (98.5, 0.0, -2.1), (112.5, 0.0, -2.1),
    ]
    for bx, by, bz in bush_spots:
        m.add_sphere(bx, by + 0.65, bz, 1.25, 0.85, 0.85, 12, 8, (0.98, 1.18, 0.80), part_id=0, tile=TILE_GRASS)
        m.add_sphere(bx - 0.85, by + 0.45, bz + 0.1, 0.85, 0.62, 0.72, 10, 7, (0.92, 1.14, 0.76), part_id=0, tile=TILE_GRASS)
        m.add_sphere(bx + 0.85, by + 0.45, bz + 0.1, 0.82, 0.58, 0.70, 10, 7, (1.04, 1.22, 0.84), part_id=0, tile=TILE_GRASS)

    # 8. Iconic Nintendo Switch Layered Rolling Background Hills (`z in [-14..-32]`)!
    hills = [
        (-4, -14, 7.5, 13.0, (0.86, 1.18, 0.78)),
        (14, -18, 11.5, 17.5, (0.76, 1.12, 0.76)),
        (34, -15, 8.8, 14.0, (0.90, 1.20, 0.76)),
        (54, -20, 13.5, 19.5, (0.72, 1.08, 0.80)),
        (76, -16, 10.2, 15.5, (0.86, 1.18, 0.76)),
        (96, -19, 12.0, 18.0, (0.76, 1.12, 0.78)),
        (118, -22, 14.0, 21.0, (0.80, 1.14, 0.78)),
    ]
    for hx, hz, h_rad_x, h_tall, htint in hills:
        m.add_sphere(hx, -4.5, hz, h_rad_x, h_tall, h_rad_x * 0.65, 18, 12, htint, part_id=0, tile=TILE_GRASS)

    # 9. 14 Real CC0 Poly Haven Photogrammetry Background Trees (`island_tree_02`, bark + real 3D leaves!)
    g_tree, read_tree = load_gltf(os.path.join(PH_DIR, "island_tree_02", "island_tree_02_1k.gltf"))
    pt0 = g_tree["meshes"][0]["primitives"][0]
    tpw, tnw, tuw, tiw = weld_mesh(
        read_tree(pt0["attributes"]["POSITION"]),
        read_tree(pt0["attributes"]["NORMAL"]),
        read_tree(pt0["attributes"]["TEXCOORD_0"]),
        read_tree(pt0["indices"]),
        cell=0.14,
    )
    pt1 = g_tree["meshes"][0]["primitives"][1]
    lp1 = read_tree(pt1["attributes"]["POSITION"])
    ln1 = read_tree(pt1["attributes"]["NORMAL"])
    lu1 = read_tree(pt1["attributes"]["TEXCOORD_0"])
    voxels = defaultdict(list)
    for s in range(len(lp1) // 21):
        p = lp1[s * 21]
        voxels[(int(math.floor(p[0] / 0.28)), int(math.floor(p[1] / 0.28)), int(math.floor(p[2] / 0.28)))].append(s)
    vkeys = sorted(voxels.keys())
    tree_leaves_sel = []
    layer = 0
    while len(tree_leaves_sel) < 340:
        added = 0
        for vk in vkeys:
            lst = voxels[vk]
            if layer < len(lst):
                tree_leaves_sel.append(lst[layer])
                added += 1
                if len(tree_leaves_sel) >= 340:
                    break
        if added == 0:
            break
        layer += 1

    # Pre-extract 5-vert curved leaves for fast placement across 12 background trees
    leaf_template = []
    for s in tree_leaves_sel:
        b = s * 21
        pts, nrm, uvs = lp1[b : b + 21], ln1[b : b + 21], lu1[b : b + 21]
        i_tip = min(range(21), key=lambda k: uvs[k][1])
        i_base = max(range(21), key=lambda k: uvs[k][1])
        i_l = min(range(21), key=lambda k: uvs[k][0])
        i_r = max(range(21), key=lambda k: uvs[k][0])
        mu, mv = 0.5 * (uvs[i_l][0] + uvs[i_r][0]), 0.5 * (uvs[i_tip][1] + uvs[i_base][1])
        i_mid = min(range(21), key=lambda k: (uvs[k][0] - mu) ** 2 + (uvs[k][1] - mv) ** 2)
        stem = pts[i_base]
        lsc = 6.6
        pick = [i_base, i_l, i_mid, i_r, i_tip]
        hf = clamp((stem[1] - 1.3) / 2.0, 0.0, 1.0)
        lt = (0.76 + hf * 0.42, 0.98 + hf * 0.36, 0.60 + hf * 0.22)
        lpts = [(stem[0] + (pts[k][0] - stem[0]) * lsc, stem[1] + (pts[k][1] - stem[1]) * lsc, stem[2] + (pts[k][2] - stem[2]) * lsc) for k in pick]
        lnrms = [nrm[k] for k in pick]
        luvs = [remap_uv(uvs[k][0], uvs[k][1], TILE_LEAVES) for k in pick]
        leaf_template.append((lpts, lnrms, luvs, lt))

    tree_spots = [
        (-2.0, -0.75, -5.2, 2.35, 0.4),
        (7.5,  -0.75, -6.2, 2.55, 1.8),
        (19.5, -0.75, -5.8, 2.40, 3.1),
        (28.5, -0.75, -6.8, 2.65, 4.7),
        (43.5, -0.75, -5.8, 2.50, 0.9),
        (55.0, -0.75, -6.6, 2.70, 2.5),
        (65.0,  0.75, -5.8, 2.35, 3.9),
        (72.5,  0.75, -6.5, 2.50, 5.2),
        (85.5, -0.75, -5.8, 2.45, 1.3),
        (95.0, -0.75, -6.8, 2.60, 2.9),
        (106.5, -0.75, -6.2, 2.50, 4.3),
        (123.5, -0.75, -5.2, 2.65, 0.6),
    ]
    for tx, ty, tz, tsc, tyaw in tree_spots:
        cy, sy = math.cos(tyaw), math.sin(tyaw)
        bv = len(m.pos)
        for p, n, uv in zip(tpw, tnw, tuw):
            wp = (tx + (p[0] * cy + p[2] * sy) * tsc, ty + p[1] * tsc, tz + (-p[0] * sy + p[2] * cy) * tsc)
            wn = v_norm((n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy))
            m.add_v(wp, wn, remap_uv(uv[0], uv[1], TILE_BARK), (1.12, 1.04, 0.94), part_id=1)
        for vi in tiw:
            m.indices.append(bv + vi)
        for lpts, lnrms, luvs, lt in leaf_template:
            lv = len(m.pos)
            for p, n, uv in zip(lpts, lnrms, luvs):
                wp = (tx + (p[0] * cy + p[2] * sy) * tsc, ty + p[1] * tsc, tz + (-p[0] * sy + p[2] * cy) * tsc)
                wn = v_norm((n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy))
                m.add_v(wp, wn, uv, lt, part_id=4)
            m.indices.extend((lv, lv + 1, lv + 2, lv, lv + 2, lv + 3, lv + 1, lv + 4, lv + 2, lv + 2, lv + 4, lv + 3))

    print(f"[sw-bake] Static World 1-1 Diorama (incl. 12 CC0 trees & castle): {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 1: Sculpted Articulated Nintendo Switch-Style Plumber Hero (~1,800v)
#   Facing +X by default (`vsActor` flips X when facing left!)
#   partId: 0=Head/Cap/Face, 1=Torso/Overalls, 2=LeftArm, 3=RightArm, 4=LeftLeg, 5=RightLeg
# =============================================================================
def build_hero_mesh():
    m = MeshBuilder()
    # Vibrant Nintendo Switch sRGB palette (converted sRGB->linear in fsActor!)
    skin = (0.98, 0.78, 0.62)
    cap_red = (0.96, 0.08, 0.10)
    denim = (0.10, 0.34, 0.94)
    gold = (1.02, 0.84, 0.12)
    white = (0.98, 0.98, 1.00)
    brown = (0.44, 0.22, 0.09)
    hair = (0.30, 0.15, 0.06)
    iris_blue = (0.14, 0.48, 0.96)
    eye_dark = (0.04, 0.05, 0.09)

    # --- Torso & Blue Denim Overalls (`partId = 1`) ---
    m.add_sphere(0.0, 0.72, 0.0, 0.34, 0.38, 0.35, 16, 12, denim, part_id=1)  # Plump overalls belly
    m.add_sphere(0.0, 0.94, 0.0, 0.28, 0.24, 0.31, 14, 10, cap_red, part_id=1)  # Red shirt chest/shoulders
    # Denim shoulder straps + two shiny gold overall buttons!
    for sz in (-0.15, 0.15):
        m.add_capsule((0.18, 0.82, sz), (0.06, 1.08, sz * 0.9), 0.06, 0.055, 8, denim, part_id=1)
        m.add_sphere(0.28, 0.84, sz, 0.058, 0.058, 0.058, 10, 8, gold, part_id=1)

    # --- Expressive Head, Rosy Nose, Mustache, Eyes & Iconic Red Cap (`partId = 0`) ---
    m.add_sphere(0.02, 1.34, 0.0, 0.32, 0.31, 0.31, 18, 14, skin, part_id=0)  # Plump head
    m.add_sphere(0.33, 1.30, 0.0, 0.125, 0.10, 0.108, 12, 8, (1.00, 0.72, 0.56), part_id=0)  # Rosy round nose!
    # Bushy sculpted espresso mustache (5 overlapping puffs curving below nose)
    for mx, my, mz, mr in (
        (0.30, 1.20, 0.0, 0.078),
        (0.28, 1.20, 0.085, 0.072), (0.28, 1.20, -0.085, 0.072),
        (0.24, 1.22, 0.155, 0.062), (0.24, 1.22, -0.155, 0.062),
    ):
        m.add_sphere(mx, my, mz, mr, mr * 0.76, mr * 0.86, 8, 6, hair, part_id=0)
    # Expressive Switch oval eyes (white sclera + sapphire iris + pupil + specular catchlight!)
    for sz in (-0.11, 0.11):
        m.add_sphere(0.275, 1.40, sz, 0.058, 0.088, 0.058, 10, 8, white, part_id=0)
        m.add_sphere(0.305, 1.40, sz * 1.02, 0.040, 0.066, 0.042, 8, 6, iris_blue, part_id=0)
        m.add_sphere(0.322, 1.40, sz * 1.02, 0.026, 0.044, 0.028, 8, 6, eye_dark, part_id=0)
        m.add_sphere(0.336, 1.425, sz * 0.92, 0.012, 0.015, 0.012, 6, 5, white, part_id=0)
        # Eyebrow
        m.add_capsule((0.26, 1.50, sz * 0.72), (0.24, 1.49, sz * 1.38), 0.028, 0.026, 6, hair, part_id=0)
        # Tucked ears & sideburns
        m.add_sphere(-0.02, 1.32, sz * 2.55, 0.065, 0.085, 0.048, 8, 6, skin, part_id=0)
        m.add_sphere(0.06, 1.37, sz * 2.45, 0.055, 0.095, 0.048, 8, 6, hair, part_id=0)
    # Back hair tuft
    m.add_sphere(-0.23, 1.28, 0.0, 0.16, 0.18, 0.25, 10, 8, hair, part_id=0)
    # Iconic glossy red plumber cap (plump puffed crown + curved visor brim + white emblem disc + red center!)
    m.add_sphere(-0.02, 1.56, 0.0, 0.36, 0.22, 0.35, 16, 10, cap_red, part_id=0)
    m.add_sphere(0.24, 1.50, 0.0, 0.25, 0.065, 0.29, 14, 8, cap_red, part_id=0)  # Curved visor brim
    m.add_sphere(0.31, 1.60, 0.0, 0.06, 0.105, 0.105, 12, 8, white, part_id=0)  # White cap badge disc!
    m.add_sphere(0.355, 1.60, 0.0, 0.026, 0.055, 0.055, 8, 6, cap_red, part_id=0)  # Red badge center emblem!

    # --- Left & Right Articulated Arms + White Gloves (`partId = 2` left z=-0.31, `3` right z=+0.31) ---
    for pid, sz in ((2, -0.31), (3, 0.31)):
        m.add_capsule((0.0, 0.94, sz), (0.04, 0.62, sz * 1.16), 0.102, 0.092, 10, cap_red, part_id=pid)
        m.add_sphere(0.06, 0.56, sz * 1.18, 0.135, 0.13, 0.13, 12, 10, white, part_id=pid)  # Plump white glove!

    # --- Left & Right Articulated Denim Legs + Rounded Brown Leather Boots (`partId = 4` left, `5` right) ---
    for pid, sz in ((4, -0.16), (5, 0.16)):
        m.add_capsule((0.0, 0.44, sz), (0.0, 0.16, sz), 0.135, 0.115, 10, denim, part_id=pid)
        # Rounded Nintendo leather boot with thick sole!
        m.add_sphere(0.06, 0.13, sz, 0.22, 0.135, 0.145, 12, 8, brown, part_id=pid)

    print(f"[sw-bake] Sculpted Switch Hero: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 2: Sculpted Animated Mushroom Enemy (Goomba-style)
#   partId: 0=Cap/Face/Body, 4=LeftFoot, 5=RightFoot (waddles in vsActor!)
# =============================================================================
def build_goomba_mesh():
    m = MeshBuilder()
    cap_col = (0.64, 0.30, 0.12)
    stem_col = (0.98, 0.84, 0.64)
    foot_col = (0.28, 0.14, 0.07)
    white = (0.98, 0.98, 1.00)
    dark = (0.04, 0.04, 0.06)

    # Plump chestnut mushroom cap (slightly narrower along X so expressive eyes sit cleanly on front face!)
    m.add_sphere(0.0, 0.70, 0.0, 0.44, 0.38, 0.46, 16, 12, cap_col, part_id=0)
    m.add_sphere(0.0, 0.52, 0.0, 0.49, 0.16, 0.50, 16, 8, cap_col, part_id=0)
    # Plump warm-cream stem torso
    m.add_sphere(0.0, 0.30, 0.0, 0.28, 0.24, 0.29, 14, 10, stem_col, part_id=0)
    # Expressive proud grumpy Switch eyes, thick furrowed V-brows & tusks OUTSIDE cap front (+X)!
    for side in (-1.0, 1.0):
        # Tall white sclera oval proud of the cap surface (x = 0.41..0.49!)
        m.add_sphere(0.41, 0.66, side * 0.15, 0.085, 0.145, 0.095, 10, 8, white, part_id=0)
        # Bold dark pupil
        m.add_sphere(0.475, 0.65, side * 0.155, 0.045, 0.092, 0.052, 8, 6, dark, part_id=0)
        # Tiny bright eye catchlight
        m.add_sphere(0.508, 0.69, side * 0.14, 0.015, 0.022, 0.016, 6, 5, white, part_id=0)
        # Thick angry furrowed V-eyebrow resting clearly outside cap!
        m.add_capsule((0.46, 0.73, side * 0.02), (0.41, 0.84, side * 0.26), 0.044, 0.036, 8, dark, part_id=0)
        # Cute fanged smile tusks protruding along lower cap rim!
        m.add_sphere(0.46, 0.49, side * 0.13, 0.042, 0.072, 0.042, 6, 5, white, part_id=0)
    # Grumpy frown line between tusks
    m.add_capsule((0.46, 0.47, -0.14), (0.46, 0.47, 0.14), 0.022, 0.022, 6, dark, part_id=0)
    # Shuffling dark espresso mushroom boots (`partId = 4` left, `5` right)
    m.add_sphere(0.04, 0.11, -0.22, 0.24, 0.12, 0.16, 10, 8, foot_col, part_id=4)
    m.add_sphere(0.04, 0.11,  0.22, 0.24, 0.12, 0.16, 10, 8, foot_col, part_id=5)
    print(f"[sw-bake] Sculpted Goomba Mushroom Enemy: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESHES 3, 4, 5: Beveled `?` Block, Used Bronze Block, Terracotta Brick Block
# =============================================================================
def build_block_mesh(tile, tint, part_id, label):
    m = MeshBuilder()
    m.add_beveled_block(0.0, 0.0, 0.0, 1.0, 1.0, 1.0, 0.08, tint, part_id=part_id, tile=tile)
    print(f"[sw-bake] {label}: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 6: Gleaming Sculpted Gold Star Coin (`partId = 7` glossy gold)
# =============================================================================
def build_coin_mesh():
    m = MeshBuilder()
    gold = (1.02, 0.78, 0.08)
    gold_hi = (1.12, 0.92, 0.18)
    segs = 24
    # Thick beveled octagonal-smooth coin standing in XY plane (faces +Z/-Z, spins around Y!)
    r_out = 0.38
    r_in = 0.30
    hz = 0.075
    prof = [
        (0.01, -hz * 0.72, gold),
        (r_in, -hz * 0.72, gold),
        (r_in, -hz, gold_hi),
        (r_out * 0.94, -hz, gold_hi),
        (r_out, -hz * 0.55, gold),
        (r_out,  hz * 0.55, gold),
        (r_out * 0.94,  hz, gold_hi),
        (r_in,  hz, gold_hi),
        (r_in,  hz * 0.72, gold),
        (0.01,  hz * 0.72, gold),
    ]
    sv = len(m.pos)
    si = len(m.indices)
    for rad, z, col in prof:
        for s in range(segs):
            a = (s / segs) * math.pi * 2.0
            m.add_v((math.cos(a) * rad, math.sin(a) * rad, z), (math.cos(a), math.sin(a), 0), (s / segs, 0.5), col, part_id=7)
    for r in range(len(prof) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            a = sv + r * segs + s
            b = sv + r * segs + sn
            c = sv + (r + 1) * segs + s
            d = sv + (r + 1) * segs + sn
            m.indices.extend((a, b, c, b, d, c))
    m.smooth_normals(sv, si)
    # Embossed central Mario coin slot rectangle on front & back!
    m.add_box(0.0, 0.0, 0.0, 0.10, 0.34, hz * 1.95, gold_hi, part_id=7)
    print(f"[sw-bake] Sculpted Gold Coin: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 7: Sculpted Super Mushroom Power-Up (`partId = 0` glossy enamel)
# =============================================================================
def build_super_mushroom_mesh():
    m = MeshBuilder()
    red = (0.96, 0.08, 0.10)
    white = (0.98, 0.98, 1.00)
    cream = (0.98, 0.84, 0.64)
    dark = (0.04, 0.04, 0.06)
    # Plump glossy red cap
    m.add_sphere(0.0, 0.56, 0.0, 0.44, 0.34, 0.44, 16, 12, red, part_id=0)
    # 5 classic raised white spots around cap
    for sx, sy, sz in ((0.0, 0.85, 0.0), (0.34, 0.58, 0.0), (-0.34, 0.58, 0.0), (0.0, 0.58, 0.34), (0.0, 0.58, -0.34)):
        m.add_sphere(sx, sy, sz, 0.15, 0.14, 0.15, 10, 8, white, part_id=0)
    # Cute plump cream stem + bright eyes
    m.add_sphere(0.0, 0.24, 0.0, 0.28, 0.24, 0.28, 14, 10, cream, part_id=0)
    for sx in (-0.10, 0.10):
        m.add_sphere(sx, 0.26, 0.26, 0.036, 0.075, 0.036, 8, 6, dark, part_id=0)
    print(f"[sw-bake] Sculpted Super Mushroom: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 8: Gliding Honey-Oak Cloud Platform (`partId = 6` textured wood + gold caps)
# =============================================================================
def build_moving_platform_mesh():
    m = MeshBuilder()
    m.add_beveled_block(0.0, 0.0, 0.0, 1.0, 0.42, 1.6, 0.06, (1.18, 1.10, 0.98), part_id=6, tile=TILE_WOOD)
    # Gleaming gold trim end-caps
    m.add_box(-0.48, 0.0, 0.0, 0.08, 0.44, 1.64, (1.28, 1.02, 0.16), part_id=7)
    m.add_box( 0.48, 0.0, 0.0, 0.08, 0.44, 1.64, (1.28, 1.02, 0.16), part_id=7)
    print(f"[sw-bake] Moving Platform: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


# =============================================================================
# MESH 9: End-of-Level Sliding Crimson Pennant Flag (`partId = 0`)
# =============================================================================
def build_flag_mesh():
    m = MeshBuilder()
    red = (0.96, 0.08, 0.10)
    gold = (1.04, 0.82, 0.12)
    # Thick triangular pennant extending to -X from the flagpole at x=0
    b = len(m.pos)
    pts = [
        (0.0, 0.55,  0.04), (-1.75, 0.0,  0.04), (0.0, -0.55,  0.04),
        (0.0, 0.55, -0.04), (-1.75, 0.0, -0.04), (0.0, -0.55, -0.04),
    ]
    for i, p in enumerate(pts):
        m.add_v(p, (0, 0, 1 if i < 3 else -1), (0.5, 0.5), red, part_id=0)
    m.indices.extend((b, b + 2, b + 1, b + 3, b + 4, b + 5))
    # Star emblem on flag
    m.add_sphere(-0.55, 0.0, 0.0, 0.22, 0.22, 0.08, 10, 8, gold, part_id=7)
    print(f"[sw-bake] Castle Pennant Flag: {len(m.pos)}v, {len(m.indices)//3}t")
    return m


def pack_mesh_chunk(m):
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
    lvl = define_world_1_1()
    meshes = [
        build_static_world(lvl),
        build_hero_mesh(),
        build_goomba_mesh(),
        build_block_mesh(TILE_QBLOCK, (1.16, 1.12, 1.06), 6, "Question Block"),
        build_block_mesh(TILE_USED,   (1.06, 1.02, 0.98), 6, "Used Bronze Block"),
        build_block_mesh(TILE_BRICK,  (1.16, 1.08, 1.02), 6, "Terracotta Brick Block"),
        build_coin_mesh(),
        build_super_mushroom_mesh(),
        build_moving_platform_mesh(),
        build_flag_mesh(),
    ]
    chunks = [pack_mesh_chunk(m) for m in meshes]
    os.makedirs(ASSETS_DIR, exist_ok=True)
    with open(OUT_PACK, "wb") as f:
        f.write(struct.pack(f"<4sI{len(chunks)}I", b"PWSW", len(chunks), *[len(c) for c in chunks]))
        for c in chunks:
            f.write(c)
    print(f"[sw-bake] Wrote {OUT_PACK} ({os.path.getsize(OUT_PACK)/1024:.1f} KB across {len(chunks)} meshes)")

    with open(OUT_LEVEL_JS, "w", encoding="utf-8") as lf:
        lf.write("// Auto-generated single-source-of-truth World 1-1 layout from tools/bake_superworld_assets.py\n")
        lf.write("export const WORLD_1_1 = " + json.dumps(lvl, indent=2) + ";\n")
    print(f"[sw-bake] Wrote {OUT_LEVEL_JS}")

    credits = """Super PureScript Kingdom 3D Assets Credits (All CC0 1.0 Universal Public Domain)
================================================================================

The photogrammetry trees and PBR diffuse textures baked into `world-pack.bin`
and `world-atlas.jpg` are sourced from Poly Haven (https://polyhaven.com/)
under the CC0 1.0 Universal Public Domain license:

- Leafy Grass (`leafy_grass`): https://polyhaven.com/a/leafy_grass
- Large Red Bricks (`large_red_bricks`): https://polyhaven.com/a/large_red_bricks
- Castle Brick 01 (`castle_brick_01`): https://polyhaven.com/a/castle_brick_01
- Oak Wood Planks (`oak_wood_planks`): https://polyhaven.com/a/oak_wood_planks
- Rock Moss Set 01 (`rock_moss_set_01`): https://polyhaven.com/a/rock_moss_set_01
- Island Tree 02 (`island_tree_02`): https://polyhaven.com/a/island_tree_02

Sculpted articulated characters, warp pipes, beveled blocks, coins, and castle
baked by `tools/bake_superworld_assets.py`.
"""
    with open(OUT_CREDITS, "w", encoding="utf-8") as cf:
        cf.write(credits)
    print(f"[sw-bake] Wrote {OUT_CREDITS}")


if __name__ == "__main__":
    main()
