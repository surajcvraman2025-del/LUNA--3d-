"""
MUSKAN Asset Optimization Pipeline
Reads Luna_HighPoly.glb (read-only) and produces browser-optimized GLB derivatives,
baked full-resolution color atlases, camera path, lamp positions, and GPU instance data.
"""
import json
import math
import shutil
import struct
import time
from pathlib import Path
import numpy as np
from PIL import Image

GLB_PATH = Path(r'C:\Users\itse2\.gemini\antigravity\brain\2b3ae5de-92e7-4d30-af52-8f1a6c191779\scratch\luna_source\Luna_HighPoly.glb')
AUDIO_SRC = Path(r'C:\Users\itse2\.gemini\antigravity\brain\2b3ae5de-92e7-4d30-af52-8f1a6c191779\scratch\muskan_orig')
OUT_DIR = Path(r'c:\Users\itse2\Documents\antigravity\sharp-einstein\muskan\public')
ASSETS_DIR = OUT_DIR / 'assets'
TEX_DIR = ASSETS_DIR / 'textures'
INST_DIR = ASSETS_DIR / 'instances'
AUDIO_DIR = OUT_DIR / 'audio'
COVERS_DIR = OUT_DIR / 'covers'

for d in (ASSETS_DIR, TEX_DIR, INST_DIR, AUDIO_DIR, COVERS_DIR):
    d.mkdir(parents=True, exist_ok=True)


def linear_to_srgb_u8(lin: np.ndarray) -> np.ndarray:
    c = np.clip(lin, 0.0, 1.0)
    srgb = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)
    return np.clip(np.rint(srgb * 255.0), 0, 255).astype(np.uint8)


class GlbReader:
    def __init__(self, path: Path):
        self.path = path
        self.f = open(path, 'rb')
        magic, ver, length = struct.unpack('<4sII', self.f.read(12))
        assert magic == b'glTF' and ver == 2
        jlen, jtype = struct.unpack('<II', self.f.read(8))
        self.header = json.loads(self.f.read(jlen).decode('utf-8'))
        blen, btype = struct.unpack('<II', self.f.read(8))
        self.bin_offset = self.f.tell()

    def close(self):
        self.f.close()

    def read_accessor(self, acc_idx: int) -> np.ndarray:
        a = self.header['accessors'][acc_idx]
        bv = self.header['bufferViews'][a['bufferView']]
        off = self.bin_offset + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        cnt = a['count']
        comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dtype = {5126: '<f4', 5123: '<u2', 5121: 'u1', 5125: '<u4'}[a['componentType']]
        self.f.seek(off)
        arr = np.fromfile(self.f, dtype=dtype, count=cnt * comps)
        return arr.reshape(cnt, comps) if comps > 1 else arr

    def read_buffer_view_bytes(self, bv_idx: int) -> bytes:
        bv = self.header['bufferViews'][bv_idx]
        self.f.seek(self.bin_offset + bv.get('byteOffset', 0))
        return self.f.read(bv['byteLength'])

    def reconstruct_grid(self, mesh_idx: int, w: int, h: int, start_tri: int = 0):
        """Reconstruct exact (h, w, 3) position and (h, w, 3) linear color arrays from packed GLB primitives."""
        prims = self.header['meshes'][mesh_idx]['primitives']
        expected_tris = (w - 1) * (h - 1) * 2
        pos_grid = np.zeros((h, w, 3), dtype=np.float32)
        col_grid = np.zeros((h, w, 3), dtype=np.float32)
        seen = np.zeros((h, w), dtype=bool)

        cur_tri = 0
        for p in prims:
            idx_arr = self.read_accessor(p['indices']).reshape(-1, 3)
            ntris = len(idx_arr)
            p_end = cur_tri + ntris
            if p_end <= start_tri:
                cur_tri = p_end
                continue
            if cur_tri >= start_tri + expected_tris:
                break
            lo = max(0, start_tri - cur_tri)
            hi = min(ntris, start_tri + expected_tris - cur_tri)
            sub_idx = idx_arr[lo:hi]
            tri_global = np.arange(cur_tri + lo, cur_tri + hi, dtype=np.int64) - start_tri

            vp = self.read_accessor(p['attributes']['POSITION'])
            vc = self.read_accessor(p['attributes']['COLOR_0'])[:, :3].astype(np.float32) / 65535.0

            # Even tris: originally (p-w-1, p-w, p) reversed => (p, p-w, p-w-1)
            # Odd tris:  originally (p-w-1, p, p-1) reversed => (p-1, p, p-w-1)
            cell = tri_global >> 1
            is_odd = (tri_global & 1) == 1
            j = (cell // (w - 1)) + 1
            i = (cell % (w - 1)) + 1

            ev = ~is_odd
            if ev.any():
                je, ie, te = j[ev], i[ev], sub_idx[ev]
                pos_grid[je, ie] = vp[te[:, 0]]
                col_grid[je, ie] = vc[te[:, 0]]
                seen[je, ie] = True
                pos_grid[je - 1, ie] = vp[te[:, 1]]
                col_grid[je - 1, ie] = vc[te[:, 1]]
                seen[je - 1, ie] = True
                pos_grid[je - 1, ie - 1] = vp[te[:, 2]]
                col_grid[je - 1, ie - 1] = vc[te[:, 2]]
                seen[je - 1, ie - 1] = True

            if is_odd.any():
                jo, io, to = j[is_odd], i[is_odd], sub_idx[is_odd]
                pos_grid[jo, io - 1] = vp[to[:, 0]]
                col_grid[jo, io - 1] = vc[to[:, 0]]
                seen[jo, io - 1] = True

            cur_tri = p_end

        assert seen.all(), f'Missing grid vertices in mesh {mesh_idx}: {(~seen).sum()}'
        return pos_grid, col_grid


def write_glb(out_path: Path, meshes_spec: list, images_spec: list = None):
    """
    Write a clean binary glTF 2.0 file with KHR_materials_unlit.
    meshes_spec: list of dicts {name, primitives: [{positions(N,3 f32), indices(M u32/u16), colors(N,4 u16 norm optional), uvs(N,2 f32 optional), normals(N,3 f32 optional), image_idx(optional), double_sided(bool)}]}
    """
    buf = bytearray()
    gltf = {
        'asset': {'version': '2.0', 'generator': 'MUSKAN asset optimizer'},
        'extensionsUsed': ['KHR_materials_unlit'],
        'scene': 0,
        'scenes': [{'name': out_path.stem, 'nodes': []}],
        'nodes': [],
        'meshes': [],
        'materials': [],
        'accessors': [],
        'bufferViews': [],
    }

    def add_bv(data: bytes, target=None) -> int:
        off = len(buf)
        buf.extend(data)
        pad = (-len(buf)) % 4
        if pad:
            buf.extend(b'\x00' * pad)
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target is not None:
            bv['target'] = target
        gltf['bufferViews'].append(bv)
        return len(gltf['bufferViews']) - 1

    def add_acc(arr: np.ndarray, kind: str, comp_type: int, target=34962, norm=False, bounds=False) -> int:
        arr = np.ascontiguousarray(arr)
        bv_idx = add_bv(arr.tobytes(), target=target)
        acc = {
            'bufferView': bv_idx,
            'componentType': comp_type,
            'count': int(arr.shape[0]),
            'type': kind,
        }
        if norm:
            acc['normalized'] = True
        if bounds:
            acc['min'] = np.atleast_1d(arr.min(axis=0)).astype(float).tolist()
            acc['max'] = np.atleast_1d(arr.max(axis=0)).astype(float).tolist()
        gltf['accessors'].append(acc)
        return len(gltf['accessors']) - 1

    if images_spec:
        gltf['images'] = []
        gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
        gltf['textures'] = []
        for idx, (name, mime, img_bytes) in enumerate(images_spec):
            bv = add_bv(img_bytes)
            gltf['images'].append({'name': name, 'bufferView': bv, 'mimeType': mime})
            gltf['textures'].append({'source': idx, 'sampler': 0})

    for mspec in meshes_spec:
        prims = []
        for pspec in mspec['primitives']:
            pbr = {'metallicFactor': 0, 'roughnessFactor': 1}
            if 'image_idx' in pspec and pspec['image_idx'] is not None:
                pbr['baseColorTexture'] = {'index': pspec['image_idx']}
            mat_idx = len(gltf['materials'])
            gltf['materials'].append({
                'name': pspec.get('mat_name', mspec['name']),
                'doubleSided': pspec.get('double_sided', True),
                'pbrMetallicRoughness': pbr,
                'extensions': {'KHR_materials_unlit': {}},
            })
            attrs = {
                'POSITION': add_acc(pspec['positions'].astype('<f4'), 'VEC3', 5126, target=34962, bounds=True),
            }
            if pspec.get('normals') is not None:
                attrs['NORMAL'] = add_acc(pspec['normals'].astype('<f4'), 'VEC3', 5126, target=34962)
            if pspec.get('uvs') is not None:
                attrs['TEXCOORD_0'] = add_acc(pspec['uvs'].astype('<f4'), 'VEC2', 5126, target=34962)
            if pspec.get('colors') is not None:
                c = pspec['colors']
                if c.dtype == np.uint16:
                    attrs['COLOR_0'] = add_acc(c, 'VEC4', 5123, target=34962, norm=True)
                else:
                    attrs['COLOR_0'] = add_acc(c, 'VEC4', 5121, target=34962, norm=True)
            ind = pspec['indices']
            if ind.max() < 65535:
                ind_acc = add_acc(ind.astype('<u2'), 'SCALAR', 5123, target=34963)
            else:
                ind_acc = add_acc(ind.astype('<u4'), 'SCALAR', 5125, target=34963)
            prims.append({'attributes': attrs, 'indices': ind_acc, 'material': mat_idx})
        mesh_idx = len(gltf['meshes'])
        gltf['meshes'].append({'name': mspec['name'], 'primitives': prims})
        node_idx = len(gltf['nodes'])
        gltf['nodes'].append({'name': mspec['name'], 'mesh': mesh_idx})
        gltf['scenes'][0]['nodes'].append(node_idx)

    gltf['buffers'] = [{'byteLength': len(buf)}]
    jbytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    jpad = (-len(jbytes)) % 4
    if jpad:
        jbytes += b' ' * jpad
    bbytes = bytes(buf)
    total = 12 + 8 + len(jbytes) + 8 + len(bbytes)
    with open(out_path, 'wb') as out:
        out.write(struct.pack('<4sII', b'glTF', 2, total))
        out.write(struct.pack('<II', len(jbytes), 0x4E4F534A))
        out.write(jbytes)
        out.write(struct.pack('<II', len(bbytes), 0x004E4942))
        out.write(bbytes)
    return total


def downsample_grid_mesh(pos_grid: np.ndarray, tw: int, th: int, v_range=(0.0, 1.0), flip_winding=False):
    """Subsample a structured (h, w, 3) grid smoothly to (th, tw, 3) with exact edge preservation and grid UVs."""
    h, w, _ = pos_grid.shape
    ys = np.linspace(0, h - 1, th).round().astype(np.int64)
    xs = np.linspace(0, w - 1, tw).round().astype(np.int64)
    sub_p = pos_grid[np.ix_(ys, xs)].astype(np.float32)

    u = (xs.astype(np.float32) / (w - 1))[None, :].repeat(th, axis=0)
    v0, v1 = v_range
    v = (v0 + (v1 - v0) * (ys.astype(np.float32) / (h - 1)))[:, None].repeat(tw, axis=1)
    uvs = np.stack([u, v], axis=-1).reshape(-1, 2)

    # Compute smooth normals
    dx = np.zeros_like(sub_p)
    dz = np.zeros_like(sub_p)
    dx[:, 1:-1] = sub_p[:, 2:] - sub_p[:, :-2]
    dx[:, 0] = sub_p[:, 1] - sub_p[:, 0]
    dx[:, -1] = sub_p[:, -1] - sub_p[:, -2]
    dz[1:-1, :] = sub_p[2:, :] - sub_p[:-2, :]
    dz[0, :] = sub_p[1, :] - sub_p[0, :]
    dz[-1, :] = sub_p[-1, :] - sub_p[-2, :]
    n = np.cross(dx, dz)
    # Orient normals upward (+Y)
    avg_y = n[..., 1].mean()
    if avg_y < 0:
        n = -n
    lens = np.linalg.norm(n, axis=-1, keepdims=True)
    normals = (n / np.maximum(lens, 1e-8)).reshape(-1, 3).astype(np.float32)

    # Build quad indices matching GLB winding
    ii, jj = np.meshgrid(np.arange(tw - 1), np.arange(th - 1))
    a = (jj * tw + ii).ravel()
    b = a + 1
    c = a + tw + 1
    d = a + tw
    if flip_winding:
        t1 = np.stack([a, b, c], axis=-1)
        t2 = np.stack([a, c, d], axis=-1)
    else:
        t1 = np.stack([c, b, a], axis=-1)
        t2 = np.stack([d, c, a], axis=-1)
    indices = np.concatenate([t1, t2], axis=0).ravel().astype(np.uint32)
    return sub_p.reshape(-1, 3), normals, uvs, indices


def save_webp(arr_srgb_u8: np.ndarray, out_path: Path, quality=92, max_size=None):
    img = Image.fromarray(arr_srgb_u8, mode='RGB')
    if max_size and (img.width > max_size[0] or img.height > max_size[1]):
        img = img.resize(max_size, Image.Resampling.LANCZOS)
    img.save(out_path, format='WEBP', quality=quality, method=6)
    print(f'  Saved {out_path.name}: {img.width}x{img.height}, {out_path.stat().st_size:,} bytes')


def main():
    t0 = time.time()
    print('Opening Luna_HighPoly.glb...')
    glb = GlbReader(GLB_PATH)

    # 1. Sky backdrop texture
    print('[1/7] Extracting sky backdrop texture...')
    sky_bv = glb.header['images'][0]['bufferView']
    sky_bytes = glb.read_buffer_view_bytes(sky_bv)
    sky_tmp = Path(r'C:\Users\itse2\.gemini\antigravity\brain\2b3ae5de-92e7-4d30-af52-8f1a6c191779\scratch\glb_inspect\extracted_starfield.png')
    sky_tmp.write_bytes(sky_bytes)
    sky_img = Image.open(sky_tmp).convert('RGB')
    sky_img.save(TEX_DIR / 'sky_starfield.webp', format='WEBP', quality=93, method=6)
    sky_preview = sky_img.resize((1024, 384), Image.Resampling.LANCZOS)
    sky_preview.save(TEX_DIR / 'sky_starfield_preview.webp', format='WEBP', quality=80, method=4)
    print(f'  sky_starfield.webp: {(TEX_DIR / "sky_starfield.webp").stat().st_size:,} bytes')
    print(f'  sky_starfield_preview.webp: {(TEX_DIR / "sky_starfield_preview.webp").stat().st_size:,} bytes')

    # 2. Camera path
    print('[2/7] Extracting camera animation...')
    anim = glb.header['animations'][0]
    times = glb.read_accessor(anim['samplers'][0]['input']).tolist()
    trans = glb.read_accessor(anim['samplers'][0]['output']).round(5).tolist()
    rots = glb.read_accessor(anim['samplers'][1]['output']).round(6).tolist()
    cam_spec = glb.header['cameras'][0]['perspective']
    cam_data = {
        'duration': float(times[-1]),
        'yfov': float(cam_spec['yfov']),
        'znear': float(cam_spec['znear']),
        'zfar': float(cam_spec['zfar']),
        'times': [round(t, 5) for t in times],
        'positions': trans,
        'rotations': rots,
    }
    (ASSETS_DIR / 'camera_path.json').write_text(json.dumps(cam_data, separators=(',', ':')), encoding='utf-8')
    print(f'  camera_path.json: {len(times)} frames, {(ASSETS_DIR / "camera_path.json").stat().st_size:,} bytes')

    # 3. Village (100% lossless geometry from Luna_HighPoly.glb!) + extract warm lamp clusters
    print('[3/7] Extracting 04 | Village verbatim (all 31 buildings)...')
    v_mesh = glb.header['meshes'][3]
    all_vp, all_vc, all_vi = [], [], []
    v_off = 0
    for p in v_mesh['primitives']:
        vp = glb.read_accessor(p['attributes']['POSITION']).astype(np.float32)
        vc = glb.read_accessor(p['attributes']['COLOR_0'])  # uint16 norm
        vi = glb.read_accessor(p['indices']).astype(np.uint32) + v_off
        all_vp.append(vp)
        all_vc.append(vc)
        all_vi.append(vi)
        v_off += len(vp)
    vpos = np.concatenate(all_vp, axis=0)
    vcol = np.concatenate(all_vc, axis=0)
    vidx = np.concatenate(all_vi, axis=0)
    vbytes = write_glb(ASSETS_DIR / 'village.glb', [{
        'name': 'Village',
        'primitives': [{'positions': vpos, 'colors': vcol, 'indices': vidx, 'double_sided': True}],
    }])
    print(f'  village.glb: {len(vidx)//3:,} tris, {len(vpos):,} verts, {vbytes:,} bytes')

    # Extract warm amber lit window centroids from village quads!
    vc_lin = vcol[:, :3].astype(np.float32) / 65535.0
    # Lit window colors in alps.cpp: mix({155,83,37},{178,121,67})*r(0.53..1.0) in linear space
    # Red > 0.055 and R > B * 3.0 and G > B * 1.4
    warm = (vc_lin[:, 0] > 0.055) & (vc_lin[:, 0] > vc_lin[:, 2] * 3.0) & (vc_lin[:, 1] > vc_lin[:, 2] * 1.35)
    # Cluster nearby warm vertices (within ~0.9m) into individual window lights
    wpos = vpos[warm]
    wcol = vc_lin[warm]
    # Simple spatial voxel hashing (0.8m buckets)
    keys = np.floor(wpos / 0.85).astype(np.int32)
    buckets = {}
    for k, p, c in zip(map(tuple, keys), wpos, wcol):
        if k not in buckets:
            buckets[k] = [p.copy(), c.copy(), 1]
        else:
            buckets[k][0] += p
            buckets[k][1] += c
            buckets[k][2] += 1
    window_lamps = []
    for pos_sum, col_sum, cnt in buckets.values():
        if cnt < 2:
            continue
        p = (pos_sum / cnt).tolist()
        c = (col_sum / cnt)
        # Convert to perceptual sRGB 0..1 for soft billboard tint
        cs = np.clip(np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - 0.055), 0, 1).tolist()
        window_lamps.append({
            'p': [round(x, 3) for x in p],
            'c': [round(x, 3) for x in cs],
            's': 0.72,
            'kind': 'window',
        })
    print(f'  Extracted {len(window_lamps)} lit window halos from village.glb')

    # 4. Alpine ridges (3 grids of 2272x354)
    print('[4/7] Reconstructing 01 | Alpine ridges (3 layers x 2272x354)...')
    rw, rh = 2272, 354
    layer_tris = (rw - 1) * (rh - 1) * 2
    ridge_grids = []
    ridge_atlas_rows = []
    for k in range(3):
        rp, rc = glb.reconstruct_grid(0, rw, rh, start_tri=k * layer_tris)
        ridge_grids.append(rp)
        ridge_atlas_rows.append(linear_to_srgb_u8(rc))
        print(f'  Ridge {k}: z=[{rp[...,2].min():.1f}, {rp[...,2].max():.1f}] y=[{rp[...,1].min():.1f}, {rp[...,1].max():.1f}]')
    # Stack 3 layers vertically (354*3 = 1062 tall, 2272 wide) — resize width to 2048 for clean GPU mipmaps
    atlas_raw = np.concatenate(ridge_atlas_rows, axis=0)
    save_webp(atlas_raw, TEX_DIR / 'ridges_color.webp', quality=90, max_size=(2048, 1024))
    save_webp(atlas_raw, TEX_DIR / 'ridges_color_low.webp', quality=80, max_size=(1024, 512))
    # Export 4 LOD tiers (each layer occupies vertical third of atlas)
    ridge_lods = {
        'ultra': (568, 118),
        'high': (340, 82),
        'medium': (210, 58),
        'low': (128, 38),
    }
    for tier, (tw, th) in ridge_lods.items():
        prims = []
        tt = 0
        for k in range(3):
            v0, v1 = k / 3.0, (k + 1) / 3.0
            # Pad slightly away from atlas seams
            pad = 0.5 / 1024.0
            pos, nrm, uv, ind = downsample_grid_mesh(ridge_grids[k], tw, th, v_range=(v0 + pad, v1 - pad))
            tt += len(ind) // 3
            prims.append({'positions': pos, 'normals': nrm, 'uvs': uv, 'indices': ind, 'double_sided': True})
        sz = write_glb(ASSETS_DIR / f'ridges_{tier}.glb', [{'name': 'AlpineRidges', 'primitives': prims}])
        print(f'  ridges_{tier}.glb: {tt:,} tris, {sz:,} bytes')

    # 5. Valley slopes (1576x940)
    print('[5/7] Reconstructing 02 | Valley slopes (1576x940)...')
    vp, vc = glb.reconstruct_grid(1, 1576, 940, start_tri=0)
    save_webp(linear_to_srgb_u8(vc), TEX_DIR / 'valley_color.webp', quality=92, max_size=(1536, 940))
    save_webp(linear_to_srgb_u8(vc), TEX_DIR / 'valley_color_low.webp', quality=82, max_size=(1024, 608))
    valley_lods = {
        'ultra': (394, 235),
        'high': (264, 158),
        'medium': (198, 118),
        'low': (132, 79),
    }
    for tier, (tw, th) in valley_lods.items():
        pos, nrm, uv, ind = downsample_grid_mesh(vp, tw, th, v_range=(0.0, 1.0))
        sz = write_glb(ASSETS_DIR / f'valley_{tier}.glb', [{
            'name': 'ValleySlopes',
            'primitives': [{'positions': pos, 'normals': nrm, 'uvs': uv, 'indices': ind, 'double_sided': True}],
        }])
        print(f'  valley_{tier}.glb: {len(ind)//3:,} tris, {sz:,} bytes')

    # 6. River (92x1170)
    print('[6/7] Reconstructing 03 | River (92x1170)...')
    rip, ric = glb.reconstruct_grid(2, 92, 1170, start_tri=0)
    save_webp(linear_to_srgb_u8(ric), TEX_DIR / 'river_color.webp', quality=90)
    for tier, (tw, th) in [('high', (46, 390)), ('low', (24, 195))]:
        pos, nrm, uv, ind = downsample_grid_mesh(rip, tw, th, v_range=(0.0, 1.0))
        sz = write_glb(ASSETS_DIR / f'river_{tier}.glb', [{
            'name': 'River',
            'primitives': [{'positions': pos, 'normals': nrm, 'uvs': uv, 'indices': ind, 'double_sided': True}],
        }])
        print(f'  river_{tier}.glb: {len(ind)//3:,} tris, {sz:,} bytes')

    # 7. Overlook cliff meadow grid (561x243)
    print('[7/7] Reconstructing 06 | Overlook cliff meadow (561x243)...')
    mp, mc = glb.reconstruct_grid(5, 561, 243, start_tri=0)
    save_webp(linear_to_srgb_u8(mc), TEX_DIR / 'meadow_color.webp', quality=92)
    for tier, (tw, th) in [('high', (187, 81)), ('low', (112, 49))]:
        pos, nrm, uv, ind = downsample_grid_mesh(mp, tw, th, v_range=(0.0, 1.0))
        sz = write_glb(ASSETS_DIR / f'meadow_{tier}.glb', [{
            'name': 'OverlookMeadow',
            'primitives': [{'positions': pos, 'normals': nrm, 'uvs': uv, 'indices': ind, 'double_sided': True}],
        }])
        print(f'  meadow_{tier}.glb: {len(ind)//3:,} tris, {sz:,} bytes')

    # Save exact valley height/river curve reference + window lamps
    # Note: sample valley grid bounds so runtime ground checks are 100% consistent with GLB
    # Extract river centerline directly from rip[:, 46, :]
    river_center = rip[::6, 46, :]  # ~195 samples
    river_halfw = np.linalg.norm(rip[::6, -1, [0, 2]] - rip[::6, 0, [0, 2]], axis=1) * 0.5
    # Extract tower beacon position directly from village top
    # Watchtower top spire is max Y of village!
    tower_top_idx = int(np.argmax(vpos[:, 1]))
    tower_pos = vpos[tower_top_idx]
    print(f'  Watchtower spire peak in village.glb: {tower_pos.round(2).tolist()}')

    scene_meta = {
        'lamps': window_lamps,
        'riverCenter': [[round(float(x), 2), round(float(z), 2), round(float(hw), 2)] for (x, y, z), hw in zip(river_center, river_halfw)],
        'towerSpire': [round(float(x), 2) for x in tower_pos],
    }
    (ASSETS_DIR / 'scene_meta.json').write_text(json.dumps(scene_meta, separators=(',', ':')), encoding='utf-8')
    print(f'  scene_meta.json: {(ASSETS_DIR / "scene_meta.json").stat().st_size:,} bytes')

    # Copy original audio tracks without altering source files
    for src_name, dst_name in [('track0.wav', 'stillwater.wav'), ('track1.wav', 'blue-hour.wav'), ('track2.wav', 'emberlight.wav')]:
        shutil.copy2(AUDIO_SRC / src_name, AUDIO_DIR / dst_name)
    print('  Copied 3 original instrumental tracks into public/audio/')

    glb.close()
    print(f'Done in {time.time() - t0:.1f}s!')


if __name__ == '__main__':
    main()
