import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { PAST_TREES } from '../../data/forest';
import { RESEARCH, type ConceptId } from '../../data/research';
import { LIVE_TREE } from '../../data/scenario';
import { prefersReducedMotion } from '../../lib/hooks';
import { useStore } from '../../lib/store';
import type { Mode, TreeData } from '../../lib/types';
import { useConcepts, type Concept } from './Concepts';
import { ADVANCE, crown, farLayer, floorLayer, nearLayer, placeTrees, rng } from './forestScene';
import { G } from './ui';
import './welcome.css';

/*
 * The welcome screen: you land in a forest.
 *
 * The camera starts above the canopy and descends through it (each depth layer rises at its own
 * speed, so the parallax tells you how far away things are) until you stand on the forest floor,
 * in front of the tree of this chat. The trees on the horizon are your other chats, drawn the way
 * the forest view draws them. Below the ground are the roots: the research the design grew from,
 * and the concepts that grew out of it. "Enter" walks you into your tree, which becomes the chat.
 */

const NEAR = { font: 16, lh: 18 };
const FRONT = { font: 15, lh: 18 };
const BACK = { font: 12, lh: 14 };
const FAR = { font: 10, lh: 11 };
const FLOOR = { font: 12, lh: 14 };
const MIN_H = 720;
const LANDING_MS = 2600;

type Phase = 'landing' | 'landed' | 'leaving';
type Hot = { insight: number } | { concept: ConceptId } | null;

export function Welcome() {
  const { dispatch, liveTree, finishOnboarding } = useStore();
  const concepts = useConcepts();
  const root = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const box = useBox(hero);
  const [phase, setPhase] = useState<Phase>(() => (prefersReducedMotion() ? 'landed' : 'landing'));
  const [scrolled, setScrolled] = useState(false);
  const [heroInView, setHeroInView] = useState(true);
  const [hot, setHot] = useState<Hot>(null);
  const landing = useRef<Animation[]>([]);
  const leaving = useRef(false);

  const skip = useCallback(() => {
    landing.current.forEach((a) => a.finish());
    setPhase((p) => (p === 'landing' ? 'landed' : p));
  }, []);

  // The descent. Layers carry data-drop: how far below their place they start, in screen heights.
  useLayoutEffect(() => {
    const el = hero.current;
    if (!el || phase !== 'landing' || landing.current.length) return;
    const list: Animation[] = [];
    el.querySelectorAll<HTMLElement>('[data-drop]').forEach((layer) => {
      const d = Number(layer.dataset.drop) * box.h;
      list.push(
        layer.animate([{ transform: `translateY(${d}px)` }, { transform: 'translateY(0)' }], {
          duration: LANDING_MS,
          easing: 'cubic-bezier(.2,.62,.1,1)',
          fill: 'backwards',
        }),
      );
    });
    landing.current = list;
    Promise.all(list.map((a) => a.finished))
      .then(() => setPhase((p) => (p === 'landing' ? 'landed' : p)))
      .catch(() => {});
  }, [phase, box.h]);

  /** Walk into your tree: the scene dollies towards it while the chat fades in behind. */
  const enter = useCallback(
    (after?: () => void) => {
      if (leaving.current) return;
      leaving.current = true;
      landing.current.forEach((a) => a.finish());
      setPhase('leaving');
      const done = () => {
        finishOnboarding();
        after?.();
      };
      const r = root.current;
      const h = hero.current;
      if (!r || !h || prefersReducedMotion()) return done();
      const near = r.scrollTop < h.offsetHeight * 0.5;
      const live = h.querySelector<HTMLElement>('.aw-tree.live .aw-crown');
      if (near && live) {
        const lr = live.getBoundingClientRect();
        const hr = h.getBoundingClientRect();
        const origin = `${lr.left + lr.width / 2 - hr.left}px ${lr.top + lr.height / 2 - hr.top}px`;
        h.querySelectorAll<HTMLElement>('[data-zoom]').forEach((layer) => {
          layer.style.transformOrigin = origin;
          layer.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${layer.dataset.zoom})`, opacity: 0 }], {
            duration: 950,
            easing: 'cubic-bezier(.55,0,.8,.25)',
            fill: 'forwards',
          });
        });
      }
      r.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: near ? 420 : 320,
        delay: near ? 520 : 0,
        easing: 'ease-in',
        fill: 'forwards',
      }).finished.then(done, done);
    },
    [finishOnboarding],
  );

  // Keys. The chat behind is inert, but its window-level shortcuts would still hear us.
  const keys = useRef({ phase, skip, enter });
  keys.current = { phase, skip, enter };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      const k = keys.current;
      if (k.phase === 'landing' && e.key !== 'Escape') {
        if (e.key !== 'Tab') e.preventDefault();
        k.skip();
        return;
      }
      const onControl = (e.target as HTMLElement | null)?.closest?.('button, a, [tabindex="0"]');
      if (e.key === 'Escape' || (e.key === 'Enter' && !onControl)) {
        e.preventDefault();
        k.enter();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  const onScroll = () => {
    const r = root.current;
    const h = hero.current;
    if (!r || !h) return;
    setScrolled(r.scrollTop > h.offsetHeight * 0.6);
    setHeroInView(r.scrollTop < h.offsetHeight * 0.85);
  };

  const toResearch = () => {
    document.getElementById('aw-research')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const toConcepts = () => {
    document.getElementById('aw-concepts')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const tryConcept = (c: Concept) =>
    enter(() => {
      dispatch({ type: 'panel', open: true });
      c.run();
    });
  const openTree = (id: string) => enter(id === LIVE_TREE.id ? undefined : () => dispatch({ type: 'forest', open: true, focus: id }));
  const classic = () => enter(() => dispatch({ type: 'settings', patch: { design: 'classic' } }));

  return (
    <div
      ref={root}
      className="aw"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-labelledby="aw-title"
      tabIndex={-1}
      onScroll={onScroll}
      onPointerDown={() => phase === 'landing' && skip()}
    >
      <div className={`aw-bar${scrolled ? ' show' : ''}`} aria-hidden={!scrolled}>
        <span>
          <b>arbor</b> <span className="a-dim">who’s doing the thinking?</span>
        </span>
        <span>
          <button className="aw-cta" tabIndex={scrolled ? 0 : -1} onClick={() => enter()}>
            enter the forest ↵
          </button>
        </span>
      </div>

      <Hero
        heroRef={hero}
        box={box}
        phase={phase}
        live={liveTree}
        active={heroInView}
        onTree={openTree}
        onScrollCue={toResearch}
      >
        <p className="aw-kicker">hci · interaction design · prototype</p>
        <h1 id="aw-title" className="aw-title" aria-label="arbor">
          <Decoded text="arbor" run={phase === 'landing'} />
        </h1>
        <p className="aw-q">who’s doing the thinking?</p>
        <p className="aw-lede">
          a browser extension concept for learning with llms. as you type, it shows whether a prompt is your own thinking
          or handed to the ai, and grows what you learn into a forest.
        </p>
        <p className="aw-legend">
          every leaf is a thought:{' '}
          <span>
            <G mode="own" /> yours
          </span>{' '}
          <span>
            <G mode="together" /> together
          </span>{' '}
          <span>
            <G mode="ai" /> the ai’s
          </span>
        </p>
        <p className="aw-process">
          <button onClick={toResearch}>user research</button>
          <span className="aw-arrow"> ─▸ </span>
          <button onClick={toResearch}>{RESEARCH.insights.length} insights</button>
          <span className="aw-arrow"> ─▸ </span>
          <button onClick={toConcepts}>{concepts.length} hci concepts</button>
          <span className="aw-arrow"> ─▸ </span>
          <button onClick={() => enter()}>prototype</button>
        </p>
        <p className="aw-acts">
          <button className="aw-cta" onClick={() => enter()}>
            enter the forest ↵
          </button>
        </p>
      </Hero>

      <Research hot={hot} setHot={setHot} concepts={concepts} />
      <ConceptList hot={hot} setHot={setHot} concepts={concepts} onTry={tryConcept} />

      <footer className="aw-outro">
        <div className="aw-sec">
          <p className="aw-acts">
            <button className="aw-cta" onClick={() => enter()}>
              enter the forest ↵
            </button>
            <span className="aw-or a-dim">or compare the first iteration:</span>
            <button className="a-btn" onClick={classic}>
              classic style
            </button>
          </p>
          <p className="a-dim">
            the assistant’s answers are scripted (wizard of oz), so the prototype runs offline and behaves the same for
            every participant. nothing you type leaves your browser.
          </p>
        </div>
      </footer>
    </div>
  );
}

/* ───────────── The scene ───────────── */

function Hero({
  heroRef,
  box,
  phase,
  live,
  active,
  onTree,
  onScrollCue,
  children,
}: {
  heroRef: RefObject<HTMLElement | null>;
  box: { w: number; h: number };
  phase: Phase;
  live: TreeData;
  active: boolean;
  onTree: (id: string) => void;
  onScrollCue: () => void;
  children: React.ReactNode;
}) {
  const { w, h } = box;
  const groundY = Math.round(h * (w < 640 ? 0.8 : 0.73));

  const art = useMemo(() => {
    const nearCols = Math.ceil(w / (NEAR.font * ADVANCE)) + 2;
    const nearRows = Math.ceil((h * 1.17) / NEAR.lh);
    const canopyRows = Math.round((h * (w < 640 ? 0.25 : 0.31)) / NEAR.lh);
    const farRows = 13;
    const floorRows = Math.ceil((h - groundY) / FLOOR.lh) + 1;
    return {
      near: nearLayer(nearCols, nearRows, canopyRows, 11).join('\n'),
      far: farLayer(Math.ceil(w / (FAR.font * ADVANCE)) + 2, farRows, 23).join('\n'),
      farTop: groundY - Math.round(h * 0.045) - farRows * FAR.lh,
      floor: floorLayer(Math.ceil(w / (FLOOR.font * ADVANCE)) + 2, floorRows, 37),
      slots: placeTrees(Math.floor(w / (FRONT.font * ADVANCE)), 1 + PAST_TREES.length, 5),
    };
  }, [w, h, groundY]);

  const trees = useMemo(() => {
    const all = [live, ...PAST_TREES];
    return art.slots
      .map((s, i) => ({ ...s, tree: all[i] }))
      .filter((t) => t.tree)
      .sort((a, b) => Number(b.back) - Number(a.back));
  }, [art.slots, live]);

  const sky = useMemo(() => {
    const r = rng(91);
    return {
      stars: Array.from({ length: 46 }, () => ({ x: r(), y: r() * 0.5, ch: '·.+*'[Math.floor(r() * 4)], d: r() * 7 })),
      birds: Array.from({ length: 3 }, (_, i) => ({ y: 0.16 + r() * 0.16, d: 0.4 + i * 2.6 + r() * 2, dur: 30 + r() * 16 })),
    };
  }, []);

  const leaves = useFallingLeaves(phase !== 'landing' && active, w, h, groundY);

  // Parallax: the pointer shifts each layer by its depth (--pz), like moving your head.
  const raf = useRef(0);
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || prefersReducedMotion()) return;
    const el = heroRef.current;
    if (!el) return;
    const x = (e.clientX / w) * 2 - 1;
    const y = (e.clientY / h) * 2 - 1;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty('--px', x.toFixed(3));
      el.style.setProperty('--py', y.toFixed(3));
    });
  };

  return (
    <header
      ref={heroRef}
      className="aw-hero"
      onPointerMove={onMove}
      style={{ '--ground': `${groundY}px` } as CSSProperties}
    >
      <div className="aw-layer aw-sky" data-drop="0.04" data-zoom="1.1" style={{ '--pz': 2 } as CSSProperties} aria-hidden="true">
        {sky.stars.map((s, i) => (
          <span key={i} className="aw-star" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, animationDelay: `${s.d}s` }}>
            {s.ch}
          </span>
        ))}
        {sky.birds.map((b, i) => (
          <span
            key={i}
            className="aw-bird"
            style={{ top: `${b.y * 100}%`, animationDelay: `${b.d}s`, animationDuration: `${b.dur}s` } as CSSProperties}
          />
        ))}
      </div>

      <div className="aw-layer aw-far" data-drop="0.16" data-zoom="1.35" style={{ '--pz': 5 } as CSSProperties} aria-hidden="true">
        <pre className="aw-pre" style={{ top: art.farTop }}>
          {art.far}
        </pre>
      </div>

      <div className="aw-layer aw-floor" data-drop="0.9" data-zoom="2.2" style={{ '--pz': 16 } as CSSProperties} aria-hidden="true">
        <pre className="aw-pre" style={{ top: groundY }}>
          {art.floor.ground.join('\n')}
        </pre>
        <pre className="aw-pre aw-path" style={{ top: groundY }}>
          {art.floor.path.join('\n')}
        </pre>
      </div>

      <div className="aw-layer aw-mid" data-drop="0.4" data-zoom="3.2" style={{ '--pz': 10 } as CSSProperties} aria-hidden="true">
        {trees.map((t) => (
          <SceneTree key={t.tree.id} tree={t.tree} col={t.col} back={t.back} groundY={groundY} onPick={onTree} />
        ))}
      </div>

      <div className="aw-layer aw-leaves" aria-hidden="true">
        {leaves.list.map((l) => (
          <span
            key={l.id}
            className="aw-leaf"
            style={
              {
                left: l.x,
                top: l.y,
                '--fall': `${l.fall}px`,
                '--sway': `${l.sway}px`,
                '--spin': `${l.spin}deg`,
                animationDuration: `${l.dur}s`,
              } as CSSProperties
            }
            onAnimationEnd={() => leaves.remove(l.id)}
          >
            <G mode={l.mode} />
          </span>
        ))}
      </div>

      <div className="aw-layer aw-near" data-drop="0.95" data-zoom="2.6" style={{ '--pz': 26 } as CSSProperties} aria-hidden="true">
        <pre className="aw-pre aw-near-art">{art.near}</pre>
      </div>

      <div className="aw-copy">{children}</div>

      <button className="aw-cue" onClick={onScrollCue}>
        <span aria-hidden="true">↓</span> the roots: user research
      </button>
    </header>
  );
}

/** One of your chats, standing on the horizon: a crown of glyphs, a trunk, its name on hover. */
function SceneTree({
  tree,
  col,
  back,
  groundY,
  onPick,
}: {
  tree: TreeData;
  col: number;
  back: boolean;
  groundY: number;
  onPick: (id: string) => void;
}) {
  const live = tree.id === LIVE_TREE.id;
  const m = back ? BACK : FRONT;
  const leaves = tree.branches.flatMap((b) => b.leaves);
  const slots = crown(leaves.length);
  const base = back ? groundY - 10 : groundY + 6;
  const sway = 5 + (tree.id.length % 4) * 1.3;
  return (
    <div
      className={`aw-tree${live ? ' live' : ''}${back ? ' back' : ''}`}
      style={
        {
          left: col * FRONT.font * ADVANCE,
          top: base - 6 * m.lh,
          fontSize: m.font,
          lineHeight: `${m.lh}px`,
          height: 8 * m.lh,
          '--lh': `${m.lh}px`,
          '--sd': `${sway}s`,
        } as CSSProperties
      }
      onClick={() => onPick(tree.id)}
    >
      <span className="aw-crown" style={{ height: 4 * m.lh }}>
        {leaves.map((l, i) =>
          slots[i] ? (
            <span key={l.id} className="aw-tree-leaf" style={{ left: `${slots[i].c}ch`, top: slots[i].r * m.lh }}>
              <G score={l.score} />
            </span>
          ) : null,
        )}
      </span>
      <span className="aw-tree-wood" style={{ top: 4 * m.lh }}>
        │
        <br />│
      </span>
      <span className="aw-tree-base" style={{ top: 6 * m.lh }}>
        ─┴─
      </span>
      <span className="aw-tree-label" style={{ top: 7 * m.lh }}>
        {live ? (
          <>
            {tree.title.toLowerCase()} <span className="a-dim">· you are here</span>
          </>
        ) : (
          tree.title.toLowerCase()
        )}
      </span>
    </div>
  );
}

interface FallingLeaf {
  id: number;
  x: number;
  y: number;
  fall: number;
  sway: number;
  spin: number;
  dur: number;
  mode: Mode;
}

/** Now and then a leaf lets go of the canopy and drifts down. Only while the scene is on screen. */
function useFallingLeaves(active: boolean, w: number, h: number, groundY: number) {
  const [list, setList] = useState<FallingLeaf[]>([]);
  const next = useRef(0);
  const dims = useRef({ w, h, groundY });
  dims.current = { w, h, groundY };
  useEffect(() => {
    if (!active || prefersReducedMotion()) return;
    let t = 0;
    const spawn = () => {
      if (!document.hidden) {
        const { w, h, groundY } = dims.current;
        const r = Math.random;
        const y = h * (0.07 + r() * 0.08);
        const land = groundY + (h - groundY) * (0.08 + r() * 0.8);
        const modes: Mode[] = ['own', 'together', 'ai'];
        setList((ls) =>
          ls.length >= 7
            ? ls
            : [
                ...ls,
                {
                  id: ++next.current,
                  x: w * (0.04 + r() * 0.92),
                  y,
                  fall: land - y,
                  sway: (18 + r() * 34) * (r() < 0.5 ? -1 : 1),
                  spin: (r() - 0.5) * 540,
                  dur: 8 + r() * 5,
                  mode: modes[Math.floor(r() * 3)],
                },
              ],
        );
      }
      t = window.setTimeout(spawn, 1300 + Math.random() * 2200);
    };
    t = window.setTimeout(spawn, 200);
    return () => clearTimeout(t);
  }, [active]);
  const remove = useCallback((id: number) => setList((ls) => ls.filter((l) => l.id !== id)), []);
  return { list, remove };
}

/** The title arrives the way a veiled answer does: from ░ through noise to letters. */
function Decoded({ text, run }: { text: string; run: boolean }) {
  const [out, setOut] = useState(() => (run ? '░'.repeat(text.length) : text));
  useEffect(() => {
    if (!run) {
      setOut(text);
      return;
    }
    const noise = '#%&*+=?@$/\\<>~░▒';
    const start = performance.now() + 1150;
    const dur = 800;
    let id = 0;
    const tick = (now: number) => {
      const p = (now - start) / dur;
      if (p >= 1) return setOut(text);
      const head = p * (text.length + 2);
      setOut(
        [...text].map((ch, i) => (i < head - 2 ? ch : i < head ? noise[Math.floor(Math.random() * noise.length)] : '░')).join(''),
      );
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [text, run]);
  return <span aria-hidden="true">{out}</span>;
}

/* ───────────── Roots: the research ───────────── */

const COL_W = 25;
const GAP = 3;

function litInsight(hot: Hot, i: number) {
  if (!hot) return false;
  if ('insight' in hot) return hot.insight === i;
  return RESEARCH.insights[i].concepts.includes(hot.concept);
}
function litConcept(hot: Hot, id: ConceptId) {
  if (!hot) return false;
  if ('concept' in hot) return hot.concept === id;
  return RESEARCH.insights[hot.insight]?.concepts.includes(id) ?? false;
}

function Research({ hot, setHot, concepts }: { hot: Hot; setHot: (h: Hot) => void; concepts: Concept[] }) {
  const sec = useRef<HTMLDivElement>(null);
  const n = RESEARCH.insights.length;
  const width = n * COL_W + (n - 1) * GAP;
  const wide = useFits(sec, width);
  const art = useMemo(() => rootArt(n, COL_W, GAP), [n]);
  const name = (id: ConceptId) => concepts.find((c) => c.id === id)?.name ?? id;
  const lit = (mask: number) => RESEARCH.insights.some((_, i) => mask & (1 << i) && litInsight(hot, i));

  return (
    <section className="aw-soil" id="aw-research" aria-labelledby="aw-research-h">
      <div className="aw-sec" ref={sec}>
        <div className="aw-sec-in" style={wide ? { width: `${width}ch` } : undefined}>
          <p className="aw-eyebrow">below the ground</p>
          <h2 id="aw-research-h">rooted in user research</h2>
          <p className="aw-sec-lede">{RESEARCH.method}</p>
          {wide && (
            <pre className="aw-roots" aria-hidden="true">
              {art.map((row, r) => (
                <Fragment key={r}>
                  {runs(row).map((s, k) => (
                    <span key={k} className={s.mask ? (lit(s.mask) ? 'on' : 'root') : 'soil'}>
                      {s.text}
                    </span>
                  ))}
                  {'\n'}
                </Fragment>
              ))}
            </pre>
          )}
          <ol
            className={`aw-insights ${wide ? 'wide' : 'narrow'}`}
            style={wide ? { gridTemplateColumns: `repeat(${n}, ${COL_W}ch)`, columnGap: `${GAP}ch` } : undefined}
          >
            {RESEARCH.insights.map((ins, i) => (
              <li
                key={ins.title}
                className={litInsight(hot, i) ? 'on' : ''}
                tabIndex={0}
                onMouseEnter={() => setHot({ insight: i })}
                onMouseLeave={() => setHot(null)}
                onFocus={() => setHot({ insight: i })}
                onBlur={() => setHot(null)}
              >
                <p className="aw-ins-n">{String(i + 1).padStart(2, '0')}</p>
                <h3>{ins.title}</h3>
                <p className="aw-ins-body">{ins.body}</p>
                <p className="aw-ins-grew">
                  <span className="a-dim">↳ grew </span>
                  {ins.concepts.map((id, k) => (
                    <Fragment key={id}>
                      {k > 0 && <span className="a-dim"> · </span>}
                      <span className={litConcept(hot, id) ? 'on' : ''}>{name(id)}</span>
                    </Fragment>
                  ))}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

interface Cell {
  ch: string;
  mask: number;
}

/** The roots on a character grid: a taproot that splits into one root per insight. */
function rootArt(n: number, colW: number, gap: number): Cell[][] {
  const W = n * colW + (n - 1) * gap;
  const ROWS = 6;
  const xs = Array.from({ length: n }, (_, i) => i * (colW + gap));
  let T = Math.floor(W / 2);
  const near = xs.find((x) => Math.abs(x - T) < 3);
  if (near !== undefined) T = near + 3;
  const all = (1 << n) - 1;
  const cells: Cell[][] = Array.from({ length: ROWS }, () => Array.from({ length: W }, () => ({ ch: ' ', mask: 0 })));
  const set = (r: number, c: number, ch: string, mask: number) => {
    if (c >= 0 && c < W) cells[r][c] = { ch, mask };
  };
  set(0, T, '│', all);
  for (let c = Math.min(xs[0], T); c <= Math.max(xs[n - 1], T); c++) {
    let mask = 0;
    xs.forEach((x, i) => {
      if (c >= Math.min(x, T) && c <= Math.max(x, T)) mask |= 1 << i;
    });
    set(1, c, '─', mask);
  }
  set(1, T, '┴', all);
  xs.forEach((x, i) => set(1, x, i === 0 ? '╭' : i === n - 1 ? '╮' : '┬', 1 << i));
  const r = rng(3);
  xs.forEach((x, i) => {
    const m = 1 << i;
    const k = 2 + Math.floor(r() * 2);
    const right = i % 2 === 0;
    for (let row = 2; row < ROWS; row++) {
      if (row === k) {
        if (right) (set(row, x, '╰', m), set(row, x + 1, '╮', m));
        else (set(row, x - 1, '╭', m), set(row, x, '╯', m));
      } else if (row === k + 1) {
        if (right) (set(row, x, '╭', m), set(row, x + 1, '╯', m));
        else (set(row, x - 1, '╰', m), set(row, x, '╮', m));
      } else set(row, x, row === ROWS - 1 ? '┊' : '│', m);
    }
  });
  // Specks of soil.
  for (let row = 0; row < ROWS; row++)
    for (let c = 0; c < W; c++) if (cells[row][c].ch === ' ' && r() < 0.035) cells[row][c] = { ch: r() < 0.5 ? '·' : '.', mask: 0 };
  return cells;
}

/** Consecutive cells with the same owner, as one span each. */
function runs(row: Cell[]) {
  const out: { text: string; mask: number }[] = [];
  for (const cell of row) {
    const last = out[out.length - 1];
    if (last && last.mask === cell.mask) last.text += cell.ch;
    else out.push({ text: cell.ch, mask: cell.mask });
  }
  return out;
}

/* ───────────── Leaves: the concepts ───────────── */

function ConceptList({
  hot,
  setHot,
  concepts,
  onTry,
}: {
  hot: Hot;
  setHot: (h: Hot) => void;
  concepts: Concept[];
  onTry: (c: Concept) => void;
}) {
  const n = RESEARCH.insights.length;
  const width = n * COL_W + (n - 1) * GAP;
  return (
    <section className="aw-canopy" id="aw-concepts" aria-labelledby="aw-concepts-h">
      <div className="aw-sec">
        <div className="aw-sec-in" style={{ maxWidth: `${width}ch` }}>
          <p className="aw-eyebrow">and what grew from them</p>
          <h2 id="aw-concepts-h">{concepts.length} hci concepts</h2>
          <p className="aw-sec-lede">each one is built on a named principle. pick one to land right in it.</p>
          <ol className="aw-concepts">
            {concepts.map((c, i) => (
              <li key={c.id}>
                <button
                  className={`aw-concept${litConcept(hot, c.id) ? ' on' : ''}`}
                  onMouseEnter={() => setHot({ concept: c.id })}
                  onMouseLeave={() => setHot(null)}
                  onFocus={() => setHot({ concept: c.id })}
                  onBlur={() => setHot(null)}
                  onClick={() => onTry(c)}
                >
                  <span className="aw-c-n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="aw-c-name">{c.name}</span>
                  <span className="aw-c-try" aria-hidden="true">
                    try ›
                  </span>
                  <span className="aw-c-p">{c.principle}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ───────────── Measuring ───────────── */

/** The hero's size, read before paint so the first frame is already the right forest. */
function useBox(ref: RefObject<HTMLElement | null>) {
  const [box, setBox] = useState(() => ({
    w: typeof window === 'undefined' ? 1280 : window.innerWidth,
    h: typeof window === 'undefined' ? 800 : Math.max(window.innerWidth <= 640 ? 800 : MIN_H, window.innerHeight),
  }));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      setBox((b) => (Math.abs(b.w - r.width) < 1 && Math.abs(b.h - r.height) < 1 ? b : { w: r.width, h: r.height }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

/** Does a block `chars` characters wide fit in the element (at the body font)? */
function useFits(ref: RefObject<HTMLElement | null>, chars: number) {
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const style = getComputedStyle(el);
      const inner = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setFits(inner >= chars * parseFloat(style.fontSize) * ADVANCE);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, chars]);
  return fits;
}
