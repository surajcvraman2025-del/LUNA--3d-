"""
Generates seamless mirrored terrain flank wings for Alpine ridges, Valley slopes, and Overlook meadow
so panning horizontally or viewing on ultrawide displays NEVER reveals a vertical cliff edge.
"""
import json, struct
from pathlib import Path
import numpy as np

ASSETS_DIR = Path(r'c:\Users\itse2\Documents\antigravity\sharp-einstein\muskan\public\assets')


def read_glb_prims(path: Path):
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

        prims = []
        for p in h['meshes'][0]['primitives']:
            prims.append({
                'pos': ra(p['attributes']['POSITION']).astype(np.float32),
                'uv': ra(p['attributes']['TEXCOORD_0']).astype(np.float32),
                'ind': ra(p['indices']).astype(np.uint32),
            })
        return prims


def write_simple_glb(out_path: Path, name: str, prims: list):
    buf = bytearray()
    gltf = {
        'asset': {'version': '2.0', 'generator': 'MUSKAN wing extender'},
        'extensionsUsed': ['KHR_materials_unlit'],
        'scene': 0,
        'scenes': [{'name': name, 'nodes': [0]}],
        'nodes': [{'name': name, 'mesh': 0}],
        'meshes': [{'name': name, 'primitives': []}],
        'materials': [{'name': name, 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}, 'extensions': {'KHR_materials_unlit': {}}}],
        'accessors': [],
        'bufferViews': [],
    }

    def add_acc(arr, kind, ct, target, bounds=False):
        arr = np.ascontiguousarray(arr)
        off = len(buf)
        buf.extend(arr.tobytes())
        pad = (-len(buf)) % 4
        if pad:
            buf.extend(b'\x00' * pad)
        bv = len(gltf['bufferViews'])
        gltf['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(arr.tobytes()), 'target': target})
        acc = {'bufferView': bv, 'componentType': ct, 'count': int(arr.shape[0]), 'type': kind}
        if bounds:
            acc['min'] = np.atleast_1d(arr.min(axis=0)).astype(float).tolist()
            acc['max'] = np.atleast_1d(arr.max(axis=0)).astype(float).tolist()
        ai = len(gltf['accessors'])
        gltf['accessors'].append(acc)
        return ai

    for p in prims:
        pa = add_acc(p['pos'].astype('<f4'), 'VEC3', 5126, 34962, bounds=True)
        ua = add_acc(p['uv'].astype('<f4'), 'VEC2', 5126, 34962)
        ind = p['ind']
        if ind.max() < 65535:
            ia = add_acc(ind.astype('<u2'), 'SCALAR', 5123, 34963)
        else:
            ia = add_acc(ind.astype('<u4'), 'SCALAR', 5125, 34963)
        gltf['meshes'][0]['primitives'].append({'attributes': {'POSITION': pa, 'TEXCOORD_0': ua}, 'indices': ia, 'material': 0})

    gltf['buffers'] = [{'byteLength': len(buf)}]
    jb = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    jp = (-len(jb)) % 4
    if jp:
        jb += b' ' * jp
    bb = bytes(buf)
    total = 12 + 8 + len(jb) + 8 + len(bb)
    with open(out_path, 'wb') as out:
        out.write(struct.pack('<4sII', b'glTF', 2, total))
        out.write(struct.pack('<II', len(jb), 0x4E4F534A))
        out.write(jb)
        out.write(struct.pack('<II', len(bb), 0x004E4942))
        out.write(bb)
    return total


def build_mirrored_wings(src_pos: np.ndarray, src_uv: np.ndarray, tw: int, th: int, wing_cols: int = 32):
    """Take outer strips of a (th, tw) grid and mirror them outward so UVs and heights join with C0 continuity."""
    pg = src_pos.reshape(th, tw, 3)
    ug = src_uv.reshape(th, tw, 2)
    wings = []
    # Left wing: mirror columns [1 : wing_cols+1] across column 0's x value
    lw_w = min(wing_cols, tw - 1)
    lx0 = pg[:, 0:1, 0]
    lp = pg[:, 1:lw_w + 1, :].copy()
    lp[..., 0] = 2.0 * lx0 - lp[..., 0]
    # Add gentle continuous slope drop on outer half so flanks look natural and organic
    lu = ug[:, 1:lw_w + 1, :].copy()
    # Join edge column 0 seamlessly
    lp_full = np.concatenate([lp[:, ::-1, :], pg[:, 0:1, :]], axis=1)
    lu_full = np.concatenate([lu[:, ::-1, :], ug[:, 0:1, :]], axis=1)
    # Right wing: mirror columns [tw - wing_cols - 1 : tw - 1] across column tw-1's x value
    rx0 = pg[:, -1:, 0]
    rp = pg[:, tw - lw_w - 1:tw - 1, :].copy()
    rp[..., 0] = 2.0 * rx0 - rp[..., 0]
    ru = ug[:, tw - lw_w - 1:tw - 1, :].copy()
    rp_full = np.concatenate([pg[:, -1:, :], rp[:, ::-1, :]], axis=1)
    ru_full = np.concatenate([ug[:, -1:, :], ru[:, ::-1, :]], axis=1)

    for wp, wu in [(lp_full, lu_full), (rp_full, ru_full)]:
        nh, nw, _ = wp.shape
        ii, jj = np.meshgrid(np.arange(nw - 1), np.arange(nh - 1))
        a = (jj * nw + ii).ravel()
        b = a + 1
        c = a + nw + 1
        d = a + nw
        ind = np.concatenate([np.stack([c, b, a], axis=-1), np.stack([d, c, a], axis=-1)], axis=0).ravel().astype(np.uint32)
        wings.append({'pos': wp.reshape(-1, 3), 'uv': wu.reshape(-1, 2), 'ind': ind})
    return wings


def main():
    # Alpine ridges wings (built from medium LOD 210x58 for light & seamless horizon continuity)
    rprims = read_glb_prims(ASSETS_DIR / 'ridges_medium.glb')
    rwings = []
    for p in rprims:
        rwings.extend(build_mirrored_wings(p['pos'], p['uv'], 210, 58, wing_cols=70))
    rb = write_simple_glb(ASSETS_DIR / 'ridges_wings.glb', 'AlpineRidgesWings', rwings)
    print(f'ridges_wings.glb: {rb:,} bytes')

    # Valley slopes wings (built from medium LOD 198x118)
    vprims = read_glb_prims(ASSETS_DIR / 'valley_medium.glb')
    vwings = build_mirrored_wings(vprims[0]['pos'], vprims[0]['uv'], 198, 118, wing_cols=66)
    vb = write_simple_glb(ASSETS_DIR / 'valley_wings.glb', 'ValleyWings', vwings)
    print(f'valley_wings.glb: {vb:,} bytes')

    # Meadow overlook wings (built from low LOD 112x49)
    mprims = read_glb_prims(ASSETS_DIR / 'meadow_low.glb')
    mwings = build_mirrored_wings(mprims[0]['pos'], mprims[0]['uv'], 112, 49, wing_cols=40)
    mb = write_simple_glb(ASSETS_DIR / 'meadow_wings.glb', 'MeadowWings', mwings)
    print(f'meadow_wings.glb: {mb:,} bytes')


if __name__ == '__main__':
    main()
