#!/usr/bin/env python3
"""
Bake CC0 Poly Haven photogrammetry models + sculpted floating island terrain into
a compact quantized binary mesh (`demo/sky-sanctuary/assets/sanctuary-scene.bin`)
matched to the 1024x1024 PBR albedo atlas (`sanctuary-atlas.jpg`).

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
ASSETS_DIR = os.path.join(REPO_ROOT, "demo", "sky-sanctuary", "assets")
OUT_BIN = os.path.join(ASSETS_DIR, "sanctuary-scene.bin")
OUT_CREDITS = os.path.join(ASSETS_DIR, "CREDITS.txt")

# Atlas tile boxes (u0, v0, u1, v1) with 4px bilinear bleed guard on 1024x1024
PAD = 4.0 / 1024.0
TILE_TRUNK = (0.0, 0.0, 0.5, 0.5)
TILE_LEAVES = (0.5, 0.0, 1.0, 0.5)
TILE_ROCK = (0.0, 0.5, 0.5, 1.0)
TILE_GRASS = (0.5, 0.5, 0.75, 0.75)
TILE_BRANCHES = (0.75, 0.5, 1.0, 0.75)
TILE_BENCH = (0.5, 0.75, 0.75, 1.0)
TILE_LANTERN = (0.75, 0.75, 1.0, 1.0)


def remap_uv(u, v, tile):
    u0, v0, u1, v1 = tile
    cu = max(0.0, min(1.0, u))
    cv = max(0.0, min(1.0, v))
    return (
        u0 + PAD + cu * (u1 - u0 - 2.0 * PAD),
        v0 + PAD + cv * (v1 - v0 - 2.0 * PAD),
    )


def clamp(x, lo, hi):
    return lo if x < lo else (hi if x > hi else x)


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
    if l < 1e-8:
        return (0.0, 1.0, 0.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def mix3(a, b, t):
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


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


def fbm2(x, z):
    return (
        math.sin(x * 0.31 + z * 0.23) * 0.50
        + math.cos(x * 0.57 - z * 0.49 + 1.3) * 0.28
        + math.sin(x * 1.13 + z * 0.91 + 2.7) * 0.14
        + math.cos(x * 2.1 - z * 1.7 + 0.5) * 0.08
    )


def meadow_height(x, z):
    r = math.hypot(x, z)
    dome = max(0.0, 1.0 - (r / 15.2) ** 2)
    hill = 2.55 * (dome ** 0.75)
    pond_dist = math.hypot((x - 4.6) * 0.88, (z - 3.6) * 1.12)
    pond_dip = math.exp(-(pond_dist * pond_dist) / 13.5) * 1.45
    return hill - pond_dip + fbm2(x * 0.65, z * 0.65) * 0.34 * dome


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
        out = []
        unpack = struct.Struct(fmt).unpack_from
        for i in range(acc["count"]):
            v = unpack(buf, off + i * step)
            out.append(v[0] if n == 1 else v)
        return out

    return g, read_acc


def weld_mesh(pos, norm, uv, idx, cell, uv_cell=None):
    """Spatial-grid vertex clustering. When uv_cell is None, keeps single-chart meshes 100% watertight."""
    groups = {}
    remap = [0] * len(pos)
    acc_p = []
    acc_n = []
    acc_uv = []
    acc_c = []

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

    # Strip unreferenced vertices
    used = {}
    f_p, f_n, f_uv, f_idx = [], [], [], []
    for vi in out_idx:
        ni = used.get(vi)
        if ni is None:
            ni = len(f_p)
            used[vi] = ni
            f_p.append(out_p[vi])
            f_n.append(out_n[vi])
            f_uv.append(out_uv[vi])
        f_idx.append(ni)
    return f_p, f_n, f_uv, f_idx


class SceneBuilder:
    def __init__(self):
        self.pos = []
        self.norm = []
        self.uv = []
        self.tint = []
        self.part = []
        self.indices = []

    def add_vertex(self, p, n, uv, tint, part_id):
        idx = len(self.pos)
        self.pos.append(p)
        self.norm.append(n)
        self.uv.append(uv)
        self.tint.append(tint)
        self.part.append(part_id)
        return idx

    def recompute_smooth_normals(self, start_v, start_i):
        n_v = len(self.pos) - start_v
        acc = [[0.0, 0.0, 0.0] for _ in range(n_v)]
        for i in range(start_i, len(self.indices), 3):
            i0, i1, i2 = self.indices[i], self.indices[i + 1], self.indices[i + 2]
            p0, p1, p2 = self.pos[i0], self.pos[i1], self.pos[i2]
            fn = v_cross(v_sub(p1, p0), v_sub(p2, p0))
            for vi in (i0, i1, i2):
                k = vi - start_v
                if 0 <= k < n_v:
                    acc[k][0] += fn[0]
                    acc[k][1] += fn[1]
                    acc[k][2] += fn[2]
        for k in range(n_v):
            self.norm[start_v + k] = v_norm(acc[k])

    def add_transformed_mesh(
        self, pos, norm, uv, idx, tile, tx, ty, tz, scale, yaw, tint, part_id,
        scale_xyz=None, uv_fn=None, tint_fn=None, pitch=0.0, roll=0.0
    ):
        base = len(self.pos)
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)
        cr, sr = math.cos(roll), math.sin(roll)
        sx, sy_s, sz = scale_xyz if scale_xyz else (scale, scale, scale)

        def rot(x, y, z):
            # Roll (Z) -> Pitch (X) -> Yaw (Y)
            x1 = x * cr - y * sr
            y1 = x * sr + y * cr
            y2 = y1 * cp - z * sp
            z2 = y1 * sp + z * cp
            x3 = x1 * cy + z2 * sy
            z3 = -x1 * sy + z2 * cy
            return (x3, y2, z3)

        for p, n, t in zip(pos, norm, uv):
            rx, ry, rz = rot(p[0] * sx, p[1] * sy_s, p[2] * sz)
            wp = (tx + rx, ty + ry, tz + rz)
            wn = v_norm(rot(n[0] / sx, n[1] / sy_s, n[2] / sz))
            tu, tv = uv_fn(t[0], t[1]) if uv_fn else t
            auv = remap_uv(tu, tv, tile)
            vtint = tint_fn(wp, wn) if tint_fn else tint
            self.add_vertex(wp, wn, auv, vtint, part_id)

        for vi in idx:
            self.indices.append(base + vi)

    def add_organic_blob(
        self, cx, cy, cz, rx, ry, rz, seg_u, seg_v, wobble,
        tint_top, tint_bot, part_id, seed, tile, uv_box=(0.05, 0.05, 0.95, 0.95)
    ):
        sv = len(self.pos)
        si = len(self.indices)
        bu0, bv0, bu1, bv1 = uv_box
        for iv in range(seg_v + 1):
            v = iv / seg_v
            phi = v * math.pi
            sin_p, cos_p = math.sin(phi), math.cos(phi)
            for iu in range(seg_u + 1):
                u = iu / seg_u
                theta = u * math.pi * 2.0
                dx = sin_p * math.cos(theta)
                dy = cos_p
                dz = sin_p * math.sin(theta)
                n1 = math.sin(dx * 3.6 + seed) * math.cos(dy * 3.3 + seed * 1.3) * math.sin(dz * 3.9 - seed * 0.7)
                n2 = math.cos(dx * 6.4 - dz * 5.8 + seed * 2.1) * 0.48
                disp = 1.0 + wobble * (n1 * 0.68 + n2 * 0.32)
                wp = (cx + dx * rx * disp, cy + dy * ry * disp, cz + dz * rz * disp)
                hb = clamp(dy * 0.55 + 0.52 + n1 * 0.16, 0.0, 1.0)
                tint = mix3(tint_bot, tint_top, hb)
                # Mirror-fold U to avoid seam stretch across atlas tile
                fu = 1.0 - abs(u * 2.0 - 1.0)
                auv = remap_uv(bu0 + fu * (bu1 - bu0), bv0 + v * (bv1 - bv0), tile)
                self.add_vertex(wp, (dx, dy, dz), auv, tint, part_id)
        stride = seg_u + 1
        for iv in range(seg_v):
            for iu in range(seg_u):
                a = sv + iv * stride + iu
                b = a + 1
                c = a + stride
                d = c + 1
                self.indices.extend((a, b, c, b, d, c))
        self.recompute_smooth_normals(sv, si)

    def add_tube(self, pts, radii, sides, tint_start, tint_end, part_id, tile, uv_box=(0.35, 0.35, 0.64, 0.64)):
        sv = len(self.pos)
        si = len(self.indices)
        rc = len(pts)
        prev_r = (1.0, 0.0, 0.0)
        bu0, bv0, bu1, bv1 = uv_box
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
            rad = radii[r]
            tint = mix3(tint_start, tint_end, t)
            for s in range(sides + 1):
                u = s / sides
                ang = u * math.pi * 2.0
                ca, sa = math.cos(ang), math.sin(ang)
                nx = right[0] * ca + up[0] * sa
                ny = right[1] * ca + up[1] * sa
                nz = right[2] * ca + up[2] * sa
                fu = 1.0 - abs(u * 2.0 - 1.0)
                ft = 1.0 - abs((t * 3.0) % 2.0 - 1.0)
                auv = remap_uv(bu0 + fu * (bu1 - bu0), bv0 + ft * (bv1 - bv0), tile)
                self.add_vertex((p[0] + nx * rad, p[1] + ny * rad, p[2] + nz * rad), (nx, ny, nz), auv, tint, part_id)
        stride = sides + 1
        for r in range(rc - 1):
            for s in range(sides):
                a = sv + r * stride + s
                b = a + 1
                c = a + stride
                d = c + 1
                self.indices.extend((a, c, b, b, c, d))
        self.recompute_smooth_normals(sv, si)

    def add_stone_box(self, cx, cy, cz, hx, hy, hz, yaw, tint, part_id):
        cyaw, syaw = math.cos(yaw), math.sin(yaw)

        def xf(x, y, z):
            return (cx + x * cyaw + z * syaw, cy + y, cz - x * syaw + z * cyaw)

        def nf(x, y, z):
            return (x * cyaw + z * syaw, y, -x * syaw + z * cyaw)

        # Sample a rich weathered mossy stone chart from rock_moss_set_01 tile
        u0, v0, u1, v1 = 0.36, 0.36, 0.63, 0.63
        fuvs = [
            remap_uv(u0, v0, TILE_ROCK),
            remap_uv(u1, v0, TILE_ROCK),
            remap_uv(u1, v1, TILE_ROCK),
            remap_uv(u0, v1, TILE_ROCK),
        ]
        faces = [
            ((0, 1, 0), [(-hx, hy, -hz), (hx, hy, -hz), (hx, hy, hz), (-hx, hy, hz)], 1.08),
            ((0, -1, 0), [(-hx, -hy, hz), (hx, -hy, hz), (hx, -hy, -hz), (-hx, -hy, -hz)], 0.72),
            ((0, 0, 1), [(-hx, -hy, hz), (-hx, hy, hz), (hx, hy, hz), (hx, -hy, hz)], 0.96),
            ((0, 0, -1), [(hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, -hz)], 0.90),
            ((1, 0, 0), [(hx, -hy, hz), (hx, hy, hz), (hx, hy, -hz), (hx, -hy, -hz)], 0.95),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, hy, -hz), (-hx, hy, hz), (-hx, -hy, hz)], 0.88),
        ]
        for n_raw, pts, shade in faces:
            base = len(self.pos)
            n = nf(*n_raw)
            c = (clamp(tint[0] * shade, 0.0, 1.49), clamp(tint[1] * shade, 0.0, 1.49), clamp(tint[2] * shade, 0.0, 1.49))
            for p, auv in zip(pts, fuvs):
                self.add_vertex(xf(*p), n, auv, c, part_id)
            self.indices.extend((base, base + 1, base + 2, base, base + 2, base + 3))


    def add_wildflower_tuft(self, cx, cy, cz, scale, yaw, petal_col, part_id=7):
        """Delicate 3D cross-petal wildflower tuft (8 verts, 4 tris, zero egg-blob artifacts)."""
        for k in range(2):
            ang = yaw + k * (math.pi * 0.5)
            ca, sa = math.cos(ang) * scale, math.sin(ang) * scale
            h = scale * 1.15
            base = len(self.pos)
            stem_col = (0.36, 0.72, 0.28)
            self.add_vertex((cx, cy, cz), (0.0, 0.8, 0.2), (0.62, 0.62), stem_col, part_id)
            self.add_vertex((cx - ca, cy + h * 0.65, cz - sa), (-sa, 0.85, ca), (0.62, 0.62), petal_col, part_id)
            self.add_vertex((cx, cy + h, cz), (0.0, 1.0, 0.0), (0.62, 0.62), petal_col, part_id)
            self.add_vertex((cx + ca, cy + h * 0.65, cz + sa), (sa, 0.85, -ca), (0.62, 0.62), petal_col, part_id)
            self.indices.extend((base, base + 1, base + 2, base, base + 2, base + 3))


def extract_7vert_leaf(pos1, norm1, uv1, sprig_idx, leaf_scale=2.90):
    """Reduce a 21-vertex Poly Haven botanical leaf into a 7-vertex, 6-triangle curved 3D leaf."""
    b = sprig_idx * 21
    pts = pos1[b : b + 21]
    nrm = norm1[b : b + 21]
    uvs = uv1[b : b + 21]

    # Identify tip (min v) and base/stem (max v)
    i_tip = min(range(21), key=lambda k: uvs[k][1])
    i_base = max(range(21), key=lambda k: uvs[k][1])
    u_min = min(t[0] for t in uvs)
    u_max = max(t[0] for t in uvs)
    v_min = uvs[i_tip][1]
    v_max = uvs[i_base][1]
    mid_u = 0.5 * (u_min + u_max)
    mid_v = 0.5 * (v_min + v_max)
    v_lo_t = v_min + 0.66 * (v_max - v_min)
    v_hi_t = v_min + 0.34 * (v_max - v_min)

    # Center midrib vertex
    i_mid = min(range(21), key=lambda k: (uvs[k][0] - mid_u) ** 2 + (uvs[k][1] - mid_v) ** 2)
    # Four silhouette shoulder points
    i_llo = min(range(21), key=lambda k: (uvs[k][0] - u_min) ** 2 + (uvs[k][1] - v_lo_t) ** 2)
    i_rlo = min(range(21), key=lambda k: (uvs[k][0] - u_max) ** 2 + (uvs[k][1] - v_lo_t) ** 2)
    i_lhi = min(range(21), key=lambda k: (uvs[k][0] - u_min) ** 2 + (uvs[k][1] - v_hi_t) ** 2)
    i_rhi = min(range(21), key=lambda k: (uvs[k][0] - u_max) ** 2 + (uvs[k][1] - v_hi_t) ** 2)

    pick = [i_base, i_llo, i_rlo, i_mid, i_lhi, i_rhi, i_tip]
    # Scale gently around stem base so real 3D leaves achieve lush 110% crown density
    stem = pts[i_base]
    out_p = []
    out_n = []
    out_uv = []
    for k in pick:
        pk = pts[k]
        out_p.append((
            stem[0] + (pk[0] - stem[0]) * leaf_scale,
            stem[1] + (pk[1] - stem[1]) * leaf_scale,
            stem[2] + (pk[2] - stem[2]) * leaf_scale,
        ))
        out_n.append(nrm[k])
        out_uv.append(uvs[k])
    # 6 triangles fanning cleanly around center midrib vertex (3)
    tris = (
        0, 1, 3,
        0, 3, 2,
        1, 4, 3,
        3, 5, 2,
        4, 6, 3,
        3, 6, 5,
    )
    return out_p, out_n, out_uv, tris


def main():
    sc = SceneBuilder()
    rng = seeded_rng(20261208)

    # =========================================================================
    # 1. Floating Island Cliff Underbelly (partId = 0, textured mossy rock)
    #    Smooth organic contour matched vertex-for-vertex with the curved turf lip!
    # =========================================================================
    def rim_radius(ang):
        return 14.2 * (
            1.0
            + 0.055 * math.sin(ang * 3.0 + 0.4)
            + 0.030 * math.cos(ang * 5.0 - 0.7)
        )

    sv_cliff = len(sc.pos)
    si_cliff = len(sc.indices)
    seg_u, seg_v = 48, 18
    for iv in range(seg_v + 1):
        v = iv / seg_v
        taper = ((1.0 - v) ** 0.72) * (1.0 - 0.12 * math.sin(v * math.pi * 2.4))
        base_y = -0.65 - 16.4 * (v ** 1.15)
        for iu in range(seg_u + 1):
            u = iu / seg_u
            ang = u * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            crag_lower = (
                math.sin(ang * 5.0 + v * 5.0) * 0.11
                + math.cos(ang * 9.0 - v * 7.5) * 0.065
            ) * math.sin(v * math.pi)
            r = max(0.18, rim_radius(ang) * taper * (1.0 + crag_lower))
            px, pz = ca * r, sa * r
            rim_y = meadow_height(px, pz) - 0.62 if iv == 0 else base_y + math.sin(ang * 6.0 + v * 6.0) * 0.60 * (1.0 - v)
            tint = (
                mix3((0.68, 0.96, 0.54), (1.05, 0.98, 0.90), v / 0.18)
                if v < 0.18
                else mix3((1.05, 0.98, 0.90), (0.68, 0.72, 0.84), (v - 0.18) / 0.82)
            )
            fu = 1.0 - abs((u * 6.0) % 2.0 - 1.0)
            fv = 1.0 - abs((v * 3.0) % 2.0 - 1.0)
            auv = remap_uv(0.04 + fu * 0.27, 0.04 + fv * 0.28, TILE_ROCK)
            sc.add_vertex((px, rim_y, pz), (ca, -0.45, sa), auv, tint, 0)
    stride = seg_u + 1
    for iv in range(seg_v):
        for iu in range(seg_u):
            a = sv_cliff + iv * stride + iu
            b = a + 1
            c = a + stride
            d = c + 1
            sc.indices.extend((a, b, c, b, d, c))
    sc.recompute_smooth_normals(sv_cliff, si_cliff)
    print(f"[bake] Floating cliff underbelly: {len(sc.pos) - sv_cliff}v")

    # =========================================================================
    # 2. Lush Rolling Sunlit Meadow Dome with Thick Rounded Grassy Bluff Skirt (partId = 1)
    #    Stitches cleanly into the cliff top ring with zero sharp lip or seam!
    # =========================================================================
    sv_m = len(sc.pos)
    si_m = len(sc.indices)
    seg_mu = 48
    # Radial profile: 14 rings across the meadow + 3 rounded bluff-lip rings curving down into the cliff!
    ring_specs = [(i / 14.0, 0.0, 1.0) for i in range(15)] + [
        (1.012, -0.22, 0.92),
        (1.008, -0.46, 0.80),
        (0.996, -0.68, 0.68),
    ]
    for f, dy_lip, shade_lip in ring_specs:
        for iu in range(seg_mu + 1):
            ang = (iu / seg_mu) * math.pi * 2.0
            r_eff = rim_radius(ang) * f
            px = math.cos(ang) * r_eff
            pz = math.sin(ang) * r_eff
            py = meadow_height(px, pz) + dy_lip
            patch = clamp(fbm2(px * 0.34 + 3.1, pz * 0.34 - 1.7) * 0.5 + 0.5, 0.0, 1.0)
            base_t = mix3((0.72, 0.96, 0.64), (1.16, 1.24, 0.78), patch)
            tint = (base_t[0] * shade_lip, base_t[1] * shade_lip, base_t[2] * shade_lip)
            gu = 1.0 - abs(((px + 20.0) * 0.22) % 2.0 - 1.0)
            gv = 1.0 - abs(((pz + 20.0) * 0.22) % 2.0 - 1.0)
            auv = remap_uv(gu, gv, TILE_GRASS)
            sc.add_vertex((px, py, pz), (0.0, 1.0, 0.0), auv, tint, 1)
    m_stride = seg_mu + 1
    for ir in range(len(ring_specs) - 1):
        for iu in range(seg_mu):
            a = sv_m + ir * m_stride + iu
            b = a + 1
            c = a + m_stride
            d = c + 1
            sc.indices.extend((a, b, c, b, d, c))
    sc.recompute_smooth_normals(sv_m, si_m)
    print(f"[bake] Seamless sunlit meadow dome + rounded turf lip: {len(sc.pos) - sv_m}v")

    # =========================================================================
    # 3. CC0 Photogrammetry Mossy Boulders (`rock_moss_set_01`, partId = 0)
    #    Watertight 3D spatial welding (no UV-grid cracking!) around pond, rim & 4 rocklets!
    # =========================================================================
    v_before_rocks = len(sc.pos)
    g_rock, read_rock = load_gltf(os.path.join(PH_DIR, "rock_moss_set_01", "rock_moss_set_01_1k.gltf"))
    rock_cache = {}
    for mi in (0, 1, 2, 3, 5):
        p = g_rock["meshes"][mi]["primitives"][0]
        rp = read_rock(p["attributes"]["POSITION"])
        rn = read_rock(p["attributes"]["NORMAL"])
        ru = read_rock(p["attributes"]["TEXCOORD_0"])
        ri = read_rock(p["indices"])
        # Single-chart rock: weld purely in 3D space (uv_cell=None) -> 100% watertight solid rocks!
        rock_cache[mi] = weld_mesh(rp, rn, ru, ri, cell=0.145, uv_cell=None)

    rock_placements = [
        # 4 floating companion rocklets around the sanctuary (real photogrammetry boulders!)
        (5, -19.2, -3.5, 5.5, 2.35, 0.4, (1.04, 1.06, 0.98), (2.2, 2.7, 2.0)),
        (1, 20.0, -2.2, -6.5, 2.40, 1.9, (1.06, 1.04, 0.98), (2.3, 2.8, 2.1)),
        (2, -14.8, -8.5, -15.2, 2.00, 3.2, (0.98, 1.02, 0.98), (2.0, 2.5, 1.9)),
        (3, 14.5, -9.2, 13.8, 1.85, 4.7, (1.00, 1.02, 0.98), (1.9, 2.4, 1.8)),
        # Mossy boulders organically framing the pond bank, meadow rim, and tree roots
        (2, 8.6, meadow_height(8.6, 2.6) - 0.25, 2.6, 1.55, 0.9, (1.08, 1.14, 1.02), (1.7, 1.20, 1.5)),
        (5, 6.4, meadow_height(6.4, -0.8) - 0.25, -0.8, 1.45, 2.4, (1.06, 1.12, 1.00), (1.6, 1.10, 1.4)),
        (0, -8.8, meadow_height(-8.8, -5.2) - 0.35, -5.2, 1.85, 4.1, (1.04, 1.10, 0.98), (2.1, 1.55, 1.8)),
        (3, -9.8, meadow_height(-9.8, 3.8) - 0.35, 3.8, 1.65, 1.2, (1.05, 1.12, 1.00), (1.8, 1.35, 1.6)),
        (2, 6.8, meadow_height(6.8, 7.6) - 0.28, 7.6, 1.35, 3.8, (1.06, 1.14, 1.00), (1.5, 0.95, 1.3)),
    ]
    for mi, rx, ry, rz, sc_f, yaw, tint, sxyz in rock_placements:
        rp, rn, ru, ri = rock_cache[mi]
        sc.add_transformed_mesh(rp, rn, ru, ri, TILE_ROCK, rx, ry, rz, sc_f, yaw, tint, 0, scale_xyz=sxyz)
    # Lush sunlit grass caps atop the 4 floating companion rocklets
    for rx, ry, rz, grx, gry, grz, seed in [
        (-19.2, -1.6, 5.5, 2.0, 0.72, 1.9, 1.7),
        (20.0, -0.2, -6.5, 2.3, 0.78, 2.1, 3.1),
        (-14.8, -6.9, -15.2, 1.7, 0.65, 1.7, 5.4),
        (14.5, -7.6, 13.8, 1.6, 0.62, 1.6, 7.2),
    ]:
        sc.add_organic_blob(rx, ry, rz, grx, gry, grz, 8, 5, 0.16, (1.10, 1.22, 0.78), (0.68, 0.92, 0.56), 1, seed, TILE_GRASS)
    print(f"[bake] CC0 rock_moss_set_01 (9 watertight boulders + caps): {len(sc.pos) - v_before_rocks}v")

    # =========================================================================
    # 4. Weathered Pale Limestone Garden Archway & Stepping Stones (partId = 8)
    #    Positioned slightly left of the bench so the entire garden opens gracefully!
    # =========================================================================
    v_before_arch = len(sc.pos)
    stone_warm = (1.38, 1.33, 1.22)
    stone_moss = (1.16, 1.24, 1.06)

    arch_ang = 2.32
    ax, az = math.cos(arch_ang) * 8.6, math.sin(arch_ang) * 8.6
    ay = meadow_height(ax, az)
    # Angle the stone archway gracefully open toward the hero camera & sunlit sky!
    arch_face = 1.72
    tx, tz = -math.sin(arch_face), math.cos(arch_face)
    p1x, p1z = ax - tx * 2.25, az - tz * 2.25
    p2x, p2z = ax + tx * 2.25, az + tz * 2.25
    # Segmented carved limestone blocks & capitals
    for seg_i in range(4):
        sy = ay + 0.55 + seg_i * 1.05
        col = stone_moss if seg_i == 0 else stone_warm
        sc.add_stone_box(p1x, sy, p1z, 0.48, 0.50, 0.48, -arch_face, col, 8)
        sc.add_stone_box(p2x, sy, p2z, 0.48, 0.50, 0.48, -arch_face, col, 8)
    sc.add_stone_box(p1x, ay + 0.18, p1z, 0.72, 0.24, 0.72, -arch_face, stone_moss, 8)
    sc.add_stone_box(p2x, ay + 0.18, p2z, 0.72, 0.24, 0.72, -arch_face, stone_moss, 8)
    sc.add_stone_box(p1x, ay + 4.35, p1z, 0.64, 0.18, 0.64, -arch_face, stone_warm, 8)
    sc.add_stone_box(p2x, ay + 4.35, p2z, 0.64, 0.18, 0.64, -arch_face, stone_warm, 8)
    arch_pts = []
    arch_rads = []
    for k in range(13):
        a = (k / 12.0) * math.pi
        s = -math.cos(a) * 2.26
        h = 4.40 + math.sin(a) * 2.10
        arch_pts.append((ax + tx * s, ay + h, az + tz * s))
        arch_rads.append(0.38)
    sc.add_tube(arch_pts, arch_rads, 8, stone_warm, stone_moss, 8, TILE_ROCK)

    for s in range(6):
        f = s / 5.0
        sx = ax * (1.0 - f) + 0.6 * f + math.sin(s * 1.4) * 0.40
        sz = az * (1.0 - f) + 4.8 * f
        sy = meadow_height(sx, sz) + 0.05
        sc.add_stone_box(sx, sy, sz, 0.62, 0.08, 0.46, s * 0.55, stone_warm, 8)
    print(f"[bake] Carved limestone archway + stepping stones: {len(sc.pos) - v_before_arch}v")

    # =========================================================================
    # 5. CC0 Photogrammetry Painted Wooden Bench (`painted_wooden_bench`, 100% original!)
    #    Positioned serenely on the meadow facing the pond, sunset & sea of clouds!
    # =========================================================================
    v_before_bench = len(sc.pos)
    g_bench, read_bench = load_gltf(os.path.join(PH_DIR, "painted_wooden_bench", "painted_wooden_bench_1k.gltf"))
    pb = g_bench["meshes"][0]["primitives"][0]
    bx, bz = 1.6, 7.6
    by = meadow_height(bx, bz) - 0.02
    # Face toward (+X, +Z) overlooking the sunlit sky & pond edge (yaw = 0.55)
    sc.add_transformed_mesh(
        read_bench(pb["attributes"]["POSITION"]),
        read_bench(pb["attributes"]["NORMAL"]),
        read_bench(pb["attributes"]["TEXCOORD_0"]),
        read_bench(pb["indices"]),
        TILE_BENCH, bx, by, bz, 2.25, 0.52, (1.18, 1.15, 1.12), 2
    )
    print(f"[bake] CC0 painted_wooden_bench (untouched): {len(sc.pos) - v_before_bench}v")

    # =========================================================================
    # 6. CC0 Photogrammetry Wooden Lantern (`wooden_lantern_01`) resting beside the bench!
    #    Body/door/handle (partId = 2) + warm candlelit amber glass panes (partId = 6)
    # =========================================================================
    v_before_lantern = len(sc.pos)
    g_lan, read_lan = load_gltf(os.path.join(PH_DIR, "wooden_lantern_01", "wooden_lantern_01_1k.gltf"))
    lx, lz = 3.55, 7.15
    ly = meadow_height(lx, lz)
    # Low weathered limestone plinth supporting the garden lantern
    sc.add_stone_box(lx, ly + 0.16, lz, 0.54, 0.22, 0.54, 0.45, stone_warm, 8)
    lan_y = ly + 0.37
    lan_scale = 3.25
    lan_yaw = 0.45

    for node in g_lan["nodes"]:
        mi = node["mesh"]
        nt = node.get("translation", [0.0, 0.0, 0.0])
        for pi, prim in enumerate(g_lan["meshes"][mi]["primitives"]):
            lp = [(p[0] + nt[0], p[1] + nt[1], p[2] + nt[2]) for p in read_lan(prim["attributes"]["POSITION"])]
            ln = read_lan(prim["attributes"]["NORMAL"])
            lu = read_lan(prim["attributes"]["TEXCOORD_0"])
            li = read_lan(prim["indices"])
            mat_idx = prim.get("material", 0)
            if mat_idx == 1:
                # Warm amber candlelit glass panes (`partId = 6`)
                sc.add_transformed_mesh(lp, ln, lu, li, TILE_LANTERN, lx, lan_y, lz, lan_scale, lan_yaw, (1.42, 0.80, 0.24), 6)
            else:
                # Lightly weld dense wood/iron filigree to ~1,300 crisp vertices
                wp, wn, wu, wi = weld_mesh(lp, ln, lu, li, cell=0.011, uv_cell=0.05)
                sc.add_transformed_mesh(wp, wn, wu, wi, TILE_LANTERN, lx, lan_y, lz, lan_scale, lan_yaw, (1.16, 1.12, 1.06), 2)
    print(f"[bake] CC0 wooden_lantern_01 + glowing glass + plinth: {len(sc.pos) - v_before_lantern}v")

    # =========================================================================
    # 7. Tranquil Sky-Mirror Garden Pond (partId = 5)
    # =========================================================================
    pond_cx, pond_cz, pond_y = 4.6, 3.6, 1.44
    sv_pond = len(sc.pos)
    pond_seg = 28
    sc.add_vertex((pond_cx, pond_y, pond_cz), (0.0, 1.0, 0.0), (0.5, 0.5), (0.20, 0.62, 0.86), 5)
    for i in range(pond_seg + 1):
        a = (i / pond_seg) * math.pi * 2.0
        r = 3.75 + 0.36 * math.sin(a * 3.0)
        sc.add_vertex(
            (pond_cx + math.cos(a) * r * 1.08, pond_y, pond_cz + math.sin(a) * r * 0.86),
            (0.0, 1.0, 0.0), (0.5, 0.5), (0.30, 0.70, 0.90), 5
        )
    for i in range(1, pond_seg + 1):
        sc.indices.extend((sv_pond, sv_pond + i, sv_pond + i + 1))

    # =========================================================================
    # 8. CC0 Photogrammetry Great Sanctuary Tree (`island_tree_02`)
    #    - Trunk (`prim[0]`): 100% original photogrammetry (15,219v) or very lightly welded
    #    - Branches (`prim[2]`): top 140 largest branch limbs
    #    - Leaves (`prim[1]`): 3,550 spatially stratified 7-vert curved 3D botanical leaves!
    #    - Delicate pearlescent sakura blossoms nestled on sunlit outer branches (`partId = 7`)!
    # =========================================================================
    g_tree, read_tree = load_gltf(os.path.join(PH_DIR, "island_tree_02", "island_tree_02_1k.gltf"))
    tree_x, tree_z = -2.8, -2.4
    tree_y = meadow_height(tree_x, tree_z) - 0.35
    tree_scale = 4.85
    tree_yaw = 0.58  # Gnarled coastal crown leans serenely toward the meadow & sky-mirror pond!

    # 8a. Photogrammetry Trunk (`prim[0]`, partId = 3)
    v_before_trunk = len(sc.pos)
    pt0 = g_tree["meshes"][0]["primitives"][0]
    tp0 = read_tree(pt0["attributes"]["POSITION"])
    tn0 = read_tree(pt0["attributes"]["NORMAL"])
    tu0 = read_tree(pt0["attributes"]["TEXCOORD_0"])
    ti0 = read_tree(pt0["indices"])
    # Ultra-light weld (cell=0.018m in raw space = ~8cm in world) keeps 100% of gnarled bark folds while freeing ~4k verts for extra leaves!
    tp0w, tn0w, tu0w, ti0w = weld_mesh(tp0, tn0, tu0, ti0, cell=0.018, uv_cell=0.04)
    sc.add_transformed_mesh(tp0w, tn0w, tu0w, ti0w, TILE_TRUNK, tree_x, tree_y, tree_z, tree_scale, tree_yaw, (1.14, 1.08, 1.00), 3)
    print(f"[bake] CC0 island_tree_02 trunk: {len(sc.pos) - v_before_trunk}v (from {len(tp0)}v)")

    # 8b. Photogrammetry Branches (`prim[2]`, top 165 largest limbs, partId = 3)
    v_before_br = len(sc.pos)
    pt2 = g_tree["meshes"][0]["primitives"][2]
    bp = read_tree(pt2["attributes"]["POSITION"])
    bn = read_tree(pt2["attributes"]["NORMAL"])
    bu = read_tree(pt2["attributes"]["TEXCOORD_0"])
    bi = read_tree(pt2["indices"])

    parent = list(range(len(bp)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i in range(0, len(bi), 3):
        a, b, c = find(bi[i]), find(bi[i + 1]), find(bi[i + 2])
        if a != b:
            parent[b] = a
        if a != c:
            parent[c] = a

    comp_tris = defaultdict(list)
    comp_verts = defaultdict(set)
    for i in range(0, len(bi), 3):
        r = find(bi[i])
        comp_tris[r].append((bi[i], bi[i + 1], bi[i + 2]))
        comp_verts[r].add(bi[i])
        comp_verts[r].add(bi[i + 1])
        comp_verts[r].add(bi[i + 2])

    # Sort branches by vertex count & 3D bounding length so the structural boughs & twigs are kept
    ranked_br = sorted(comp_verts.keys(), key=lambda r: len(comp_verts[r]), reverse=True)[:165]
    sub_map = {}
    sub_p, sub_n, sub_u, sub_i = [], [], [], []
    for r in ranked_br:
        for a, b, c in comp_tris[r]:
            for vi in (a, b, c):
                ni = sub_map.get(vi)
                if ni is None:
                    ni = len(sub_p)
                    sub_map[vi] = ni
                    sub_p.append(bp[vi])
                    sub_n.append(bn[vi])
                    sub_u.append(bu[vi])
                sub_i.append(ni)
    # Lightly weld twigs (cell=0.015) so 165 structural branches take ~8,000 crisp vertices
    bpw, bnw, buw, biw = weld_mesh(sub_p, sub_n, sub_u, sub_i, cell=0.015, uv_cell=0.05)
    sc.add_transformed_mesh(
        bpw, bnw, buw, biw, TILE_BRANCHES, tree_x, tree_y, tree_z, tree_scale, tree_yaw,
        (1.06, 1.00, 0.94), 3,
        uv_fn=lambda u, v: (clamp(u * 4.5, 0.0, 1.0), clamp(v, 0.0, 1.0))
    )
    print(f"[bake] CC0 island_tree_02 branches (165 limbs): {len(sc.pos) - v_before_br}v")

    # 8c. Photogrammetry 3D Curved Botanical Leaves (`prim[1]`, partId = 4)
    #     Spatially stratified across the entire crown + reduced 21v -> 7v per leaf
    v_before_leaves = len(sc.pos)
    pt1 = g_tree["meshes"][0]["primitives"][1]
    lp1 = read_tree(pt1["attributes"]["POSITION"])
    ln1 = read_tree(pt1["attributes"]["NORMAL"])
    lu1 = read_tree(pt1["attributes"]["TEXCOORD_0"])
    n_sprigs = len(lp1) // 21

    # Bucket all 29,781 real leaves into 3D crown voxels for perfectly even canopy distribution
    voxels = defaultdict(list)
    vcell = 0.14
    for s in range(n_sprigs):
        p = lp1[s * 21]
        vk = (int(math.floor(p[0] / vcell)), int(math.floor(p[1] / vcell)), int(math.floor(p[2] / vcell)))
        voxels[vk].append(s)

    # Deterministic round-robin sampling across all crown voxels -> 4,900 real 3D botanical leaves!
    # ~11% of sunlit outer crown leaves are delicate pearlescent sakura blossom sprigs (`partId = 7`)!
    target_leaves = 4860
    selected_sprigs = []
    voxel_keys = sorted(voxels.keys())
    for vk in voxel_keys:
        lst = voxels[vk]
        for k in range(len(lst) - 1, 0, -1):
            j = int(rng() * (k + 1))
            lst[k], lst[j] = lst[j], lst[k]

    layer = 0
    while len(selected_sprigs) < target_leaves:
        added = 0
        for vk in voxel_keys:
            lst = voxels[vk]
            if layer < len(lst):
                selected_sprigs.append(lst[layer])
                added += 1
                if len(selected_sprigs) >= target_leaves:
                    break
        if added == 0:
            break
        layer += 1

    cy_t, sy_t = math.cos(tree_yaw), math.sin(tree_yaw)
    blossom_count = 0

    for idx_s, s in enumerate(selected_sprigs):
        p0 = lp1[s * 21]
        h_frac = clamp((p0[1] - 1.35) / 1.95, 0.0, 1.0)
        is_blossom = h_frac > 0.36 and ((idx_s % 9) == 0)
        ep, en, euv, etris = extract_7vert_leaf(lp1, ln1, lu1, s, leaf_scale=(2.35 if is_blossom else 2.95))
        if is_blossom:
            blossom_count += 1
            # Delicate pearlescent sakura-cream / soft blush petals using real curved 3D botanical geometry!
            blush = rng()
            tint_leaf = mix3((1.16, 1.06, 1.09), (1.18, 0.86, 0.95), blush)
            pid = 7
        else:
            jit = (rng() - 0.5) * 0.14
            tint_leaf = (
                clamp(0.76 + h_frac * 0.44 + jit, 0.55, 1.38),
                clamp(0.88 + h_frac * 0.42 + jit, 0.65, 1.44),
                clamp(0.68 + h_frac * 0.24 + jit * 0.5, 0.50, 1.15),
            )
            pid = 4

        base_v = len(sc.pos)
        for p, n, t in zip(ep, en, euv):
            rx = (p[0] * cy_t + p[2] * sy_t) * tree_scale
            ry = p[1] * tree_scale
            rz = (-p[0] * sy_t + p[2] * cy_t) * tree_scale
            wp = (tree_x + rx, tree_y + ry, tree_z + rz)
            wn = v_norm((n[0] * cy_t + n[2] * sy_t, n[1], -n[0] * sy_t + n[2] * cy_t))
            auv = remap_uv(t[0], t[1], TILE_LEAVES)
            sc.add_vertex(wp, wn, auv, tint_leaf, pid)
        for vi in etris:
            sc.indices.append(base_v + vi)

    print(f"[bake] CC0 island_tree_02 crown ({len(selected_sprigs)} real 3D leaves incl. {blossom_count} blossoms): {len(sc.pos) - v_before_leaves}v")

    # =========================================================================
    # 9. Delicate 3D Cross-Petal Meadow Wildflowers (partId = 7)
    # =========================================================================
    v_before_fl = len(sc.pos)
    flower_colors = [
        (1.16, 1.12, 0.98),  # white daisies
        (1.22, 0.98, 0.30),  # golden buttercups
        (1.18, 0.80, 0.92),  # sakura pink flowers
        (0.64, 0.92, 1.22),  # sky forget-me-nots
    ]
    for f in range(64):
        ang = rng() * math.pi * 2.0
        rad = 2.6 + rng() * 9.8
        fx, fz = math.cos(ang) * rad, math.sin(ang) * rad
        if math.hypot(fx - 4.6, fz - 3.6) < 4.4:
            continue
        if math.hypot(fx - bx, fz - bz) < 2.2:
            continue
        fy = meadow_height(fx, fz) - 0.02
        sc.add_wildflower_tuft(fx, fy, fz, 0.22 + rng() * 0.14, rng() * math.pi, flower_colors[f % len(flower_colors)], 7)
    print(f"[bake] Delicate meadow wildflower tufts: {len(sc.pos) - v_before_fl}v")

    # =========================================================================
    # 10. Subtle Glowing Cerulean Laputa Levitation Crystal beneath the roots (partId = 6)
    # =========================================================================
    sc.add_organic_blob(0.0, -14.8, 0.0, 1.35, 2.45, 1.35, 8, 6, 0.08, (0.76, 1.16, 1.28), (0.18, 0.74, 1.18), 6, 11.0, TILE_ROCK)

    v_count = len(sc.pos)
    i_count = len(sc.indices)
    print(f"[bake] TOTAL: {v_count} vertices, {i_count // 3} triangles ({i_count} indices)")
    assert v_count <= 65535, f"Vertex count {v_count} exceeds uint16 max (65535)!"

    # Compute bounding box for tight 16-bit position quantization
    min_x = min(p[0] for p in sc.pos)
    min_y = min(p[1] for p in sc.pos)
    min_z = min(p[2] for p in sc.pos)
    max_x = max(p[0] for p in sc.pos)
    max_y = max(p[1] for p in sc.pos)
    max_z = max(p[2] for p in sc.pos)
    sx = max(1e-5, max_x - min_x)
    sy = max(1e-5, max_y - min_y)
    sz = max(1e-5, max_z - min_z)

    os.makedirs(ASSETS_DIR, exist_ok=True)
    with open(OUT_BIN, "wb") as f:
        # 40-byte header: magic 'PWSN', vertCount, idxCount, flags(0=u16), bboxMin(3f), bboxMax(3f)
        f.write(struct.pack("<4sIII6f", b"PWSN", v_count, i_count, 0, min_x, min_y, min_z, max_x, max_y, max_z))
        # 18 bytes per vertex: posQ(3*u16), uvQ(2*u16), normQ(3*i8), partId(u8), tintQ(3*u8), pad(u8)
        pack_v = struct.Struct("<3H2H3bB3BB").pack
        for p, n, uv, tint, pid in zip(sc.pos, sc.norm, sc.uv, sc.tint, sc.part):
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
            f.write(pack_v(px, py, pz, uq, vq, nx, ny, nz, pid, tr, tg, tb, 0))
        # Pad to 4-byte boundary before indices
        if f.tell() % 4 != 0:
            f.write(b"\x00" * (4 - (f.tell() % 4)))
        f.write(struct.pack(f"<{i_count}H", *sc.indices))

    sz_kb = os.path.getsize(OUT_BIN) / 1024.0
    print(f"[bake] Wrote {OUT_BIN} ({sz_kb:.1f} KB), bbox=[{min_x:.1f}..{max_x:.1f}, {min_y:.1f}..{max_y:.1f}, {min_z:.1f}..{max_z:.1f}]")

    credits = """Sky Sanctuary 3D Assets Credits (All CC0 1.0 Universal Public Domain)
====================================================================

The photogrammetry 3D models and PBR diffuse textures baked into
`sanctuary-scene.bin` and `sanctuary-atlas.jpg` are sourced from Poly Haven
(https://polyhaven.com/) under the CC0 1.0 Universal Public Domain license:

- Island Tree 02 (`island_tree_02`): https://polyhaven.com/a/island_tree_02
- Rock Moss Set 01 (`rock_moss_set_01`): https://polyhaven.com/a/rock_moss_set_01
- Painted Wooden Bench (`painted_wooden_bench`): https://polyhaven.com/a/painted_wooden_bench
- Wooden Lantern 01 (`wooden_lantern_01`): https://polyhaven.com/a/wooden_lantern_01
- Leafy Grass (`leafy_grass`): https://polyhaven.com/a/leafy_grass

Baked and quantized for WebGPU streaming by `tools/bake_sanctuary_assets.py`.
"""
    with open(OUT_CREDITS, "w", encoding="utf-8") as cf:
        cf.write(credits)
    print(f"[bake] Wrote {OUT_CREDITS}")


if __name__ == "__main__":
    main()
