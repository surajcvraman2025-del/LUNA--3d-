import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CameraPathData, SceneMeta } from '../types/muskan';
import { assetUrl } from '../utils/assetUrl';

export interface InstanceBuffer {
  count: number;
  stride: number; // 10 floats: x, y, z, sx, sy, sz, rotY, r, g, b
  data: Float32Array;
}

export interface LoadedAssets {
  village: THREE.Group;
  ridges: Record<string, THREE.Group>;
  valley: Record<string, THREE.Group>;
  river: Record<string, THREE.Group>;
  meadow: Record<string, THREE.Group>;
  textures: {
    sky: THREE.Texture | null;
    skyPreview: THREE.Texture | null;
    ridges: THREE.Texture | null;
    ridgesLow: THREE.Texture | null;
    valley: THREE.Texture | null;
    valleyLow: THREE.Texture | null;
    meadow: THREE.Texture | null;
  };
  instances: {
    pines: InstanceBuffer;
    stones: InstanceBuffer;
    meadowRocks: InstanceBuffer;
    grass: InstanceBuffer;
    wildflowers: InstanceBuffer;
  };
  meta: SceneMeta;
  cameraPath: CameraPathData;
}

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const glbCache = new Map<string, Promise<THREE.Group>>();
const texCache = new Map<string, Promise<THREE.Texture>>();
const binCache = new Map<string, Promise<InstanceBuffer>>();

export function loadGlbCached(url: string): Promise<THREE.Group> {
  let p = glbCache.get(url);
  if (!p) {
    p = new Promise<THREE.Group>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.frustumCulled = true;
              const mat = mesh.material as THREE.MeshBasicMaterial;
              if (mat) {
                mat.side = THREE.DoubleSide;
              }
            }
          });
          resolve(gltf.scene);
        },
        undefined,
        reject
      );
    });
    glbCache.set(url, p);
  }
  return p;
}

export function loadTextureCached(url: string, isSRGB = true, flipY = false): Promise<THREE.Texture> {
  let p = texCache.get(url);
  if (!p) {
    p = new Promise<THREE.Texture>((resolve, reject) => {
      texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.flipY = flipY;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.anisotropy = 4;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        reject
      );
    });
    texCache.set(url, p);
  }
  return p;
}

export function loadInstanceBin(url: string): Promise<InstanceBuffer> {
  let p = binCache.get(url);
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
      const ab = await res.arrayBuffer();
      const head = new Uint32Array(ab, 0, 2);
      const count = head[0];
      const stride = head[1];
      const data = new Float32Array(ab, 8, count * stride);
      return { count, stride, data };
    });
    binCache.set(url, p);
  }
  return p;
}

export async function loadSceneMeta(): Promise<SceneMeta> {
  const res = await fetch(assetUrl('assets/scene_meta.json'));
  if (!res.ok) throw new Error('Could not load scene metadata');
  return res.json() as Promise<SceneMeta>;
}

export async function loadCameraPath(): Promise<CameraPathData> {
  const res = await fetch(assetUrl('assets/camera_path.json'));
  if (!res.ok) throw new Error('Could not load camera path');
  return res.json() as Promise<CameraPathData>;
}
