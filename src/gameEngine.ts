import * as THREE from 'three';
import { createScene, createEnemy, setSwordGlow, setTargetVisible, setDeathEyes, createSparks, type Enemy } from './scene';
import { playClash, playDamage, playSlash, playVictory, playBlock, playGameOver } from './audio';

export type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
export interface GameCallbacks {
  onState: (s: GameState) => void;
  onPlayerHP: (hp: number) => void;
  onEnemyHP: (hp: number) => void;
  onGuard: (g: number) => void;
  onDuels: (d: number) => void;
  onShake: () => void;
  onClash: (x: number, y: number) => void;
  onCombo: (c: number) => void;
  onLevel: (l: number) => void;
  onHint: (msg: string) => void;
}

/* ── Swing definitions with MID control point for curved arcs ── */
interface Swing {
  sx: number; sy: number; sr: number;  // start
  mx: number; my: number; mr: number;  // mid (apex of the arc)
  ex: number; ey: number; er: number;  // end
  mz: number; // how far toward camera at apex (arc height)
}
const SWINGS: Swing[] = [
  // Tajo — high right to low left (stays on-screen)
  { sx:.55, sy:1.05, sr:-.90,  mx:.08, my:.70, mr:-.05,  ex:-.30, ey:.25, er:.70,  mz:.40 },
  // Revés — high left to low right
  { sx:-.25, sy:1.05, sr:.90,  mx:.08, my:.70, mr:.05,   ex:.55, ey:.25, er:-.70,  mz:.40 },
  // Corte horizontal R→L
  { sx:.60, sy:.65, sr:-.50,   mx:.08, my:.70, mr:0,     ex:-.28, ey:.55, er:.50,  mz:.45 },
  // Corte horizontal L→R
  { sx:-.22, sy:.55, sr:.50,   mx:.08, my:.70, mr:0,     ex:.60, ey:.65, er:-.50,  mz:.45 },
  // Estocada — thrust toward camera
  { sx:.30, sy:.80, sr:-.08,   mx:.15, my:.62, mr:-.04,  ex:.05, ey:.48, er:-.02,  mz:.35 },
];

/* Quadratic bezier helper */
function qBez(a: number, b: number, c: number, t: number) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

type Phase = 'entering' | 'idle' | 'feint' | 'windup' | 'swinging' | 'clashed'
  | 'guardBroken' | 'estocada' | 'recovering' | 'dying';
interface Pt { x: number; y: number; t: number; }

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private t1!: THREE.PointLight;
  private t2!: THREE.PointLight;
  private enemy!: Enemy;
  private cb: GameCallbacks;

  private state: GameState = 'menu';
  private pHP = 5; private eHP = 5; private eMaxHP = 5;
  private guard = 3; private duels = 0; private combo = 0; private level = 1;

  private phase: Phase = 'idle';
  private phaseT = 0; private cooldown = 0; private swIdx = 0; private blocked = false;
  private windupDur = .80; private swingDur = .70;

  private touching = false;
  private tx = 0; private ty = 0; private ptx = 0; private pty = 0;
  private dragDist = 0; private touchT0 = 0; private tapDone = false;

  private trail: Pt[] = [];
  private eTrail: Pt[] = [];
  private tCanvas!: HTMLCanvasElement;
  private tCtx!: CanvasRenderingContext2D;

  private sparks: ((dt: number) => boolean)[] = [];
  private clock = new THREE.Clock();
  private raf = 0;
  private camBase = new THREE.Vector3(0, .85, 2.8);
  private camShake = 0;

  showPlayerSword = true;
  private pSword!: THREE.Group;

  // Estocada thrust animation
  private thrustT = 0;

  constructor(canvas: HTMLCanvasElement, cb: GameCallbacks) {
    this.canvas = canvas; this.cb = cb; this.init();
  }

  private init() {
    const s = createScene(this.canvas);
    this.renderer = s.renderer; this.scene = s.scene; this.camera = s.camera;
    this.t1 = s.t1; this.t2 = s.t2;
    this.enemy = createEnemy();
    this.scene.add(this.enemy.root);

    // Player sword — normal vertical orientation (blade up Y), guard at bottom
    this.pSword = new THREE.Group();
    const bm = new THREE.MeshPhongMaterial({ color: 0xd0d0d4, shininess: 120, specular: new THREE.Color(0xffffff) });
    const gm = new THREE.MeshPhongMaterial({ color: 0x6b5010, shininess: 45 });
    // Blade (extends up +Y)
    const pb = new THREE.Mesh(new THREE.BoxGeometry(.009, .44, .003), bm);
    pb.position.set(0, .22, 0); this.pSword.add(pb);
    // Tip (cone pointing up)
    const pt2 = new THREE.Mesh(new THREE.ConeGeometry(.005, .05, 4), bm);
    pt2.position.set(0, .47, 0); this.pSword.add(pt2);
    // Guard ring
    const pg = new THREE.Mesh(new THREE.TorusGeometry(.028, .004, 5, 8), gm);
    pg.rotation.x = Math.PI / 2; this.pSword.add(pg);
    // Grip (below guard)
    const pgr = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .06, 5),
      new THREE.MeshPhongMaterial({ color: 0x1a0e04 }));
    pgr.position.set(0, -.04, 0); this.pSword.add(pgr);
    const pp = new THREE.Mesh(new THREE.SphereGeometry(.009, 4, 4), gm);
    pp.position.set(0, -.07, 0); this.pSword.add(pp);
    this.pSword.position.set(.14, -.18, -.55);
    this.pSword.rotation.z = .15;
    this.camera.add(this.pSword);
    this.scene.add(this.camera);

    this.tCanvas = document.createElement('canvas');
    this.tCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5;';
    this.canvas.parentElement?.appendChild(this.tCanvas);
    this.tCtx = this.tCanvas.getContext('2d')!;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.clock.start(); this.loop();
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.tCanvas.width = w * dpr; this.tCanvas.height = h * dpr;
    this.tCanvas.style.width = w + 'px'; this.tCanvas.style.height = h + 'px';
  }

  startGame() {
    this.state = 'playing';
    this.pHP = 3; this.eMaxHP = 3; this.eHP = 3; this.guard = 3;
    this.duels = 0; this.combo = 0; this.level = 1;
    this.phase = 'entering'; this.phaseT = 0; this.cooldown = 1;
    this.enemy.root.position.set(0, -.10, -4);
    this.enemy.root.rotation.set(0, 0, 0);
    this.blocked = false; this.camShake = 0; this.eTrail = []; this.thrustT = 0;
    this.setDiff(); this.notifyAll();
    this.cb.onState('playing'); this.cb.onHint('¡En guardia!');
    setTargetVisible(this.enemy, 0); setDeathEyes(this.enemy, false);
  }
  pause() { if (this.state === 'playing') { this.state = 'paused'; this.cb.onState('paused'); } }
  resume() { if (this.state === 'paused') { this.state = 'playing'; this.cb.onState('playing'); this.clock.getDelta(); } }
  getDuels() { return this.duels; }
  toggleSword() { this.showPlayerSword = !this.showPlayerSword; this.pSword.visible = this.showPlayerSword; return this.showPlayerSword; }

  private setDiff() {
    this.windupDur = Math.max(.28, .80 - this.level * .03);
    this.swingDur = Math.max(.26, .70 - this.level * .025);
  }
  private notifyAll() {
    this.cb.onPlayerHP(this.pHP); this.cb.onEnemyHP(this.eHP);
    this.cb.onGuard(this.guard); this.cb.onDuels(this.duels);
    this.cb.onCombo(this.combo); this.cb.onLevel(this.level);
  }

  /* ── INPUT ── */
  /** Convert viewport coords to local canvas coords */
  private toLocal(vx: number, vy: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [vx - r.left, vy - r.top];
  }

  onInteractStart(vx: number, vy: number) {
    const [x, y] = this.toLocal(vx, vy);
    this.touching = true; this.tx = x; this.ty = y; this.ptx = x; this.pty = y;
    this.dragDist = 0; this.touchT0 = performance.now(); this.tapDone = false;
  }
  onInteractMove(vx: number, vy: number) {
    if (!this.touching) return;
    const [x, y] = this.toLocal(vx, vy);
    const dx = x - this.ptx, dy = y - this.pty;
    this.dragDist += Math.sqrt(dx * dx + dy * dy);
    this.ptx = x; this.pty = y; this.tx = x; this.ty = y;
    this.trail.push({ x, y, t: performance.now() });
    if (this.state === 'playing' && this.phase === 'swinging' && !this.blocked && this.dragDist > 18)
      this.checkHit();
  }
  onInteractEnd() {
    if (this.touching && !this.tapDone) {
      if (performance.now() - this.touchT0 < 260 && this.dragDist < 22) this.handleTap();
    }
    this.touching = false; this.dragDist = 0;
  }

  /* ── Hit detection ── */
  private checkHit() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const hitR = Math.max(72, Math.min(w, h) * .16);
    const hitR2 = hitR * hitR;
    const v = new THREE.Vector3();
    this.enemy.bladeTip.getWorldPosition(v); v.project(this.camera);
    const bx = (v.x * .5 + .5) * w, by = (-v.y * .5 + .5) * h;
    this.enemy.blade.getWorldPosition(v); v.project(this.camera);
    const gx = (v.x * .5 + .5) * w, gy = (-v.y * .5 + .5) * h;
    const mx = (bx + gx) / 2, my = (by + gy) / 2;

    let dx = this.tx - mx, dy = this.ty - my;
    if (dx * dx + dy * dy < hitR2) { this.handleParry(); return; }
    const now = performance.now();
    for (let i = this.trail.length - 1; i >= Math.max(0, this.trail.length - 10); i--) {
      const p = this.trail[i]; if (now - p.t > 140) break;
      dx = p.x - mx; dy = p.y - my;
      if (dx * dx + dy * dy < hitR2) { this.handleParry(); return; }
    }
    const tr2 = (hitR * .85) * (hitR * .85);
    for (let i = this.eTrail.length - 1; i >= Math.max(0, this.eTrail.length - 15); i--) {
      const p = this.eTrail[i]; if (now - p.t > 250) break;
      dx = this.tx - p.x; dy = this.ty - p.y;
      if (dx * dx + dy * dy < tr2) { this.handleParry(); return; }
    }
  }

  /* ── TAP = ESTOCADA ── */
  private handleTap() {
    if (this.state !== 'playing') return;
    this.tapDone = true;
    if (this.phase !== 'guardBroken') return;
    const v = new THREE.Vector3();
    this.enemy.target.getWorldPosition(v); v.project(this.camera);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const sx = (v.x * .5 + .5) * w, sy = (-v.y * .5 + .5) * h;
    const dx = this.tx - sx, dy = this.ty - sy;
    const r = Math.max(68, Math.min(w, h) * .16);
    if (dx * dx + dy * dy < r * r) {
      // Start estocada animation
      this.eHP--; this.cb.onEnemyHP(this.eHP);
      this.combo++; this.cb.onCombo(this.combo);
      playSlash(); this.camShake = 0.10;
      setTargetVisible(this.enemy, 0);
      this.thrustT = 1.0; // start player sword thrust
      this.phase = 'estocada';
      this.phaseT = 0.65; // duration of the estocada reaction
      // Sparks on impact (delayed slightly would be ideal but we fire now)
      for (let i = 0; i < 5; i++)
        this.sparks.push(createSparks(this.scene,
          new THREE.Vector3((Math.random() - .5) * .25, .45 + Math.random() * .35,
            this.enemy.root.position.z + .25), 0xff3311));
      this.cb.onClash(w * .5, h * .42);
    }
  }

  private handleParry() {
    this.blocked = true; this.guard--; this.cb.onGuard(this.guard);
    this.combo++; this.cb.onCombo(this.combo);
    playClash(); playBlock(); this.camShake = .06;
    setSwordGlow(this.enemy, false); this.eTrail = [];
    this.sparks.push(createSparks(this.scene,
      new THREE.Vector3(this.enemy.swordHand.position.x * .5, this.enemy.swordHand.position.y, .3)));
    this.cb.onClash(this.canvas.clientWidth * .5, this.canvas.clientHeight * .4);
    if (this.guard <= 0) {
      this.phase = 'guardBroken'; this.phaseT = 2.8;
      setTargetVisible(this.enemy, .6); this.cb.onHint('¡GUARDIA ROTA! ¡Toca para estocar!');
    } else {
      this.phase = 'clashed'; this.phaseT = .4;
      this.cb.onHint(`¡Parada! ${3 - this.guard}/3`);
    }
  }

  private hitPlayer() {
    this.pHP--; this.combo = 0; this.cb.onPlayerHP(this.pHP); this.cb.onCombo(0);
    this.cb.onShake(); this.camShake = .15; playDamage(); this.cb.onHint(''); this.eTrail = [];
    if (this.pHP <= 0) { this.state = 'gameover'; playGameOver(); this.cb.onState('gameover'); }
  }

  private spawnNext() {
    this.level++; this.eMaxHP = Math.min(3 + Math.floor(this.level / 3), 6);
    this.eHP = this.eMaxHP; this.guard = 3;
    this.phase = 'entering'; this.phaseT = 0;
    this.enemy.root.position.set(0, -.10, -4);
    this.enemy.root.rotation.set(0, 0, 0);
    this.setDiff(); this.cb.onEnemyHP(this.eHP); this.cb.onGuard(3);
    this.cb.onLevel(this.level); setTargetVisible(this.enemy, 0); setDeathEyes(this.enemy, false);
    this.cb.onHint(`¡Nuevo rival! Nivel ${this.level}`);
  }

  /* ════════ LOOP ════════ */
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), .05);
    const t = this.clock.elapsedTime;
    this.t1.intensity = 1.3 + Math.sin(t * 8.3) * .35 + Math.sin(t * 13.7) * .2;
    this.t2.intensity = 1.3 + Math.sin(t * 9.1 + 1) * .35 + Math.sin(t * 12.3 + 2) * .2;

    if (this.state === 'playing') this.update(dt, t);
    else this.idle(t);

    this.sparks = this.sparks.filter(fn => fn(dt));

    // Player sword — follows touch + thrust animation
    if (this.thrustT > 0) {
      // ESTOCADA: sword tips forward, lunges, then returns
      this.thrustT -= dt * 2.8;
      if (this.thrustT < 0) this.thrustT = 0;
      const tp = 1 - this.thrustT; // 0→1

      if (tp < .20) {
        // Phase 1: TIP FORWARD — rotate blade to point at enemy (0→0.20)
        const r = tp / .20;
        this.pSword.rotation.x = -r * (Math.PI / 2);
        this.pSword.rotation.z = .15 * (1 - r);
        this.pSword.position.x = .14 - r * .08;
        this.pSword.position.y = -.18 + r * .10;
        this.pSword.position.z = -.55;
      } else if (tp < .45) {
        // Phase 2: STAB — fast lunge forward (0.20→0.45)
        const s = (tp - .20) / .25;
        const eased = s * s * (3 - 2 * s); // smoothstep
        this.pSword.rotation.x = -Math.PI / 2;
        this.pSword.rotation.z = 0;
        this.pSword.position.x = .06;
        this.pSword.position.y = -.08;
        this.pSword.position.z = -.55 - eased * .45; // deep thrust
      } else {
        // Phase 3: RETRACT — pull back and return to vertical (0.45→1.0)
        const r = (tp - .45) / .55;
        const eased = r * r;
        this.pSword.rotation.x = -(Math.PI / 2) * (1 - eased);
        this.pSword.rotation.z = .15 * eased;
        this.pSword.position.x = .06 + (.14 - .06) * eased;
        this.pSword.position.y = -.08 + (-.18 + .08) * eased;
        this.pSword.position.z = -1.0 + (.55) * eased; // returns from deep
      }
    } else if (this.touching && this.state === 'playing' && this.showPlayerSword) {
      // Normal — sword stays vertical, follows finger for blocking
      const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
      const nx = (this.tx / w - .5) * 2, ny = -(this.ty / h - .5) * 2;
      const ps = this.pSword.position;
      ps.x += (nx * .20 - ps.x) * .25;
      ps.y += (ny * .14 - .18 - ps.y) * .25;
      ps.z += (-.55 - ps.z) * .12;
      this.pSword.rotation.z += (-nx * .30 - this.pSword.rotation.z) * .18;
      this.pSword.rotation.x += (0 - this.pSword.rotation.x) * .15;
    } else {
      // Rest position — vertical, slightly tilted
      const ps = this.pSword.position;
      ps.x += (.14 - ps.x) * .05;
      ps.y += (-.18 - ps.y) * .05;
      ps.z += (-.55 - ps.z) * .06;
      this.pSword.rotation.z += (.15 - this.pSword.rotation.z) * .05;
      this.pSword.rotation.x += (0 - this.pSword.rotation.x) * .05;
    }

    if (this.camShake > .001) {
      this.camShake *= .86;
      this.camera.position.set(
        this.camBase.x + (Math.random() - .5) * this.camShake,
        this.camBase.y + (Math.random() - .5) * this.camShake * .5,
        this.camBase.z);
    } else { this.camShake = 0; this.camera.position.copy(this.camBase); }

    this.renderer.render(this.scene, this.camera);
    this.drawTrails();
  };

  private recETrail() {
    const v = new THREE.Vector3();
    this.enemy.bladeTip.getWorldPosition(v); v.project(this.camera);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    this.eTrail.push({ x: (v.x * .5 + .5) * w, y: (-v.y * .5 + .5) * h, t: performance.now() });
  }

  private drawTrails() {
    const ctx = this.tCtx, dpr = Math.min(window.devicePixelRatio, 2);
    ctx.clearRect(0, 0, this.tCanvas.width, this.tCanvas.height);
    const now = performance.now();
    this.trail = this.trail.filter(p => now - p.t < 160);
    this.eTrail = this.eTrail.filter(p => now - p.t < 320);

    // Player trail: WHITE normally, RED during estocada thrust
    if (this.thrustT > 0) {
      this.drawL(ctx, this.trail, dpr, now, 160, [255, 80, 50], [255, 40, 30], 10, .85, .55);
    } else {
      this.drawL(ctx, this.trail, dpr, now, 160, [255, 255, 255], [200, 220, 255], 8, .80, .50);
    }

    // Enemy sword trail: BRIGHT GOLD, thick, very visible
    if (this.phase === 'swinging' || this.eTrail.length > 1)
      this.drawL(ctx, this.eTrail, dpr, now, 320, [255, 220, 60], [255, 200, 40], 16, .70, .45);
  }

  private drawL(ctx: CanvasRenderingContext2D, pts: Pt[], dpr: number, now: number,
    life: number, oc: number[], ic: number[], mw: number, oa: number, ia: number) {
    if (pts.length < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const a = Math.max(0, Math.min(1 - (now - p0.t) / life, 1 - (now - p1.t) / life));
      const lw = a * mw + 1;
      ctx.beginPath(); ctx.moveTo(p0.x * dpr, p0.y * dpr); ctx.lineTo(p1.x * dpr, p1.y * dpr);
      ctx.strokeStyle = `rgba(${oc[0]},${oc[1]},${oc[2]},${(a * oa).toFixed(2)})`;
      ctx.lineWidth = lw * dpr; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p0.x * dpr, p0.y * dpr); ctx.lineTo(p1.x * dpr, p1.y * dpr);
      ctx.strokeStyle = `rgba(${ic[0]},${ic[1]},${ic[2]},${(a * ia).toFixed(2)})`;
      ctx.lineWidth = lw * dpr * .3; ctx.stroke();
    }
  }

  /* ── Facial expressions ── */
  private face(mode: 'idle'|'angry'|'attack'|'hurt'|'dizzy', t: number) {
    const e = this.enemy;
    const pl = e.pupilL, pr = e.pupilR;
    const bl = e.browL, br = e.browR;
    // Base positions (match scene.ts)
    const px = 0.10, py = 0.08, pz = 0.337;
    const by = 0.16; void 0.336;

    switch (mode) {
      case 'idle':
        pl.position.set(-px + Math.sin(t * .7) * .008, py + Math.sin(t * .5) * .004, pz);
        pr.position.set(px + Math.sin(t * .7) * .008, py + Math.sin(t * .5) * .004, pz);
        bl.rotation.z = .10; br.rotation.z = -.10;
        bl.position.y = by; br.position.y = by;
        e.mouth.scale.setScalar(1);
        break;
      case 'angry':
        pl.position.set(-px, py, pz);
        pr.position.set(px, py, pz);
        bl.rotation.z = -.25; br.rotation.z = .25;
        bl.position.y = by - .02; br.position.y = by - .02;
        e.mouth.scale.set(.7, .7, 1);
        break;
      case 'attack':
        pl.position.set(-px, py + .02, pz);
        pr.position.set(px, py + .02, pz);
        pl.scale.set(1.2, 1.2, 1); pr.scale.set(1.2, 1.2, 1);
        bl.rotation.z = -.35; br.rotation.z = .35;
        bl.position.y = by - .03; br.position.y = by - .03;
        e.mouth.scale.set(1.3, 1.3, 1);
        break;
      case 'hurt':
        pl.scale.set(.6, .4, 1); pr.scale.set(.6, .4, 1);
        pl.position.set(-px, py - .01, pz);
        pr.position.set(px, py - .01, pz);
        bl.rotation.z = .30; br.rotation.z = -.30;
        bl.position.y = by - .01; br.position.y = by - .01;
        e.mouth.scale.set(.5, .5, 1);
        break;
      case 'dizzy': {
        const w = Math.sin(t * 10) * .015;
        pl.position.set(-px + w, py, pz);
        pr.position.set(px - w, py, pz);
        pl.scale.set(.8, .8, 1); pr.scale.set(.8, .8, 1);
        bl.rotation.z = Math.sin(t * 8) * .40;
        br.rotation.z = Math.sin(t * 8 + 1) * .40;
        bl.position.y = by; br.position.y = by;
        e.mouth.scale.set(.8, 1, 1);
        break;
      }
    }
    // Reset pupil scale
    if (mode !== 'attack' && mode !== 'hurt' && mode !== 'dizzy') {
      pl.scale.set(1, 1, 0.5); pr.scale.set(1, 1, 0.5);
    }
  }

  private idle(t: number) {
    const e = this.enemy;
    e.root.position.set(0, -.10, 0); e.root.rotation.y = 0;
    e.bodyGrp.rotation.set(0, Math.sin(t * .5) * .04, 0);
    e.bodyGrp.position.y = .50 + Math.sin(t * 1.2) * .015;
    e.headGrp.rotation.set(0, Math.sin(t * .6 + .5) * .04, Math.sin(t * .8) * .02);
    e.headGrp.position.y = .95 + Math.sin(t * 1.2) * .015;
    this.swordRest(t);
    e.leftHand.position.set(-.38, .38 + Math.sin(t * 1.3 + 1) * .02, -.06);
    e.leftHand.rotation.set(-.3, .2, .15);
    e.footL.position.y = .06; e.footR.position.y = .06;
    setSwordGlow(e, false); setTargetVisible(e, 0);
    this.face('idle', t);
  }

  /* ══════════ GAME UPDATE ══════════ */
  private update(dt: number, t: number) {
    const e = this.enemy;
    const bob = Math.sin(t * 1.5) * .010;
    e.bodyGrp.position.y = .50 + bob;
    e.headGrp.position.y = .95 + bob;
    e.leftHand.position.set(-.38 + Math.sin(t * 1.1 + 1) * .02, .38 + bob + Math.sin(t * 1.3 + 1) * .015, -.06);
    e.leftHand.rotation.set(-.3 + Math.sin(t * .8) * .05, .2, .15);
    e.footL.position.set(-.12, .06, .04 + Math.sin(t * 1.8) * .012);
    e.footR.position.set(.12, .06, .04 - Math.sin(t * 1.8) * .012);

    switch (this.phase) {
      case 'entering': {
        e.root.position.z += (0 - e.root.position.z) * .04;
        e.root.position.y = -.10;
        if (Math.abs(e.root.position.z) < .06) {
          e.root.position.z = 0; this.phase = 'idle';
          this.cooldown = .7 + Math.random() * .4;
        }
        this.swordRest(t);
        e.bodyGrp.rotation.set(0, 0, 0); e.headGrp.rotation.set(0, 0, 0); e.root.rotation.y = 0;
        setSwordGlow(e, false); setTargetVisible(e, 0);
        this.face('idle', t);
        break;
      }

      case 'idle': {
        this.cooldown -= dt;
        this.swordRest(t);
        e.bodyGrp.rotation.set(Math.sin(t * 1.2 + 2) * .02, Math.sin(t * .8) * .04, Math.sin(t * 1.5) * .01);
        e.headGrp.rotation.set(0, Math.sin(t * 1.0 + .5) * .06, 0);
        e.root.position.z = Math.sin(t * .9) * .04;
        e.root.rotation.y = Math.sin(t * .6) * .015;
        e.footL.position.z = .03 + Math.sin(t * 1.0) * .015;
        e.footR.position.z = .03 - Math.sin(t * 1.0) * .015;
        setSwordGlow(e, false); setTargetVisible(e, 0);
        this.face('idle', t);
        if (this.cooldown <= 0) {
          this.swIdx = Math.floor(Math.random() * SWINGS.length);
          this.phase = 'feint'; this.phaseT = 0.35; this.eTrail = [];
        }
        break;
      }

      /* ── FEINT — quick fake move to bait the player ── */
      case 'feint': {
        this.phaseT -= dt;
        const fp = 1 - this.phaseT / 0.35;
        const sh = e.swordHand;
        // Quick jab toward a random direction then pull back
        const fakeX = SWINGS[this.swIdx].sx * 0.4;
        const fakeY = SWINGS[this.swIdx].sy * 0.6 + 0.2;
        const pulse = Math.sin(fp * Math.PI); // 0→1→0
        sh.position.x += (.42 + fakeX * pulse - sh.position.x) * .20;
        sh.position.y += (.50 + (fakeY - .50) * pulse * .5 - sh.position.y) * .20;
        sh.position.z += (.15 + pulse * .08 - sh.position.z) * .15;
        sh.rotation.z += (-.3 + SWINGS[this.swIdx].sr * pulse * .3 - sh.rotation.z) * .15;
        // Body twitches
        e.bodyGrp.rotation.y = pulse * .04 * (fakeX > 0 ? -1 : 1);
        e.root.position.z = pulse * -.05;
        setSwordGlow(e, false);
        this.face('angry', t);
        if (this.phaseT <= 0) {
          // Now the REAL attack
          this.phase = 'windup'; this.phaseT = this.windupDur;
        }
        break;
      }

      case 'windup': {
        this.phaseT -= dt;
        const p = 1 - this.phaseT / this.windupDur;
        const ea = p * p;
        const sw = SWINGS[this.swIdx];
        const sh = e.swordHand;

        // Body coils back — loading the spring
        const lean = Math.sin(ea * Math.PI) * .12;
        e.bodyGrp.rotation.x = -lean;
        e.bodyGrp.rotation.y = (sw.sx > .3 ? -.08 : .08) * ea;
        e.bodyGrp.rotation.z = (sw.sx > .3 ? .04 : -.04) * ea;
        e.root.position.z = -ea * .15 - lean * .25;
        e.headGrp.rotation.y = (sw.sx > .3 ? -.10 : .10) * ea;
        e.headGrp.rotation.x = ea * .04;

        // Back foot digs in
        e.footR.position.z = .03 - ea * .06;
        e.footL.position.z = .03 + ea * .04;

        // Sword travels to start position
        sh.position.x += (sw.sx - sh.position.x) * (.04 + ea * .14);
        sh.position.y += (sw.sy - sh.position.y) * (.04 + ea * .14);
        sh.position.z += (.16 - sh.position.z) * .07;
        sh.rotation.z += (sw.sr - sh.rotation.z) * (.04 + ea * .12);
        sh.rotation.x = Math.sin(t * 3) * .03;
        setSwordGlow(e, false);
        this.face('angry', t);

        if (this.phaseT <= 0) {
          this.phase = 'swinging'; this.phaseT = this.swingDur;
          this.blocked = false; setSwordGlow(e, true);
        }
        break;
      }

      /* ──────────────────────────────────────
         SWINGING — quadratic bezier arc
         The sword traces a CURVE, not a line.
         Body follows with delay (follow-through).
         Wrist rotates through the cut.
         ────────────────────────────────────── */
      case 'swinging': {
        this.phaseT -= dt;
        const p = 1 - this.phaseT / this.swingDur;
        // Ease: slow start, fast through middle, slight decel at end (like a real sword cut)
        const ea = p < .15
          ? p * p * (1 / .15 / .15) * .15  // slow ramp 0→0.15
          : p < .75
            ? .15 + (p - .15) * (.75 / .60)  // fast through middle
            : .90 + (p - .75) * (.10 / .25);  // decel at end
        const sw = SWINGS[this.swIdx];
        const sh = e.swordHand;

        // Sword follows quadratic bezier: start → mid → end
        sh.position.x = qBez(sw.sx, sw.mx, sw.ex, ea);
        sh.position.y = qBez(sw.sy, sw.my, sw.ey, ea);
        // Z: uses the mid-point mz for how close it comes to camera
        sh.position.z = .16 + Math.sin(ea * Math.PI) * sw.mz;
        // Rotation: bezier interpolation for smooth arc
        sh.rotation.z = qBez(sw.sr, sw.mr, sw.er, ea);
        // Wrist rolls through the cut — this is what makes it feel like a real blade arc
        sh.rotation.x = Math.sin(ea * Math.PI) * .30;
        sh.rotation.y = Math.sin(ea * Math.PI * .8) * .15;

        // Body follows with DELAY — the torso lags behind the sword
        const bodyDelay = Math.max(0, ea - .12) / .88; // body is ~12% behind
        e.bodyGrp.rotation.x = -.10 + bodyDelay * .20;
        // Body turns into the swing direction
        const swingDir = sw.ex - sw.sx; // positive = going right
        e.bodyGrp.rotation.y = swingDir * bodyDelay * .12;
        e.bodyGrp.rotation.z = -swingDir * bodyDelay * .04;
        // Root lunges forward following the blade
        e.root.position.z = -.15 + bodyDelay * .45;
        // Head tracks the swing with even more delay
        const headDelay = Math.max(0, ea - .20) / .80;
        e.headGrp.rotation.y = swingDir * headDelay * .10;
        e.headGrp.rotation.x = -.03 + headDelay * .05;

        // Front foot stamps — fast forward step
        const footP = Math.min(1, ea * 1.5);
        e.footR.position.z = -.03 + footP * .10;
        e.footR.position.y = .05 + Math.sin(footP * Math.PI) * .04;
        e.footL.position.z = .07 - footP * .02;

        this.recETrail();
        this.face('attack', t);

        if (this.phaseT <= 0) {
          setSwordGlow(e, false);
          if (!this.blocked) this.hitPlayer();
          this.phase = 'recovering'; this.phaseT = .4; this.eTrail = [];
        }
        break;
      }

      case 'clashed': {
        this.phaseT -= dt;
        const d = Math.max(0, this.phaseT / .4);
        const w = Math.sin(t * 16) * .04 * d;
        e.root.position.z = -.30 + w;
        e.bodyGrp.rotation.set(.07 + w, w * 2.5, w * .5);
        e.headGrp.rotation.set(w, -w * 3, w * .5);
        e.root.rotation.y = w;
        e.swordHand.position.set(.55 + w * 3, .85 + w, .06);
        e.swordHand.rotation.z = .5;
        e.footL.position.y = .06 + Math.abs(w) * 2;
        setSwordGlow(e, false);
        this.face('hurt', t);
        if (this.phaseT <= 0) { this.phase = 'recovering'; this.phaseT = .35; }
        break;
      }

      case 'guardBroken': {
        this.phaseT -= dt;
        const d2 = Math.max(.2, this.phaseT / 2.8);
        const w = Math.sin(t * 8) * .05 * d2;
        const w2 = Math.sin(t * 5 + 1) * .04 * d2;
        e.root.position.z = -.15 + w2;
        e.bodyGrp.rotation.set(.10 + w, w * 3, w2);
        e.headGrp.rotation.set(w2, -w * 5, 0);
        e.root.rotation.y = w * 2;
        e.swordHand.position.set(.50 + w, .35 + w2, .06);
        e.swordHand.rotation.z = .8 + w;
        e.footL.position.y = .05 + Math.abs(w) * 2;
        e.footR.position.y = .05 + Math.abs(w2) * 2;
        setSwordGlow(e, false);
        setTargetVisible(e, .40 + Math.sin(t * 5) * .20);
        this.face('dizzy', t);
        if (this.phaseT <= 0) {
          this.guard = 3; this.cb.onGuard(3); setTargetVisible(e, 0);
          this.phase = 'recovering'; this.phaseT = .5;
          this.cb.onHint('Guardia restaurada…');
        }
        break;
      }

      /* ──────────────────────────────────────
         ESTOCADA — the puncture hit reaction
         Enemy shudders violently, snaps back,
         trembles. Body language screams "I'm hit."
         ────────────────────────────────────── */
      case 'estocada': {
        this.phaseT -= dt;
        const p = 1 - this.phaseT / .65;

        if (p < .15) {
          // Phase 1: IMPACT — enemy snaps backward, fast
          const imp = p / .15;
          e.root.position.z = -.15 - imp * .30;
          e.bodyGrp.rotation.x = .10 + imp * .15;
          e.headGrp.rotation.x = -imp * .12;
          e.bodyGrp.position.y = .55 - imp * .04;
        } else if (p < .5) {
          // Phase 2: SHUDDER — violent trembling
          const shudP = (p - .15) / .35;
          const tremor = Math.sin(t * 45) * .04 * (1 - shudP);
          const tremor2 = Math.sin(t * 38 + 1) * .03 * (1 - shudP);
          e.root.position.z = -.45 + shudP * .10 + tremor;
          e.bodyGrp.rotation.x = .25 - shudP * .08 + tremor2;
          e.bodyGrp.rotation.y = tremor * 2;
          e.bodyGrp.rotation.z = tremor2;
          e.headGrp.rotation.x = -.12 + shudP * .04 + tremor;
          e.headGrp.rotation.y = tremor * 3;
          e.bodyGrp.position.y = .51 + tremor2 * 2;
          // Feet buckle
          e.footL.position.y = .05 + Math.abs(tremor) * 3;
          e.footR.position.y = .05 + Math.abs(tremor2) * 3;
          // Sword hand goes limp
          e.swordHand.position.set(.45 + tremor * 2, .45 + tremor2, .06);
          e.swordHand.rotation.z = .5 + tremor;
        } else {
          // Phase 3: RECOVERY — slowly stabilizes
          const recP = (p - .5) / .5;
          const easeRec = recP * recP;
          const faintTremor = Math.sin(t * 20) * .01 * (1 - easeRec);
          e.root.position.z = -.35 + easeRec * .20 + faintTremor;
          e.bodyGrp.rotation.x = .17 * (1 - easeRec) + faintTremor;
          e.bodyGrp.rotation.y = faintTremor * 2;
          e.bodyGrp.rotation.z = faintTremor;
          e.headGrp.rotation.x = -.08 * (1 - easeRec);
          e.headGrp.rotation.y = faintTremor * 2;
          e.bodyGrp.position.y = .51 + easeRec * .04;
          e.footL.position.y = .05 + Math.abs(faintTremor) * 2;
          e.footR.position.y = .05 + Math.abs(faintTremor);
          e.swordHand.position.y = .45 + easeRec * .10;
        }

        setSwordGlow(e, false);
        setTargetVisible(e, 0);
        this.face('hurt', t);

        if (this.phaseT <= 0) {
          if (this.eHP <= 0) {
            this.duels++; this.cb.onDuels(this.duels); playVictory();
            this.phase = 'dying'; this.phaseT = 1.2;
            this.cb.onHint(`¡Victoria! Duelo ${this.duels}`);
          } else {
            this.guard = 3; this.cb.onGuard(3);
            this.phase = 'recovering'; this.phaseT = .5;
            this.cb.onHint('¡Estocada!');
          }
        }
        break;
      }

      case 'recovering': {
        this.phaseT -= dt;
        this.swordRest(t, .08);
        e.bodyGrp.rotation.x *= .88; e.bodyGrp.rotation.y *= .88; e.bodyGrp.rotation.z *= .88;
        e.bodyGrp.position.y += (.55 - e.bodyGrp.position.y) * .08;
        e.root.position.z += (0 - e.root.position.z) * .06;
        e.root.rotation.y *= .90;
        e.headGrp.rotation.x *= .88; e.headGrp.rotation.y *= .88; e.headGrp.rotation.z *= .88;
        e.footL.position.y += (.05 - e.footL.position.y) * .1;
        e.footR.position.y += (.05 - e.footR.position.y) * .1;
        e.footR.position.z += (.03 - e.footR.position.z) * .1;
        e.footL.position.z += (.03 - e.footL.position.z) * .1;
        setTargetVisible(e, 0);
        if (this.phaseT <= 0) {
          this.phase = 'idle';
          this.cooldown = Math.max(.35, 1.1 - this.level * .05) + Math.random() * .4;
        }
        break;
      }

      case 'dying': {
        this.phaseT -= dt;
        const dp = 1 - Math.max(0, this.phaseT / 1.2);
        const eq = dp * dp;
        e.root.position.z = -eq * 1.5; e.root.position.y = -.10 - eq * .5;
        e.bodyGrp.rotation.x = eq * .7; e.root.rotation.y = eq * .5;
        e.swordHand.position.y = .50 - eq * .5;
        e.swordHand.rotation.z = -.3 + eq * 1.5;
        e.headGrp.rotation.x = -eq * .4;
        setTargetVisible(e, 0);
        setDeathEyes(e, true);
        this.face('hurt', t);
        if (this.phaseT <= 0) this.spawnNext();
        break;
      }
    }
  }

  private swordRest(t: number, lf = .06) {
    const sh = this.enemy.swordHand;
    const rx = .42 + Math.sin(t * 1.3) * .03 + Math.sin(t * 2.1) * .015;
    const ry = .50 + Math.sin(t * 1.6) * .020;
    const rr = -.30 + Math.sin(t * .9) * .06;
    sh.position.x += (rx - sh.position.x) * lf;
    sh.position.y += (ry - sh.position.y) * lf;
    sh.position.z += (.15 - sh.position.z) * lf;
    sh.rotation.z += (rr - sh.rotation.z) * lf;
    sh.rotation.x += (Math.sin(t * 1.1) * .06 - sh.rotation.x) * lf;
    sh.rotation.y += (0 - sh.rotation.y) * lf;
  }

  destroy() { cancelAnimationFrame(this.raf); this.renderer.dispose(); this.tCanvas.remove(); }
}
