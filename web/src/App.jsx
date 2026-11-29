import { Fragment, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger, splitReveal, scrubWords, scrambleLabels, reveals, lazyVideos, marquees, magnetic, cursor } from './motion.js';
import AccessForm from './AccessForm.jsx';
import { MODES, WORLD_TINTS } from './scene/formations.js';
import { createDeepHouse } from './audio/deepHouse.js';
import { createLoopPlayer, prefetchLoop } from './audio/loopPlayer.js';
import { Icon } from './icons.jsx';
import { track, trackChapter, trackView } from './analytics.js';
import {
  NAV, CHAPTERS, SOCIALS, PILLARS, DOMAINS, DIMENSIONS, WORLDS, FNB, FNB_MEDIA, TECH, TECH_MEDIA, WORK, SEASON, FOUNDERS, LEGAL_NAME, EMAILS, SITE,
} from './content.js';

const BASE = import.meta.env.BASE_URL;
const media = (name, ext) => `${BASE}media/${name}.${ext}`;
const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Star({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c.8 6.4 4.8 10.6 12 12-7.2 1.4-11.2 5.6-12 12-.8-6.4-4.8-10.6-12-12C7.2 10.6 11.2 6.4 12 0z" fill="currentColor" />
    </svg>
  );
}
const Wordmark = ({ className = '' }) => (
  <span className={`wordmark ${className}`}><span className="wm-a">ANOTHER</span> <span className="wm-d">DIMENSION</span></span>
);
const Tagline = ({ className = '' }) => (
  <p className={`tagline ${className}`}><span>DISCOVER</span> <span>THE</span> <span>PERSPECTIVE</span></p>
);
const Chars = ({ text }) => {
  let i = 0;
  const words = text.split(' ');
  return words.map((word, w) => (
    <Fragment key={w}>
      <span className="wd">{word.split('').map((c) => <span key={i} className="ch" style={{ '--i': i++ }}>{c}</span>)}</span>
      {w < words.length - 1 ? ' ' : null}
    </Fragment>
  ));
};

// one shared music engine, created on the first click that asks for sound
let music = null;
const isPhone = () => window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const LOOP_URL = `${import.meta.env.BASE_URL}audio/deep-house-loop.m4a`;
const getMusic = () => (music ||= isPhone() ? createLoopPlayer(LOOP_URL) : createDeepHouse());

function Clip({ name, label, className = '', cursorLabel = 'Play' }) {
  return (
    <div className={`clip ${className}`} data-cursor={cursorLabel} style={{ backgroundImage: `url(${media(name, 'jpg')})` }}>
      <video data-lazy muted loop playsInline preload="none" poster={media(name, 'jpg')} aria-label={label}>
        <source src={media(name, 'mp4')} type="video/mp4" />
      </video>
    </div>
  );
}

function Eyebrow({ no, children }) {
  return <p className="eyebrow"><span className="no">{no}</span> <span data-scramble>{children}</span></p>;
}

// ------------------------------------------------------------------ chrome
function Preloader({ done, entered, onEnter }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (done) { setN(100); return undefined; }
    const id = setInterval(() => setN((v) => Math.min(92, v + Math.ceil((92 - v) / 9))), 90);
    return () => clearInterval(id);
  }, [done]);
  return (
    <div className={`preloader ${done ? 'is-ready' : ''} ${entered ? 'is-done' : ''}`} role="dialog" aria-label="Enter the site" aria-hidden={entered}>
      <div className="pl-inner">
        <Star className="pl-star" />
        <p className="pl-count" aria-hidden="true">{String(n).padStart(3, '0')}</p>
        <p className="pl-label">{done ? 'Best with sound' : 'Assembling another dimension'}</p>
        <div className="pl-enter">
          <button type="button" className="btn btn-solid" onClick={() => onEnter(true)} disabled={!done}>
            <span className="eq-bars" aria-hidden="true"><i /><i /><i /><i /></span>Enter with sound
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onEnter(false)} disabled={!done}>Enter in silence</button>
        </div>
      </div>
    </div>
  );
}

function Header({ sound, onSound }) {
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`site-header ${solid ? 'is-solid' : ''} ${open ? 'is-open' : ''}`}>
      <a href="#top" className="brand" aria-label="Another Dimension, home" onClick={() => setOpen(false)}>
        <Star className="brand-star" /><Wordmark />
      </a>
      <nav id="site-nav" aria-label="Main">
        {NAV.map(([label, href], i) => (
          <a key={href} href={href} onClick={() => setOpen(false)} style={{ '--i': i }}><span className="nav-no">0{i + 1}</span>{label}</a>
        ))}
        <a href="#access" className="btn btn-ghost" data-magnetic data-track="Request access (menu)" onClick={() => setOpen(false)}>Request access</a>
      </nav>
      <button type="button" className={`sound-btn ${sound ? 'on' : ''}`} onClick={onSound} aria-pressed={sound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'} data-cursor={sound ? 'Mute' : 'Sound'}>
        <span className="eq-bars" aria-hidden="true"><i /><i /><i /><i /></span>
        <span className="sound-label">{sound ? 'Sound on' : 'Sound off'}</span>
      </button>
      <button className="menu-btn" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
        <span /><span /><span className="sr-only">Menu</span>
      </button>
    </header>
  );
}

function Rail() {
  return (
    <nav className="rail" aria-label="Chapters">
      <ol>
        {CHAPTERS.map(([id, label], i) => (
          <li key={id}><a href={`#${id}`} data-rail={id}><span className="r-no">{String(i).padStart(2, '0')}</span><span className="r-label">{label}</span></a></li>
        ))}
      </ol>
    </nav>
  );
}

function Marquee({ words }) {
  const row = words.map((w, i) => <span key={i}>{w}<Star className="mq-star" /></span>);
  return <div className="marquee" aria-hidden="true"><div className="marquee-track"><div>{row}</div><div>{row}</div></div></div>;
}

// ------------------------------------------------------------------ chapters
function Hero() {
  return (
    <section id="top" className="hero" data-chapter="hero" aria-label="Another Dimension">
      <div className="hero-copy">
        <p className="eyebrow hero-eyebrow">F&amp;B <i>|</i> Tech <i>|</i> Events</p>
        <h1 className="hero-title"><Wordmark /><Star className="hero-star" /></h1>
        <Tagline />
      </div>
      <div className="hero-foot">
        <p className="mono">New Delhi · Gurugram · Season 01 · 2027</p>
        <a href="#perspective" className="scroll-cue" aria-label="Scroll to explore"><i /><span>Scroll to assemble</span></a>
      </div>
    </section>
  );
}

function Perspective() {
  return (
    <section id="perspective" className="chapter perspective" data-chapter="nebula">
      <div className="wrap">
        <Eyebrow no="01">The perspective</Eyebrow>
        <p className="statement" data-scrub>
          Music, light, screens and people. Scattered moments, assembled into one night you can’t explain to anyone who wasn’t there.
        </p>
        <div className="pillars">
          {PILLARS.map((p, i) => (
            <article key={p.title} className="pillar glass rv">
              <span className="pillar-no mono">0{i + 1}</span>
              <h3 data-split>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Domains() {
  return (
    <section id="domains" className="chapter domains" data-chapter="drift">
      <div className="wrap">
        <Eyebrow no="02">Three domains</Eyebrow>
        <h2 data-split>One house, three crafts.</h2>
      </div>
      <div className="domain-row">
        {DOMAINS.map((d, i) => (
          <a key={d.key} href={d.href} className="domain" data-cursor="Enter" style={{ '--i': i }}>
            <Clip name={d.media} label={d.title} cursorLabel="Enter" />
            <div className="domain-copy">
              <span className="mono">0{i + 1} / 03</span>
              <h3>{d.title}</h3>
              <p>{d.line}</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

function Dimensions() {
  return (
    <section id="dimensions" className="chapter dims" data-chapter="seven">
      <div className="dims-pin">
        <div className="wrap dims-inner">
          <Eyebrow no="03">Seven dimensions</Eyebrow>
          <div className="dims-stage">
            <div className="dims-count mono"><span className="dims-now">01</span> / 07</div>
            {DIMENSIONS.map(([name, body], i) => (
              <article key={name} className={`dim-slide ${i === 0 ? 'on' : ''}`} data-dim={i}>
                <p className="dim-big" aria-hidden="true">0{i + 1}</p>
                <h3><Chars text={name} /></h3>
                <p className="dim-body">{body}</p>
              </article>
            ))}
          </div>
          <ol className="dims-ticks" aria-label="Dimensions">
            {DIMENSIONS.map(([name], i) => <li key={name} data-tick={i} className={i === 0 ? 'on' : ''}>{name}</li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Worlds() {
  return (
    <section id="worlds" className="chapter worlds" data-chapter="portals">
      <div className="worlds-pin">
        <div className="wrap worlds-head">
          <Eyebrow no="04">Three worlds</Eyebrow>
          <h2 data-split>Every night is a place.</h2>
        </div>
        <div className="worlds-track">
          {WORLDS.map((w) => (
            <article key={w.name} className="world" style={{ '--hue': w.hue }}>
              <Clip name={w.media} label={w.name} className="world-clip" cursorLabel={w.name} />
              <div className="world-copy">
                <p className="world-no">{w.no}</p>
                <p className="world-era mono">{w.era}</p>
                <h3>{w.name}</h3>
                <p>{w.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FnB() {
  return (
    <section id="fnb" className="chapter fnb" data-chapter="glass">
      <div className="wrap split">
        <div>
          <Eyebrow no="05">Food &amp; beverage</Eyebrow>
          <h2 data-split>Five to seven stars. Party only.</h2>
          <p className="lede rv">We don’t run restaurants. We run the bar and the table on the nights that matter, to the standard of the best hotels in the world.</p>
          <ul className="list">
            {FNB.map((f, i) => <li key={f} className="rv" style={{ '--i': i }}><span className="mono">0{i + 1}</span>{f}</li>)}
          </ul>
        </div>
      </div>
      <div className="wrap fnb-media">
        {FNB_MEDIA.map(([m, title, sub], i) => (
          <figure key={m} className={`media-card ${i ? 'offset' : ''}`} data-wipe>
            <Clip name={m} label={title} />
            <figcaption><span>{title}</span><em>{sub}</em></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Tech() {
  return (
    <section id="tech" className="chapter tech" data-chapter="led">
      <div className="wrap">
        <div className="tech-head">
          <Eyebrow no="06">Tech, LED &amp; AV</Eyebrow>
          <h2 data-split>The rig is the room.</h2>
          <p className="lede rv">Twenty-eight years of AV and infrastructure engineering. Every show is specified, tested and certified, and the same rig is available for your event.</p>
          <div className="stats rv">
            <div><p className="stat" data-count="28">0</p><p className="mono">Years of AV leadership</p></div>
            <div><p className="stat" data-count="3840">0</p><p className="mono">Hz LED refresh, minimum</p></div>
            <div><p className="stat" data-count="500">0</p><p className="mono">Guests, paperless entry</p></div>
          </div>
        </div>
        <div className="specs">
          {TECH.map(([k, v], i) => (
            <div key={k} className="spec glass rv">
              <span className="mono">{String(i + 1).padStart(2, '0')}</span>
              <h3>{k}</h3>
              <p>{v}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="tech-reel">
        {TECH_MEDIA.map(([m, title]) => (
          <figure key={m} className="media-card" data-wipe>
            <Clip name={m} label={title} />
            <figcaption><span>{title}</span><em>Concept render</em></figcaption>
          </figure>
        ))}
      </div>
      <div className="wrap">
        <a href="#access" data-enquiry="LED, sound or lighting rental" className="cta-band rv" data-cursor="Quote">
          <span><strong>Rent the rig.</strong> LED walls, sound and lighting for your event, with crew.</span>
          <span className="btn btn-solid" data-magnetic>Get a quote</span>
        </a>
      </div>
    </section>
  );
}

function Artists() {
  return (
    <section id="artists" className="chapter artists" data-chapter="eq">
      <div className="wrap">
        <Eyebrow no="07">Artist management</Eyebrow>
        <h2 data-split>The roster.</h2>
        <p className="lede rv">Exclusive management and bookings across electronic, commercial and live fusion. First signings are announced with Season 01.</p>
        <div className="roster">
          {Array.from({ length: 8 }, (_, i) => (
            <figure key={i} className="artist rv" data-cursor="Soon">
              <div className="artist-img"><img src={media(`artist-${i + 1}`, 'jpg')} alt="" loading="lazy" /></div>
              <figcaption><span>Artist {String(i + 1).padStart(2, '0')}</span><em>Announcing soon</em></figcaption>
            </figure>
          ))}
        </div>
        <p className="aside rv">Artist or agency? <a href="#access" data-enquiry="Artist booking">Talk to us</a>.</p>
      </div>
    </section>
  );
}

function Work() {
  return (
    <section id="work" className="chapter work" data-chapter="drift">
      <div className="wrap work-head">
        <Eyebrow no="08">Selected work</Eyebrow>
        <h2 data-split>Proof, in motion.</h2>
        <p className="lede rv">Concept renders for Season 01. Photography from the Early Event replaces them in March.</p>
      </div>
      <div className="work-reel">
        {WORK.map(([m, title, domain], i) => (
          <figure key={m + i} className="work-card">
            <Clip name={m} label={title} />
            <figcaption><span className="mono">{domain}</span><b>{title}</b></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Season() {
  return (
    <section id="season" className="chapter season" data-chapter="ribbon">
      <div className="wrap">
        <Eyebrow no="09">Season 01 · 2027</Eyebrow>
        <h2 data-split>Four nights. One summer.</h2>
        <p className="lede rv">Dates and venues go to the guestlist first.</p>
      </div>
      <div className="wrap timeline">
        <svg className="tl-line" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M0 20 C 160 0, 340 40, 500 20 S 840 0, 1000 20" /></svg>
        <ol className="nights">
          {SEASON.map((s, i) => (
            <li key={s.month} className="night rv" style={{ '--i': i }}>
              <span className="night-dot" />
              <p className="night-month">{s.month}</p>
              <h3>{s.title}</h3>
              <p className="mono night-world">{s.world}</p>
              <p className="night-body">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function House() {
  return (
    <section id="house" className="chapter house" data-chapter="trio">
      <div className="wrap">
        <Eyebrow no="10">The house</Eyebrow>
        <h2 data-split>Built by three.</h2>
        <div className="founders">
          {FOUNDERS.map((f) => (
            <article key={f.name} className="founder glass rv">
              <div className="monogram" aria-hidden="true">{f.name.split(' ').map((p) => p[0]).join('')}</div>
              <p className="mono f-role">{f.role} · {f.lens}</p>
              <h3>{f.name}</h3>
              <p>{f.body}</p>
              <a className="f-social" href={f.social[2]} aria-label={`${f.name} on ${f.social[1]}`} data-cursor={f.social[1]}><Icon name={f.social[0]} /><span>{f.social[1]}</span></a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Access() {
  return (
    <section id="access" className="chapter access" data-chapter="star">
      <div className="wrap">
        <Eyebrow no="11">Request access</Eyebrow>
        <h2 data-split>By invitation. Ask for yours.</h2>
        <p className="lede rv">Join the guestlist for Season 01, or tell us about your event, your rig, your artist or your brand.</p>
        <AccessForm />
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div><Wordmark className="footer-wm" /><Tagline className="footer-tag" /></div>
        <div className="footer-cols">
          <div><p className="eyebrow">Write to us</p><a href={`mailto:${EMAILS.nonidh}`}>{EMAILS.nonidh}</a><a href={`mailto:${EMAILS.manpreet}`}>{EMAILS.manpreet}</a></div>
          <div><p className="eyebrow">Find us</p><a href={`https://${SITE}`}>{SITE}</a><span>New Delhi, India</span></div>
          <div><p className="eyebrow">Follow</p>
            <ul className="socials">
              {SOCIALS.map(([k, label, href]) => <li key={k}><a href={href} aria-label={label} data-cursor={label}><Icon name={k} /></a></li>)}
            </ul>
          </div>
        </div>
      </div>
      <div className="footer-legal">
        <span>© 2026 {LEGAL_NAME}. All rights reserved.</span>
        <span className="legal-links"><a href="/terms">Terms of use</a><a href="/privacy">Privacy notice</a></span>
      </div>
    </footer>
  );
}

// ------------------------------------------------------------------ app
export default function App() {
  const canvasRef = useRef(null);
  const rootRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [entered, setEntered] = useState(reduced);
  const [sound, setSound] = useState(false);
  const sceneRef = useRef(null);
  const lenisRef = useRef(null);

  const startMusic = () => {
    try {
      getMusic().start().then((state) => { if (state !== 'running') setSound(false); });
      setSound(true);
    } catch { setSound(false); }
  };
  const toTop = () => {
    window.scrollTo(0, 0);
    lenisRef.current?.scrollTo(0, { immediate: true, force: true });
  };
  const enter = (withSound) => {
    toTop();
    setEntered(true);
    document.documentElement.classList.add('is-entered');
    lenisRef.current?.start();
    document.documentElement.classList.remove('is-locked');
    requestAnimationFrame(toTop);
    if (sceneRef.current && !reduced) gsap.to(sceneRef.current.uniforms.uIntro, { value: 1, duration: 4.2, ease: 'power2.inOut', delay: 0.4 });
    if (withSound) startMusic();
    track('enter', withSound ? 'sound' : 'silent');
  };
  const toggleSound = () => {
    if (sound) { music?.setMuted(true); setSound(false); } else startMusic();
    track('sound', sound ? 'off' : 'on');
  };

  useEffect(() => {
    let scene, lenis, killCursor = () => {}, killVideos = () => {}, cancelled = false;
    const root = rootRef.current;
    // The site always opens on the hero: ignore the browser's remembered scroll position and any #section in the address.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo(0, 0);
    if (reduced) document.documentElement.classList.add('is-entered');
    trackView();
    const onTrackClick = (e) => { const t = e.target.closest('[data-track], [data-enquiry], .socials a, .f-social, .domain'); if (t) track('click', t.dataset.track || t.dataset.enquiry || t.getAttribute('aria-label') || t.getAttribute('href')); };
    document.addEventListener('click', onTrackClick);
    const ctx = gsap.context(() => {}, root);

    // smooth scroll + in-page links that travel through every chapter on the way
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.09 });
      lenisRef.current = lenis;
      lenis.stop();
      document.documentElement.classList.add('is-locked');
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    }
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      const el = id === '#top' ? document.body : document.querySelector(id);
      if (!el) return;
      e.preventDefault();
      if (a.dataset.enquiry) window.dispatchEvent(new CustomEvent('adt:enquiry', { detail: a.dataset.enquiry }));
      if (lenis) lenis.scrollTo(id === '#top' ? 0 : el, { duration: 2.2, easing: (t) => 1 - Math.pow(1 - t, 4) });
      else el.scrollIntoView();
    };
    document.addEventListener('click', onClick);

    killVideos = lazyVideos(root);
    if (!reduced) killCursor = cursor();

    ctx.add(() => {
      if (reduced) return;
      splitReveal(root); scrubWords(root); scrambleLabels(root); reveals(root); marquees(root); magnetic(document);
      gsap.fromTo('.tl-line path', { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 80%', end: 'bottom 50%', scrub: true } });
    });

    // pinned chapters
    const pins = { dims: 0, worlds: 0 };
    const mm = gsap.matchMedia();
    mm.add({ wide: '(min-width: 761px)', narrow: '(max-width: 760px)', still: '(prefers-reduced-motion: reduce)' }, (c) => {
      const { wide, still } = c.conditions;
      if (still) return;
      const slides = root.querySelectorAll('.dim-slide'), ticks = root.querySelectorAll('[data-tick]'), now = root.querySelector('.dims-now');
      let cur = 0;
      ScrollTrigger.create({
        trigger: '.dims', start: 'top top', end: () => `+=${window.innerHeight * 4.2}`, pin: '.dims-pin', scrub: true,
        onUpdate: (self) => {
          pins.dims = self.progress;
          const k = Math.min(6, Math.floor(self.progress * 7));
          if (k !== cur) {
            slides[cur].classList.remove('on'); ticks[cur].classList.remove('on');
            slides[k].classList.add('on'); ticks[k].classList.add('on');
            now.textContent = `0${k + 1}`; cur = k;
          }
        },
      });
      if (wide) {
        const track = root.querySelector('.worlds-track');
        gsap.to(track, {
          x: () => -(track.scrollWidth - window.innerWidth), ease: 'none',
          scrollTrigger: { trigger: '.worlds', start: 'top top', end: () => `+=${track.scrollWidth - window.innerWidth}`, pin: '.worlds-pin', scrub: 1, invalidateOnRefresh: true, onUpdate: (self) => { pins.worlds = self.progress; } },
        });
      } else {
        root.querySelectorAll('.world').forEach((w, i) => ScrollTrigger.create({ trigger: w, start: 'top 60%', end: 'bottom 40%', onToggle: (s) => { if (s.isActive) pins.worlds = i / 2; } }));
      }
    });

    // the Assembly: one scene, one formation per chapter
    import('./scene/Assembly.js')
      .then((m) => m.createAssembly(canvasRef.current, { reducedMotion: reduced, faceUrl: `${BASE}art/face.json` }))
      .then((s) => {
        if (cancelled) { s.dispose(); return; }
        scene = s;
        sceneRef.current = s;
        if (isPhone()) prefetchLoop(LOOP_URL).catch(() => {});
        document.documentElement.classList.add('gl-ready');
        setReady(true);
        gsap.ticker.add(() => s.setBeat(music ? music.beat() : 0));

        const chapters = [...root.querySelectorAll('[data-chapter]')];
        const forms = chapters.map((el) => el.dataset.chapter);
        const railLinks = [...document.querySelectorAll('[data-rail]')];
        let tops = [];
        const measure = () => { tops = chapters.map((el) => el.getBoundingClientRect().top + window.scrollY); };
        measure();
        ScrollTrigger.addEventListener('refresh', measure);

        const update = () => {
          const vh = window.innerHeight, line = window.scrollY + vh * 0.6;
          let from = 0, to = 1, t = 1;
          for (let j = 1; j < tops.length; j++) {
            const s0 = tops[j] - vh * 0.35, e0 = tops[j] + vh * 0.25;
            if (line < s0) { from = j - 1; to = j; t = 0; break; }
            if (line <= e0) { from = j - 1; to = j; t = (line - s0) / (e0 - s0); break; }
            from = j - 1; to = j; t = 1;
          }
          s.setPair(forms[from], forms[to], t);
          const curIdx = t < 0.5 ? from : to;
          const cur = forms[curIdx];
          const K = MODES[cur][0][2];
          let prog;
          if (cur === 'seven') prog = pins.dims;
          else if (cur === 'portals') prog = pins.worlds;
          else {
            const top = tops[curIdx], bottom = tops[curIdx + 1] ?? document.documentElement.scrollHeight;
            prog = Math.min(1, Math.max(0, (line - top) / (bottom - top)));
          }
          s.setActive(K > 0 ? prog * (K - 1) : 0);
          s.setWorld([forms[from], forms[to]].includes('portals') ? pins.worlds * (WORLD_TINTS.length - 1) : -1);
          s.setHeroScroll(Math.min(1, window.scrollY / vh));
          railLinks.forEach((a, i) => a.classList.toggle('on', i === curIdx));
          if (t > 0.5 || curIdx === from) trackChapter(CHAPTERS[curIdx]?.[1] || forms[curIdx]);
        };
        ScrollTrigger.create({ start: 0, end: 'max', onUpdate: update });
        ScrollTrigger.refresh();
        update();
      })
      .catch((err) => { console.error(err); document.documentElement.classList.add('gl-failed'); setReady(true); });

    return () => {
      cancelled = true;
      document.removeEventListener('click', onClick);
      document.removeEventListener('click', onTrackClick);
      killVideos(); killCursor(); mm.revert(); ctx.revert();
      ScrollTrigger.getAll().forEach((t) => t.kill());
      lenis?.destroy(); scene?.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="gl" aria-hidden="true" />
      <div className="gl-fallback" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      {!reduced && <Preloader done={ready} entered={entered} onEnter={enter} />}
      <a href="#perspective" className="skip">Skip to content</a>
      <Header sound={sound} onSound={toggleSound} />
      {entered && (
        <button type="button" className={`sound-fab ${sound ? 'on' : ''}`} onClick={toggleSound} aria-pressed={sound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'}>
          <span className="eq-bars" aria-hidden="true"><i /><i /><i /><i /></span>
          <span>{sound ? 'Sound on' : 'Sound off'}</span>
        </button>
      )}
      <Rail />
      <main ref={rootRef}>
        <Hero />
        <div className="content">
          <Perspective />
          <Domains />
          <Marquee words={['F&B', 'Tech', 'Events', 'Artists', 'Live shows', 'Content design', 'MARCOM', 'Brand']} />
          <Dimensions />
          <Worlds />
          <FnB />
          <Tech />
          <Artists />
          <Work />
          <Season />
          <House />
          <Access />
        </div>
      </main>
      <Footer />
    </>
  );
}
