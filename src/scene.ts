import * as THREE from 'three';

/* ═══ MATERIALS — Plastilina / Clay look ═══ */
// Create a 3-tone gradient texture for toon shading
const toonTex = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 1;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#555'; ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = '#aaa'; ctx.fillRect(1, 0, 1, 1);
  ctx.fillStyle = '#ddd'; ctx.fillRect(2, 0, 1, 1);
  ctx.fillStyle = '#fff'; ctx.fillRect(3, 0, 1, 1);
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter;
  return t;
})();
function clay(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonTex });
}
const eggM     = clay(0xf0d8a8);
const skinM    = clay(0xf0c8a0);
const browM    = clay(0x2a1a0a);
const bladeM   = new THREE.MeshPhongMaterial({ color: 0xeeeef4, shininess: 200, specular: new THREE.Color(0xffffff) });
const guardM   = clay(0xc4a030);
const bootM    = clay(0x5c3a1e);
const hatM     = clay(0x3a2a1a);
const plumeM   = clay(0xdd2222);
const whiteM   = clay(0xffffff);
const redM     = clay(0xcc3333);
const yellowM  = new THREE.MeshPhongMaterial({ color: 0xffdd00, emissive: 0xffaa00, emissiveIntensity: 1.3, transparent: true, opacity: 0.90 });
const targetM  = new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.0, side: THREE.DoubleSide });

export interface Enemy {
  root: THREE.Group; bodyGrp: THREE.Group; headGrp: THREE.Group;
  swordHand: THREE.Group; leftHand: THREE.Group;
  blade: THREE.Mesh; bladeTip: THREE.Mesh;
  footL: THREE.Mesh; footR: THREE.Mesh; target: THREE.Mesh;
  eyeL: THREE.Mesh; eyeR: THREE.Mesh;
  pupilL: THREE.Mesh; pupilR: THREE.Mesh;
  browL: THREE.Mesh; browR: THREE.Mesh; mouth: THREE.Object3D;
  // X-eyes for death (hidden by default)
  xEyeL: THREE.Group; xEyeR: THREE.Group;
}

export function createEnemy(): Enemy {
  const root = new THREE.Group();
  const bodyGrp = new THREE.Group();

  // Egg body
  const eggGeo = new THREE.SphereGeometry(0.38, 16, 12);
  eggGeo.scale(1, 1.15, 0.88);
  bodyGrp.add(new THREE.Mesh(eggGeo, eggM));

  // ─── FACE (all flat, painted on surface z≈0.335) ───

  // Eye whites
  const eyeGeo = new THREE.CircleGeometry(0.060, 12);
  const eyeL = new THREE.Mesh(eyeGeo, whiteM);
  eyeL.position.set(-0.10, 0.08, 0.335); bodyGrp.add(eyeL);
  const eyeR = new THREE.Mesh(eyeGeo, whiteM);
  eyeR.position.set(0.10, 0.08, 0.335); bodyGrp.add(eyeR);

  // Pupils
  const pupGeo = new THREE.CircleGeometry(0.028, 10);
  const pupMat = new THREE.MeshPhongMaterial({ color: 0x1a0800 });
  const pupilL = new THREE.Mesh(pupGeo, pupMat);
  pupilL.position.set(-0.10, 0.08, 0.337); bodyGrp.add(pupilL);
  const pupilR = new THREE.Mesh(pupGeo, pupMat);
  pupilR.position.set(0.10, 0.08, 0.337); bodyGrp.add(pupilR);

  // Eye shine
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.009, 6), whiteM);
    sh.position.set(sx * 0.10 + 0.015, 0.10, 0.338); bodyGrp.add(sh);
  }

  // Eyebrows
  const browGeo = new THREE.BoxGeometry(0.070, 0.012, 0.002);
  const browL = new THREE.Mesh(browGeo, browM);
  browL.position.set(-0.10, 0.155, 0.336); browL.rotation.z = 0.08; bodyGrp.add(browL);
  const browR = new THREE.Mesh(browGeo, browM);
  browR.position.set(0.10, 0.155, 0.336); browR.rotation.z = -0.08; bodyGrp.add(browR);

  // Nose — small bump
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), skinM);
  nose.position.set(0, -0.01, 0.34); bodyGrp.add(nose);

  // Mouth ( --- ) — center bar + two parenthesis arcs
  const mouthGrp = new THREE.Group();
  // Center bar ---
  const mBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.010, 0.002), browM);
  mouthGrp.add(mBar);
  // Left (
  const mL = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 4, 6, Math.PI), browM);
  mL.position.set(-0.045, 0, 0); mL.rotation.z = Math.PI / 2;
  mouthGrp.add(mL);
  // Right )
  const mR = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 4, 6, Math.PI), browM);
  mR.position.set(0.045, 0, 0); mR.rotation.z = -Math.PI / 2;
  mouthGrp.add(mR);
  mouthGrp.position.set(0, -0.055, 0.336);
  bodyGrp.add(mouthGrp);
  const mouth = mouthGrp; // reference for expressions

  // X-eyes for death (two crossed lines per eye, hidden)
  const xMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  function makeX() {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.001), xMat);
    a.rotation.z = Math.PI / 4; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.001), xMat);
    b.rotation.z = -Math.PI / 4; g.add(b);
    g.visible = false;
    return g;
  }
  const xEyeL = makeX(); xEyeL.position.set(-0.10, 0.08, 0.339); bodyGrp.add(xEyeL);
  const xEyeR = makeX(); xEyeR.position.set(0.10, 0.08, 0.339); bodyGrp.add(xEyeR);

  bodyGrp.position.y = 0.50;
  root.add(bodyGrp);

  // ─── HAT ───
  const headGrp = new THREE.Group();
  const brimMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.018, 14), hatM);
  headGrp.add(brimMesh);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 8), hatM);
  crown.position.y = 0.055; headGrp.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.020, 8), redM);
  band.position.y = 0.012; headGrp.add(band);
  const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.004, 0.22, 4), plumeM);
  plume.position.set(0.13, 0.16, -0.02); plume.rotation.z = -0.35; headGrp.add(plume);
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.020, 5, 4), plumeM);
  puff.position.set(0.18, 0.27, -0.02); headGrp.add(puff);
  headGrp.position.y = 0.95;
  root.add(headGrp);

  // ─── FEET ───
  const bootGeo = new THREE.SphereGeometry(0.050, 7, 5);
  const footL = new THREE.Mesh(bootGeo, bootM);
  footL.position.set(-0.10, 0.05, 0.03); footL.scale.set(0.85, 0.50, 1.2); root.add(footL);
  const footR = new THREE.Mesh(bootGeo, bootM);
  footR.position.set(0.10, 0.05, 0.03); footR.scale.set(0.85, 0.50, 1.2); root.add(footR);

  // ─── SWORD HAND (clean white glove + rapier) ───
  const swordHand = new THREE.Group();
  // Glove — simple sphere
  const glove = new THREE.Mesh(new THREE.SphereGeometry(0.040, 8, 6), whiteM);
  swordHand.add(glove);

  // Rapier — hand grips the GRIP, blade extends UP from guard
  const swordGrp = new THREE.Group();
  // Grip (where the hand holds) — at origin of group
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5),
    new THREE.MeshPhongMaterial({ color: 0x2a1508 }));
  swordGrp.add(grip);
  // Guard disc — above the grip
  const guardDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.007, 8), guardM);
  guardDisc.rotation.x = Math.PI / 2;
  guardDisc.position.y = 0.038; swordGrp.add(guardDisc);
  // Blade — extends UP from the guard
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.55, 0.003), bladeM);
  blade.position.y = 0.32; swordGrp.add(blade);
  // Tip — top of blade
  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.005, 0.05, 4), bladeM);
  bladeTip.position.y = 0.62; swordGrp.add(bladeTip);
  // Pommel — below grip
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.010, 5, 4), guardM);
  pommel.position.y = -0.038; swordGrp.add(pommel);

  // Position sword so grip is AT the hand center (y=0)
  swordGrp.position.y = 0;
  swordHand.add(swordGrp);
  swordHand.position.set(0.42, 0.50, 0.15);
  root.add(swordHand);

  // ─── LEFT HAND (empty glove) ───
  const leftHand = new THREE.Group();
  const glove2 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), whiteM);
  leftHand.add(glove2);
  leftHand.position.set(-0.38, 0.38, -0.06);
  leftHand.rotation.set(-0.3, 0.2, 0.15);
  root.add(leftHand);

  // ─── TARGET ───
  const target = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.18, 24), targetM);
  target.position.set(0, 0.50, 0.35); root.add(target);

  root.position.y = -0.10;
  return { root, bodyGrp, headGrp, swordHand, leftHand, blade, bladeTip, footL, footR, target,
    eyeL, eyeR, pupilL, pupilR, browL, browR, mouth, xEyeL, xEyeR };
}

export function setSwordGlow(e: Enemy, on: boolean) { e.blade.material = on ? yellowM : bladeM; e.bladeTip.material = on ? yellowM : bladeM; }
export function setTargetVisible(e: Enemy, v: number) { (e.target.material as THREE.MeshBasicMaterial).opacity = v; }
export function setDeathEyes(e: Enemy, on: boolean) {
  e.xEyeL.visible = on; e.xEyeR.visible = on;
  e.pupilL.visible = !on; e.pupilR.visible = !on;
}

/* ═══ SCENE ═══ */
export function createScene(canvas: HTMLCanvasElement) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.shadowMap.enabled = false; r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.3;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x1a1210, 0.025);
  const camera = new THREE.PerspectiveCamera(50, 9 / 16, 0.1, 50);
  camera.position.set(0, 0.65, 2.4);
  camera.lookAt(0, 0.50, 0);
  // Bright ambient
  scene.add(new THREE.AmbientLight(0x554430, 1.0));
  // Strong key light — warm
  const key = new THREE.DirectionalLight(0xffc870, 1.8);
  key.position.set(1, 3, 3); scene.add(key);
  // Fill — cool blue from left
  const fill = new THREE.DirectionalLight(0x6688cc, 0.5);
  fill.position.set(-2, 2, 1); scene.add(fill);
  // Rim — warm back
  const rim = new THREE.DirectionalLight(0xff8844, 0.6);
  rim.position.set(0, 2, -3); scene.add(rim);
  // Front fill — so the egg face is well lit
  const front = new THREE.DirectionalLight(0xffe8cc, 0.7);
  front.position.set(0, 1, 4); scene.add(front);
  // Floor — lighter stone
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshPhongMaterial({ color: 0x2a2018, shininess: 8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.10; scene.add(floor);
  // Wall — lighter
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshPhongMaterial({ color: 0x221a14, shininess: 3 }));
  wall.position.set(0, 2.5, -3.5); scene.add(wall);
  const cm = new THREE.MeshPhongMaterial({ color: 0x241c14, shininess: 3 });
  for (const x of [-1.9, 1.9]) for (const z of [-2.5, 0, 2]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 4, 7), cm); c.position.set(x, 1.9, z); scene.add(c); }
  const fm = new THREE.MeshBasicMaterial({ color: 0xff6622, transparent: true, opacity: 0.7 });
  for (const x of [-1.2, 1.2]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 4), fm); f.position.set(x, 2.2, -1); scene.add(f); }
  const t1 = new THREE.PointLight(0xff7733, 1.8, 7); t1.position.set(-1.2, 2.4, -1); scene.add(t1);
  const t2 = new THREE.PointLight(0xff7733, 1.8, 7); t2.position.set(1.2, 2.4, -1); scene.add(t2);
  return { renderer: r, scene, camera, t1, t2 };
}

/* ═══ SPARKS ═══ */
export function createSparks(scene: THREE.Scene, pos: THREE.Vector3, color = 0xffdd44) {
  const N = 10; const geo = new THREE.BufferGeometry();
  const p = new Float32Array(N * 3); const v: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) { p[i*3]=pos.x; p[i*3+1]=pos.y; p[i*3+2]=pos.z;
    v.push(new THREE.Vector3((Math.random()-.5)*3, Math.random()*2.5+1, (Math.random()-.5)*2)); }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({ color, size: 0.04, transparent: true, opacity: 1 });
  const pts = new THREE.Points(geo, mat); scene.add(pts); let life = 1;
  return (dt: number) => { life -= dt * 3; if (life <= 0) { scene.remove(pts); geo.dispose(); mat.dispose(); return false; }
    const a = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) { a.setX(i, a.getX(i)+v[i].x*dt); a.setY(i, a.getY(i)+v[i].y*dt); a.setZ(i, a.getZ(i)+v[i].z*dt); v[i].y -= 9*dt; }
    a.needsUpdate = true; mat.opacity = life; return true; };
}
