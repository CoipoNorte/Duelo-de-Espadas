import { useRef, useEffect, useState, useCallback } from 'react';
import { GameEngine, type GameState } from './gameEngine';
import { playMenuSelect } from './audio';
import { getHighScores, saveHighScore, type HighScore } from './storage';

const F = "Georgia, 'Palatino Linotype', serif";

/* ═══ Heart pips ═══ */
function Hearts({ n, max, color, label }: { n: number; max: number; color: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span style={{ fontSize: 8, color: '#aa9', letterSpacing: '.1em', textTransform: 'uppercase' as const }}>{label}</span>
      <div className="flex gap-1">
        {Array.from({ length: max }, (_, i) => (
          <div key={i} className={`${i === n ? 'heart-damage' : ''}`}
            style={{
              width: 20, height: 20, borderRadius: 4,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: i < n ? `linear-gradient(180deg,${color},${color}99)` : 'rgba(255,255,255,.05)',
              border: `2px solid ${i < n ? color : 'rgba(255,255,255,.08)'}`,
              boxShadow: i < n ? `0 0 8px ${color}66` : 'none',
              transition: 'all .15s',
            }}>
            <span style={{ fontSize: 11, color: i < n ? '#fff' : 'rgba(255,255,255,.1)' }}>♥</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══ Guard — swords to break ═══ */
function Guard({ g }: { g: number }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span style={{ fontSize: 8, color: '#aa9', letterSpacing: '.1em', textTransform: 'uppercase' as const }}>Guardia</span>
      <div className="flex gap-1">
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: 14, height: 14, borderRadius: '50%',
            background: i < g ? '#eab308' : 'rgba(255,255,255,.05)',
            border: `2px solid ${i < g ? '#d4a017' : 'rgba(255,255,255,.06)'}`,
            boxShadow: i < g ? '0 0 8px #eab30888' : 'none',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all .15s',
          }}>
            <span style={{ fontSize: 8, color: i < g ? '#fff' : 'transparent' }}>⚔</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engRef = useRef<GameEngine | null>(null);
  const [gs, setGS] = useState<GameState>('menu');
  const [pHP, setPHP] = useState(3);
  const [eHP, setEHP] = useState(3);
  const [guard, setGuard] = useState(3);
  const [duels, setDuels] = useState(0);
  const [combo, setCombo] = useState(0);
  const [level, setLevel] = useState(1);
  const [hint, setHint] = useState('');
  const [shaking, setShaking] = useState(false);
  const [dmg, setDmg] = useState(false);
  const [gFlash, setGFlash] = useState(false);
  const [fx, setFx] = useState<{ id: number; x: number; y: number }[]>([]);
  const [scores, setScores] = useState<HighScore[]>([]);
  const [showS, setShowS] = useState(false);
  const [sVis, setSVis] = useState(true);

  const fxId = useRef(0); const pG = useRef(3); const pH = useRef(3);

  useEffect(() => { if (guard === 0 && pG.current > 0) { setGFlash(true); setTimeout(() => setGFlash(false), 900); } pG.current = guard; }, [guard]);
  useEffect(() => { if (pHP < pH.current && pHP > 0) { setDmg(true); setTimeout(() => setDmg(false), 350); } pH.current = pHP; }, [pHP]);

  const onShake = useCallback(() => { setShaking(true); setTimeout(() => setShaking(false), 400); }, []);
  const onClash = useCallback((x: number, y: number) => {
    const id = ++fxId.current; setFx(p => [...p, { id, x, y }]);
    setTimeout(() => setFx(p => p.filter(c => c.id !== id)), 350);
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const eng = new GameEngine(canvasRef.current, {
      onState: setGS, onPlayerHP: setPHP, onEnemyHP: setEHP, onGuard: setGuard,
      onDuels: setDuels, onShake, onClash, onCombo: setCombo, onLevel: setLevel, onHint: setHint,
    });
    engRef.current = eng; getHighScores().then(setScores);
    return () => eng.destroy();
  }, [onShake, onClash]);

  useEffect(() => {
    const c = canvasRef.current; if (!c) return;
    const gp = (e: TouchEvent) => { const t = e.touches[0] || e.changedTouches[0]; return [t.clientX, t.clientY] as const; };
    const ts = (e: TouchEvent) => { e.preventDefault(); const [x, y] = gp(e); engRef.current?.onInteractStart(x, y); };
    const tm = (e: TouchEvent) => { e.preventDefault(); const [x, y] = gp(e); engRef.current?.onInteractMove(x, y); };
    const te = (e: TouchEvent) => { e.preventDefault(); engRef.current?.onInteractEnd(); };
    const md = (e: MouseEvent) => { engRef.current?.onInteractStart(e.clientX, e.clientY); };
    const mm = (e: MouseEvent) => { if (e.buttons) engRef.current?.onInteractMove(e.clientX, e.clientY); };
    const mu = () => { engRef.current?.onInteractEnd(); };
    c.addEventListener('touchstart', ts, { passive: false }); c.addEventListener('touchmove', tm, { passive: false });
    c.addEventListener('touchend', te, { passive: false }); c.addEventListener('touchcancel', te, { passive: false });
    c.addEventListener('mousedown', md); window.addEventListener('mousemove', mm); window.addEventListener('mouseup', mu);
    return () => { c.removeEventListener('touchstart', ts); c.removeEventListener('touchmove', tm);
      c.removeEventListener('touchend', te); c.removeEventListener('touchcancel', te);
      c.removeEventListener('mousedown', md); window.removeEventListener('mousemove', mm); window.removeEventListener('mouseup', mu); };
  }, []);

  const start = () => { playMenuSelect(); engRef.current?.startGame(); setShowS(false); };
  const pause = () => { engRef.current?.pause(); };
  const resume = () => { playMenuSelect(); engRef.current?.resume(); };
  const restart = async () => { playMenuSelect(); if (gs === 'gameover' && duels > 0) setScores(await saveHighScore(duels)); engRef.current?.startGame(); setShowS(false); };
  const toMenu = async () => { playMenuSelect(); if (gs === 'gameover' && duels > 0) setScores(await saveHighScore(duels)); setGS('menu'); };
  const toggleS = async () => { setScores(await getHighScores()); setShowS(s => !s); };
  const toggleSw = () => { const v = engRef.current?.toggleSword(); if (v !== undefined) setSVis(v); };
  const eMax = Math.min(3 + Math.floor(level / 3), 6);

  return (
    <div className={`relative w-full h-full overflow-hidden ${shaking ? 'screen-shake' : ''}`}
      style={{ background: '#0c0806', maxWidth: 500, margin: '0 auto' }}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Damage flash */}
      {dmg && <div className="absolute inset-0 pointer-events-none z-30 bg-red-600/20" style={{ animation: 'fadeOut .3s ease-out forwards' }} />}

      {/* Guard broken flash */}
      {gFlash && (
        <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center">
          <div style={{ fontFamily: F, fontSize: 22, fontWeight: 'bold', letterSpacing: '.08em', color: '#fbbf24',
            textShadow: '0 0 30px rgba(234,179,8,.9),0 0 60px rgba(234,179,8,.4)',
            animation: 'fadeInUp .2s ease-out forwards,fadeOut .5s .4s ease-out forwards' }}>¡GUARDIA ROTA!</div>
        </div>
      )}

      {/* Clash sparks */}
      {fx.map(({ id, x, y }) => (
        <div key={id} className="sword-clash-effect pointer-events-none absolute z-20"
          style={{ left: x - 24, top: y - 24, width: 48, height: 48 }}>
          <div className="w-full h-full relative">
            <div className="absolute inset-0 bg-yellow-300 rounded-full opacity-70 blur-sm" />
            <div className="absolute inset-1.5 bg-white rounded-full opacity-90 blur-[1px]" />
          </div>
        </div>
      ))}

      {/* Soft vignette — NOT dark */}
      <div className="absolute inset-0 pointer-events-none z-[4]"
        style={{ background: 'radial-gradient(ellipse at 50% 45%,transparent 50%,rgba(10,6,4,.45) 100%)' }} />

      {/* ═══ MENU ═══ */}
      {gs === 'menu' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-20 px-6">
          <div className="text-center fade-in-up w-full max-w-[320px]" style={{ fontFamily: F }}>
            <p style={{ fontSize: 9, letterSpacing: '.5em', color: '#c4a050', marginBottom: 6 }}>⚔ SIGLO DE ORO ⚔</p>
            <h1 className="pulse-glow" style={{ fontSize: 48, lineHeight: 1, fontWeight: 'bold', letterSpacing: '.06em',
              color: '#fef3c7', textShadow: '0 2px 16px rgba(0,0,0,.7),0 0 30px rgba(200,160,50,.3)' }}>DUELO</h1>
            <p style={{ fontSize: 18, fontWeight: 'bold', letterSpacing: '.3em', color: '#c4a050', margin: '2px 0' }}>DE</p>
            <h1 className="pulse-glow" style={{ fontSize: 48, lineHeight: 1, fontWeight: 'bold', letterSpacing: '.06em',
              color: '#fef3c7', textShadow: '0 2px 16px rgba(0,0,0,.7),0 0 30px rgba(200,160,50,.3)', marginBottom: 16 }}>ESPADAS</h1>

            <div className="flex items-center justify-center gap-3 mb-5">
              <div className="h-px w-14" style={{ background: 'linear-gradient(to right,transparent,#c4a050)' }} />
              <span style={{ color: '#c4a050', fontSize: 16 }}>⚜</span>
              <div className="h-px w-14" style={{ background: 'linear-gradient(to left,transparent,#c4a050)' }} />
            </div>

            <button onClick={start} className="px-8 py-3 tracking-wider active:scale-95 transition-transform duration-75 w-full max-w-[240px]"
              style={{ fontFamily: F, fontSize: 16, fontWeight: 'bold', color: '#fef3c7', borderRadius: 6,
                border: '2px solid #c4a050', background: 'linear-gradient(180deg,rgba(140,100,30,.5),rgba(90,30,15,.5))',
                boxShadow: '0 0 20px rgba(180,130,40,.3)' }}>EMPEZAR DUELO</button>

            <div className="mt-3"><button onClick={toggleS} style={{ fontFamily: F, fontSize: 11, letterSpacing: '.15em', color: '#c4a050aa' }}>
              {showS ? '▲ OCULTAR' : '▼ RÉCORDS'}</button></div>
            {showS && (
              <div className="mt-2 p-3 mx-auto slide-in" style={{ background: 'rgba(0,0,0,.5)', border: '1px solid rgba(196,160,80,.25)', borderRadius: 6, maxWidth: 240 }}>
                <p style={{ fontSize: 10, letterSpacing: '.15em', color: '#c4a050', textTransform: 'uppercase', marginBottom: 4 }}>Tabla de Honor</p>
                {scores.length === 0 ? <p style={{ fontSize: 11, color: '#88775588', fontStyle: 'italic' }}>Sin récords</p>
                  : <div className="space-y-0.5">{scores.map((s, i) => (
                    <div key={i} className="flex justify-between" style={{ fontSize: 11 }}>
                      <span style={{ color: '#ddc070' }}>{i === 0 ? '👑' : `${i+1}.`} {s.duels} duelo{s.duels !== 1 ? 's' : ''}</span>
                      <span style={{ color: '#887755' }}>{s.date}</span>
                    </div>))}</div>}
              </div>
            )}
            <div className="mt-4 space-y-1.5 mx-auto" style={{ fontSize: 12, color: '#c4a050cc', maxWidth: 260 }}>
              <p>🗡 <b>Desliza</b> sobre la espada <span style={{ color: '#eab308' }}>dorada</span></p>
              <p>⚡ <b>Toca</b> el <span style={{ color: '#ef4444' }}>⭕ rojo</span> para estocar</p>
              <p>🛡 3 paradas → ¡estoca!</p>
            </div>
          </div>
        </div>
      )}

      {/* ═══ PLAYING HUD ═══ */}
      {(gs === 'playing' || gs === 'paused') && (<>
        {/* TOP: Duels + Level */}
        <div className="absolute top-0 left-0 right-0 z-10 flex justify-center"
          style={{ paddingTop: 'max(6px,env(safe-area-inset-top))' }}>
          <div className="flex items-center gap-2 px-4 py-1 rounded-b-lg"
            style={{ background: 'rgba(0,0,0,.5)', borderBottom: '1px solid rgba(196,160,80,.2)' }}>
            <span style={{ fontFamily: F, fontSize: 18, fontWeight: 'bold', color: '#ddc070' }}>⚔ {duels}</span>
            <span style={{ fontSize: 10, color: '#aa9' }}>·</span>
            <span style={{ fontSize: 10, color: '#aa9' }}>Nv {level}</span>
          </div>
          {/* Pause button */}
          {gs === 'playing' && (
            <button onClick={pause} className="absolute right-2 w-8 h-8 flex items-center justify-center active:opacity-60 rounded-lg"
              style={{ background: 'rgba(0,0,0,.4)', border: '1px solid rgba(255,255,255,.1)',
                fontSize: 10, color: '#ddc070', top: 'max(6px,env(safe-area-inset-top))' }}>❚❚</button>
          )}
        </div>

        {/* LEFT: Player HP */}
        <div className="absolute left-2 z-10" style={{ top: 'max(38px, calc(env(safe-area-inset-top) + 32px))' }}>
          <Hearts n={pHP} max={3} color="#dc2626" label="Tú" />
        </div>

        {/* RIGHT: Enemy HP */}
        <div className="absolute right-2 z-10" style={{ top: 'max(38px, calc(env(safe-area-inset-top) + 32px))' }}>
          <Hearts n={eHP} max={eMax} color="#888" label="Rival" />
        </div>

        {/* CENTER: Guard counter */}
        <div className="absolute left-1/2 -translate-x-1/2 z-10" style={{ top: 'max(38px, calc(env(safe-area-inset-top) + 32px))' }}>
          <Guard g={guard} />
        </div>

        {/* Combo */}
        {combo > 1 && (
          <div className="absolute left-1/2 -translate-x-1/2 z-10 pointer-events-none" style={{ top: 'max(88px, calc(env(safe-area-inset-top) + 80px))' }}>
            <span style={{ fontFamily: F, fontSize: 18, fontWeight: 'bold', color: '#fbbf24',
              textShadow: '0 0 12px rgba(234,179,8,.7)' }}>×{combo}</span>
          </div>
        )}

        {/* Hint */}
        {hint && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center px-4" style={{ maxWidth: 280 }}>
            <span style={{ fontFamily: F, fontSize: 13, color: 'rgba(251,191,36,.9)',
              textShadow: '0 1px 8px rgba(0,0,0,.8)' }}>{hint}</span>
          </div>
        )}

        {/* BOTTOM: Sword toggle + instructions */}
        <div className="absolute bottom-0 left-0 right-0 z-10 flex justify-center items-end pb-2 gap-3"
          style={{ paddingBottom: 'max(8px,env(safe-area-inset-bottom))' }}>
          {gs === 'playing' && (
            <button onClick={toggleSw} className="w-10 h-10 flex items-center justify-center active:opacity-60 rounded-lg"
              style={{ background: 'rgba(0,0,0,.4)', border: '1px solid rgba(255,255,255,.1)',
                fontSize: 16, color: sVis ? '#ddc070' : '#555' }}>🗡</button>
          )}
          <p style={{ fontSize: 10, color: 'rgba(255,255,255,.2)', textAlign: 'center' }}>
            {guard === 0 ? '¡Toca ⭕ rojo!' : 'Desliza sobre ⚔ dorada'}</p>
        </div>
      </>)}

      {/* ═══ PAUSE ═══ */}
      {gs === 'paused' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center" style={{ background: 'rgba(0,0,0,.75)' }}>
          <h2 style={{ fontFamily: F, fontSize: 24, letterSpacing: '.2em', color: '#fef3c7', marginBottom: 16 }}>PAUSA</h2>
          <div className="space-y-2 w-full max-w-[200px]">
            <button onClick={resume} className="block w-full py-3 tracking-wider active:scale-95 transition-transform rounded-lg"
              style={{ fontFamily: F, fontSize: 14, color: '#fef3c7', border: '2px solid #c4a050', background: 'rgba(140,100,30,.3)' }}>CONTINUAR</button>
            <button onClick={restart} className="block w-full py-2 text-xs tracking-wider active:scale-95 transition-transform rounded-lg"
              style={{ fontFamily: F, color: '#c4a050', border: '1px solid rgba(196,160,80,.3)', background: 'rgba(0,0,0,.3)' }}>REINICIAR</button>
            <button onClick={toMenu} className="block w-full py-1.5 tracking-wider active:opacity-60"
              style={{ fontFamily: F, fontSize: 11, color: '#aa9' }}>MENÚ</button>
          </div>
        </div>
      )}

      {/* ═══ GAME OVER ═══ */}
      {gs === 'gameover' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center px-6" style={{ background: 'rgba(0,0,0,.80)' }}>
          <div className="text-center fade-in-up w-full max-w-[280px]">
            <div style={{ fontSize: 44 }} className="mb-2">💀</div>
            <h2 style={{ fontFamily: F, fontSize: 24, letterSpacing: '.1em', color: '#f87171', marginBottom: 10 }}>DERROTADO</h2>
            <div className="p-4 mb-5 rounded-lg" style={{ background: 'rgba(0,0,0,.4)', border: '1px solid rgba(196,160,80,.2)' }}>
              <p style={{ fontFamily: F, fontSize: 14, color: '#ddc070' }}>Duelos <span className="font-bold text-2xl" style={{ color: '#fef3c7' }}>{duels}</span></p>
              <p style={{ fontSize: 11, color: '#aa9' }}>Nivel {level}</p>
            </div>
            <div className="space-y-2">
              <button onClick={restart} className="block w-full py-3 font-bold tracking-wider active:scale-95 transition-transform rounded-lg"
                style={{ fontFamily: F, fontSize: 16, color: '#fef3c7', border: '2px solid #c4a050',
                  background: 'linear-gradient(180deg,rgba(140,100,30,.5),rgba(90,30,15,.5))',
                  boxShadow: '0 0 20px rgba(180,130,40,.25)' }}>REVANCHA</button>
              <button onClick={toMenu} className="block w-full py-2 tracking-wider active:opacity-60"
                style={{ fontFamily: F, fontSize: 11, color: '#aa9' }}>MENÚ PRINCIPAL</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
