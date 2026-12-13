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

    def add_lathe_y(self, cx, cz, profile, segs, part_id, tile=None):
        """Smooth surface of revolution around Y from list of (radius, y, rgb_tint) rings."""
        sv = len(self.pos)
        si = len(self.indices)
        n_rings = len(profile)
        for ri, (rad, y, col) in enumerate(profile):
            v_coord = ri / max(1, n_rings - 1)
            for s in range(segs + 1):
                u = s / segs
                a = u * math.pi * 2.0
                ca, sa = math.cos(a), math.sin(a)
                uv = remap_uv(1.0 - abs(u * 2.0 - 1.0), 1.0 - v_coord, tile) if tile else (u, v_coord)
                self.add_v((cx + ca * rad, y, cz + sa * rad), (ca, 0.25, sa), uv, col, part_id=part_id)
        st = segs + 1
        for r in range(n_rings - 1):
            for s in range(segs):
                a = sv + r * st + s
                b = a + 1
                c = a + st
                d = c + 1
                self.indices.extend((a, c, b, b, c, d))
        self.smooth_normals(sv, si)

    def add_fairytale_roof(self, cx, y0, cz, r_base, height, roof_col=(0.94, 0.09, 0.14), gold_col=(1.12, 0.86, 0.16), segs=22):
        """Graceful bell-curved Peach-style fairytale spire roof with gold eaves trim, spire collar, orb & pennant."""
        # Golden decorative eaves ring collar
        self.add_lathe_y(cx, cz, [
            (r_base * 1.02, y0 - 0.18, gold_col),
            (r_base * 1.12, y0 - 0.08, gold_col),
            (r_base * 1.12, y0 + 0.06, gold_col),
            (r_base * 1.06, y0 + 0.12, gold_col),
        ], segs, part_id=3)
        # Concave flared bell-curve spire profile (iconic Nintendo fairytale chateau silhouette!)
        prof = []
        steps = 11
        for k in range(steps + 1):
            t = k / steps
            # Flared wide eaves curving smoothly inward to a crisp spire tip
            rad = r_base * 1.14 * ((1.0 - t) ** 1.48) + 0.025 * t
            # Slight rich gradient darkening at eaves, brightening toward crest
            sh = 0.86 + 0.20 * t
            col = (roof_col[0] * sh, roof_col[1] * sh, roof_col[2] * sh)
            prof.append((rad, y0 + 0.06 + t * height, col))
        self.add_lathe_y(cx, cz, prof, segs, part_id=3)
        # Decorative golden mid-roof band
        t_mid = 0.28
        r_mid = r_base * 1.14 * ((1.0 - t_mid) ** 1.48) + 0.045
        y_mid = y0 + 0.06 + t_mid * height
        self.add_cylinder_y(cx, y_mid - 0.06, y_mid + 0.06, cz, r_mid, r_mid * 0.96, segs, gold_col, part_id=3, cap_top=False)
        # Gleaming golden finial mast, double orb & cute mini crimson turret pennant!
        y_tip = y0 + 0.06 + height
        self.add_cylinder_y(cx, y_tip - 0.08, y_tip + 0.95, cz, 0.055, 0.032, 10, gold_col, part_id=3)
        self.add_sphere(cx, y_tip + 0.16, cz, 0.22, 0.22, 0.22, 10, 8, gold_col, part_id=3)
        self.add_sphere(cx, y_tip + 0.98, cz, 0.13, 0.13, 0.13, 10, 8, gold_col, part_id=3)
        # Tiny triangular crimson royal turret pennant waving to +X
        pb = len(self.pos)
        for z_off, nz in ((0.025, 1), (-0.025, -1)):
            self.add_v((cx + 0.04, y_tip + 0.86, cz + z_off), (0, 0, nz), (0.5, 0.5), roof_col, part_id=3)
            self.add_v((cx + 0.92, y_tip + 0.68, cz + z_off), (0, 0, nz), (0.5, 0.5), gold_col, part_id=3)
            self.add_v((cx + 0.04, y_tip + 0.48, cz + z_off), (0, 0, nz), (0.5, 0.5), roof_col, part_id=3)
        self.indices.extend((pb, pb + 1, pb + 2, pb + 3, pb + 5, pb + 4))

    def add_arched_window(self, cx, cy, cz, w, h, frame_col, glass_col, mullion_col):
        """Sculpted recessed Romanesque arched window with stone sill, arch frame, cross mullions & glowing glass."""
        hw = w * 0.5
        hh = h * 0.5
        arch_y = cy + hh * 0.35
        # Glowing arched glass pane (`partId = 6` luminous glass tinted by glass_col!)
        self.add_box(cx, cy - hh * 0.15, cz + 0.04, w * 0.86, h * 0.68, 0.06, glass_col, part_id=6)
        ac = self.add_v((cx, arch_y, cz + 0.075), (0, 0, 1), (0.5, 0.5), glass_col, part_id=6)
        st = len(self.pos)
        segs = 10
        for k in range(segs + 1):
            a = (k / segs) * math.pi
            self.add_v((cx + math.cos(a) * hw * 0.86, arch_y + math.sin(a) * hw * 0.86, cz + 0.075), (0, 0, 1), (0.5, 0.5), glass_col, part_id=6)
        for k in range(segs):
            self.indices.extend((ac, st + k, st + k + 1))
        # Sculpted stone surround (left/right jambs + thick projecting stone sill + curved stone arch!)
        self.add_beveled_block(cx, cy - hh - 0.04, cz + 0.14, w + 0.36, 0.18, 0.28, 0.03, frame_col, part_id=1, tile=TILE_CASTLE)
        self.add_beveled_block(cx - hw - 0.07, cy - hh * 0.14, cz + 0.11, 0.18, h * 0.72, 0.20, 0.03, frame_col, part_id=1, tile=TILE_CASTLE)
        self.add_beveled_block(cx + hw + 0.07, cy - hh * 0.14, cz + 0.11, 0.18, h * 0.72, 0.20, 0.03, frame_col, part_id=1, tile=TILE_CASTLE)
        for k in range(7):
            a = (k / 6.0) * math.pi
            self.add_beveled_block(cx + math.cos(a) * (hw + 0.06), arch_y + math.sin(a) * (hw + 0.06), cz + 0.12, 0.20, 0.18, 0.20, 0.03, frame_col, part_id=1, tile=TILE_CASTLE)
        # Crisp dark-gold cross mullions (`+` lattice!)
        self.add_box(cx, cy + 0.02, cz + 0.10, 0.075, h * 0.96, 0.06, mullion_col, part_id=3)
        self.add_box(cx, cy - 0.02, cz + 0.10, w * 0.88, 0.075, 0.06, mullion_col, part_id=3)
        self.add_box(cx, arch_y, cz + 0.10, w * 0.88, 0.07, 0.06, mullion_col, part_id=3)

    def add_rose_window(self, cx, cy, cz, radius):
        """Iconic Peach-style radiant Stained-Glass Rose Window with sculpted gold tracery & jewel petals!"""
        gold = (1.14, 0.88, 0.18)
        stone = (1.16, 1.12, 1.04)
        # 12 jewel-toned stained-glass petals radiating from a golden core (`partId = 6` glowing!)
        jewels = [
            (0.20, 0.56, 1.38),  # Royal sapphire
            (1.36, 0.24, 0.34),  # Ruby crimson
            (1.38, 1.04, 0.24),  # Sunlit amber gold
            (0.20, 1.06, 0.58),  # Emerald
        ]
        n_petals = 12
        for k in range(n_petals):
            a0 = (k / n_petals) * math.pi * 2.0
            a1 = ((k + 1) / n_petals) * math.pi * 2.0
            am = 0.5 * (a0 + a1)
            col = jewels[k % len(jewels)]
            # Triangle fan wedge for each stained-glass petal
            v0 = self.add_v((cx, cy, cz + 0.07), (0, 0, 1), (0.5, 0.5), (1.35, 1.18, 0.45), part_id=6)
            v1 = self.add_v((cx + math.cos(a0) * radius * 0.88, cy + math.sin(a0) * radius * 0.88, cz + 0.07), (0, 0, 1), (0.5, 0.5), col, part_id=6)
            v2 = self.add_v((cx + math.cos(a1) * radius * 0.88, cy + math.sin(a1) * radius * 0.88, cz + 0.07), (0, 0, 1), (0.5, 0.5), col, part_id=6)
            self.indices.extend((v0, v1, v2))
            # Sculpted golden spoke mullion along each petal boundary
            self.add_capsule(
                (cx, cy, cz + 0.10),
                (cx + math.cos(a0) * radius * 0.94, cy + math.sin(a0) * radius * 0.94, cz + 0.10),
                0.032, 0.032, 6, gold, part_id=3
            )
            # Outer carved limestone & gold ring blocks
            self.add_beveled_block(
                cx + math.cos(am) * (radius * 1.04), cy + math.sin(am) * (radius * 1.04), cz + 0.12,
                radius * 0.54, radius * 0.24, 0.22, 0.03, stone, part_id=1, tile=TILE_CASTLE
            )
            self.add_sphere(cx + math.cos(a0) * (radius * 0.92), cy + math.sin(a0) * (radius * 0.92), cz + 0.14, 0.08, 0.08, 0.08, 6, 5, gold, part_id=3)
        # Inner golden rosette hub
        self.add_sphere(cx, cy, cz + 0.12, radius * 0.24, radius * 0.24, 0.08, 10, 8, gold, part_id=3)
        self.add_sphere(cx, cy, cz + 0.16, radius * 0.13, radius * 0.13, 0.06, 8, 6, (1.40, 1.25, 0.55), part_id=6)

    def add_lush_bush(self, bx, by, bz, scale=1.0):
        """Multi-puff Nintendo Switch sculpted topiary bush with colorful meadow blossoms!"""
        puffs = [
            ( 0.00, 0.68,  0.00, 1.05, 0.78, 0.78, (0.94, 1.14, 0.72)),
            (-0.78, 0.48,  0.12, 0.76, 0.58, 0.66, (0.86, 1.08, 0.68)),
            ( 0.78, 0.48,  0.10, 0.74, 0.56, 0.64, (0.98, 1.18, 0.74)),
            (-0.38, 0.88, -0.05, 0.62, 0.52, 0.56, (1.06, 1.24, 0.78)),
            ( 0.36, 0.86,  0.04, 0.58, 0.48, 0.54, (1.08, 1.26, 0.80)),
            (-1.20, 0.32,  0.16, 0.48, 0.38, 0.44, (0.82, 1.04, 0.66)),
            ( 1.20, 0.30,  0.14, 0.46, 0.36, 0.42, (0.92, 1.12, 0.70)),
        ]
        for ox, oy, oz, rx, ry, rz, tint in puffs:
            self.add_sphere(bx + ox * scale, by + oy * scale, bz + oz * scale, rx * scale, ry * scale, rz * scale, 8, 5, tint, part_id=0, tile=TILE_GRASS)
        # Cute colorful flowers nestled on the front of the bush!
        blossoms = [
            (-0.55, 0.62, 0.64, (1.05, 0.24, 0.32)),
            ( 0.12, 0.92, 0.60, (1.12, 0.96, 0.20)),
            ( 0.62, 0.56, 0.62, (1.02, 1.02, 1.06)),
            (-0.18, 0.48, 0.72, (0.34, 0.72, 1.12)),
        ]
        for ox, oy, oz, bcol in blossoms:
            self.add_sphere(bx + ox * scale, by + oy * scale, bz + oz * scale, 0.11 * scale, 0.11 * scale, 0.08 * scale, 5, 3, bcol, part_id=3)
            self.add_sphere(bx + ox * scale, by + oy * scale, bz + (oz + 0.05) * scale, 0.045 * scale, 0.045 * scale, 0.045 * scale, 4, 3, (1.18, 0.95, 0.16), part_id=3)

    def add_wildflower(self, fx, fy, fz, petal_col, h=0.42):
        """Charming 3D Switch meadow wildflower with curved green stem, 5 petals & golden center."""
        stem_col = (0.14, 0.64, 0.20)
        self.add_cylinder_y(fx, fy, fy + h, fz, 0.028, 0.022, 5, stem_col, part_id=2, cap_top=False)
        for k in range(5):
            a = k * (math.pi * 2.0 / 5.0)
            self.add_sphere(fx + math.cos(a) * 0.085, fy + h + 0.02, fz + math.sin(a) * 0.085, 0.068, 0.036, 0.068, 5, 3, petal_col, part_id=3)
        self.add_sphere(fx, fy + h + 0.04, fz, 0.055, 0.045, 0.055, 5, 3, (1.16, 0.92, 0.14), part_id=3)

    def add_meadow_toadstool(self, tx, ty, tz, scale=1.0):
        """Cute fairytale red-spotted toadstool clustered near trees & rocks!"""
        self.add_cylinder_y(tx, ty, ty + 0.28 * scale, tz, 0.09 * scale, 0.07 * scale, 6, (0.98, 0.90, 0.76), part_id=3)
        self.add_sphere(tx, ty + 0.30 * scale, tz, 0.24 * scale, 0.15 * scale, 0.24 * scale, 8, 5, (0.96, 0.12, 0.14), part_id=3)
        for ox, oy, oz in ((0.0, 0.43, 0.0), (0.16, 0.33, 0.06), (-0.15, 0.32, 0.08), (0.04, 0.33, 0.17)):
            self.add_sphere(tx + ox * scale, ty + oy * scale, tz + oz * scale, 0.065 * scale, 0.055 * scale, 0.065 * scale, 5, 3, (1.02, 1.00, 0.96), part_id=3)

    def add_signpost(self, sx, sy, sz):
        """Handcrafted wooden Kingdom trail arrow signpost pointing toward the Castle!"""
        wood = (1.16, 1.04, 0.88)
        self.add_cylinder_y(sx, sy, sy + 1.45, sz, 0.09, 0.08, 8, wood, part_id=1, tile=TILE_WOOD)
        self.add_beveled_block(sx + 0.14, sy + 1.18, sz + 0.08, 1.05, 0.42, 0.10, 0.03, (1.24, 1.12, 0.92), part_id=1, tile=TILE_WOOD)
        # Crimson directional arrow tip pointing +X
        self.add_box(sx + 0.22, sy + 1.18, sz + 0.14, 0.52, 0.11, 0.03, (0.94, 0.12, 0.14), part_id=3)
        self.add_sphere(sx + 0.50, sy + 1.18, sz + 0.14, 0.12, 0.14, 0.03, 6, 4, (0.94, 0.12, 0.14), part_id=3)
        self.add_sphere(sx, sy + 1.48, sz, 0.11, 0.11, 0.11, 8, 6, (1.10, 0.86, 0.18), part_id=3)

    def add_fairytale_castle(self, cx):
        """Grand Switch-Style Fairytale Royal Palace (Peach's Castle meets PureScript Kingdom)!"""
        ivory = (1.14, 1.10, 1.04)
        trim  = (1.22, 1.18, 1.10)
        plinth = (0.94, 0.90, 0.84)
        crimson = (0.94, 0.09, 0.15)
        royal_blue = (0.12, 0.34, 0.92)
        gold = (1.14, 0.88, 0.16)
        dark_wood = (0.64, 0.46, 0.34)
        iron = (0.18, 0.20, 0.24)
        warm_glass = (1.38, 1.14, 0.54)

        # 1. Grand Stepped Limestone Courtyard Apron & 3 Wide Royal Entrance Steps!
        self.add_tiled_slab(cx - 6.6, cx + 6.6, 0.0, 0.24, -4.4, 3.6, TILE_CASTLE, 2.4, (1.08, 1.05, 1.00), part_id=1)
        for st_i, (sw, sd, sh) in enumerate(((3.8, 3.35, 0.42), (3.3, 3.00, 0.60), (2.9, 2.68, 0.78))):
            self.add_beveled_block(cx, sh - 0.10, sd - 0.35, sw, 0.22, 0.78, 0.04, trim, part_id=1, tile=TILE_CASTLE)
        # Plush Royal Crimson & Gold-Trimmed Velvet Carpet Runner unrolling down the palace steps!
        self.add_box(cx, 0.26, 2.85, 1.56, 0.05, 1.65, gold, part_id=3)
        self.add_box(cx, 0.275, 2.85, 1.32, 0.05, 1.68, crimson, part_id=3)
        for sy, sz in ((0.52, 2.95), (0.70, 2.62), (0.86, 2.30)):
            self.add_box(cx, sy, sz, 1.52, 0.05, 0.42, gold, part_id=3)
            self.add_box(cx, sy + 0.015, sz, 1.28, 0.05, 0.44, crimson, part_id=3)

        # 2. Lower Grand Palace Keep with Sculpted Stone Plinth, Buttresses & Cornice Molding!
        self.add_tiled_slab(cx - 4.7, cx + 4.7, 0.24, 1.05, -3.9, 2.42, TILE_CASTLE, 2.4, plinth, part_id=1)
        self.add_tiled_slab(cx - 4.5, cx + 4.5, 1.05, 5.75, -3.7, 2.25, TILE_CASTLE, 2.5, ivory, part_id=1)
        # Sculpted projecting horizontal limestone cornice & golden royal frieze band!
        self.add_beveled_block(cx, 5.78, -0.72, 9.50, 0.32, 6.45, 0.06, trim, part_id=1, tile=TILE_CASTLE)
        self.add_box(cx, 5.52, 2.28, 8.95, 0.16, 0.12, gold, part_id=3)
        # Vertical limestone facade pilasters flanking the grand portal
        for px in (-2.55, 2.55):
            self.add_beveled_block(cx + px, 3.30, 2.28, 0.56, 4.75, 0.34, 0.05, trim, part_id=1, tile=TILE_CASTLE)
            self.add_beveled_block(cx + px, 5.56, 2.32, 0.72, 0.26, 0.44, 0.04, gold, part_id=3, tile=TILE_CASTLE)

        # 3. Grand Sculpted Gothic-Arched Royal Oak Double-Doors (recessed deep inside portal!)
        # Deep arched stone portal recess + warm dark interior shadow reveal
        self.add_box(cx, 2.10, 2.18, 2.24, 3.05, 0.16, (0.04, 0.04, 0.06), part_id=2)
        # Carved Oak Double Doors (`TILE_WOOD`) recessed slightly inside the arch (`z = +2.24`)
        for side in (-1, 1):
            dx = cx + side * 0.52
            self.add_beveled_block(dx, 2.02, 2.25, 1.00, 2.72, 0.14, 0.03, dark_wood, part_id=1, tile=TILE_WOOD)
            # Decorative arched dark-iron door straps & gleaming brass ring knockers!
            for hy in (1.28, 2.05, 2.78):
                self.add_box(dx, hy, 2.33, 0.88, 0.09, 0.04, iron, part_id=3)
            self.add_sphere(cx + side * 0.22, 2.04, 2.36, 0.11, 0.11, 0.05, 8, 6, gold, part_id=3)
        # Semicircular stained-glass fanlight transom above the oak double doors!
        fc = self.add_v((cx, 3.32, 2.27), (0, 0, 1), (0.5, 0.5), (1.35, 1.15, 0.45), part_id=6)
        fst = len(self.pos)
        for k in range(13):
            a = (k / 12.0) * math.pi
            self.add_v((cx + math.cos(a) * 1.06, 3.32 + math.sin(a) * 1.02, 2.27), (0, 0, 1), (0.5, 0.5), warm_glass, part_id=6)
        for k in range(12):
            self.indices.extend((fc, fst + k, fst + k + 1))
        for k in range(5):
            a = ((k + 1) / 6.0) * math.pi
            self.add_capsule((cx, 3.32, 2.30), (cx + math.cos(a) * 1.06, 3.32 + math.sin(a) * 1.02, 2.30), 0.03, 0.03, 6, gold, part_id=3)
        # Heavy carved limestone arch voussoirs + golden royal keystone crown!
        for k in range(11):
            a = (k / 10.0) * math.pi
            is_key = (k == 5)
            self.add_beveled_block(
                cx + math.cos(a) * 1.24, 3.32 + math.sin(a) * 1.18, 2.34,
                0.42 if is_key else 0.34, 0.48 if is_key else 0.32, 0.30 if is_key else 0.26, 0.04,
                gold if is_key else trim, part_id=3 if is_key else 1, tile=TILE_CASTLE
            )
        for sy in (1.12, 1.80, 2.48, 3.12):
            self.add_beveled_block(cx - 1.24, sy, 2.34, 0.36, 0.64, 0.28, 0.04, trim, part_id=1, tile=TILE_CASTLE)
            self.add_beveled_block(cx + 1.24, sy, 2.34, 0.36, 0.64, 0.28, 0.04, trim, part_id=1, tile=TILE_CASTLE)
        # Twin glowing wall-mounted Royal Torch Lanterns flanking the grand portal (exposed warm lantern globe!)
        for side in (-1, 1):
            lx = cx + side * 1.82
            self.add_box(lx, 2.95, 2.42, 0.09, 0.09, 0.34, iron, part_id=3)
            self.add_cylinder_y(lx, 2.66, 2.78, 2.58, 0.13, 0.17, 8, iron, part_id=3)
            self.add_sphere(lx, 3.00, 2.58, 0.18, 0.24, 0.18, 8, 6, (1.48, 1.12, 0.38), part_id=6)
            self.add_cylinder_y(lx, 3.22, 3.48, 2.58, 0.24, 0.03, 8, gold, part_id=3)

        # 4. Flowing Crimson & Royal-Blue Heraldic Banners draped on the front palace walls!
        for side, bcol in ((-1, crimson), (1, royal_blue)):
            bx = cx + side * 2.55
            # Golden horizontal banner rod
            self.add_cylinder_y(bx, 4.78, 4.86, 2.52, 0.56, 0.56, 6, gold, part_id=3)
            self.add_box(bx, 4.82, 2.50, 1.06, 0.10, 0.10, gold, part_id=3)
            # Banner cloth + gold trim + central gold diamond PureScript crest!
            self.add_box(bx, 3.55, 2.48, 0.84, 2.42, 0.06, gold, part_id=3)
            self.add_box(bx, 3.58, 2.50, 0.72, 2.28, 0.06, bcol, part_id=3)
            self.add_sphere(bx, 3.85, 2.55, 0.22, 0.28, 0.04, 8, 6, gold, part_id=3)

        # 5. Upper Royal Keep + Iconic Stained-Glass Rose Window + Battlements!
        self.add_tiled_slab(cx - 2.95, cx + 2.95, 5.90, 9.75, -2.75, 1.55, TILE_CASTLE, 2.3, ivory, part_id=1)
        self.add_beveled_block(cx, 9.80, -0.60, 6.40, 0.30, 4.75, 0.05, trim, part_id=1, tile=TILE_CASTLE)
        self.add_box(cx, 9.56, 1.58, 5.95, 0.15, 0.12, gold, part_id=3)
        # Centerpiece Peach-style Stained-Glass Rose Window right above the grand lower keep!
        self.add_rose_window(cx, 7.80, 1.56, 1.06)
        # Flanking upper recessed arched mullioned windows
        self.add_arched_window(cx - 1.98, 7.75, 1.54, 0.72, 1.24, trim, warm_glass, gold)
        self.add_arched_window(cx + 1.98, 7.75, 1.54, 0.72, 1.24, trim, warm_glass, gold)

        # Lower & upper sculpted stone crenellations with angled capstones
        for bx in (-3.25, -2.05, -0.85, 0.85, 2.05, 3.25):
            self.add_beveled_block(cx + bx, 6.26, 2.15, 0.76, 0.68, 0.56, 0.05, trim, part_id=1, tile=TILE_CASTLE)
        for bx in (-2.25, -1.15, 0.0, 1.15, 2.25):
            self.add_beveled_block(cx + bx, 10.22, 1.48, 0.68, 0.62, 0.50, 0.05, trim, part_id=1, tile=TILE_CASTLE)

        # 6. Twin Grand Front Flanking Round Towers (corbelled gallery + mullioned arched windows + bell-curve spires!)
        for side in (-1, 1):
            tx = cx + side * 4.55
            tz = 1.65
            # Molded stone base plinth + cylindrical ivory tower shaft + stone belly band
            self.add_cylinder_y(tx, 0.24, 1.25, tz, 1.56, 1.42, 20, plinth, part_id=1, tile=TILE_CASTLE)
            self.add_cylinder_y(tx, 1.25, 6.95, tz, 1.38, 1.32, 20, ivory, part_id=1, tile=TILE_CASTLE)
            self.add_cylinder_y(tx, 4.15, 4.35, tz, 1.44, 1.44, 20, trim, part_id=1, tile=TILE_CASTLE)
            # Overhanging corbelled gallery collar (`y = 6.95..7.55`)
            self.add_lathe_y(tx, tz, [
                (1.32, 6.90, trim),
                (1.48, 7.15, trim),
                (1.52, 7.50, ivory),
                (1.58, 7.58, trim),
            ], 20, part_id=1, tile=TILE_CASTLE)
            # Recessed arched mullioned windows on front of each tower (two levels!)
            self.add_arched_window(tx, 5.45, tz + 1.26, 0.76, 1.22, trim, warm_glass, gold)
            self.add_arched_window(tx, 2.75, tz + 1.30, 0.66, 1.05, trim, warm_glass, gold)
            # Graceful curved royal-crimson fairytale spire roof + golden finial & pennant!
            self.add_fairytale_roof(tx, 7.60, tz, 1.52, 3.85, roof_col=crimson, gold_col=gold, segs=22)

        # 7. Two Tall Rear Flanking Chateau Spires (creates rich multi-layered 3D palace skyline!)
        for side in (-1, 1):
            tx = cx + side * 3.65
            tz = -2.45
            self.add_cylinder_y(tx, 0.24, 9.25, tz, 1.22, 1.12, 16, ivory, part_id=1, tile=TILE_CASTLE)
            self.add_cylinder_y(tx, 9.10, 9.45, tz, 1.26, 1.28, 16, trim, part_id=1, tile=TILE_CASTLE)
            self.add_fairytale_roof(tx, 9.45, tz, 1.26, 3.45, roof_col=crimson, gold_col=gold, segs=18)

        # 8. Majestic Soaring Central Royal Bell-Tower (open arched belfry + golden bell + tall fairytale spire!)
        cz_mid = -0.55
        self.add_cylinder_y(cx, 9.75, 10.65, cz_mid, 1.66, 1.56, 20, ivory, part_id=1, tile=TILE_CASTLE)
        self.add_cylinder_y(cx, 10.55, 10.78, cz_mid, 1.72, 1.72, 20, gold, part_id=3)
        # 6 slender ivory columns forming an open sunlit royal belfry gallery (`y = 10.78..12.65`)
        for k in range(6):
            a = (k / 6.0) * math.pi * 2.0 + 0.25
            self.add_cylinder_y(cx + math.cos(a) * 1.34, 10.78, 12.65, cz_mid + math.sin(a) * 1.34, 0.16, 0.14, 8, trim, part_id=1, tile=TILE_CASTLE)
        # Gleaming Royal Golden Bell hanging inside the open belfry!
        self.add_lathe_y(cx, cz_mid, [
            (0.62, 11.15, gold),
            (0.46, 11.48, gold),
            (0.42, 11.95, gold),
            (0.28, 12.20, gold),
            (0.08, 12.35, gold),
        ], 14, part_id=3)
        self.add_sphere(cx, 11.14, cz_mid, 0.16, 0.16, 0.16, 8, 6, (1.28, 1.02, 0.22), part_id=3)
        # Belfry upper crown ring + grand sweeping crimson spire rising to y = 17.6!
        self.add_cylinder_y(cx, 12.58, 12.92, cz_mid, 1.68, 1.74, 20, trim, part_id=1, tile=TILE_CASTLE)
        self.add_fairytale_roof(cx, 12.92, cz_mid, 1.72, 4.45, roof_col=crimson, gold_col=gold, segs=24)

        # 9. Ornamental Royal Courtyard Cypress Topiaries & Golden Courtyard Lantern Pillars!
        for side in (-1, 1):
            px = cx + side * 6.05
            # Carved stone planter pot + tiered emerald cypress topiary
            self.add_cylinder_y(px, 0.24, 0.92, 2.75, 0.34, 0.48, 10, trim, part_id=1, tile=TILE_CASTLE)
            self.add_sphere(px, 1.32, 2.75, 0.50, 0.56, 0.50, 10, 8, (0.88, 1.12, 0.68), part_id=0, tile=TILE_GRASS)
            self.add_sphere(px, 2.02, 2.75, 0.38, 0.46, 0.38, 10, 7, (0.98, 1.20, 0.74), part_id=0, tile=TILE_GRASS)
            self.add_sphere(px, 2.60, 2.75, 0.22, 0.30, 0.22, 8, 6, (1.08, 1.26, 0.80), part_id=0, tile=TILE_GRASS)
            # Courtyard balustrade lantern post
            lx = cx + side * 3.15
            self.add_beveled_block(lx, 0.72, 3.25, 0.48, 0.96, 0.48, 0.05, trim, part_id=1, tile=TILE_CASTLE)
            self.add_sphere(lx, 1.42, 3.25, 0.24, 0.28, 0.24, 10, 8, (1.42, 1.12, 0.42), part_id=6)
            self.add_cylinder_y(lx, 1.66, 1.88, 3.25, 0.28, 0.03, 10, gold, part_id=3)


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

    # 5. Ornate End-of-Level Metallic Flagpole & Stepped Stone Pedestal (`x = 109.5`)
    fx = lvl["flagX"]
    m.add_beveled_block(fx, 0.32, 0.0, 1.36, 0.64, 1.36, 0.08, (1.16, 1.12, 1.06), part_id=1, tile=TILE_CASTLE)
    m.add_beveled_block(fx, 0.78, 0.0, 1.02, 0.44, 1.02, 0.07, (1.22, 1.18, 1.12), part_id=1, tile=TILE_CASTLE)
    m.add_cylinder_y(fx, 0.98, 1.18, 0.0, 0.30, 0.20, 14, (1.14, 0.88, 0.16), part_id=3)
    m.add_cylinder_y(fx, 1.15, lvl["flagTopY"], 0.0, 0.11, 0.09, 14, (0.94, 0.98, 1.04), part_id=3)
    # Gleaming golden orb finial with royal collar atop flagpole!
    m.add_cylinder_y(fx, lvl["flagTopY"] - 0.12, lvl["flagTopY"] + 0.06, 0.0, 0.20, 0.24, 14, (1.14, 0.88, 0.16), part_id=3)
    m.add_sphere(fx, lvl["flagTopY"] + 0.36, 0.0, 0.38, 0.38, 0.38, 14, 10, (1.28, 1.02, 0.18), part_id=3)

    # 6. Grand Fairytale Peach-Style Switch Kingdom Palace (`x = 117.5`)!
    m.add_fairytale_castle(lvl["castleX"])

    # 7. White Picket Fences, Handcrafted Signposts, Lush Multi-Puff Bushes, Wildflowers & Toadstools!
    for fx0 in (1.5, 18.0, 41.5, 64.0, 84.5):
        for k in range(5):
            px = fx0 + k * 0.72
            py = 1.5 if 62.0 <= px <= 74.0 else 0.0
            m.add_beveled_block(px, py + 0.54, -2.25, 0.17, 1.08, 0.11, 0.02, (1.24, 1.22, 1.16), part_id=1, tile=TILE_WOOD)
        py = 1.5 if 62.0 <= fx0 <= 74.0 else 0.0
        m.add_box(fx0 + 1.44, py + 0.34, -2.20, 3.2, 0.12, 0.08, (1.22, 1.20, 1.14), part_id=1, tile=TILE_WOOD)
        m.add_box(fx0 + 1.44, py + 0.76, -2.20, 3.2, 0.12, 0.08, (1.22, 1.20, 1.14), part_id=1, tile=TILE_WOOD)

    # Wooden Kingdom Arrow Signposts at start, terrace, and finale!
    for sx, sy, sz in ((-0.8, 0.0, -1.65), (41.0, 0.0, -1.65), (63.4, 1.5, -1.65), (84.2, 0.0, -1.65)):
        m.add_signpost(sx, sy, sz)

    # Lush multi-puff Nintendo Switch bushes dotted with blossoms!
    bush_spots = [
        (3.5, 0.0, -2.1, 1.05), (12.5, 0.0, -2.2, 0.95), (26.5, 0.0, -2.1, 1.02), (34.0, 0.0, -2.2, 0.92),
        (46.0, 0.0, -2.2, 1.05), (56.5, 0.0, -2.1, 0.96), (66.5, 1.5, -2.2, 0.98), (71.5, 1.5, -2.1, 0.92),
        (88.5, 0.0, -2.2, 1.02), (98.5, 0.0, -2.1, 0.95), (107.0, 0.0, -2.2, 0.88),
    ]
    for bx, by, bz, bsc in bush_spots:
        m.add_lush_bush(bx, by, bz, scale=bsc)

    # Colorful 3D Meadow Wildflowers & Cute Red-Spotted Toadstools across every slab!
    flower_palette = [
        (1.06, 1.04, 1.08),  # White daisy
        (1.08, 0.22, 0.30),  # Red poppy
        (1.14, 0.92, 0.18),  # Golden buttercup
        (0.32, 0.70, 1.12),  # Sky-blue blossom
        (1.04, 0.44, 0.82),  # Pink clover
    ]
    for g in lvl["grounds"]:
        gx0, gx1, gy = g["x0"], g["x1"], g["y"]
        x_cur = gx0 + 1.4
        f_idx = 0
        while x_cur < gx1 - 1.4:
            # Avoid overlapping the grand castle courtyard footprint
            if not (110.5 <= x_cur <= 124.5):
                fz = 2.05 + (rng() - 0.5) * 0.55 if (f_idx % 2 == 0) else -1.55 - rng() * 0.75
                fcol = flower_palette[int(rng() * len(flower_palette)) % len(flower_palette)]
                m.add_wildflower(x_cur + (rng() - 0.5) * 0.6, gy, fz, fcol, h=0.32 + rng() * 0.18)
                if f_idx % 5 == 2:
                    m.add_meadow_toadstool(x_cur + 0.55, gy, -1.75 - rng() * 0.45, scale=0.85 + rng() * 0.35)
            x_cur += 3.5 + rng() * 1.8
            f_idx += 1

    # 8. Iconic Nintendo Switch Layered Rolling Background Hills (`partId = 7` stylized Mario Hills!)
    hills = [
        # Near sunlit emerald hills (`z in [-12..-18]`)
        (-4,  -13, 7.2,  11.8, (0.94, 1.14, 0.76)),
        (14,  -16, 10.6, 15.8, (0.86, 1.10, 0.74)),
        (34,  -14, 8.6,  12.8, (0.96, 1.16, 0.74)),
        (54,  -17, 12.0, 17.0, (0.84, 1.08, 0.76)),
        (76,  -15, 9.8,  14.2, (0.92, 1.14, 0.74)),
        (96,  -17, 11.4, 16.5, (0.86, 1.10, 0.76)),
        (120, -19, 13.0, 18.2, (0.88, 1.12, 0.76)),
        # Distant tall teal-emerald mountain peaks (`z in [-26..-34]`) for deep parallax!
        (4,   -28, 14.0, 23.0, (0.64, 0.98, 0.84)),
        (26,  -30, 16.0, 25.5, (0.60, 0.94, 0.86)),
        (48,  -28, 15.0, 24.0, (0.66, 0.98, 0.84)),
        (70,  -32, 17.5, 27.0, (0.58, 0.92, 0.86)),
        (94,  -29, 15.5, 24.5, (0.64, 0.96, 0.84)),
        (116, -31, 16.5, 26.0, (0.62, 0.95, 0.86)),
    ]
    for hx, hz, h_rad_x, h_tall, htint in hills:
        m.add_sphere(hx, -4.5, hz, h_rad_x, h_tall, h_rad_x * 0.62, 14, 9, htint, part_id=7, tile=TILE_GRASS)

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
    while len(tree_leaves_sel) < 150:
        added = 0
        for vk in vkeys:
            lst = voxels[vk]
            if layer < len(lst):
                tree_leaves_sel.append(lst[layer])
                added += 1
                if len(tree_leaves_sel) >= 150:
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
            m.add_v(wp, wn, remap_uv(uv[0], uv[1], TILE_BARK), (1.18, 0.94, 0.74), part_id=1)
        for vi in tiw:
            m.indices.append(bv + vi)
        # Lush Switch sunlit foliage crowns nestled inside each rotated tree's branch canopy + real 3D leaves!
        for ox, oy, oz, rx, ry, rz, ctint in (
            ( 0.15, 2.15,  0.05, 1.10, 0.72, 1.02, (0.86, 1.14, 0.64)),
            (-0.75, 1.95,  0.22, 0.78, 0.56, 0.74, (0.80, 1.10, 0.62)),
            ( 0.85, 2.02, -0.18, 0.82, 0.58, 0.78, (0.96, 1.20, 0.70)),
            ( 0.18, 2.55,  0.10, 0.76, 0.52, 0.72, (1.04, 1.24, 0.72)),
        ):
            rox = (ox * cy + oz * sy) * tsc * 0.52
            roz = (-ox * sy + oz * cy) * tsc * 0.52
            m.add_sphere(tx + rox, ty + oy * tsc, tz + roz, rx * tsc * 0.52, ry * tsc * 0.46, rz * tsc * 0.52, 8, 5, ctint, part_id=0, tile=TILE_GRASS)
        for lpts, lnrms, luvs, lt in leaf_template:
            lv = len(m.pos)
            for p, n, uv in zip(lpts, lnrms, luvs):
                wp = (tx + (p[0] * cy + p[2] * sy) * tsc, ty + p[1] * tsc, tz + (-p[0] * sy + p[2] * cy) * tsc)
                wn = v_norm((n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy))
                m.add_v(wp, wn, uv, lt, part_id=4)
            m.indices.extend((lv, lv + 1, lv + 2, lv, lv + 2, lv + 3, lv + 1, lv + 4, lv + 2, lv + 2, lv + 4, lv + 3))

    # 10. Sculpted Mossy Meadow Boulders & Warm Glowing Lantern Posts near checkpoints and bridges!
    for rx, ry, rz, rsc in (
        (0.5, 0.0, -2.35, 0.72), (17.2, 0.0, -2.4, 0.65), (34.8, 0.0, -2.15, 0.82),
        (40.2, 0.0, -2.2, 0.78), (61.2, 0.0, -2.2, 0.70), (73.2, 1.5, -2.2, 0.76),
        (83.6, 0.0, -2.2, 0.80), (108.0, 0.0, -2.3, 0.74),
    ):
        m.add_sphere(rx, ry + 0.28 * rsc, rz, 0.72 * rsc, 0.44 * rsc, 0.58 * rsc, 9, 6, (0.96, 0.94, 0.90), part_id=1, tile=TILE_CASTLE)
        m.add_sphere(rx + 0.45 * rsc, ry + 0.18 * rsc, rz + 0.18 * rsc, 0.46 * rsc, 0.30 * rsc, 0.42 * rsc, 8, 5, (0.90, 0.88, 0.84), part_id=1, tile=TILE_CASTLE)
        # Soft emerald moss cap on boulder top
        m.add_sphere(rx, ry + 0.54 * rsc, rz, 0.56 * rsc, 0.16 * rsc, 0.44 * rsc, 8, 5, (0.86, 1.14, 0.66), part_id=0, tile=TILE_GRASS)

    for lx, ly in ((1.0, 0.0), (35.2, 0.0), (40.5, 0.0), (62.8, 1.5), (73.2, 1.5), (83.8, 0.0), (107.6, 0.0)):
        lz = -2.05
        m.add_cylinder_y(lx, ly, ly + 2.35, lz, 0.09, 0.075, 8, (0.88, 0.72, 0.56), part_id=1, tile=TILE_WOOD)
        m.add_box(lx + 0.22, ly + 2.28, lz, 0.55, 0.09, 0.09, (0.88, 0.72, 0.56), part_id=1, tile=TILE_WOOD)
        m.add_cylinder_y(lx + 0.44, ly + 1.72, ly + 1.82, lz, 0.13, 0.16, 8, (0.20, 0.22, 0.26), part_id=3)
        m.add_sphere(lx + 0.44, ly + 1.98, lz, 0.17, 0.22, 0.17, 8, 6, (1.48, 1.12, 0.38), part_id=6)
        m.add_cylinder_y(lx + 0.44, ly + 2.15, ly + 2.34, lz, 0.23, 0.03, 8, (1.14, 0.88, 0.16), part_id=3)

    print(f"[sw-bake] Static World 1-1 Diorama (Fairytale Palace + Flora + 12 CC0 trees): {len(m.pos)}v, {len(m.indices)//3}t")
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
    # Sculpted beveled honey-oak bridge deck + recessed iron rim brackets + gleaming gold rivets & underside support beam!
    m.add_beveled_block(0.0, 0.04, 0.0, 1.0, 0.34, 1.65, 0.05, (1.16, 1.02, 0.86), part_id=6, tile=TILE_WOOD)
    m.add_beveled_block(0.0, -0.18, 0.0, 0.88, 0.16, 1.32, 0.03, (0.78, 0.62, 0.46), part_id=6, tile=TILE_WOOD)
    # Gleaming gold trim end-caps & corner rivets
    for sx in (-0.48, 0.48):
        m.add_box(sx, 0.04, 0.0, 0.09, 0.38, 1.72, (1.18, 0.90, 0.16), part_id=7)
        for sz in (-0.62, 0.62):
            m.add_sphere(sx, 0.22, sz, 0.06, 0.05, 0.06, 7, 5, (1.28, 1.02, 0.22), part_id=7)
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
    use_u32 = 1 if vc > 65535 else 0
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
    out += struct.pack("<III6f", vc, ic, use_u32, min_x, min_y, min_z, max_x, max_y, max_z)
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
    idx_fmt = f"<{ic}I" if use_u32 else f"<{ic}H"
    out += struct.pack(idx_fmt, *m.indices)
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

Sculpted articulated characters, warp pipes, beveled blocks, coins, and fairytale
kingdom palace baked by `tools/bake_superworld_assets.py`.
Original 16k-triangle PureScript Mascot Hero (`hero-pack.bin`, `hero-atlas.jpg`)
featuring the official PureScript logo mark, QEM-decimated and rigged with a
14-bone GPU skeletal skinning hierarchy.
"""
    with open(OUT_CREDITS, "w", encoding="utf-8") as cf:
        cf.write(credits)
    print(f"[sw-bake] Wrote {OUT_CREDITS}")


if __name__ == "__main__":
    main()
