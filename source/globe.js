// 3D snow globe scene. Exposes createGlobe(canvas, opts) -> api
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { TEX } from './textures.js';

/* real photo textures (Poly Haven, CC0) */
const manager = new THREE.LoadingManager();
const TL = new THREE.TextureLoader(manager);
function ptex(key, rx = 1, ry = rx, srgb = false) {
  const t = TL.load(TEX[key]);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function pbr(name, rx = 1, ry = rx, opts = {}) {
  const m = {
    map: ptex(name + '_Diffuse', rx, ry, true),
    normalMap: ptex(name + '_nor_gl', rx, ry),
  };
  if (TEX[name + '_Rough']) m.roughnessMap = ptex(name + '_Rough', rx, ry);
  if (opts.rot) for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) { m[k].center.set(.5, .5); m[k].rotation = opts.rot; }
  return m;
}

/* soft gable roof: a thick inverted V, extruded with rounded edges */
function softRoof(w, h, d, t) {
  const sh = new THREE.Shape();
  sh.moveTo(-w / 2, 0); sh.lineTo(0, h); sh.lineTo(w / 2, 0); sh.lineTo(w / 2 - t, 0); sh.lineTo(0, h - t * 1.3); sh.lineTo(-w / 2 + t, 0); sh.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 5, curveSegments: 8 });
  g.translate(0, 0, -d / 2); g.computeVertexNormals();
  return g;
}
/* one tulip petal: a cupped, pointed shell */
function petalGeo(r, phi0, scale) {
  const U = 10, V = 14, pos = [], uv = [], idx = [];
  for (let j = 0; j <= V; j++) {
    const v = j / V, theta = 2.95 - v * (2.95 - 1.05);
    const width = 1.2 * (1 - .62 * Math.pow(v, 2.6));
    for (let i = 0; i <= U; i++) {
      const u = i / U, phi = phi0 + (u - .5) * width;
      const rr = r * (1 + .08 * Math.sin(v * Math.PI));
      pos.push(rr * Math.sin(theta) * Math.cos(phi) * scale, (rr * Math.cos(theta) + r) * 1.45, rr * Math.sin(theta) * Math.sin(phi) * scale);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function tulipBloomGeo(r) {
  const parts = [];
  for (let k = 0; k < 3; k++) parts.push(petalGeo(r, k * 2.094, 1));
  for (let k = 0; k < 3; k++) parts.push(petalGeo(r * .93, k * 2.094 + 1.047, .97));
  return mergeGeometries(parts);
}
/* a long leaf blade that curves outward */
function bladeGeo(L, w) {
  const seg = 10, v = [], idx = [];
  for (let s = 0; s <= seg; s++) {
    const t = s / seg, ww = w * Math.sin(Math.PI * Math.min(1, t * 1.1 + .05)) + .0005;
    const y = t * L, x = t * t * L * .45;
    v.push(x, y, -ww, x - .0012, y, 0, x, y, ww);
    if (s < seg) { const b = s * 3; idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const R = 1;            // glass radius
const GROUND = -0.32;   // snow floor level inside the globe
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- small procedural textures ---------- */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const woodTex = () => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5a321c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * w, l = rnd(.1, .25);
    g.strokeStyle = `rgba(${Math.random() < .5 ? '30,14,6' : '140,86,48'},${l})`;
    g.lineWidth = rnd(.5, 2.5);
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * .02 + x) * 3, y);
    g.stroke();
  }
}, [3, 1]);
const bambooTex = () => canvasTex(256, 256, (g, w, h) => {
  for (let x = 0; x < w; x += 16) {
    const gr = g.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, '#9c7240'); gr.addColorStop(.5, '#d7ae6c'); gr.addColorStop(1, '#8a6232');
    g.fillStyle = gr; g.fillRect(x, 0, 16, h);
    for (let y = rnd(10, 60); y < h; y += rnd(60, 90)) { g.fillStyle = 'rgba(70,40,15,.6)'; g.fillRect(x, y, 16, 3); }
  }
}, [2, 1]);
const thatchTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#a5803f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    g.strokeStyle = Math.random() < .5 ? 'rgba(220,180,100,.55)' : 'rgba(90,60,20,.45)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd(-2, 2), y + rnd(10, 24)); g.stroke();
  }
  for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(60,38,12,.35)'; g.fillRect(0, y, w, 3); }
}, [2, 2]);
const boardTex = () => canvasTex(128, 256, (g, w, h) => {
  g.fillStyle = '#f2ede4'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) { g.fillStyle = 'rgba(120,105,90,.35)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(0, y + 2, w, 1); }
}, [1, 1]);
const ironTex = () => canvasTex(256, 64, (g, w, h) => {
  for (let x = 0; x < w; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, '#7e2226'); gr.addColorStop(.5, '#c4464a'); gr.addColorStop(1, '#6e1c20');
    g.fillStyle = gr; g.fillRect(x, 0, 8, h);
  }
}, [1, 1]);
const softDot = (inner = 'rgba(255,255,255,1)') => canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

/* ---------- snow floor height ---------- */
export function groundH(x, z) {
  const r2 = (x * x + z * z) / 0.9;
  return GROUND + 0.07 * Math.max(0, 1 - r2) + 0.012 * Math.sin(x * 9 + 1) * Math.cos(z * 7) + 0.008 * Math.sin(x * 23 + z * 17);
}

export function createGlobe(canvas, opts) {
  const params = new URLSearchParams(location.search);
  let tier = params.get('quality') || (((navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4) ? 'medium' : 'high');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .95;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);
  const pmrem = new THREE.PMREMGenerator(renderer);
  // custom environment: a dim cosy room with round warm lights, so the glass reflects soft round highlights
  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(10, 32, 16);
  const cols = []; const ep = envGeo.attributes.position;
  for (let i = 0; i < ep.count; i++) { const y = ep.getY(i) / 10; const c = new THREE.Color().setRGB(.05 + .1 * Math.max(0, y), .04 + .08 * Math.max(0, y), .07 + .12 * Math.max(0, y)); cols.push(c.r, c.g, c.b); }
  envGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  envScene.add(new THREE.Mesh(envGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const envLight = (c, i, x, y, z, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); envScene.add(m); };
  envLight(0xfff1e0, 9, 3, 6, 4, 1.6);     // big soft key, top right front
  envLight(0xffb070, 3, -6, 1.5, 3, 1.8);   // warm lamp left
  envLight(0x9fb8ff, 1.6, -3, 4, -6, 2.2);   // cool window behind
  envLight(0xffd08a, 2, 6, 1, -3, 1.6);
  envLight(0xffffff, 2, 0, 9, 0, 2.5);     // ceiling
  scene.environment = pmrem.fromScene(envScene, .05).texture;
  scene.environmentIntensity = .8;
  const envRot = new THREE.Euler(0, Number(params.get('envrot') || -1.1), 0);
  new RGBELoader(manager).load(TEX.hdri, hdr => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    scene.environmentIntensity = 1.0;
    scene.background = hdr;
    scene.backgroundBlurriness = Number(params.get('blur') || .22);
    scene.backgroundIntensity = .42;
    scene.environmentRotation = envRot; scene.backgroundRotation = envRot;
    hemi.intensity = .12; rim.intensity = .5; warm.intensity = 2;
  });

  // background: warm dark room with out-of-focus lights
  scene.background = canvasTex(1024, 1024, (g, w, h) => {
    const gr = g.createRadialGradient(w * .5, h * .42, 10, w * .5, h * .5, w * .75);
    gr.addColorStop(0, '#3a2a48'); gr.addColorStop(.55, '#1c1428'); gr.addColorStop(1, '#0b0810');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const cols = ['255,196,107', '255,138,107', '255,225,168', '159,192,255', '255,158,199'];
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const x = rnd(0, w), y = rnd(h * .05, h * .62), r = rnd(18, 60), c = cols[i % 5], a = rnd(.08, .3);
      const bg = g.createRadialGradient(x, y, 0, x, y, r);
      bg.addColorStop(0, `rgba(${c},${a})`); bg.addColorStop(.7, `rgba(${c},${a * .8})`); bg.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = bg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });

  // table
  const tableTex = pbr('lacquered_cherry_wood', 3, 3);
  const tableMat = new THREE.MeshPhysicalMaterial({ ...tableTex, color: 0x9a7060, roughness: 1, clearcoat: .6, clearcoatRoughness: .15 });
  const table = new THREE.Mesh(new THREE.CircleGeometry(3, 96), tableMat);
  table.rotation.x = -Math.PI / 2; table.position.y = -1.32; table.receiveShadow = true;
  scene.add(table);
  const ringTex = pbr('lacquered_cherry_wood', 12, 12);
  const fadeAlpha = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#fff'); gr.addColorStop(.25, '#fff'); gr.addColorStop(.75, '#000'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  fadeAlpha.colorSpace = THREE.NoColorSpace;
  const fade = new THREE.Mesh(new THREE.RingGeometry(2.99, 12, 96, 1), new THREE.MeshPhysicalMaterial({ ...ringTex, color: 0x9a7060, roughness: 1, clearcoat: .6, clearcoatRoughness: .15, transparent: true, alphaMap: fadeAlpha, depthWrite: false }));
  // remap ring UVs so the alpha gradient is radial around the centre
  { const uv = fade.geometry.attributes.uv, ps = fade.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) / 24 + .5, ps.getY(i) / 24 + .5); }
  fade.rotation.x = -Math.PI / 2; fade.position.y = -1.3205; fade.receiveShadow = true; scene.add(fade);
  const contact = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), new THREE.MeshBasicMaterial({ map: softDot('rgba(0,0,0,1)'), color: 0x000000, transparent: true, opacity: .65, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = -1.318; scene.add(contact);

  // lights
  const hemi = new THREE.HemisphereLight(0xbcc8ff, 0x3a2418, .5); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0dd, 1.9);
  key.position.set(2.5, 4, 3); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 10 });
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb8ff, 1.2); rim.position.set(-3, 2, -3); scene.add(rim);
  const warm = new THREE.PointLight(0xffb070, 6, 6, 2); warm.position.set(-2.5, .5, 2); scene.add(warm);

  const globe = new THREE.Group(); scene.add(globe);   // everything that shakes
  const inner = new THREE.Group(); globe.add(inner);   // everything inside the glass (rotates with drag)

  /* ---------- wooden base ---------- */
  const wood = new THREE.MeshPhysicalMaterial({ ...pbr('dark_wood', 3, 1), color: 0xd8b8a8, roughness: 1, clearcoat: 1, clearcoatRoughness: .08 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a74a, metalness: 1, roughness: .28 });
  const prof = [];
  const P = (r, y) => prof.push(new THREE.Vector2(r, y));
  P(0, -1.32); P(1.12, -1.32); P(1.16, -1.29); P(1.16, -1.22); P(1.12, -1.18); P(1.04, -1.14);
  for (let i = 0; i <= 12; i++) { const t = i / 12; P(1.04 - .2 * Math.sin(t * Math.PI / 2), -1.14 + .5 * t); }
  P(.86, -.62); P(.82, -.6); P(0, -.6);
  const base = new THREE.Mesh(new THREE.LatheGeometry(prof, 96), wood);
  base.castShadow = true; base.receiveShadow = true; globe.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.835, .028, 16, 96), brass);
  ring.rotation.x = Math.PI / 2; ring.position.y = -.61; globe.add(ring);
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.06, .014, 12, 128), brass);
  band.rotation.x = Math.PI / 2; band.position.y = -1.12; globe.add(band);

  // brass plaques with engraved names and live time
  function plaqueTex(city, time) {
    return canvasTex(512, 160, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#d9ae5a'); gr.addColorStop(.5, '#b0802e'); gr.addColorStop(1, '#7c5518');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(70,40,5,.7)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.textAlign = 'center'; g.fillStyle = 'rgba(55,30,0,.92)';
      g.fillStyle = 'rgba(255,236,190,.45)'; g.font = '700 54px Georgia, serif'; g.fillText(city, w / 2, 74);
      g.font = 'italic 600 44px Georgia, serif'; g.fillText(time, w / 2, 132);
      g.fillStyle = 'rgba(40,20,0,.95)'; g.font = '700 54px Georgia, serif'; g.fillText(city, w / 2, 71);
      g.font = 'italic 600 44px Georgia, serif'; g.fillText(time, w / 2, 129);
    });
  }
  const plaques = {};
  {
    const mat = new THREE.MeshStandardMaterial({ map: canvasTex(320, 160, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#d9ae5a'); gr.addColorStop(.5, '#b0802e'); gr.addColorStop(1, '#7c5518');
      g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,40,5,.7)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.textAlign = 'center';
      g.fillStyle = 'rgba(255,236,190,.45)'; g.font = 'italic 700 58px Georgia, serif'; g.fillText('E \u2665 G', w / 2, 82);
      g.fillStyle = 'rgba(40,20,0,.95)'; g.fillText('E \u2665 G', w / 2, 79);
      g.font = 'italic 600 30px Georgia, serif'; g.fillText('Christmas 2026', w / 2, 128);
    }), metalness: .55, roughness: .5, envMapIntensity: .45 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.926, 1.002, .14, 24, 1, true, -0.16, .32), mat);
    m.position.y = -.98; globe.add(m);
  }
  [['me', -0.5, 'MANILA'], ['her', 0.5, 'AUCKLAND']].forEach(([k, ang, city]) => {
    const mat = new THREE.MeshStandardMaterial({ map: plaqueTex(city, ''), metalness: .55, roughness: .5, envMapIntensity: .45 });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.926, 1.002, .14, 32, 1, true, -0.26, .52), mat);
    // cylinder segment facing +z, placed on the sloped band of the base
    m.rotation.y = ang; m.position.y = -.98;
    m.scale.set(1, 1, 1);
    globe.add(m);
    plaques[k] = { mesh: m, city };
  });
  // the cylinder segment's UV runs around; make it face forward by rotating geometry
    function setPlaque(k, time) {
    const p = plaques[k]; p.mesh.material.map.dispose();
    p.mesh.material.map = plaqueTex(p.city, time); p.mesh.material.needsUpdate = true;
  }

  /* ---------- glass ---------- */
  const glassHigh = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0, transmission: 1, thickness: .08, ior: 1.33,
    transparent: true, opacity: 1, depthWrite: false, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: .02,
    envMapIntensity: 1.4,
  });
  const glassLow = new THREE.MeshPhysicalMaterial({
    color: 0xdfe8ff, metalness: 0, roughness: .05, transparent: true, opacity: .14, depthWrite: false,
    clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 2, specularIntensity: 1,
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64, 0, Math.PI * 2, 0, Math.PI * .79), glassHigh);
  glass.renderOrder = 5; globe.add(glass);
  // thin bright rim to sell the glass edge (fresnel)
  const fresnel = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(0xcfe0ff) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 c; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.-abs(dot(vN,vV)),3.2); gl_FragColor = vec4(c*f*.55, 1.); }`,
  });
  const rimMesh = new THREE.Mesh(glass.geometry, fresnel); rimMesh.renderOrder = 6; globe.add(rimMesh);

  /* ---------- snow floor ---------- */
  const snowMat = new THREE.MeshPhysicalMaterial({ ...pbr('snow_02', 2.5), color: 0xeef3fb, roughness: 1, sheen: .5, sheenColor: new THREE.Color(0xb8cbea), sheenRoughness: .5 });
  snowMat.normalScale.set(.5, .5); snowMat.color.setRGB(1.3, 1.34, 1.42);
  const floorGeo = new THREE.CircleGeometry(.955, 96);
  // CircleGeometry has a single ring; densify with a ring geometry instead
  const fg = new THREE.RingGeometry(0.0001, .955, 96, 40);
  fg.rotateX(-Math.PI / 2);
  const pos = fg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    let y = groundH(x, z);
    const edge = Math.sqrt(Math.max(0, R * R * .965 - x * x - z * z)); // keep inside the glass
    if (r > .9) y = Math.min(y, GROUND + (0.955 - r) * .4);
    pos.setY(i, y);
  }
  fg.computeVertexNormals();
  floorGeo.dispose();
  const floor = new THREE.Mesh(fg, snowMat); floor.receiveShadow = true; inner.add(floor);
  const tb = Math.acos(GROUND / .975);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(.975, 64, 24, 0, Math.PI * 2, tb, Math.PI - tb), (() => { const m = snowMat.clone(); m.side = THREE.DoubleSide; return m; })());
  inner.add(bowl);

  const shadowy = [];
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); shadowy.push(m); return m;
  };

  /* ---------- window glow material helper ---------- */
  const windowMats = { me: [], her: [] };
  const winMat = (side) => { const m = new THREE.MeshStandardMaterial({ color: 0x2a3140, emissive: 0xffb45a, emissiveIntensity: 0, roughness: .3 }); windowMats[side].push(m); return m; };

  /* ---------- Manila: nipa hut, parol, palm ---------- */
  const hut = new THREE.Group();
  const hx = -.42, hz = -.02; hut.position.set(hx, groundH(hx, hz) - .01, hz); hut.rotation.y = .32; hut.scale.setScalar(1.35); inner.add(hut);
  const darkWood = new THREE.MeshStandardMaterial({ ...pbr('dark_wood', .5), color: 0x8a6a55, roughness: 1 });
  for (const [sx, sz] of [[-.1, -.07], [.1, -.07], [-.1, .07], [.1, .07]]) add(hut, new THREE.CylinderGeometry(.009, .011, .09, 16), darkWood, sx, .045, sz);
  add(hut, new RoundedBoxGeometry(.26, .014, .2, 3, .005), darkWood, 0, .092, 0);
  const walls = add(hut, new RoundedBoxGeometry(.22, .12, .16, 3, .008), new THREE.MeshStandardMaterial({ ...pbr('bamboo_wall', 1.2, 1), roughness: 1 }), 0, .16, 0);
  add(hut, new THREE.PlaneGeometry(.05, .045), winMat('me'), -.05, .17, .0805);
  add(hut, new THREE.PlaneGeometry(.04, .075), darkWood, .055, .135, .0805);
  // ladder
  for (let i = 0; i < 4; i++) add(hut, new THREE.BoxGeometry(.04, .006, .008), darkWood, .055, .02 + i * .022, .12 - i * .01);
  // hip roof of thatch
  const thatch = new THREE.MeshStandardMaterial({ ...pbr('thatch_roof_angled', 7, 7), roughness: 1 });
  add(hut, softRoof(.31, .16, .21, .035), thatch, 0, .214, 0);
  add(hut, softRoof(.2, .103, .225, .012), snowMat, 0, .278, 0);
  const hg = new THREE.Shape(); hg.moveTo(-.12, 0); hg.lineTo(0, .125); hg.lineTo(.12, 0); hg.lineTo(-.12, 0);
  add(hut, new THREE.ExtrudeGeometry(hg, { depth: .15, bevelEnabled: false }).translate(0, 0, -.075), new THREE.MeshStandardMaterial({ ...pbr('bamboo_wall', 4, 4), roughness: 1 }), 0, .214, 0);
  // parol (star lantern)
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? .016 : .04;
    i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const parolMat = new THREE.MeshStandardMaterial({ color: 0xffd060, emissive: 0xffb02e, emissiveIntensity: 2.2, roughness: .4 });
  const parol = new THREE.Group(); parol.position.set(-.17, .2, .09); hut.add(parol);
  add(parol, new THREE.ExtrudeGeometry(star, { depth: .012, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2 }), parolMat, 0, 0, -.006);
  add(parol, new THREE.CircleGeometry(.012, 16), new THREE.MeshStandardMaterial({ color: 0xff3048, emissive: 0xff2040, emissiveIntensity: 2.5 }), 0, 0, .012);
  for (const [tx, c] of [[-.01, 0xff3048], [.01, 0x39d36b]]) add(parol, new THREE.BoxGeometry(.004, .05, .002), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1 }), tx, -.06, 0);
  add(parol, new THREE.CylinderGeometry(.0015, .0015, .06), darkWood, 0, .07, 0);
  const parolLight = new THREE.PointLight(0xffb040, .25, .7, 2); parolLight.position.set(0, 0, .05); parol.add(parolLight);
  // palm
  const palm = new THREE.Group(); const px_ = -.7, pz_ = -.18; palm.position.set(px_, groundH(px_, pz_) - .01, pz_); palm.scale.setScalar(1.3); inner.add(palm);
  const trunkCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.02, .15, 0), new THREE.Vector3(.07, .3, .02), new THREE.Vector3(.14, .42, .04)]);
  const trunkMat = new THREE.MeshStandardMaterial({ ...pbr('bark_brown_02', 1, 4), color: 0xc8a888, roughness: .95 });
  add(palm, new THREE.TubeGeometry(trunkCurve, 24, .016, 10), trunkMat);
  const top = trunkCurve.getPoint(1);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8a3e, roughness: .6, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const L = rnd(.2, .26), seg = 12, g = new THREE.BufferGeometry(), v = [], idx = [];
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, w = .035 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + .002;
      const x = t * L, y = -t * t * .2 + t * .05;
      v.push(x, y, -w, x, y + .006, 0, x, y, w);
      if (s < seg) { const b = s * 3; idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
    const leaf = add(palm, g, leafMat, top.x, top.y, top.z);
    leaf.rotation.y = i * Math.PI * 2 / 8 + rnd(-.2, .2); leaf.rotation.z = rnd(-.1, .25);
    if (i % 2 === 0) { const sn = add(palm, new THREE.SphereGeometry(.012, 8, 6), snowMat, top.x, top.y + .02, top.z); sn.scale.set(3, .5, 1.4); sn.rotation.y = leaf.rotation.y; sn.position.x += Math.cos(-leaf.rotation.y) * .07; sn.position.z += Math.sin(-leaf.rotation.y) * .07; }
  }
  for (let i = 0; i < 3; i++) add(palm, new THREE.SphereGeometry(.017, 12, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a1c, roughness: .6 }), top.x + Math.cos(i * 2.1) * .02, top.y - .025, top.z + Math.sin(i * 2.1) * .02);

  /* ---------- Auckland: villa, pohutukawa ---------- */
  const villa = new THREE.Group(); const vx = .42, vz = -.02;
  villa.position.set(vx, groundH(vx, vz) - .005, vz); villa.rotation.y = -.32; villa.scale.setScalar(1.35); inner.add(villa);
  add(villa, new RoundedBoxGeometry(.25, .15, .18, 2, .008), new THREE.MeshStandardMaterial({ ...pbr('white_planks_clean', 1, 1, { rot: Math.PI / 2 }), roughness: 1 }), 0, .075, 0);
  const ironT = ironTex(); ironT.wrapS = ironT.wrapT = THREE.RepeatWrapping; ironT.repeat.set(8, 1);
  add(villa, softRoof(.3, .1, .21, .03), new THREE.MeshStandardMaterial({ ...pbr('box_profile_metal_sheet', 5, 5, { rot: Math.PI / 2 }), metalness: .35, roughness: 1 }), 0, .148, 0);
  const gable = new THREE.Shape(); gable.moveTo(-.12, 0); gable.lineTo(0, .08); gable.lineTo(.12, 0); gable.lineTo(-.12, 0);
  add(villa, new THREE.ExtrudeGeometry(gable, { depth: .17, bevelEnabled: false }).translate(0, 0, -.085), new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: .7 }), 0, .148, 0);
  for (const s of [-1, 1]) {
    if (s > 0) add(villa, softRoof(.2, .067, .225, .011), snowMat, 0, .186, 0);
  }
  add(villa, new RoundedBoxGeometry(.035, .09, .035, 3, .004), new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: .9 }), .07, .22, -.04);
  add(villa, new RoundedBoxGeometry(.045, .018, .045, 4, .008), snowMat, .07, .27, -.04);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 });
  for (const wx of [-.075, .075]) {
    add(villa, new THREE.BoxGeometry(.05, .05, .004), frameMat, wx, .085, .091);
    add(villa, new THREE.PlaneGeometry(.04, .04), winMat('her'), wx, .085, .0935);
  }
  add(villa, new THREE.BoxGeometry(.045, .085, .006), new THREE.MeshStandardMaterial({ color: 0x2f6a86, roughness: .45 }), 0, .0425, .092);
  const wreath = add(villa, new THREE.TorusGeometry(.011, .004, 8, 20), new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: .6 }), 0, .068, .097);
  add(villa, new THREE.SphereGeometry(.004, 8, 6), new THREE.MeshStandardMaterial({ color: 0xd8262e, emissive: 0x500000 }), 0, .057, .099);
  add(villa, new THREE.BoxGeometry(.08, .012, .03), new THREE.MeshStandardMaterial({ color: 0xbdb3a6, roughness: .9 }), 0, .006, .105);
  // pohutukawa
  const tree = new THREE.Group(); const tx = .74, tz = -.2; tree.position.set(tx, groundH(tx, tz) - .01, tz); tree.scale.setScalar(1.2); inner.add(tree);
  const bark = new THREE.MeshStandardMaterial({ ...pbr('bark_brown_02', 1, 2), roughness: 1 });
  add(tree, new THREE.CylinderGeometry(.014, .022, .14, 8), bark, 0, .07, 0);
  for (const a of [-.6, .7]) { const b = add(tree, new THREE.CylinderGeometry(.007, .011, .1, 6), bark, Math.sin(a) * .03, .15, 0); b.rotation.z = a; }
  const leafG = new THREE.SphereGeometry(.07, 32, 20);
  const leafM = new THREE.MeshStandardMaterial({ color: 0x2c5e33, roughness: .75 });
  const canopy = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, rr = i ? .07 : 0;
    const c = add(tree, leafG, leafM, Math.cos(a) * rr, .21 + rnd(-.02, .04) + (i ? 0 : .04), Math.sin(a) * rr * .8);
    c.scale.setScalar(rnd(.8, 1.1)); c.scale.y *= .75; canopy.push(c);
  }
  const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(.009, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe0232f, emissive: 0x5a0008, roughness: .5 }), 90);
  const dm = new THREE.Object3D();
  for (let i = 0; i < 90; i++) {
    const c = canopy[i % canopy.length], d = new THREE.Vector3(rnd(-1, 1), rnd(-.2, 1), rnd(-1, 1)).normalize();
    dm.position.copy(c.position).addScaledVector(d, .065 * c.scale.x); dm.scale.setScalar(rnd(.7, 1.3)); dm.updateMatrix();
    flowers.setMatrixAt(i, dm.matrix);
  }
  flowers.castShadow = true; tree.add(flowers);
  for (let i = 0; i < 4; i++) { const s = add(tree, new THREE.SphereGeometry(.04, 12, 8), snowMat, rnd(-.06, .06), .27 + rnd(0, .03), rnd(-.04, .04)); s.scale.set(1.2, .28, 1); }

  // a few little pines at the back for depth
  const pineM = new THREE.MeshStandardMaterial({ color: 0x24503a, roughness: .8 });
  for (const [x, z, s] of [[-.15, -.6, 1], [.08, -.68, .8], [.22, -.55, .9], [-.35, -.55, .7], [.5, -.5, .75]]) {
    const g = new THREE.Group(); g.position.set(x, groundH(x, z) - .01, z); g.scale.setScalar(s); inner.add(g);
    for (let k = 0; k < 3; k++) { add(g, new THREE.ConeGeometry(.08 - k * .02, .1, 40, 3), pineM, 0, .07 + k * .055, 0); add(g, new THREE.ConeGeometry(.05 - k * .014, .035, 40, 2), snowMat, 0, .105 + k * .055, 0); }
  }
  // tiny snowman between the homes
  const sm = new THREE.Group(); sm.position.set(-.08, groundH(-.08, -.32), -.32); sm.rotation.y = .3; sm.scale.setScalar(1.4); inner.add(sm);
  add(sm, new THREE.SphereGeometry(.035, 40, 28), snowMat, 0, .03, 0);
  add(sm, new THREE.SphereGeometry(.025, 40, 28), snowMat, 0, .08, 0);
  add(sm, new THREE.ConeGeometry(.005, .025, 8), new THREE.MeshStandardMaterial({ color: 0xff7a1a }), 0, .082, .03).rotation.x = Math.PI / 2;
  const scarf = add(sm, new THREE.TorusGeometry(.022, .006, 8, 20), new THREE.MeshStandardMaterial({ color: 0xc2477e, roughness: .7 }), 0, .062, 0); scarf.rotation.x = Math.PI / 2;
  for (const ex of [-.008, .008]) add(sm, new THREE.SphereGeometry(.003, 6, 4), darkWood, ex, .088, .022);

  /* ---------- love details ---------- */
  // heart-shaped tulip garden in front of the homes
  const TULIP_COLS = [0xff5c8a, 0xe8243c, 0xff9ec7, 0xffd04a, 0xffffff, 0xb57bff, 0xff7a3d];
  const heartPts = [];
  const HC = { x: 0, z: .44 }, HS = .017;
  for (let i = 0; i < 40; i++) {
    const t = i / 40 * Math.PI * 2;
    heartPts.push([HC.x + HS * 16 * Math.pow(Math.sin(t), 3), HC.z - HS * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * .85]);
  }
  for (let i = 0; i < 22; i++) { // fill the inside too
    let x, z, ok = false;
    while (!ok) { x = rnd(-.25, .25); z = rnd(.26, .66); const X = (x - HC.x) / (HS * 16) * 1.25, Y = -(z - HC.z) / (HS * 15) * 1.25; ok = Math.pow(X * X + Y * Y - 1, 3) - X * X * Y * Y * Y < 0; }
    heartPts.push([x, z]);
  }
  const NT = heartPts.length;
  const cupGeo = tulipBloomGeo(.013);
  const cupProfile = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; cupProfile.push(new THREE.Vector2(.001 + .016 * Math.sin(Math.min(1, t * 1.25) * Math.PI * .55) * (1 - .25 * t * t), t * .03)); }

  const tulipMat = new THREE.MeshPhysicalMaterial({ roughness: .45, sheen: .8, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
  const blooms = new THREE.InstancedMesh(cupGeo, tulipMat, NT);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0022, .0028, 1, 10), new THREE.MeshStandardMaterial({ color: 0x3f8a3e, roughness: .6 }), NT);
  const leafGeo2 = bladeGeo(.05, .007);
  const leaves = new THREE.InstancedMesh(leafGeo2, new THREE.MeshStandardMaterial({ color: 0x4a9a4a, roughness: .55, side: THREE.DoubleSide }), NT * 2);
  const tmp = new THREE.Object3D(), col = new THREE.Color();
  heartPts.forEach(([x, z], i) => {
    const h = rnd(.06, .09), gy = groundH(x, z), lean = rnd(-.12, .12);
    tmp.position.set(x, gy + h / 2, z); tmp.rotation.set(lean, 0, rnd(-.1, .1)); tmp.scale.set(1, h, 1); tmp.updateMatrix(); stems.setMatrixAt(i, tmp.matrix);
    tmp.position.set(x + Math.sin(-tmp.rotation.z) * h * .5, gy + h - .004, z + Math.sin(lean) * h * .5); tmp.rotation.set(lean, rnd(0, 6), 0); tmp.scale.setScalar(rnd(1.3, 1.6)); tmp.updateMatrix(); blooms.setMatrixAt(i, tmp.matrix);
    blooms.setColorAt(i, col.setHex(TULIP_COLS[i % TULIP_COLS.length]));
    for (let k = 0; k < 2; k++) { const a = rnd(0, 6.28) + k * Math.PI; tmp.position.set(x, gy - .002, z); tmp.rotation.set(0, a, 0); tmp.scale.setScalar(rnd(.85, 1.15)); tmp.updateMatrix(); leaves.setMatrixAt(i * 2 + k, tmp.matrix); }
  });
  [blooms, stems, leaves].forEach(m => { m.castShadow = true; m.receiveShadow = true; inner.add(m); });

  // a bench for two, with two mugs, a wrapped gift and a sealed love letter
  const bench = new THREE.Group(); const bz = .03; bench.position.set(0, groundH(0, bz) - .004, bz); bench.scale.setScalar(1.6); inner.add(bench);
  const benchWood = new THREE.MeshStandardMaterial({ ...pbr('lacquered_cherry_wood', .4), roughness: 1 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: .7, roughness: .4 });
  for (let k = 0; k < 3; k++) add(bench, new RoundedBoxGeometry(.16, .006, .016, 1, .002), benchWood, 0, .04, -.018 + k * .018);
  for (let k = 0; k < 2; k++) add(bench, new RoundedBoxGeometry(.16, .014, .005, 1, .002), benchWood, 0, .062 + k * .02, -.03);
  for (const sx of [-.07, .07]) { add(bench, new THREE.BoxGeometry(.006, .04, .006), iron, sx, .02, .015); add(bench, new THREE.BoxGeometry(.006, .09, .006), iron, sx, .045, -.03); }
  add(bench, new RoundedBoxGeometry(.165, .004, .05, 1, .002), snowMat, 0, .087, -.02).scale.set(1, 1, .3);
  const mug = (x, c) => { add(bench, new THREE.CylinderGeometry(.008, .007, .016, 14), new THREE.MeshStandardMaterial({ color: c, roughness: .35 }), x, .051, 0); const h = add(bench, new THREE.TorusGeometry(.005, .0015, 6, 12), new THREE.MeshStandardMaterial({ color: c, roughness: .35 }), x + .009, .051, 0); h.rotation.y = 0; };
  mug(-.03, 0xd8262e); mug(.02, 0xffffff);
  const gift = new THREE.Group(); gift.position.set(.1, 0, .03); gift.rotation.y = -.4; bench.add(gift);
  add(gift, new RoundedBoxGeometry(.035, .03, .035, 2, .003), new THREE.MeshStandardMaterial({ color: 0xc2477e, roughness: .5 }), 0, .015, 0);
  add(gift, new THREE.BoxGeometry(.037, .031, .007), new THREE.MeshStandardMaterial({ color: 0xffd04a, metalness: .6, roughness: .3 }), 0, .015, 0);
  add(gift, new THREE.BoxGeometry(.007, .031, .037), new THREE.MeshStandardMaterial({ color: 0xffd04a, metalness: .6, roughness: .3 }), 0, .015, 0);
  for (const a of [-.6, .6]) add(gift, new THREE.TorusGeometry(.006, .0018, 6, 12), new THREE.MeshStandardMaterial({ color: 0xffd04a, metalness: .6, roughness: .3 }), Math.sin(a) * .006, .034, 0).rotation.set(0, a, Math.PI / 2);
  const env = new THREE.Group(); env.position.set(.045, .047, .006); env.rotation.set(-Math.PI / 2, 0, .3); bench.add(env);
  add(env, new THREE.PlaneGeometry(.03, .02), new THREE.MeshStandardMaterial({ color: 0xfff4e4, roughness: .8, side: THREE.DoubleSide }));
  const seal = new THREE.Mesh(new THREE.ShapeGeometry(hsSmall()), new THREE.MeshStandardMaterial({ color: 0xc81d3a, roughness: .4, side: THREE.DoubleSide }));
  seal.position.z = .0005; seal.scale.setScalar(.09); env.add(seal);
  function hsSmall() { const h = new THREE.Shape(); h.moveTo(0, -.05); h.bezierCurveTo(-.06, -.005, -.05, .045, 0, .02); h.bezierCurveTo(.05, .045, .06, -.005, 0, -.05); return h; }

  // two trails of footprints, one from each home, meeting at the bench
  const printGeo = new THREE.CircleGeometry(.006, 10); printGeo.scale(1, 1.7, 1); printGeo.rotateX(-Math.PI / 2);
  const printMat = new THREE.MeshStandardMaterial({ color: 0xb9c7dc, roughness: 1, transparent: true, opacity: .75, depthWrite: false });
  const trail = (from, to, n) => {
    for (let i = 1; i < n; i++) {
      const t = i / n, x = from[0] + (to[0] - from[0]) * t, z = from[1] + (to[1] - from[1]) * t + Math.sin(t * Math.PI) * .06;
      const ang = Math.atan2(to[0] - from[0], to[1] - from[1]), side = (i % 2 ? 1 : -1) * .008;
      const m = new THREE.Mesh(printGeo, printMat);
      m.position.set(x + Math.cos(ang) * side, groundH(x, z) + .002, z - Math.sin(ang) * side); m.rotation.y = ang; inner.add(m);
    }
  };
  trail([-.34, .14], [-.12, .1], 8); trail([.34, .14], [.12, .1], 8);

  // a small lantern with a heart glow on the hut side, and mistletoe over the villa door
  const mistle = new THREE.Group(); mistle.position.copy(villa.localToWorld(new THREE.Vector3(0, .125, .12))); inner.add(mistle);
  for (let k = 0; k < 5; k++) { const l = add(mistle, new THREE.SphereGeometry(.006, 6, 4), new THREE.MeshStandardMaterial({ color: 0x3f8a3e }), Math.cos(k * 1.26) * .008, 0, Math.sin(k * 1.26) * .008); l.scale.set(1, .4, 2); l.rotation.y = k * 1.26; }
  for (let k = 0; k < 3; k++) add(mistle, new THREE.SphereGeometry(.0025, 6, 4), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x888888 }), (k - 1) * .004, -.004, .004);
  add(mistle, new THREE.BoxGeometry(.004, .004, .002), new THREE.MeshStandardMaterial({ color: 0xd8262e }), 0, .006, .006);

  /* ---------- sun / moon above each home ---------- */
  const skyBody = (x) => {
    const g = new THREE.Group(); g.position.set(x, .5, -.35); inner.add(g);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(.038, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb040, emissiveIntensity: 1.6 }));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(.04, 24, 16), new THREE.MeshStandardMaterial({ color: 0xf2ecd8, emissive: 0xd8d4c4, emissiveIntensity: .9, roughness: .9 }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: 0xffd9a0, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(.3, .3, 1);
    g.add(sun, moon);
    return { g, sun, moon, halo };
  };
  const bodies = { me: skyBody(-.45), her: skyBody(.45) };

  /* ---------- string of lights between the homes ---------- */
  hut.updateMatrixWorld(true); villa.updateMatrixWorld(true);
  const hutCorner = hut.localToWorld(new THREE.Vector3(.13, .235, .1));
  const villaCorner = villa.localToWorld(new THREE.Vector3(-.14, .15, .1));
  const mid = hutCorner.clone().lerp(villaCorner, .5); mid.y -= .12; mid.z += .16;
  const lightCurve = new THREE.QuadraticBezierCurve3(hutCorner, mid, villaCorner);
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(lightCurve, 60, .0022, 6), new THREE.MeshStandardMaterial({ color: 0x1f2a1f, roughness: .6 })));
  const BULBS = [0xff3b4e, 0x3cff7a, 0xffc93c, 0x5aa8ff, 0xff7ac0];
  let bulbs = [];
  function buildBulbs(n) {
    bulbs.forEach(b => inner.remove(b.mesh));
    bulbs = [];
    for (let i = 0; i < n; i++) {
      const c = BULBS[i % BULBS.length];
      const mat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: c, emissiveIntensity: 0, roughness: .2 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(.011, 12, 10), mat);
      m.scale.y = 1.4;
      m.position.copy(lightCurve.getPoint((i + 1) / (n + 1))); m.position.y -= .012;
      inner.add(m); bulbs.push({ mesh: m, mat, target: 0, cur: 0 });
    }
  }
  // heart that appears at the end
  const hs = new THREE.Shape();
  hs.moveTo(0, -.05); hs.bezierCurveTo(-.06, -.005, -.05, .045, 0, .02); hs.bezierCurveTo(.05, .045, .06, -.005, 0, -.05);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(hs, { depth: .015, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 3, curveSegments: 16 }),
    new THREE.MeshPhysicalMaterial({ color: 0xff3a5c, emissive: 0xff2050, emissiveIntensity: 1.2, roughness: .25, clearcoat: 1 }));
  heart.position.copy(lightCurve.getPoint(.5)); heart.position.y += .2; heart.scale.setScalar(0.001); heart.visible = false;
  inner.add(heart);

  /* ---------- chimney smoke ---------- */
  const smokeTex = softDot('rgba(255,255,255,.7)');
  const smoke = [];
  const chimneyTop = villa.localToWorld(new THREE.Vector3(.07, .28, -.04));
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0xdfe4ee, transparent: true, depthWrite: false, opacity: .4 }));
    inner.add(s); smoke.push({ s, p: i / 6 });
  }

  /* ---------- snow particles ---------- */
  let flakeCount = tier === 'high' ? 2400 : tier === 'medium' ? 1500 : 800;
  const MAXF = 2400;
  const fPos = new Float32Array(MAXF * 3), fVel = new Float32Array(MAXF * 3), fSize = new Float32Array(MAXF), fRest = new Uint8Array(MAXF), fPh = new Float32Array(MAXF), fKind = new Float32Array(MAXF);
  for (let i = 0; i < MAXF; i++) {
    let x, y, z;
    do { x = rnd(-.92, .92); z = rnd(-.92, .92); } while (x * x + z * z > .85);
    y = groundH(x, z) + .004; fRest[i] = 1;
    if (Math.random() < .35) { y = rnd(GROUND, .85); fRest[i] = 0; if (x * x + y * y + z * z > .88) y = 0; }
    fPos.set([x, y, z], i * 3); fSize[i] = rnd(.6, 1.6) * (Math.random() < .08 ? 1.8 : 1); fPh[i] = rnd(0, 6.28);
    if (i % 13 === 0) { fKind[i] = 1; fSize[i] = rnd(1.8, 2.6); }
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3).setUsage(THREE.DynamicDrawUsage));
  fGeo.setAttribute('size', new THREE.BufferAttribute(fSize, 1));
  fGeo.setAttribute('ph', new THREE.BufferAttribute(fPh, 1));
  fGeo.setAttribute('kind', new THREE.BufferAttribute(fKind, 1));
  fGeo.setDrawRange(0, flakeCount);
  const fMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 300 }, uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute float ph; attribute float kind; uniform float uScale; uniform float uTime; varying float vA; varying float vK; varying float vRot;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv;
        gl_PointSize = size * uScale * .012 / -mv.z; vA = .75 + .25*sin(uTime*3. + ph); vK = kind; vRot = sin(uTime*1.3 + ph)*.5; }`,
    fragmentShader: `varying float vA; varying float vK; varying float vRot; void main(){
        vec2 d = gl_PointCoord-.5;
        if(vK > .5){
          float c = cos(vRot), s = sin(vRot); d = mat2(c,-s,s,c)*d;
          vec2 p = d*vec2(2.6,-2.6) + vec2(0.,.25);
          float q = p.x*p.x + p.y*p.y - 1.; float f = q*q*q - p.x*p.x*p.y*p.y*p.y;
          if(f > 0.) discard;
          gl_FragColor = vec4(mix(vec3(1.,.42,.6), vec3(1.,.75,.85), clamp(p.y*.5+.5,0.,1.)), .95);
          return;
        }
        float r = length(d); if(r>.5) discard;
        float a = smoothstep(.5,.15,r); gl_FragColor = vec4(vec3(1.), a*vA); }`,
  });
  const flakes = new THREE.Points(fGeo, fMat); flakes.renderOrder = 7; flakes.frustumCulled = false; inner.add(flakes);

  function stir(s) {
    for (let i = 0; i < flakeCount; i++) {
      const j = i * 3, x = fPos[j], z = fPos[j + 2];
      fRest[i] = 0;
      // swirl around the vertical axis + upward burst, like a real globe
      fVel[j] += (-z * 1.6 + rnd(-1.2, 1.2)) * .02 * s;
      fVel[j + 2] += (x * 1.6 + rnd(-1.2, 1.2)) * .02 * s;
      fVel[j + 1] += rnd(-.2, 1) * .016 * s + (fPos[j + 1] < 0 ? .006 * s : 0);
    }
  }
  function stepSnow(dt, t) {
    const lim = .93 * .93;
    for (let i = 0; i < flakeCount; i++) {
      if (fRest[i]) continue;
      const j = i * 3;
      let vx = fVel[j], vy = fVel[j + 1], vz = fVel[j + 2];
      vy -= .00009 * dt;
      vx += Math.sin(t * .7 + fPh[i]) * .00004 * dt; vz += Math.cos(t * .6 + fPh[i] * 1.3) * .00004 * dt;
      const drag = Math.pow(.955, dt); vx *= drag; vy *= drag; vz *= drag;
      if (vy < -.0032 * (.6 + fSize[i] * .4)) vy = -.0032 * (.6 + fSize[i] * .4);
      let x = fPos[j] + vx * dt, y = fPos[j + 1] + vy * dt, z = fPos[j + 2] + vz * dt;
      const d2 = x * x + y * y + z * z;
      if (d2 > lim) { const d = Math.sqrt(d2), k = .93 / d; x *= k; y *= k; z *= k; const nx = x / .93, ny = y / .93, nz = z / .93, dot = vx * nx + vy * ny + vz * nz; if (dot > 0) { vx -= 1.5 * dot * nx; vy -= 1.5 * dot * ny; vz -= 1.5 * dot * nz; } }
      const g = groundH(x, z);
      if (y < g + .004 && vy <= 0) { y = g + .004; vx = vy = vz = 0; fRest[i] = 1; }
      fPos[j] = x; fPos[j + 1] = y; fPos[j + 2] = z; fVel[j] = vx; fVel[j + 1] = vy; fVel[j + 2] = vz;
    }
    fGeo.attributes.position.needsUpdate = true;
  }

  /* ---------- post processing ---------- */
  let composer = null, bloom = null;
  function setupComposer() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier === 'high' ? 4 : 2 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .45, .5, .97);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  function applyTier() {
    const dpr = Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : tier === 'medium' ? 1.5 : 1);
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = tier !== 'low';
    key.castShadow = tier !== 'low';
    glass.material = tier === 'low' ? glassLow : glassHigh;
    flakeCount = tier === 'high' ? 2400 : tier === 'medium' ? 1500 : 800;
    fGeo.setDrawRange(0, flakeCount);
    if (tier !== 'low' && !composer) setupComposer();
    scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }

  /* ---------- sizing / camera ---------- */
  const camTarget = new THREE.Vector3(0, -.24, 0);
  const camFar = new THREE.Vector3(0, .7, 6), camNear = new THREE.Vector3(0, .3, 1.6), lookNear = new THREE.Vector3(0, -.2, .15);
  let zoom = params.has('closeup') ? 1 : 0, zoomT = zoom;
  const _p = new THREE.Vector3(), _l = new THREE.Vector3();
  function placeCamera() {
    const e = zoomT * zoomT * (3 - 2 * zoomT);
    camNear.z = 1.6 / Math.min(1, camera.aspect * 1.1) ;
    _p.lerpVectors(camFar, camNear, e); _l.lerpVectors(camTarget, lookNear, e);
    camera.position.copy(_p); camera.lookAt(_l);
  }
  function resize() {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // fit a 2.9 x 2.7 box (globe + base) with a little air
    const vfov = camera.fov * Math.PI / 180;
    const needH = 2.6, needW = 2.45;
    const dH = needH / 2 / Math.tan(vfov / 2), dW = needW / 2 / Math.tan(vfov / 2) / camera.aspect;
    const d = Math.max(dH, dW) + .35;
    camFar.set(0, .7, d);
    placeCamera();
    camera.updateProjectionMatrix();
    fMat.uniforms.uScale.value = h * renderer.getPixelRatio();
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  }
  new ResizeObserver(resize).observe(canvas);

  /* ---------- drag to turn, tap to shake ---------- */
  let spin = 0, spinV = 0, dragging = false, lastX = 0, downX = 0, downY = 0, downT = 0;
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = downX = e.clientX; downY = e.clientY; downT = performance.now(); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; spinV = dx * .008; spin += spinV; });
  const up = e => {
    if (!dragging) return; dragging = false;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved < 10 && performance.now() - downT < 600) opts.onTap && opts.onTap();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => dragging = false);

  /* ---------- state from the outside ---------- */
  let nightMe = false, nightHer = false, finished = false, litCount = 0;
  let wob = 0, wobT = 0;
  function shake(s = 1) { stir(s); wob = Math.min(1.4, wob + .9 * s); wobT = 0; }

  /* ---------- loop + adaptive quality ---------- */
  let last = performance.now(), frames = 0, acc = 0, checks = 0;
  const clock0 = performance.now();
  function frame(now) {
    const dtms = Math.min(80, now - last); last = now;
    const dt = dtms / 16.67, t = (now - clock0) / 1000;

    // adaptive quality: measure the first few seconds, step down if slow
    if (checks < 3 && t > 1) {
      frames++; acc += dtms;
      if (frames === 90) {
        const avg = acc / frames; frames = 0; acc = 0; checks++;
        if (avg > 30 && tier !== 'low' && !params.get('quality')) { tier = tier === 'high' ? 'medium' : 'low'; applyTier(); }
      }
    }

    stepSnow(dt, t);
    if (zoomT !== zoom) { zoomT += Math.sign(zoom - zoomT) * Math.min(Math.abs(zoom - zoomT), .025 * dt); placeCamera(); }
    fMat.uniforms.uTime.value = t;

    if (!dragging) { spinV *= Math.pow(.93, dt); spin += spinV * dt; }
    inner.rotation.y = spin;
    // the base and glass don't turn with the scene, only the scene inside spins
    wobT += dtms / 1000; wob *= Math.pow(.965, dt);
    globe.rotation.z = Math.sin(wobT * 14) * .05 * wob;
    globe.position.x = Math.sin(wobT * 14 + 1) * .04 * wob;

    // sky bodies + windows
    for (const k of ['me', 'her']) {
      const b = bodies[k], night = k === 'me' ? nightMe : nightHer;
      b.sun.visible = !night; b.moon.visible = night;
      b.g.position.y = .5 + Math.sin(t * .6 + (k === 'me' ? 0 : 2)) * .015;
      const on = night || finished;
      windowMats[k].forEach(m => { m.emissiveIntensity += ((on ? 2.2 : .15) - m.emissiveIntensity) * .08; });
    }
    parolMat.emissiveIntensity = (nightMe || finished ? 2.4 : 1.1) + Math.sin(t * 3) * .25;
    parolLight.intensity = nightMe || finished ? .35 : .08;

    bulbs.forEach((b, i) => {
      b.target = i < litCount ? (finished ? (Math.sin(t * 3.4 + i * 1.7) > -.3 ? 3.2 : .5) : 2.6) : 0;
      b.cur += (b.target - b.cur) * .12; b.mat.emissiveIntensity = b.cur;
      b.mat.color.setHex(b.cur > .3 ? 0xffffff : 0x333333);
    });
    if (finished) {
      heart.visible = true;
      const s = Math.min(1, heart.scale.x + .02 * dt);
      heart.scale.setScalar(s);
      heart.rotation.y = Math.sin(t * 1.2) * .5;
      heart.position.y = lightCurve.getPoint(.5).y + .2 + Math.sin(t * 2) * .015;
    } else { heart.visible = false; heart.scale.setScalar(.001); }

    smoke.forEach(sp => {
      const p = (sp.p + t * .12) % 1;
      sp.s.position.set(chimneyTop.x + Math.sin(p * 5 + sp.p * 9) * .02 + p * .05, chimneyTop.y + p * .3, chimneyTop.z);
      const sc = .03 + p * .08; sp.s.scale.set(sc, sc, 1); sp.s.material.opacity = .35 * (1 - p);
    });

    if (composer && tier !== 'low') composer.render(); else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  canvas.style.transition = 'opacity .8s ease'; canvas.style.opacity = '0';
  const reveal = () => { canvas.style.opacity = '1'; };
  manager.onLoad = reveal; setTimeout(reveal, 7000);
  applyTier();
  requestAnimationFrame(frame);

  return {
    shake, stir,
    setLights(n, total) { if (bulbs.length !== total) buildBulbs(total); litCount = n; },
    setFinished(v) { finished = v; },
    setZoom(v) { zoom = v ? 1 : 0; },
    setNight(me, her) { nightMe = me; nightHer = her; },
    setPlaques(me, her) { setPlaque('me', me); setPlaque('her', her); },
    get tier() { return tier; },
  };
}
