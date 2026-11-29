/**
 * 3D Scene (Three.js)
 * ───────────────────
 * A real-time 3D haunted backdrop behind the app:
 *   • moonlit sky with stars, a cratered moon and drifting fog
 *   • two silk corner webs with dew drops that catch the light
 *   • three fully modelled spiders (glossy body, gold masquerade markings,
 *     jointed legs that move, glowing eyes) hanging on silk threads
 *   • flickering candles, floating embers, bloom glow, vignette and film grain
 *
 * The scene reacts to the verdict:
 *   Unmasked        → red lightning flash, spiders drop down beside the card
 *                     with blazing eyes, then race back up when the clown flees
 *   Suspicious      → amber glow, spiders creep halfway down
 *   No_Known_Tricks → calm moonlight, spiders stay up in their webs
 *
 * This file is NEVER part of the first page load. scene-gate.js only
 * imports it on devices that can handle it (see shouldUse3D), so the core
 * app stays small and fast on cheap phones.
 *
 * Everything is decorative: the canvas is aria-hidden and ignores clicks.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ─── Small helpers ────────────────────────────────────────────────────────────

const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Frame-rate independent smoothing factor. */
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Cheap value-noise speckle, used for skin bumps and crater textures. */
function speckle(ctx, w, h, count, minR, maxR, colorFn) {
  for (let i = 0; i < count; i++) {
    const r = rand(minR, maxR);
    ctx.fillStyle = colorFn();
    ctx.beginPath();
    ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ─── Textures ─────────────────────────────────────────────────────────────────

/** Spider abdomen: near-black with gold masquerade chevrons down the back. */
function makeAbdomenTextures() {
  const W = 1024;
  const H = 512;
  const map = canvasTexture(W, H, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1d1226');
    g.addColorStop(0.5, '#140c1b');
    g.addColorStop(1, '#1d1226');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // fine hair speckle
    speckle(ctx, W, H, 9000, 0.4, 1.4, () =>
      `rgba(${rand(40, 90) | 0},${rand(25, 50) | 0},${rand(55, 95) | 0},${rand(0.25, 0.6)})`);

    // Back stripe sits at u = 0.75 (see geometry rotation in buildSpider)
    const cx = W * 0.75;
    // Chevrons from front (v small) to rear (v large)
    for (let i = 0; i < 6; i++) {
      const y = H * (0.2 + i * 0.12);
      const s = 1 - i * 0.12;
      const grad = ctx.createLinearGradient(cx - 120 * s, y, cx + 120 * s, y);
      grad.addColorStop(0, 'rgba(200,151,58,0)');
      grad.addColorStop(0.25, '#e8b85a');
      grad.addColorStop(0.5, '#fff0c2');
      grad.addColorStop(0.75, '#e8b85a');
      grad.addColorStop(1, 'rgba(200,151,58,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(cx - 120 * s, y - 14 * s);
      ctx.lineTo(cx, y + 26 * s);
      ctx.lineTo(cx + 120 * s, y - 14 * s);
      ctx.lineTo(cx + 120 * s, y - 2 * s);
      ctx.lineTo(cx, y + 40 * s);
      ctx.lineTo(cx - 120 * s, y - 2 * s);
      ctx.closePath();
      ctx.fill();
    }
    // Twin red "mask eye" spots near the front of the back
    for (const dx of [-46, 46]) {
      const rg = ctx.createRadialGradient(cx + dx, H * 0.12, 2, cx + dx, H * 0.12, 22);
      rg.addColorStop(0, '#ff6a5a');
      rg.addColorStop(0.6, '#b0202a');
      rg.addColorStop(1, 'rgba(120,10,20,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(cx + dx, H * 0.12, 30, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Emissive: only the gold lines glow very faintly
  const emissive = canvasTexture(W, H, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(map.image, 0, 0);
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      const k = lum > 120 ? 1 : 0;
      d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
    }
    ctx.putImageData(img, 0, 0);
  });

  const bump = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 7000, 0.5, 1.6, () => (Math.random() < 0.5 ? '#9a9a9a' : '#5c5c5c'));
  }, false);

  return { map, emissive, bump };
}

/** Moon surface with craters. */
function makeMoonTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9cfe8';
    ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, 2500, 0.5, 2, () => `rgba(120,105,150,${rand(0.05, 0.2)})`);
    for (let i = 0; i < 38; i++) {
      const x = Math.random() * w;
      const y = rand(h * 0.15, h * 0.85);
      const r = rand(3, i < 8 ? 28 : 12);
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(120,105,150,0.32)');
      g.addColorStop(0.8, 'rgba(150,135,180,0.14)');
      g.addColorStop(1, 'rgba(255,250,255,0.2)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // big dark "maria"
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(95,80,125,${rand(0.08, 0.16)})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * w, rand(h * 0.3, h * 0.7), rand(20, 60), rand(12, 30), Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Soft fractal fog puff. */
function makeFogTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x = rand(w * 0.2, w * 0.8);
      const y = rand(h * 0.3, h * 0.7);
      const r = rand(30, 90);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${rand(0.05, 0.12)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Radial glow sprite. */
function makeGlowTexture() {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

// ─── Sky dome ─────────────────────────────────────────────────────────────────

function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#12091f') },
      uMid: { value: new THREE.Color('#1e0f2e') },
      uBottom: { value: new THREE.Color('#050308') },
      uTint: { value: new THREE.Color('#000000') },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uMid, uBottom, uTint;
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        float y = vDir.y;
        vec3 col = mix(uMid, uTop, smoothstep(0.0, 0.6, y));
        col = mix(uBottom, col, smoothstep(-0.35, 0.05, y));
        // stars
        // round stars: distance to a random point inside each cell
        vec3 g = vDir * 180.0;
        vec3 cell = floor(g);
        float h = hash(cell);
        vec3 c = cell + 0.5 + (vec3(hash(cell + 1.3), hash(cell + 2.7), hash(cell + 4.1)) - 0.5) * 0.6;
        float d = length(g - c);
        float star = step(0.993, h) * smoothstep(0.32, 0.0, d) * smoothstep(-0.05, 0.4, y);
        float tw = 0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
        col += vec3(0.9, 0.85, 1.0) * star * tw * 0.9;
        col += uTint;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), mat);
  mesh.renderOrder = -10;
  return mesh;
}

// ─── Webs ─────────────────────────────────────────────────────────────────────

/**
 * A corner orb-web with real 3D silk: radial spokes plus sagging capture
 * threads, all as thin lit tubes, and dew drops strung along them.
 * The corner sits at the group origin; the web fans into +x / -y.
 */
function buildWeb(envMap) {
  const group = new THREE.Group();
  const geos = [];
  const dewPoints = [];
  const spokes = 9;
  const R = 3.4;
  const angles = [];
  for (let i = 0; i < spokes; i++) {
    angles.push(-Math.PI / 2 * (i / (spokes - 1)) + rand(-0.04, 0.04));
  }
  const silkR = 0.0058;

  // Spokes, with a tiny droop
  angles.forEach((a) => {
    const len = R * rand(0.92, 1.05);
    const end = new THREE.Vector3(Math.cos(a) * len, Math.sin(a) * len, rand(-0.1, 0.1));
    const mid = end.clone().multiplyScalar(0.5);
    mid.y -= 0.05;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), mid, end);
    geos.push(new THREE.TubeGeometry(curve, 24, silkR * 1.25, 4, false));
  });

  // Capture threads: sag towards the corner between neighbouring spokes
  const rings = [0.45, 0.78, 1.1, 1.42, 1.75, 2.08, 2.42, 2.76, 3.08];
  rings.forEach((r, ri) => {
    for (let i = 0; i < angles.length - 1; i++) {
      if (Math.random() < 0.04) continue; // a few broken strands
      const a1 = angles[i];
      const a2 = angles[i + 1];
      const am = (a1 + a2) / 2;
      const r1 = r * rand(0.97, 1.03);
      const r2 = r * rand(0.97, 1.03);
      const p1 = new THREE.Vector3(Math.cos(a1) * r1, Math.sin(a1) * r1, 0);
      const p2 = new THREE.Vector3(Math.cos(a2) * r2, Math.sin(a2) * r2, 0);
      const sag = r * 0.86;
      const pm = new THREE.Vector3(Math.cos(am) * sag, Math.sin(am) * sag - 0.03, 0);
      const curve = new THREE.QuadraticBezierCurve3(p1, pm, p2);
      geos.push(new THREE.TubeGeometry(curve, 10, silkR, 3, false));
      // dew drops along the strand
      const drops = ri > 1 && Math.random() < 0.45 ? 1 : 0;
      for (let k = 0; k < drops; k++) {
        dewPoints.push({ p: curve.getPoint(rand(0.15, 0.85)), s: rand(0.011, 0.022) });
      }
    }
  });

  const silkGeo = mergeGeometries(geos);
  geos.forEach((g) => g.dispose());
  const silkMat = new THREE.MeshStandardMaterial({
    color: '#b9aed6',
    emissive: '#2a2045',
    emissiveIntensity: 0.3,
    roughness: 0.35,
    metalness: 0.1,
    transparent: true,
    opacity: 0.6,
    envMap,
    envMapIntensity: 0.35,
  });
  const silk = new THREE.Mesh(silkGeo, silkMat);
  group.add(silk);

  // Dew drops: glassy, catch reflections, glint in the bloom
  const dewGeo = new THREE.SphereGeometry(1, 14, 10);
  const dewMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.02,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0,
    envMap,
    envMapIntensity: 0.7,
    emissive: '#8f86b8',
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 0.9,
  });
  const dew = new THREE.InstancedMesh(dewGeo, dewMat, dewPoints.length);
  const m = new THREE.Matrix4();
  dewPoints.forEach((d, i) => {
    m.compose(d.p, new THREE.Quaternion(), new THREE.Vector3(d.s, d.s * 1.15, d.s));
    dew.setMatrixAt(i, m);
  });
  group.add(dew);

  group.userData.dispose = () => {
    silkGeo.dispose(); silkMat.dispose(); dewGeo.dispose(); dewMat.dispose();
  };
  return group;
}

// ─── Spiders ──────────────────────────────────────────────────────────────────

/**
 * Shared spider materials/geometries (built once, reused by all spiders).
 */
function makeSpiderKit(envMap) {
  const tex = makeAbdomenTextures();
  const kit = {
    tex,
    abdomenMat: new THREE.MeshPhysicalMaterial({
      map: tex.map,
      emissiveMap: tex.emissive,
      emissive: '#ffcc66',
      emissiveIntensity: 0.35,
      bumpMap: tex.bump,
      bumpScale: 1.2,
      roughness: 0.42,
      metalness: 0.05,
      clearcoat: 0.7,
      clearcoatRoughness: 0.18,
      sheen: 0.35,
      sheenColor: new THREE.Color('#5a3480'),
      sheenRoughness: 0.6,
      envMap,
      envMapIntensity: 0.22,
    }),
    bodyMat: new THREE.MeshPhysicalMaterial({
      color: '#120a17',
      bumpMap: tex.bump,
      bumpScale: 0.8,
      roughness: 0.4,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
      sheen: 0.3,
      sheenColor: new THREE.Color('#4d2f70'),
      envMap,
      envMapIntensity: 0.22,
    }),
    legMat: new THREE.MeshPhysicalMaterial({
      color: '#140b19',
      roughness: 0.5,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
      sheen: 0.5,
      sheenColor: new THREE.Color('#6b4590'),
      envMap,
      envMapIntensity: 0.25,
    }),
    goldMat: new THREE.MeshStandardMaterial({
      color: '#c8973a',
      metalness: 1,
      roughness: 0.3,
      envMap,
      envMapIntensity: 0.9,
      emissive: '#2a1a05',
    }),
    fangMat: new THREE.MeshStandardMaterial({
      color: '#2a0d12',
      roughness: 0.2,
      metalness: 0.3,
      envMap,
    }),
    threadMat: new THREE.MeshStandardMaterial({
      color: '#d9d0f2',
      emissive: '#5a4d80',
      emissiveIntensity: 0.9,
      roughness: 0.3,
      transparent: true,
      opacity: 0.85,
    }),
    abdomenGeo: (() => {
      const g = new THREE.SphereGeometry(0.5, 48, 32);
      g.rotateX(Math.PI / 2); // poles along ±z, back stripe at u = 0.75
      g.scale(0.92, 0.78, 1.22);
      return g;
    })(),
    cephGeo: (() => {
      const g = new THREE.SphereGeometry(0.3, 32, 24);
      g.scale(1, 0.72, 1.1);
      return g;
    })(),
    clawGeo: (() => {
      const g = new THREE.ConeGeometry(0.022, 0.12, 8);
      g.rotateZ(-Math.PI / 2); // point along +x
      g.translate(0.06, 0, 0);
      return g;
    })(),
    segGeo: (() => {
      // Tapered shaft (unit length along y, centred) with fine bristles
      const parts = [];
      const shaft = new THREE.CylinderGeometry(0.026, 0.038, 1, 10, 4);
      parts.push(shaft.toNonIndexed());
      for (let i = 0; i < 14; i++) {
        const hair = new THREE.ConeGeometry(0.006, 0.11, 3);
        const y = rand(-0.42, 0.42);
        const a = rand(0, Math.PI * 2);
        hair.translate(0, 0.055, 0);
        hair.rotateZ(-rand(0.9, 1.3));
        hair.rotateY(a);
        hair.translate(Math.cos(a) * 0.02, y, -Math.sin(a) * 0.02);
        parts.push(hair.toNonIndexed());
      }
      const g = mergeGeometries(parts);
      parts.forEach((p) => p.dispose());
      shaft.dispose();
      return g;
    })(),
    jointGeo: new THREE.SphereGeometry(0.05, 12, 8),
    eyeGeo: new THREE.SphereGeometry(1, 16, 12),
    fangGeo: (() => {
      const g = new THREE.ConeGeometry(0.045, 0.2, 10);
      g.rotateX(Math.PI); // point down
      return g;
    })(),
    threadGeo: (() => {
      const g = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true);
      g.translate(0, 0.5, 0); // bottom at origin, grows upward
      return g;
    })(),
  };
  kit.dispose = () => {
    Object.values(kit).forEach((v) => {
      if (v && typeof v.dispose === 'function' && v !== kit) v.dispose();
    });
    Object.values(tex).forEach((t) => t.dispose());
  };
  return kit;
}

/**
 * Build one articulated spider. Its local frame: head toward +z,
 * back toward +y. Returns the root plus handles for animation.
 */
function buildSpider(kit) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const abdomen = new THREE.Mesh(kit.abdomenGeo, kit.abdomenMat);
  abdomen.position.set(0, 0.06, -0.5);
  body.add(abdomen);

  // Waist (pedicel)
  const waist = new THREE.Mesh(kit.jointGeo, kit.bodyMat);
  waist.scale.set(1.2, 1, 1.4);
  waist.position.set(0, 0, -0.02);
  body.add(waist);

  const ceph = new THREE.Mesh(kit.cephGeo, kit.bodyMat);
  ceph.position.set(0, 0, 0.26);
  body.add(ceph);

  // Gold crown ridge along the head, like a masquerade mask
  const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.014, 8, 40, Math.PI), kit.goldMat);
  ridge.rotation.set(0, Math.PI / 2, 0);
  ridge.position.set(0, 0.13, 0.27);
  ridge.scale.set(1, 0.55, 1.15);
  body.add(ridge);

  // Eyes: two big front eyes, six small ones
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#2a0004',
    emissive: '#ff0a14',
    emissiveIntensity: 3,
    roughness: 0.05,
    metalness: 0.2,
    envMap: kit.abdomenMat.envMap,
    envMapIntensity: 2,
  });
  const eyes = [
    [0.075, 0.13, 0.55, 0.056], [-0.075, 0.13, 0.55, 0.056],
    [0.15, 0.12, 0.49, 0.028], [-0.15, 0.12, 0.49, 0.028],
    [0.045, 0.19, 0.48, 0.025], [-0.045, 0.19, 0.48, 0.025],
    [0.19, 0.08, 0.4, 0.022], [-0.19, 0.08, 0.4, 0.022],
  ];
  eyes.forEach(([x, y, z, s]) => {
    const e = new THREE.Mesh(kit.eyeGeo, eyeMat);
    e.position.set(x, y, z);
    e.scale.setScalar(s);
    body.add(e);
  });

  // Fangs (chelicerae)
  for (const x of [0.06, -0.06]) {
    const f = new THREE.Mesh(kit.fangGeo, kit.fangMat);
    f.position.set(x, -0.08, 0.5);
    f.rotation.x = 0.5;
    body.add(f);
  }

  // Legs: hip (yaw) → femur (lift) → knee (bend) → foot
  const legs = [];
  const SEG = [0.95, 1.0, 0.62];
  const yaws = [0.95, 0.35, -0.3, -0.95]; // front to back
  const zOff = [0.38, 0.3, 0.2, 0.12];
  [1, -1].forEach((side) => {
    yaws.forEach((yaw, i) => {
      const hip = new THREE.Group();
      hip.position.set(0.17 * side, -0.02, zOff[i]);
      const baseYaw = side > 0 ? yaw : Math.PI - yaw;
      hip.rotation.y = baseYaw;
      body.add(hip);

      const segs = [];
      let parent = hip;
      SEG.forEach((len, si) => {
        const pivot = new THREE.Group();
        if (si > 0) pivot.position.x = SEG[si - 1];
        parent.add(pivot);
        const mesh = new THREE.Mesh(kit.segGeo, kit.legMat);
        const thick = si === 2 ? 0.6 : si === 1 ? 0.85 : 1.1;
        mesh.scale.set(thick, len, thick);
        mesh.rotation.z = -Math.PI / 2;
        mesh.position.x = len / 2;
        pivot.add(mesh);
        // dark joint ball, with a thin gold band at the knee
        const joint = new THREE.Mesh(kit.jointGeo, si === 1 ? kit.goldMat : kit.legMat);
        joint.scale.setScalar(si === 1 ? 0.75 : 0.8);
        pivot.add(joint);
        if (si === 2) {
          const claw = new THREE.Mesh(kit.clawGeo, kit.fangMat);
          claw.position.x = len;
          claw.rotation.z = -0.5;
          pivot.add(claw);
        }
        segs.push(pivot);
        parent = pivot;
      });
      // Resting pose: femur up, knee bent down, foot curling
      segs[0].rotation.z = 0.5;
      segs[1].rotation.z = -1.1;
      segs[2].rotation.z = -0.35;
      legs.push({
        hip, segs, side, index: i, baseYaw,
        phase: (i % 2 === 0 ? 0 : Math.PI) + (side > 0 ? 0 : Math.PI),
      });
    });
  });

  // Pedipalps (little feelers at the front)
  for (const x of [0.1, -0.1]) {
    const p = new THREE.Mesh(kit.segGeo, kit.legMat);
    p.scale.set(0.7, 0.22, 0.7);
    p.position.set(x, -0.05, 0.56);
    p.rotation.set(1.1, 0, x > 0 ? -0.3 : 0.3);
    body.add(p);
  }

  return { root, body, legs, eyeMat };
}

/**
 * Pose the legs for this frame.
 * @param {number} t      time (s)
 * @param {number} speed  gait speed (0 = idle wiggle, 1 = scurry)
 * @param {number} curl   0 = splayed, 1 = curled in (dangling / scared)
 */
function animateLegs(spider, t, speed, curl) {
  const f = lerp(1.6, 16, speed);
  const amp = lerp(0.06, 0.38, speed);
  spider.legs.forEach((leg) => {
    const s = Math.sin(t * f + leg.phase + leg.index * 0.35);
    const c = Math.cos(t * f + leg.phase + leg.index * 0.35);
    leg.hip.rotation.y = leg.baseYaw + s * amp * (leg.side > 0 ? 1 : -1);
    leg.segs[0].rotation.z = lerp(0.45, 0.95, curl) + Math.max(0, c) * amp * 0.8;
    leg.segs[1].rotation.z = lerp(-1.0, -1.75, curl) - Math.max(0, -c) * amp * 0.5;
    leg.segs[2].rotation.z = lerp(-0.3, -0.8, curl);
  });
}

// ─── Candles ──────────────────────────────────────────────────────────────────

function buildCandle(height, envMap) {
  const g = new THREE.Group();
  // Wax with a melted, uneven lip
  const pts = [];
  const r = 0.16;
  pts.push(new THREE.Vector2(0, 0));
  pts.push(new THREE.Vector2(r * 1.08, 0));
  for (let i = 1; i <= 10; i++) {
    const y = (height * i) / 10;
    pts.push(new THREE.Vector2(r * (1 + Math.sin(i * 2.3) * 0.03 + (i < 2 ? 0.06 : 0)), y));
  }
  pts.push(new THREE.Vector2(r * 0.92, height + 0.02));
  pts.push(new THREE.Vector2(r * 0.55, height - 0.03));
  pts.push(new THREE.Vector2(0, height - 0.04));
  const waxGeo = new THREE.LatheGeometry(pts, 32);
  const wax = new THREE.Mesh(waxGeo, new THREE.MeshPhysicalMaterial({
    color: '#b8a888',
    roughness: 0.6,
    sheen: 1,
    sheenColor: new THREE.Color('#ff9a3c'),
    emissive: '#2a1204',
    emissiveIntensity: 0.15,
    envMap,
    envMapIntensity: 0.25,
  }));
  g.add(wax);

  // Wax drips
  for (let i = 0; i < 4; i++) {
    const a = rand(0, Math.PI * 2);
    const len = rand(0.15, height * 0.5);
    const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, len, 4, 8), wax.material);
    d.position.set(Math.cos(a) * r * 1.02, height - len / 2 - 0.02, Math.sin(a) * r * 1.02);
    g.add(d);
  }

  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.01, 0.09, 6),
    new THREE.MeshBasicMaterial({ color: '#1a120c' }),
  );
  wick.position.y = height + 0.02;
  g.add(wick);

  // Flame: billboard teardrop shader, additive
  const flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() * 10 }, uBoost: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uSeed;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.x += sin(uTime * 7.0 + uSeed + p.y * 5.0) * 0.02 * uv.y;
        // billboard: keep the plane facing the camera
        vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        mv.xy += p.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uSeed, uBoost;
      void main() {
        vec2 p = vUv - vec2(0.5, 0.28);
        float flick = 0.9 + 0.1 * sin(uTime * 23.0 + uSeed) * sin(uTime * 13.0);
        // teardrop: narrow at the top
        float w = mix(0.22, 0.03, clamp(p.y / 0.62, 0.0, 1.0));
        float d = length(vec2(p.x / w, p.y < 0.0 ? p.y / 0.18 : p.y / 0.62));
        float core = smoothstep(1.0, 0.0, d);
        vec3 col = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.5), core);
        col = mix(col, vec3(1.0), smoothstep(0.55, 1.0, core));
        // faint blue base like a real flame
        col = mix(col, vec3(0.3, 0.4, 1.0), smoothstep(0.0, -0.12, p.y) * 0.6);
        float a = core * flick;
        gl_FragColor = vec4(col * a * 1.8 * uBoost, a);
      }`,
  });
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.5), flameMat);
  flame.position.y = height + 0.17;
  g.add(flame);

  g.userData.flameMat = flameMat;
  return g;
}

// ─── Embers / dust ────────────────────────────────────────────────────────────

function buildEmbers(count) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rand(-14, 14);
    pos[i * 3 + 1] = rand(-6, 6);
    pos[i * 3 + 2] = rand(-8, 3);
    seed[i] = Math.random() * 100;
    tint[i] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixel: { value: 1 },
      uDanger: { value: 0 },
    },
    vertexShader: /* glsl */`
      attribute float aSeed, aTint;
      uniform float uTime, uPixel;
      varying float vTint, vTw;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.12 + fract(aSeed) * 0.2) + 6.0, 12.0) - 6.0;
        p.x += sin(uTime * 0.4 + aSeed) * 0.5;
        p.z += cos(uTime * 0.3 + aSeed) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vTw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aSeed * 7.0) * 3.0) + aSeed);
        gl_PointSize = (3.5 + fract(aSeed * 3.0) * 5.0) * uPixel * (10.0 / -mv.z);
        vTint = aTint;
      }`,
    fragmentShader: /* glsl */`
      uniform float uDanger;
      varying float vTint, vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(smoothstep(0.5, 0.0, d), 1.6);
        vec3 gold = vec3(1.0, 0.72, 0.3);
        vec3 violet = vec3(0.7, 0.5, 1.0);
        vec3 col = mix(gold, violet, step(0.6, vTint));
        col = mix(col, vec3(1.0, 0.2, 0.15), uDanger);
        gl_FragColor = vec4(col * a * vTw * 1.4, a * vTw);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// ─── Post: vignette + grain + subtle chromatic edge ───────────────────────────

const FilmShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 1.05 },
    uGrain: { value: 0.03 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color('#ff2a2a') },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uFlash;
    uniform vec3 uFlashColor;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * 0.012;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= 1.0 - smoothstep(0.15, 0.75, r2 * uVignette * 1.6);
      col += (hash(vUv * 900.0) - 0.5) * uGrain;
      col += uFlashColor * uFlash * (0.35 + r2);
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// ─── Mood presets per verdict ─────────────────────────────────────────────────

const MOODS = {
  idle:       { fog: '#140a1e', moon: '#cbb8ff', hemi: '#4a3270', tint: '#000000', eye: '#ff0a14', eyeI: 3.2, drop: 0.0 },
  Unmasked:   { fog: '#2a0a12', moon: '#ff9a9a', hemi: '#6a1f2a', tint: '#1a0002', eye: '#ff1010', eyeI: 6.0, drop: 1.0 },
  Suspicious: { fog: '#24170a', moon: '#ffd08a', hemi: '#6a4a1f', tint: '#0d0600', eye: '#ffae1a', eyeI: 4.0, drop: 0.5 },
  No_Known_Tricks: { fog: '#0c1a1c', moon: '#b8f0e0', hemi: '#235048', tint: '#000604', eye: '#ff1f2e', eyeI: 1.2, drop: -0.3 },
};

// ─── Main ─────────────────────────────────────────────────────────────────────

/**
 * Mount the 3D scene as a fixed full-screen canvas behind the page.
 * @param {HTMLElement} host  Usually document.body.
 * @returns {{ verdict: Function, spidersFlee: Function, dispose: Function }}
 */
export function mountScene(host) {
  const isSmall = Math.min(window.innerWidth, window.innerHeight) < 600;
  const canvas = document.createElement('canvas');
  canvas.className = 'scene3d';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#140a1e', 0.04);

  const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 0, 10);

  // Environment reflections (studio light, dimmed) for glossy materials
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // ── Lights
  const hemi = new THREE.HemisphereLight('#4a3270', '#07040a', 0.9);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight('#cbb8ff', 2.2);
  moonLight.position.set(6, 6, 6);
  scene.add(moonLight);
  const rim = new THREE.DirectionalLight('#8f6cff', 2.2);
  rim.position.set(-6, 2, -4);
  scene.add(rim);
  const candleLightL = new THREE.PointLight('#ff9a3c', 6, 12, 1.6);
  const candleLightR = new THREE.PointLight('#ff9a3c', 6, 12, 1.6);
  scene.add(candleLightL, candleLightR);
  const flashLight = new THREE.PointLight('#ff2a2a', 0, 40, 1);
  flashLight.position.set(0, 2, 6);
  scene.add(flashLight);

  // ── Sky + moon
  const sky = buildSky();
  scene.add(sky);

  const moonTex = makeMoonTexture();
  const moonMat = new THREE.MeshStandardMaterial({
    map: moonTex,
    emissiveMap: moonTex,
    emissive: '#cbb8ff',
    emissiveIntensity: 1.25,
    roughness: 1,
    fog: false,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 48, 32), moonMat);
  scene.add(moon);
  const glowTex = makeGlowTexture();
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: '#9f86ff', transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  moonGlow.scale.set(9, 9, 1);
  scene.add(moonGlow);

  // ── Fog wisps
  const fogTex = makeFogTexture();
  const wisps = [];
  for (let i = 0; i < (isSmall ? 5 : 9); i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: fogTex, color: '#5a4280', transparent: true,
      opacity: rand(0.12, 0.24), depthWrite: false, fog: false,
    });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(rand(10, 16), rand(4, 6)), mat);
    w.position.set(rand(-10, 10), rand(-4.8, -2.2), rand(-6, 0));
    w.userData.speed = rand(0.08, 0.2) * (Math.random() < 0.5 ? -1 : 1);
    w.userData.spin = rand(-0.02, 0.02);
    scene.add(w);
    wisps.push(w);
  }

  // ── Webs in the top corners
  const webL = buildWeb(envTex);
  const webR = buildWeb(envTex);
  webR.scale.x = -1;
  scene.add(webL, webR);

  // ── Candles
  const candles = [];
  const candleSpecs = isSmall
    ? [[-1, 1.0], [1, 1.3]]
    : [[-1, 1.1], [-1, 0.75], [1, 1.35], [1, 0.8], [1, 0.55]];
  candleSpecs.forEach(([side, h], i) => {
    const c = buildCandle(h, envTex);
    c.userData.side = side;
    c.userData.slot = i;
    scene.add(c);
    candles.push(c);
  });

  // ── Embers
  const embers = buildEmbers(isSmall ? 90 : 200);
  scene.add(embers);

  // ── Spiders
  const kit = makeSpiderKit(envTex);
  const spiders = [];
  const spiderSpecs = [
    { side: -1, mode: 'dangle', z: 1.2, scale: 0.62, restY: 0.62 },
    { side: 1, mode: 'dangle', z: 0.4, scale: 0.5, restY: 0.48 },
    { side: 1, mode: 'web', z: 0.15, scale: 0.36, restY: 0 },
  ];
  spiderSpecs.forEach((spec, i) => {
    const s = buildSpider(kit);
    s.root.scale.setScalar(spec.scale);
    const thread = new THREE.Mesh(kit.threadGeo, kit.threadMat);
    if (spec.mode === 'dangle') scene.add(thread);
    scene.add(s.root);
    spiders.push({
      ...s,
      spec,
      thread,
      seed: i * 1.7 + 0.3,
      y: 9, // start off-screen; they lower themselves in on load
      vy: 0,
      targetY: 0,
      fleeing: 0,
      scurry: 0,
      x: 0,
      anchorY: 0,
    });
  });

  // ── Post-processing
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.7, 0.5, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);

  // ── Layout: keep things in the empty side margins around the content
  const view = { halfW: 1, halfH: 1 };
  /** World half-size of the view at depth z. */
  function halfAt(z) {
    const dist = camera.position.z - z;
    const h = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    return { h, w: h * camera.aspect };
  }
  /** Convert a screen-x pixel to world x at depth z. */
  function worldX(px, z) {
    return (px / window.innerWidth - 0.5) * 2 * halfAt(z).w;
  }
  function worldY(py, z) {
    return -(py / window.innerHeight - 0.5) * 2 * halfAt(z).h;
  }

  function contentEdges() {
    const main = document.querySelector('.main-content');
    if (!main) return { left: window.innerWidth * 0.3, right: window.innerWidth * 0.7 };
    const r = main.getBoundingClientRect();
    return { left: r.left, right: r.right };
  }

  function layout() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    camera.aspect = W / H;
    // Portrait phones: pull the camera back a bit so the corners show more
    camera.fov = camera.aspect < 0.8 ? 52 : 40;
    camera.updateProjectionMatrix();
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    bloom.setSize(W, H);
    const v = halfAt(0);
    view.halfW = v.w;
    view.halfH = v.h;

    const { left, right } = contentEdges();
    const marginL = left;
    const marginR = W - right;
    const wide = Math.min(marginL, marginR) > 170;

    // Webs hug the top corners
    const wz = -0.6;
    const hw = halfAt(wz);
    const webScale = wide ? 1 : 0.62;
    webL.position.set(-hw.w - 0.05, hw.h + 0.05, wz);
    webR.position.set(hw.w + 0.05, hw.h + 0.05, wz);
    webL.scale.set(webScale, webScale, 1);
    webR.scale.set(-webScale, webScale, 1);

    // Spiders: centre of the side margin on wide screens, tight to the
    // edge on phones
    spiders.forEach((s) => {
      const { side, z, mode } = s.spec;
      let px;
      if (mode === 'web') {
        const hz = halfAt(wz + 0.05);
        s.x = hz.w - 1.15 * webScale;
        s.webY = hz.h - 1.05 * webScale;
        s.root.scale.setScalar(s.spec.scale * (wide ? 1 : 0.75));
        return;
      }
      if (side < 0) px = wide ? marginL * 0.5 : 26;
      else px = wide ? W - marginR * 0.5 : W - 26;
      s.x = worldX(px, z);
      s.anchorY = halfAt(z).h + 0.6;
      s.root.scale.setScalar(s.spec.scale * (wide ? 1 : 0.62));
      // Resting height as a fraction of the screen from the top
      s.restWorldY = worldY(H * (side < 0 ? 0.36 : 0.26), z);
    });

    // Moon: top area, offset to the right margin on wide screens
    const mz = -14;
    const mh = halfAt(mz);
    moon.position.set(wide ? mh.w * 0.62 : mh.w * 0.45, mh.h * 0.62, mz);
    moonGlow.position.copy(moon.position).add(new THREE.Vector3(0, 0, -0.5));
    moonLight.position.copy(moon.position).normalize().multiplyScalar(10);

    // Candles along the bottom of each margin
    const cz = -1.5;
    const ch = halfAt(cz);
    const sideSlots = { '-1': 0, 1: 0 };
    candles.forEach((c) => {
      const side = c.userData.side;
      const k = sideSlots[side]++;
      const edgeX = side < 0 ? worldX(wide ? marginL * 0.35 : 14, cz) : worldX(wide ? W - marginR * 0.35 : W - 14, cz);
      c.position.set(edgeX + side * k * 0.55, -ch.h + 0.35 - k * 0.1, cz - k * 0.35);
      c.scale.setScalar(wide ? 1 : 0.7);
    });
    candleLightL.position.set(worldX(wide ? marginL * 0.35 : 14, cz), -ch.h + 2.2, cz + 1.2);
    candleLightR.position.set(worldX(wide ? W - marginR * 0.35 : W - 14, cz), -ch.h + 2.2, cz + 1.2);

    spiders.forEach((s) => {
      if (s.spec.mode === 'dangle' && s.fleeing === 0) s.targetY = s.restWorldY;
    });
  }
  layout();

  // ── Input: pointer + phone tilt parallax
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const onPointer = (e) => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  const onTilt = (e) => {
    if (e.gamma == null) return;
    pointer.tx = Math.max(-1, Math.min(1, e.gamma / 30));
    pointer.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
  };
  let resizeQueued = false;
  const onResize = () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; layout(); });
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('deviceorientation', onTilt, { passive: true });
  window.addEventListener('resize', onResize);

  // ── Mood state (lerped every frame)
  const cur = {
    fog: new THREE.Color(MOODS.idle.fog),
    moon: new THREE.Color(MOODS.idle.moon),
    hemi: new THREE.Color(MOODS.idle.hemi),
    tint: new THREE.Color(MOODS.idle.tint),
    eye: new THREE.Color(MOODS.idle.eye),
    eyeI: MOODS.idle.eyeI,
    danger: 0,
  };
  let mood = MOODS.idle;
  let moodTimer = 0;
  let flash = 0;
  let flashColor = new THREE.Color('#ff2a2a');
  let lightningAt = -1;

  // ── Frame loop
  const clock = new THREE.Timer();
  clock.connect?.(document);
  let raf = 0;
  let running = true;
  let slowFrames = 0;
  let quality = 2; // 2 = full, 1 = lower res, 0 = no bloom

  function frame(now) {
    raf = requestAnimationFrame(frame);
    clock.update(now);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsed();

    // Adaptive quality: if frames are slow, drop resolution then bloom
    if (dt > 0.034) slowFrames++; else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 90 && quality > 0) {
      quality--;
      slowFrames = 0;
      if (quality === 1) {
        pixelRatio = 1;
        renderer.setPixelRatio(1);
        composer.setPixelRatio(1);
        layout();
      } else {
        bloom.enabled = false;
      }
    }

    // Mood timeout → back to idle
    if (moodTimer > 0) {
      moodTimer -= dt;
      if (moodTimer <= 0) mood = MOODS.idle;
    }
    const k = damp(2.5, dt);
    cur.fog.lerp(new THREE.Color(mood.fog), k);
    cur.moon.lerp(new THREE.Color(mood.moon), k);
    cur.hemi.lerp(new THREE.Color(mood.hemi), k);
    cur.tint.lerp(new THREE.Color(mood.tint), k);
    cur.eye.lerp(new THREE.Color(mood.eye), damp(6, dt));
    cur.eyeI = lerp(cur.eyeI, mood.eyeI, damp(5, dt));
    cur.danger = lerp(cur.danger, mood === MOODS.Unmasked ? 1 : 0, damp(3, dt));

    scene.fog.color.copy(cur.fog);
    moonLight.color.copy(cur.moon);
    moonMat.emissive.copy(cur.moon);
    moonGlow.material.color.copy(cur.moon);
    hemi.color.copy(cur.hemi);
    sky.material.uniforms.uTint.value.copy(cur.tint);
    sky.material.uniforms.uTime.value = t;
    embers.material.uniforms.uTime.value = t;
    embers.material.uniforms.uPixel.value = pixelRatio;
    embers.material.uniforms.uDanger.value = cur.danger * 0.8;

    // Lightning: a double strike, like real lightning
    if (lightningAt >= 0) {
      const lt = t - lightningAt;
      const strike = Math.max(0, 1 - lt / 0.12) + Math.max(0, 1 - Math.abs(lt - 0.28) / 0.09) * 0.8;
      flash = Math.max(flash, strike);
      if (lt > 0.6) lightningAt = -1;
    }
    flash = Math.max(0, flash - dt * 2.2);
    flashLight.intensity = flash * 60;
    flashLight.color.copy(flashColor);
    film.uniforms.uFlash.value = flash * 0.5;
    film.uniforms.uFlashColor.value.copy(flashColor);
    film.uniforms.uTime.value = t;
    bloom.strength = 0.7 + flash * 0.9 + cur.danger * 0.25;

    // Camera parallax
    pointer.x = lerp(pointer.x, pointer.tx, damp(2.2, dt));
    pointer.y = lerp(pointer.y, pointer.ty, damp(2.2, dt));
    camera.position.x = pointer.x * 0.55 + Math.sin(t * 0.13) * 0.08;
    camera.position.y = -pointer.y * 0.35 + Math.cos(t * 0.11) * 0.06;
    camera.lookAt(0, 0, 0);

    // Webs breathe in the draught
    webL.rotation.set(Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.5) * 0.06, Math.sin(t * 0.4) * 0.008);
    webR.rotation.set(Math.sin(t * 0.6 + 1) * 0.03, -Math.sin(t * 0.45 + 2) * 0.06, -Math.sin(t * 0.35) * 0.008);

    // Fog drift
    wisps.forEach((w) => {
      w.position.x += w.userData.speed * dt;
      if (w.position.x > 14) w.position.x = -14;
      if (w.position.x < -14) w.position.x = 14;
      w.rotation.z += w.userData.spin * dt;
      w.lookAt(camera.position.x, w.position.y, camera.position.z);
    });

    // Candles flicker
    candles.forEach((c, i) => {
      c.userData.flameMat.uniforms.uTime.value = t;
      c.userData.flameMat.uniforms.uBoost.value = 1 + flash * 0.6;
    });
    const fl = (s) => 0.82 + 0.18 * Math.sin(t * 11 + s) * Math.sin(t * 7.3 + s * 2);
    candleLightL.intensity = 6 * fl(0.3);
    candleLightR.intensity = 6 * fl(2.1);

    // Spiders
    spiders.forEach((s) => updateSpider(s, t, dt));

    composer.render(dt);
  }

  function updateSpider(s, t, dt) {
    const { spec } = s;
    s.eyeMat.emissive.copy(cur.eye);
    // Eyes blink every few seconds
    const blinkCycle = (t + s.seed * 2.1) % 4.2;
    const blink = blinkCycle < 0.12 ? 0.05 : 1;
    s.eyeMat.emissiveIntensity = cur.eyeI * blink * (0.85 + 0.15 * Math.sin(t * 3 + s.seed));

    if (spec.mode === 'web') {
      // Sits on the web, head down; now and then darts a little
      const dart = Math.max(0, Math.sin(t * 0.45 + s.seed) - 0.92) * 12;
      s.scurry = lerp(s.scurry, dart > 0 ? 1 : 0, damp(8, dt));
      const fleeOff = s.fleeing > 0 ? (1 - Math.max(0, s.fleeing)) : 0;
      const bx = s.x + Math.sin(t * 0.45 + s.seed) * 0.12 + fleeOff * 3;
      const by = s.webY + Math.cos(t * 0.3) * 0.06 + fleeOff * 3;
      s.root.position.set(bx, by, -0.45);
      // back toward the camera, head pointing down-left into the web
      s.root.rotation.set(Math.PI / 2 - 0.3, 0, 0);
      s.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), Math.PI * 0.82);
      animateLegs(s, t, s.scurry * 0.8, 0);
      if (s.fleeing > 0) s.fleeing = Math.max(0, s.fleeing - dt * 0.6);
      return;
    }

    // Dangling: spring toward the target height
    let target = s.targetY;
    if (s.fleeing > 0) {
      target = s.anchorY + 1.5;
      s.fleeing -= dt;
      if (s.fleeing <= 0) {
        s.fleeing = 0;
        s.targetY = s.restWorldY;
      }
    }
    const stiff = s.fleeing > 0 ? 40 : 9;
    const accel = (target - s.y) * stiff - s.vy * (s.fleeing > 0 ? 7 : 4.2);
    s.vy += accel * dt;
    s.y += s.vy * dt;

    const swing = Math.sin(t * 0.9 + s.seed) * 0.06 + Math.sin(t * 2.3 + s.seed) * 0.015;
    const x = s.x + Math.sin(swing) * (s.anchorY - s.y) * 0.15;
    s.root.position.set(x, s.y, spec.z);
    // Hanging: rear up, head down, back toward the camera, slowly turning
    s.root.rotation.set(Math.PI / 2 - 0.42, 0, 0);
    s.root.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.sin(t * 0.35 + s.seed) * 0.4);
    s.root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), swing);

    // Thread from the spinnerets up to the anchor above the screen
    const top = s.root.localToWorld(new THREE.Vector3(0, 0.06, -1.1));
    const len = Math.max(0.01, s.anchorY - top.y + 1);
    s.thread.position.set(top.x, top.y, top.z);
    s.thread.scale.set(1, len, 1);
    s.thread.lookAt(new THREE.Vector3(s.x, s.anchorY + 1, spec.z));
    s.thread.rotateX(Math.PI / 2);

    const moving = Math.min(1, Math.abs(s.vy) * 0.6);
    s.scurry = lerp(s.scurry, Math.max(moving, mood === MOODS.Unmasked ? 0.55 : 0), damp(6, dt));
    animateLegs(s, t, s.scurry, 0.55 - moving * 0.3);
  }

  function onVisibility() {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      running = false;
    } else if (!running) {
      running = true;
      clock.reset?.();
      frame();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  frame();
  // Spiders lower themselves in shortly after the page opens
  spiders.forEach((s) => { if (s.spec.mode === 'dangle') { s.y = s.anchorY; s.targetY = s.restWorldY; } });
  requestAnimationFrame(() => canvas.classList.add('scene3d--visible'));

  // ── Public API
  return {
    /**
     * React to a verdict.
     * @param {string} verdict
     * @param {DOMRect} [cardRect]  where the result card is on screen
     */
    verdict(verdict, cardRect) {
      mood = MOODS[verdict] || MOODS.idle;
      moodTimer = verdict === 'Unmasked' ? 9 : 6;
      const t = clock.getElapsed();
      if (verdict === 'Unmasked') {
        flashColor = new THREE.Color('#ff2a2a');
        lightningAt = t;
      } else if (verdict === 'Suspicious') {
        flashColor = new THREE.Color('#ffae1a');
        flash = 0.6;
      } else {
        flashColor = new THREE.Color('#5fe0c0');
        flash = 0.25;
      }
      // Drop the spiders down beside the card
      const H = window.innerHeight;
      const cardMid = cardRect ? Math.min(H * 0.78, Math.max(H * 0.3, cardRect.top + 90)) : H * 0.55;
      spiders.forEach((s, i) => {
        if (s.spec.mode !== 'dangle') return;
        s.fleeing = 0;
        const restPx = H * (s.spec.side < 0 ? 0.36 : 0.26);
        const px = lerp(restPx, cardMid + i * 40, clamp01(mood.drop));
        s.targetY = mood.drop < 0 ? worldY(H * 0.14, s.spec.z) : worldY(px, s.spec.z);
      });
    },
    /** The clown has fled: spiders race back up their threads. */
    spidersFlee() {
      spiders.forEach((s, i) => {
        if (s.spec.mode === 'dangle') s.fleeing = 2.6 + i * 0.4;
        else s.fleeing = 1;
      });
    },
    dispose() {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('deviceorientation', onTilt);
      window.removeEventListener('resize', onResize);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      kit.dispose();
      [moonTex, glowTex, fogTex, envTex].forEach((tx) => tx.dispose());
      composer.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
