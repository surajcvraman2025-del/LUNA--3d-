/**
 * Custom GLSL shaders for MUSKAN — Music & Starlight.
 * Tuned to match the approved Luna high-poly master (NoToneMapping, exact linear/sRGB parity,
 * deep midnight-blue atmosphere, subtle moonlit reflections, restrained amber lights).
 */

const SHARED_NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.86, 0.50, -0.50, 0.86);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

export const SKY_FRAG = /* glsl */ `
uniform sampler2D uSkyTex;
uniform float uTime;
uniform float uTexReady;
varying vec3 vDir;
${SHARED_NOISE_GLSL}

void main() {
  vec3 d = normalize(vDir);
  float elev = clamp(d.y, -0.25, 1.0);

  // Seamless 360-degree midnight sky gradient for looking sideways / upward / behind
  float h = smoothstep(-0.05, 0.42, elev);
  vec3 horizon = vec3(67.0, 113.0, 178.0) / 255.0;
  vec3 zenith = vec3(4.0, 10.0, 33.0) / 255.0;
  vec3 fallbackCol = mix(horizon, zenith, pow(h, 0.45));
  fallbackCol += vec3(30.0, 16.0, 49.0) / 255.0 * exp(-pow((elev - 0.06) * 9.5, 2.0));

  // Gentle drifting high-altitude clouds outside the approved backdrop arc
  float cloudAz = atan(d.x, -d.z);
  vec2 cUv = vec2(cloudAz * 2.2 + uTime * 0.004, elev * 9.0);
  float cNoise = fbm4(cUv);
  float cDensity = smoothstep(0.32, 0.82, cNoise) * (1.0 - smoothstep(0.02, 0.36, elev)) * smoothstep(-0.12, 0.02, elev);
  vec3 cVapor = mix(vec3(95.0, 126.0, 178.0), vec3(28.0, 45.0, 82.0), smoothstep(0.0, 0.25, elev)) / 255.0;
  fallbackCol = mix(fallbackCol, cVapor, cDensity * 0.55);

  vec3 col = fallbackCol;

  // Exact projection of the approved Luna_HighPoly.glb 4096x1536 sky & moon texture
  if (d.z < -0.05 && uTexReady > 0.5) {
    float projU = 0.5 + 0.5 * (d.x / -d.z);
    float projV = (1100.0 - (d.y / -d.z) * 2048.0) / 1536.0;
    float blendX = smoothstep(0.0, 0.14, projU) * smoothstep(1.0, 0.86, projU);
    float blendY = smoothstep(0.0, 0.12, projV) * smoothstep(1.0, 0.90, projV);
    float w = blendX * blendY * smoothstep(-0.05, -0.25, d.z);
    if (w > 0.001) {
      vec3 texCol = texture2D(uSkyTex, clamp(vec2(projU, projV), vec2(0.001), vec2(0.999))).rgb;
      // Subtle living cloud shimmer across lower sky away from the moon disc
      vec2 moonDiff = vec2(d.x / -d.z - 0.152, d.y / -d.z - 0.154);
      float moonDist = length(moonDiff);
      float shimmer = fbm4(vec2(projU * 7.0 + uTime * 0.006, projV * 12.0));
      float cloudZone = smoothstep(0.55, 0.92, projV) * smoothstep(0.12, 0.30, moonDist);
      texCol += vec3(0.022, 0.030, 0.048) * (shimmer - 0.5) * cloudZone;
      // texture2D on sRGBColorSpace texture already returns linear; blend in linear space
      col = mix(srgbToLinear(fallbackCol), texCol, w);
    } else {
      col = srgbToLinear(fallbackCol);
    }
  } else {
    col = srgbToLinear(fallbackCol);
  }

  // Slight atmospheric vignette at deep horizon nadir below mountains
  float nadir = smoothstep(-0.04, -0.22, d.y);
  col = mix(col, srgbToLinear(vec3(0.05, 0.09, 0.18)), nadir * 0.7);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
uniform float uMotion;
varying vec3 vColor;
varying float vTwinkle;

void main() {
  vColor = aColor;
  // Gentle, natural atmospheric scintillation (never rapid strobing)
  float t = uTime * aSpeed * mix(0.2, 1.0, uMotion) + aPhase;
  vTwinkle = 0.62 + 0.38 * sin(t) * cos(t * 0.57 + aPhase * 0.7);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPixelRatio * (0.85 + 0.25 * vTwinkle);
}
`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r = length(uv) * 2.0;
  if (r > 1.0) discard;
  float core = exp(-r * r * 5.2);
  float halo = exp(-r * r * 1.9) * 0.28;
  float alpha = (core + halo) * vTwinkle;
  gl_FragColor = vec4(pow(vColor, vec3(2.2)) * (0.9 + 0.45 * vTwinkle), alpha);
  #include <colorspace_fragment>
}
`;

export const RIVER_VERT = /* glsl */ `
uniform float uTime;
uniform float uMotion;
varying vec3 vWorldPos;
varying vec2 vUv;
${SHARED_NOISE_GLSL}

void main() {
  vUv = uv;
  vec3 pos = position;
  float wave = sin(pos.z * 0.34 - uTime * 1.15 * uMotion + pos.x * 0.21) * 0.045
             + cos(pos.z * 0.78 - uTime * 0.85 * uMotion - pos.x * 0.45) * 0.025;
  pos.y += wave;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RIVER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uMotion;
varying vec3 vWorldPos;
varying vec2 vUv;
${SHARED_NOISE_GLSL}

float sm(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}

void main() {
  float t = uTime * mix(0.15, 1.0, uMotion);
  // Flowing river coordinates (toward viewer = +Z in GLB coords)
  float flow = t * 0.9;
  float n1 = fbm4(vec2(vWorldPos.x * 0.58 + sin(vWorldPos.z * 0.09) * 0.4, vWorldPos.z * 0.36 - flow * 0.55));
  float n2 = vnoise(vec2(vWorldPos.x * 1.45 - t * 0.14, vWorldPos.z * 0.95 - flow * 1.15));
  float ripples = n1 * 0.65 + n2 * 0.35;

  // Approximate surface normal perturbation for sparkling moonlight glints
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  float rayXZ = viewDir.x / max(0.08, -viewDir.z);
  float dMoon = rayXZ - 0.152;
  float glintBand = exp(-pow((dMoon + (ripples - 0.5) * 0.068) * 12.5, 2.0));
  float shimmer = smoothstep(0.32, 0.78, ripples) * smoothstep(135.0, 345.0, -vWorldPos.z);

  // Exact base water & moonlight tint derived from end.h (softened for silky night reflection)
  vec3 waterBase = vec3(22.0, 48.0, 88.0) / 255.0;
  vec3 waterWave = vec3(32.0, 48.0, 70.0) / 255.0 * (ripples + 0.12);
  vec3 moonGlint = vec3(176.0, 192.0, 218.0) / 255.0 * (glintBand * (0.24 + 0.62 * shimmer));

  // Subtle shoreline darkening / edge softness
  float bankEdge = 1.0 - smoothstep(0.30, 0.50, abs(vUv.x - 0.5));
  vec3 col = (waterBase + waterWave) * mix(0.62, 1.02, bankEdge) + moonGlint * (0.28 + 0.72 * bankEdge);

  // Fine specular moon flecks along the ripple crests
  float fleck = smoothstep(0.78, 0.95, n2 * n1 * 1.65) * exp(-dMoon * dMoon * 26.0);
  col += vec3(0.38, 0.45, 0.58) * fleck * 0.45;

  // Atmospheric valley fog matching alps.cpp fogTint()
  float zPos = -vWorldPos.z;
  float m = sm((zPos - 110.0) / (1350.0 - 110.0));
  float mist = min(0.95, 0.042 + 0.72 * m + sm((80.0 - vWorldPos.y) / 77.0) * (0.065 + 0.24 * m));
  vec3 fogCol = mix(vec3(46.0, 84.0, 143.0), vec3(99.0, 143.0, 206.0), m) / 255.0;
  col = mix(col, fogCol, mist * 0.88);

  gl_FragColor = vec4(srgbToLinear(col), 1.0);
  #include <colorspace_fragment>
}
`;

export const TERRAIN_TEX_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const TERRAIN_TEX_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uMistStrength;
uniform float uDetailNoise;
varying vec2 vUv;
varying vec3 vWorldPos;
${SHARED_NOISE_GLSL}

void main() {
  vec3 col = texture2D(uMap, vUv).rgb;
  // Subtle micro-grain rock/grass detail so close foreground & slopes feel crisp
  if (uDetailNoise > 0.01) {
    float g = vnoise(vWorldPos.xz * (vWorldPos.z > -30.0 ? 8.5 : 0.35)) - 0.5;
    col *= 1.0 + g * uDetailNoise;
  }
  // Faint moving valley mist wash matching post.h lines 29-39
  if (uMistStrength > 0.001 && vWorldPos.z < -100.0) {
    float zPos = -vWorldPos.z;
    float drift = sin(uTime * 0.09) * 18.0;
    float m = fbm4(vec2((vWorldPos.x + drift) * 0.0052, vWorldPos.y * 0.025 + zPos * 0.0022));
    float distFade = smoothstep(105.0, 560.0, zPos);
    float heightFade = smoothstep(195.0, 48.0, vWorldPos.y);
    float fogAmt = distFade * heightFade * (0.04 + 0.16 * smoothstep(0.28, 0.78, m)) * uMistStrength;
    vec3 mistLinear = srgbToLinear(vec3(95.0, 129.0, 194.0) / 255.0);
    col = mix(col, mistLinear, clamp(fogAmt, 0.0, 0.32));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const INSTANCED_WIND_VERT = /* glsl */ `
attribute vec3 aColor;
uniform float uTime;
uniform float uWindAmp;
uniform float uWindFreq;
uniform float uHeightScale;
varying vec3 vColor;
varying float vHeight;

void main() {
  float hNorm = clamp(position.y / max(0.001, uHeightScale), 0.0, 1.0);
  vec3 localPos = position;
  #ifdef USE_INSTANCING
    vec4 worldOrigin = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float phase = uTime * uWindFreq + worldOrigin.x * 0.43 + worldOrigin.z * 0.29;
    float sway = (sin(phase) * 0.68 + sin(phase * 1.73 + 1.1) * 0.32) * uWindAmp * hNorm * hNorm;
    localPos.x += sway;
    localPos.z += cos(phase * 0.85) * uWindAmp * 0.32 * hNorm * hNorm;
    vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(localPos, 1.0);
  #else
    float phase = uTime * uWindFreq + position.x * 0.8 + position.z * 0.5;
    float sway = (sin(phase) * 0.68 + sin(phase * 1.73) * 0.32) * uWindAmp * hNorm * hNorm;
    localPos.x += sway;
    localPos.z += cos(phase * 0.82) * uWindAmp * 0.3 * hNorm * hNorm;
    vec4 mvPosition = modelViewMatrix * vec4(localPos, 1.0);
  #endif
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor * aColor;
  #else
    vColor = aColor;
  #endif
  vHeight = hNorm;
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const INSTANCED_WIND_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vHeight;
void main() {
  // vColor carries sRGB-encoded vertex shading * instance color; convert cleanly once to linear
  vec3 c = vColor * (0.76 + 0.32 * vHeight);
  gl_FragColor = vec4(pow(max(c, vec3(0.0)), vec3(2.2)), 1.0);
  #include <colorspace_fragment>
}
`;

export const MIST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const MIST_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSpeed;
uniform float uOpacity;
uniform vec3 uColor;
uniform float uSeed;
varying vec2 vUv;
${SHARED_NOISE_GLSL}

void main() {
  float x = vUv.x * 3.8 + uTime * uSpeed + uSeed * 13.7;
  float y = vUv.y * 2.1 + sin(uTime * uSpeed * 0.5 + uSeed) * 0.12;
  float n = fbm4(vec2(x, y));
  float n2 = fbm4(vec2(x * 1.9 - uTime * uSpeed * 0.4, y * 1.7 + 4.3));
  float density = smoothstep(0.28, 0.82, n * 0.68 + n2 * 0.32);
  float edgeX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
  float edgeY = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
  float alpha = density * edgeX * edgeY * uOpacity;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(srgbToLinear(uColor), alpha);
  #include <colorspace_fragment>
}
`;

export const LAMP_HALO_VERT = /* glsl */ `
attribute float aScale;
attribute float aPhase;
attribute float aKind; // 0 = window, 1 = street, 2 = tower
attribute vec3 aColor;
uniform float uTime;
uniform float uPixelRatio;
uniform float uOpacity;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = max(12.0, -mv.z);
  float pulse = 0.94 + 0.06 * sin(uTime * (0.45 + aKind * 0.15) + aPhase);
  vColor = aColor;
  float baseAlpha = aKind > 1.5 ? 0.52 : (aKind > 0.5 ? 0.46 : 0.24);
  vAlpha = baseAlpha * pulse * uOpacity;
  gl_Position = projectionMatrix * mv;
  float sizePx = aScale * (1150.0 / dist) * uPixelRatio;
  gl_PointSize = clamp(sizePx, 2.0, 62.0);
}
`;

export const LAMP_HALO_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv) * 4.0;
  if (r2 > 1.0) discard;
  float glow = exp(-r2 * 4.2) * 0.75 + exp(-r2 * 1.4) * 0.25;
  vec3 col = pow(max(vColor, vec3(0.0)), vec3(2.2)) * glow * vAlpha;
  gl_FragColor = vec4(col, glow * vAlpha);
  #include <colorspace_fragment>
}
`;

export const FIREFLY_VERT = /* glsl */ `
attribute float aPhase;
attribute float aRadius;
uniform float uTime;
uniform float uPixelRatio;
uniform float uMotion;
varying float vPower;

void main() {
  float t = uTime * 0.39 * mix(0.1, 1.0, uMotion);
  vec3 p = position;
  p.x += 0.52 * sin(t * 1.15 + aPhase);
  p.y += 0.36 * sin(aPhase * 1.3 + t * 1.05);
  p.z += 0.44 * cos(t * 0.85 + aPhase);
  float pulse = 0.5 + 0.5 * cos(t * 1.65 + aPhase * 2.1);
  vPower = pow(pulse, 2.6);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = max(2.0, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aRadius * (240.0 / dist) * uPixelRatio, 2.0, 14.0);
}
`;

export const FIREFLY_FRAG = /* glsl */ `
varying float vPower;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv) * 4.0;
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 7.2);
  float soft = exp(-r2 * 2.0) * 0.24;
  float g = (core + soft) * vPower;
  vec3 amber = vec3(226.0, 171.0, 85.0) / 255.0;
  gl_FragColor = vec4(pow(amber, vec3(2.2)) * g * 0.92, g * 0.9);
  #include <colorspace_fragment>
}
`;
