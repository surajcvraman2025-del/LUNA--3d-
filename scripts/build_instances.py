"""
MUSKAN Instance & Lamp Extraction Pipeline
1. Extracts exact lit window quads & streetlight pole tops directly from village.glb.
2. Samples ground heights & village light bounce directly from reconstructed Luna_HighPoly.glb grids.
3. Generates exact compact GPU instance buffers (pines, river stones, meadow rocks, grass, wildflowers)
   matching the spatial layout, density, and moonlight/amber palette of forest.h.
"""
import json
import math
import struct
import time
from pathlib import Path
import numpy as np

GLB_PATH = Path(r'C:\Users\itse2\.gemini\antigravity\brain\2b3ae5de-92e7-4d30-af52-8f1a6c191779\scratch\luna_source\Luna_HighPoly.glb')
ASSETS_DIR = Path(r'c:\Users\itse2\Documents\antigravity\sharp-einstein\muskan\public\assets')
INST_DIR = ASSETS_DIR / 'instances'
INST_DIR.mkdir(parents=True, exist_ok=True)


def hash32(a: int) -> int:
    a &= 0xFFFFFFFF
    a ^= (a >> 16)
    a = (a * 0x7FEB352D) & 0xFFFFFFFF
    a ^= (a >> 15)
    a = (a * 0x846CA68B) & 0xFFFFFFFF
    a ^= (a >> 16)
    return a & 0xFFFFFFFF


class RNG:
    def __init__(self, seed: int):
        self.seed = seed & 0xFFFFFFFF

    def r(self) -> float:
        v = (hash32(self.seed) >> 8) / 16777216.0
        self.seed = (self.seed + 1) & 0xFFFFFFFF
        return v

    def __call__(self, a: float = 0.0, b: float = 1.0) -> float:
        return a + (b - a) * self.r()


def sm(x: float) -> float:
    x = max(0.0, min(1.0, x))
    return x * x * (3.0 - 2.0 * x)


def step(a: float, b: float, x: float) -> float:
    return sm((x - a) / (b - a))


def river_x(z: float) -> float:
    return 43.0 + min(75.0, z * 0.08) * math.sin(z * 0.022 + 1.07) + max(0.0, z - 300.0) * 0.17 + 5.0 * math.sin(z * 0.046)


def river_hw(z: float) -> float:
    return 11.0 + 4.0 * math.sin(z * 0.047) + 2.0 * math.cos(z * 0.013)


def lane_x(z: float) -> float:
    return -19.0 + 17.0 * math.sin(z * 0.053 - 1.2) + 8.0 * math.sin(z * 0.089)


def pathd(x: float, z: float) -> float:
    d = abs(x - lane_x(z)) * 0.77
    d = min(d, abs(z - 253.0 + 12.0 * math.sin(x * 0.058) + 0.17 * x) * 0.88)
    d = min(d, abs(z - 314.0 - 7.0 * math.sin(0.092 * x)))
    d = min(d, abs(x + 62.0 + 9.0 * math.sin(z * 0.069)))
    return d


def read_glb_mesh_arrays(path: Path, mesh_idx: int):
    with open(path, 'rb') as f:
        f.read(12)
        jl, _ = struct.unpack('<II', f.read(8))
        h = json.loads(f.read(jl))
        bl, _ = struct.unpack('<II', f.read(8))
        bo = f.tell()

        def ra(i):
            a = h['accessors'][i]
            bv = h['bufferViews'][a['bufferView']]
            f.seek(bo + bv.get('byteOffset', 0) + a.get('byteOffset', 0))
            c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
            d = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}[a['componentType']]
            arr = np.fromfile(f, dtype=d, count=a['count'] * c)
            return arr.reshape(a['count'], c) if c > 1 else arr

        ps, cs = [], []
        for p in h['meshes'][mesh_idx]['primitives']:
            ps.append(ra(p['attributes']['POSITION']).astype(np.float32))
            if 'COLOR_0' in p['attributes']:
                c = ra(p['attributes']['COLOR_0'])[:, :3].astype(np.float32) / (65535.0 if c_is_u16(h, p) else 255.0)
                cs.append(c)
        return np.concatenate(ps, axis=0), np.concatenate(cs, axis=0) if cs else None


def c_is_u16(h, p):
    return h['accessors'][p['attributes']['COLOR_0']]['componentType'] == 5123


def lin_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def extract_village_lamps_and_houses():
    """Extract exact lit windows, streetlight tops, and building footprints directly from village.glb."""
    vpath = ASSETS_DIR / 'village.glb'
    with open(vpath, 'rb') as f:
        f.read(12)
        jl, _ = struct.unpack('<II', f.read(8))
        h = json.loads(f.read(jl))
        bl, _ = struct.unpack('<II', f.read(8))
        bo = f.tell()

        def ra(i):
            a = h['accessors'][i]
            bv = h['bufferViews'][a['bufferView']]
            f.seek(bo + bv.get('byteOffset', 0) + a.get('byteOffset', 0))
            c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
            d = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}[a['componentType']]
            arr = np.fromfile(f, dtype=d, count=a['count'] * c)
            return arr.reshape(a['count'], c) if c > 1 else arr

        pos = ra(h['meshes'][0]['primitives'][0]['attributes']['POSITION']).astype(np.float32)
        col = ra(h['meshes'][0]['primitives'][0]['attributes']['COLOR_0'])[:, :3].astype(np.float32) / 65535.0
        idx = ra(h['meshes'][0]['primitives'][0]['indices']).reshape(-1, 3)

    srgb = lin_to_srgb(col)

    # 1. Exact lit windows (warm quads in village.glb)
    warm = (srgb[:, 0] > 0.34) & (srgb[:, 0] > srgb[:, 2] * 1.55) & (srgb[:, 1] > srgb[:, 2] * 1.05)
    w_idx = np.where(warm)[0]
    w_pos = pos[w_idx]
    w_srgb = srgb[w_idx]

    # Cluster connected / nearby warm vertices within 1.1m into single window centroids
    used = np.zeros(len(w_pos), dtype=bool)
    windows = []
    for i in range(len(w_pos)):
        if used[i]:
            continue
        d2 = np.sum((w_pos - w_pos[i]) ** 2, axis=1)
        grp = (d2 < 1.35 * 1.35) & (~used)
        used[grp] = True
        p = w_pos[grp].mean(axis=0)
        c = w_srgb[grp].mean(axis=0)
        windows.append({
            'p': [round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3)],
            'c': [round(float(c[0]), 3), round(float(c[1]), 3), round(float(c[2]), 3)],
            's': 0.85,
            'kind': 'window',
        })

    # 2. Exact streetlight poles at the tail of village.glb!
    # In end.h: for(V p:roadlights){rod(p-Y*4,p,.11,.086,{16,12,18}); ...}
    # Each rod has n=6 => 12 vertices, 12 triangles (6 quads).
    # Scan from the end of vpos/idx backwards for groups of 12 vertices with near-black {16,12,18} sRGB!
    streetlights = []
    tail_start = len(pos) - 12
    while tail_start >= 0:
        chunk_p = pos[tail_start:tail_start + 12]
        chunk_s = srgb[tail_start:tail_start + 12]
        span_xz = np.hypot(chunk_p[:, 0].max() - chunk_p[:, 0].min(), chunk_p[:, 2].max() - chunk_p[:, 2].min())
        span_y = chunk_p[:, 1].max() - chunk_p[:, 1].min()
        # Streetlight pole is ~4m tall, thin (~0.22m across), dark slate
        if 3.6 < span_y < 4.4 and span_xz < 0.35 and chunk_s[:, 0].max() < 0.14:
            top_p = chunk_p[chunk_p[:, 1] > chunk_p[:, 1].mean()].mean(axis=0)
            streetlights.append({
                'p': [round(float(top_p[0]), 3), round(float(top_p[1]), 3), round(float(top_p[2]), 3)],
                'c': [1.0, 0.66, 0.25],
                's': 1.25,
                'kind': 'street',
            })
            tail_start -= 12
        else:
            break
    streetlights.reverse()

    # 3. Extract watchtower beacon (near spire x=-19.3, z=-274.1, ~17.5m below spire top of 47.35 => y~29.8)
    tower_top = pos[int(np.argmax(pos[:, 1]))]
    tower_beacon = {
        'p': [round(float(tower_top[0]), 3), round(float(tower_top[1] - 17.5), 3), round(float(tower_top[2] + 3.4), 3)],
        'c': [1.0, 0.68, 0.20],
        's': 1.85,
        'kind': 'tower',
    }

    # 4. Extract house footprints (cluster non-streetlight village vertices in XZ grid cells of 5m)
    house_pts = pos[:tail_start + 12]
    hx = np.round(house_pts[:, 0] / 3.5).astype(np.int32)
    hz = np.round(house_pts[:, 2] / 3.5).astype(np.int32)
    cells = set(zip(hx.tolist(), hz.tolist()))
    house_centers = []
    # Merge adjacent cells into buildings (excluding streetlights which already got stripped)
    seen_c = set()
    for cx, cz in cells:
        if (cx, cz) in seen_c:
            continue
        stack = [(cx, cz)]
        seen_c.add((cx, cz))
        comp = []
        while stack:
            ux, uz = stack.pop()
            comp.append((ux * 3.5, uz * 3.5))
            for dx in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    if (ux + dx, uz + dz) in cells and (ux + dx, uz + dz) not in seen_c:
                        seen_c.add((ux + dx, uz + dz))
                        stack.append((ux + dx, uz + dz))
        arr = np.array(comp)
        center = arr.mean(axis=0)
        rad = np.max(np.linalg.norm(arr - center, axis=1)) + 3.5
        house_centers.append((float(center[0]), float(-center[1]), float(rad)))  # store in alps (x, z_pos)

    print(f'  Village extracted: {len(windows)} lit windows, {len(streetlights)} streetlights, {len(house_centers)} building clusters')
    return windows, streetlights, tower_beacon, house_centers


def reconstruct_exact_height_samplers():
    """Read valley_ultra.glb & meadow_high.glb reconstructed straight from Luna_HighPoly.glb."""
    def load_grid_sampler(glb_name: str, w: int, h: int):
        p, _ = read_glb_mesh_arrays(ASSETS_DIR / glb_name, 0)
        grid = p.reshape(h, w, 3)  # GLB coords: z is negative!
        return grid

    # Valley grid (394x235) — exact z(t) mapping from alps.cpp: z = 60 + 310*t + 670*t^4
    vg = load_grid_sampler('valley_ultra.glb', 394, 235)
    # Build fast inverse LUT for t given positive z_pos = -z_glb
    z_rows = -vg[:, 197, 2]
    # Also load valley color texture to sample exact warm amber bounce & moonlight tint
    from PIL import Image
    vcol_img = np.asarray(Image.open(ASSETS_DIR / 'textures' / 'valley_color.webp').convert('RGB'), dtype=np.float32) / 255.0

    def sample_valley(x: float, z_pos: float):
        # Find row via binary search on monotonic z_rows
        if z_pos <= z_rows[0]:
            j = 0
            jf = 0.0
        elif z_pos >= z_rows[-1]:
            j = len(z_rows) - 2
            jf = 1.0
        else:
            j = int(np.searchsorted(z_rows, z_pos) - 1)
            j = max(0, min(len(z_rows) - 2, j))
            jf = (z_pos - z_rows[j]) / max(1e-5, z_rows[j + 1] - z_rows[j])
        # alps.cpp: x = (i/w - 0.5) * 1.985 * z
        u = x / (1.985 * max(1.0, z_pos)) + 0.5
        if u < 0.0 or u > 1.0:
            return None
        ixf = u * (vg.shape[1] - 1)
        i = max(0, min(vg.shape[1] - 2, int(ixf)))
        if_ = ixf - i
        y00 = vg[j, i, 1]
        y10 = vg[j, i + 1, 1]
        y01 = vg[j + 1, i, 1]
        y11 = vg[j + 1, i + 1, 1]
        y = (y00 * (1 - if_) + y10 * if_) * (1 - jf) + (y01 * (1 - if_) + y11 * if_) * jf

        # Sample color from valley_color.webp
        ch, cw, _ = vcol_img.shape
        ci = max(0, min(cw - 1, int(u * (cw - 1))))
        cj = max(0, min(ch - 1, int((j + jf) / (len(z_rows) - 1) * (ch - 1))))
        col = vcol_img[cj, ci]
        return float(y), col

    # Meadow grid (187x81) — x in [-7, 7], z_pos in [3.12, 9.17]
    mg = load_grid_sampler('meadow_high.glb', 187, 81)
    mx0, mx1 = float(mg[0, 0, 0]), float(mg[0, -1, 0])
    mz0, mz1 = float(-mg[0, 0, 2]), float(-mg[-1, 0, 2])
    mcol_img = np.asarray(Image.open(ASSETS_DIR / 'textures' / 'meadow_color.webp').convert('RGB'), dtype=np.float32) / 255.0

    def sample_meadow(x: float, z_pos: float):
        u = (x - mx0) / (mx1 - mx0)
        v = (z_pos - mz0) / (mz1 - mz0)
        u = max(0.0, min(0.9999, u))
        v = max(0.0, min(0.9999, v))
        ixf = u * (mg.shape[1] - 1)
        iyf = v * (mg.shape[0] - 1)
        i, j = int(ixf), int(iyf)
        fi, fj = ixf - i, iyf - j
        y00, y10 = mg[j, i, 1], mg[j, min(i + 1, mg.shape[1] - 1), 1]
        y01, y11 = mg[min(j + 1, mg.shape[0] - 1), i, 1], mg[min(j + 1, mg.shape[0] - 1), min(i + 1, mg.shape[1] - 1), 1]
        y = (y00 * (1 - fi) + y10 * fi) * (1 - fj) + (y01 * (1 - fi) + y11 * fi) * fj
        ch, cw, _ = mcol_img.shape
        col = mcol_img[min(ch - 1, int(v * ch)), min(cw - 1, int(u * cw))]
        return float(y), col

    return sample_valley, sample_meadow


def write_instance_bin(path: Path, records: np.ndarray):
    """
    Save compact float32 array of shape (N, 10):
      [x, y, z, scaleX, scaleY, scaleZ, rotY, r, g, b]
    Header: uint32 count, uint32 floats_per_instance (10)
    """
    records = np.ascontiguousarray(records, dtype='<f4')
    with open(path, 'wb') as f:
        f.write(struct.pack('<II', records.shape[0], records.shape[1]))
        f.write(records.tobytes())
    print(f'  {path.name}: {records.shape[0]:,} instances, {8 + records.nbytes:,} bytes')


def build_instances(windows, streetlights, house_centers, sample_valley, sample_meadow):
    # Precompute light points in alps coords (x, z_pos) for warm amber tree bounce
    all_lights = np.array([(l['p'][0], -l['p'][2]) for l in streetlights + windows], dtype=np.float32)

    def warm_at(x: float, z_pos: float) -> float:
        if z_pos < 140 or z_pos > 440 or x < -150 or x > 90:
            return 0.0
        d2 = np.min((all_lights[:, 0] - x) ** 2 + (all_lights[:, 1] - z_pos) ** 2)
        return float(0.68 * step(22.0, 5.5, math.sqrt(float(d2))))

    def min_house_dist(x: float, z_pos: float) -> float:
        md = 1e6
        for hx, hz, hr in house_centers:
            d = math.hypot(x - hx, z_pos - hz) - hr + 3.5
            if d < md:
                md = d
        return md

    def fog_tint(col, z_pos, y, amount=0.79):
        m = step(110.0, 1350.0, z_pos)
        mist = min(0.95, (0.042 + 0.72 * m + step(80.0, 3.0, y) * (0.065 + 0.24 * m)) * amount)
        fx = (46.0 + (99.0 - 46.0) * m) / 255.0
        fy = (84.0 + (143.0 - 84.0) * m) / 255.0
        fz = (143.0 + (206.0 - 143.0) * m) / 255.0
        return (
            col[0] * (1 - mist) + fx * mist,
            col[1] * (1 - mist) + fy * mist,
            col[2] * (1 - mist) + fz * mist,
        )

    # 1. Forest pines (matching forest.h density & clearing rules!)
    rng = RNG(647)
    pines = []
    # Main forest (up to 32,000 trees -> exact visual blanket, chunked & LOD'd in WebGL!)
    for _ in range(36000):
        z = 124.0 + (rng.r() ** 1.28) * 852.0
        x = rng(-0.975, 0.965) * z
        dist_r = abs(x - river_x(z)) - river_hw(z)
        if dist_r < 0.8:
            continue
        sv = sample_valley(x, z)
        if sv is None:
            continue
        y, _ = sv
        if y > 122.0 + rng(-26.0, 16.0):
            continue
        d_house = 1e6
        if z < 430.0 and -155.0 < x < 100.0:
            if pathd(x, z) < 3.4:
                continue
            d_house = min_house_dist(x, z)
            if d_house < 6.8:
                continue
        # Subtle organic patchiness
        patch = 0.5 + 0.5 * math.sin(x * 0.031 + math.cos(z * 0.027) * 1.8) * math.cos(z * 0.035 - x * 0.011)
        if patch < 0.22 and rng.r() < 0.72:
            continue
        ht = rng(7.0, 21.0) * (0.8 + 0.45 * patch) * (0.45 + 0.55 * step(10.0, 52.0, d_house))
        if z < 237.0 and abs(x + 20.0) < 68.0:
            ht *= 0.42
        if y < 2.0:
            ht *= 0.72
        w = warm_at(x, z)
        t_mix = rng.r()
        base = (
            (4 + (8 - 4) * t_mix) / 255.0 * rng(0.82, 1.32),
            (16 + (28 - 16) * t_mix) / 255.0 * rng(0.82, 1.32),
            (26 + (40 - 26) * t_mix) / 255.0 * rng(0.82, 1.32),
        )
        col = (
            base[0] + (145.0 / 255.0) * w * 0.36,
            base[1] + (78.0 / 255.0) * w * 0.36,
            base[2] + (24.0 / 255.0) * w * 0.36,
        )
        col = fog_tint(col, z, y + ht * 0.5, 0.79)
        wid_scale = ht * rng(0.18, 0.28)
        pines.append([x, y - 1.4, -z, wid_scale, ht, wid_scale, rng(0, math.tau), col[0], col[1], col[2]])

    # Village understory smaller pines (exact forest.h loop!)
    for _ in range(1100):
        x = rng(-120.0, 64.0)
        z = rng(151.0, 399.0)
        if pathd(x, z) < 3.0 or abs(x - river_x(z)) - river_hw(z) < 1.3:
            continue
        d_house = min_house_dist(x, z)
        if d_house < 6.5:
            continue
        sv = sample_valley(x, z)
        if sv is None:
            continue
        y, _ = sv
        ht = rng(2.8, 9.6)
        w = warm_at(x, z)
        base = (rng(0.025, 0.045), rng(0.075, 0.135), rng(0.11, 0.165))
        col = (base[0] + 0.28 * w, base[1] + 0.14 * w, base[2] + 0.04 * w)
        col = fog_tint(col, z, y + ht * 0.5, 0.72)
        wid_scale = ht * rng(0.22, 0.32)
        pines.append([x, y - 0.65, -z, wid_scale, ht, wid_scale, rng(0, math.tau), col[0], col[1], col[2]])

    # Shuffle order so Low/Medium/High quality presets simply draw the first N% for uniform density everywhere!
    pines_arr = np.array(pines, dtype=np.float32)
    np.random.default_rng(2026).shuffle(pines_arr)
    write_instance_bin(INST_DIR / 'pines.bin', pines_arr)

    # 2. River stones (1,600 along riverbanks matching forest.h)
    stones = []
    for j in range(1600):
        z = rng(138.0, 556.0)
        s = rng(0.32, 1.85)
        x = river_x(z) + (1 if j % 2 else -1) * (river_hw(z) + rng(-3.5, 3.8))
        sv = sample_valley(x, z)
        y = max(-s * 0.55, sv[0] if sv else 0.0)
        t_m = rng.r()
        l = rng(0.55, 1.15)
        col = (
            (32 + (70 - 32) * t_m) / 255.0 * l,
            (43 + (80 - 43) * t_m) / 255.0 * l,
            (63 + (108 - 63) * t_m) / 255.0 * l,
        )
        col = fog_tint(col, z, y, 0.85)
        stones.append([x, y, -z, s * 1.25, s * 0.85, s * 1.52, rng(0, math.tau), col[0], col[1], col[2]])
    write_instance_bin(INST_DIR / 'stones.bin', np.array(stones, dtype=np.float32))

    # 3. Overlook foreground rocks, grass tufts & wildflowers (matching meadow() in forest.h!)
    rng = RNG(8171)
    meadow_rocks = []
    for _ in range(950):
        x = rng(-6.54, 6.54)
        z = rng(3.25, 5.95)
        y, _ = sample_meadow(x, z)
        rad = 0.038 + (rng.r() ** 4.2) * 0.44
        t_m = rng.r()
        l = rng(0.58, 1.12)
        col = (
            (38 + (82 - 38) * t_m) / 255.0 * l,
            (48 + (92 - 48) * t_m) / 255.0 * l,
            (72 + (122 - 72) * t_m) / 255.0 * l,
        )
        meadow_rocks.append([x, y - rad * 0.25, -z, rad * 1.28, rad * rng(0.48, 0.78), rad * 1.05, rng(0, math.tau), col[0], col[1], col[2]])
    mrocks_arr = np.array(meadow_rocks, dtype=np.float32)
    np.random.default_rng(101).shuffle(mrocks_arr)
    write_instance_bin(INST_DIR / 'meadow_rocks.bin', mrocks_arr)

    grass = []
    flowers = []
    for _ in range(4200):
        x = rng(-6.54, 6.54)
        z = rng(3.32, 6.02)
        y, _ = sample_meadow(x, z)
        h = rng(0.11, 0.50) * (0.76 + 0.3 * math.sin(x * 1.7 + z * 1.9))
        is_flower = rng.r() < 0.072 and abs(x) > 0.75
        t_g = rng.r()
        if rng.r() < 0.08:
            gcol = (128 / 255.0, 142 / 255.0, 160 / 255.0)
        else:
            gcol = (
                (22 + (68 - 22) * t_g) / 255.0,
                (48 + (95 - 48) * t_g) / 255.0,
                (56 + (116 - 56) * t_g) / 255.0,
            )
        grass.append([x, y - 0.025, -z, h * rng(0.75, 1.15), h, h * rng(0.75, 1.15), rng(0, math.tau), gcol[0], gcol[1], gcol[2]])
        if is_flower:
            ft = rng.r()
            fcol = (
                (112 + (214 - 112) * ft) / 255.0,
                (112 + (166 - 112) * ft) / 255.0,
                (218 + (206 - 218) * ft) / 255.0,
            )
            flowers.append([x, y - 0.02, -z, h * 1.15, h * 1.32, h * 1.15, rng(0, math.tau), fcol[0], fcol[1], fcol[2]])
    grass_arr = np.array(grass, dtype=np.float32)
    np.random.default_rng(202).shuffle(grass_arr)
    write_instance_bin(INST_DIR / 'grass.bin', grass_arr)
    write_instance_bin(INST_DIR / 'wildflowers.bin', np.array(flowers, dtype=np.float32))


def main():
    t0 = time.time()
    print('Extracting exact village lamps & building footprints...')
    windows, streetlights, tower_beacon, house_centers = extract_village_lamps_and_houses()

    meta_path = ASSETS_DIR / 'scene_meta.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    meta['lamps'] = windows + streetlights + [tower_beacon]
    meta['houseCount'] = len(house_centers)
    meta['windowCount'] = len(windows)
    meta['streetlightCount'] = len(streetlights)
    meta_path.write_text(json.dumps(meta, separators=(',', ':')), encoding='utf-8')
    print(f'  Updated scene_meta.json with {len(meta["lamps"])} exact lamps ({meta_path.stat().st_size:,} bytes)')

    print('Loading GLB-reconstructed terrain height samplers...')
    sample_valley, sample_meadow = reconstruct_exact_height_samplers()

    print('Building GPU instance buffers...')
    build_instances(windows, streetlights, house_centers, sample_valley, sample_meadow)
    print(f'Done in {time.time() - t0:.1f}s!')


if __name__ == '__main__':
    main()
