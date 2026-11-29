import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import AccessForm from './AccessForm.jsx';
import {
  NAV, PILLARS, DIMENSIONS, WORLDS, FNB, TECH, WORK, SEASON, FOUNDERS, LEGAL_NAME, EMAILS, SITE,
} from './content.js';

gsap.registerPlugin(ScrollTrigger);

const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Star({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 0c.8 6.4 4.8 10.6 12 12-7.2 1.4-11.2 5.6-12 12-.8-6.4-4.8-10.6-12-12C7.2 10.6 11.2 6.4 12 0z" fill="currentColor" />
    </svg>
  );
}

function Wordmark({ as: Tag = 'span', className = '' }) {
  return (
    <Tag className={`wordmark ${className}`}>
      <span className="wm-a">ANOTHER</span> <span className="wm-d">DIMENSION</span>
    </Tag>
  );
}

function Tagline({ className = '' }) {
  return (
    <p className={`tagline ${className}`}>
      <span>DISCOVER</span> <span>THE</span> <span>PERSPECTIVE</span>
    </p>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`site-header ${solid ? 'is-solid' : ''} ${open ? 'is-open' : ''}`}>
      <a href="#top" className="brand" aria-label="Another Dimension, home" onClick={() => setOpen(false)}>
        <Star className="brand-star" />
        <Wordmark />
      </a>
      <nav id="site-nav" aria-label="Main">
        {NAV.map(([label, href]) => (
          <a key={href} href={href} onClick={() => setOpen(false)}>{label}</a>
        ))}
        <a href="#access" className="btn btn-ghost" onClick={() => setOpen(false)}>Request access</a>
      </nav>
      <button className="menu-btn" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
        <span /><span />
        <span className="sr-only">Menu</span>
      </button>
    </header>
  );
}

function Hero() {
  return (
    <section id="top" className="hero" aria-label="Another Dimension">
      <div className="hero-copy">
        <p className="eyebrow hero-eyebrow">F&amp;B <i>|</i> Tech <i>|</i> Events</p>
        <h1 className="hero-title">
          <Wordmark />
          <Star className="hero-star" />
        </h1>
        <Tagline />
      </div>
      <a href="#perspective" className="scroll-cue" aria-label="Scroll to explore">
        <span>Scroll</span><i />
      </a>
    </section>
  );
}

function SectionHead({ no, kicker, title, children }) {
  return (
    <div className="section-head">
      <p className="eyebrow rv"><span className="no">{no}</span> {kicker}</p>
      <h2 className="rv">{title}</h2>
      {children && <p className="lede rv">{children}</p>}
    </div>
  );
}

function Perspective() {
  return (
    <section id="perspective" className="section perspective">
      <p className="eyebrow rv"><span className="no">01</span> The perspective</p>
      <p className="statement rv">
        Music, light, screens and people. Scattered moments, assembled into <em>one night</em> you can’t
        explain to anyone who wasn’t there.
      </p>
      <div className="pillars rv">
        {PILLARS.map((p) => (
          <article key={p.title} className="pillar">
            <Star className="pillar-star" />
            <h3>{p.title}</h3>
            <p>{p.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Dimensions() {
  return (
    <section id="dimensions" className="section">
      <SectionHead no="02" kicker="Seven dimensions" title="One house. Seven ways in.">
        Every night we make draws on all seven. Every client can start with one.
      </SectionHead>
      <ol className="dims">
        {DIMENSIONS.map(([name, body], i) => (
          <li key={name} className="dim rv">
            <span className="dim-no">0{i + 1}</span>
            <h3>{name}</h3>
            <p>{body}</p>
          </li>
        ))}
        <li className="dim dim-cta rv">
          <h3>Start with one.</h3>
          <a href="#access" data-enquiry="Private or corporate event" className="btn btn-ghost">Talk to us</a>
        </li>
      </ol>
    </section>
  );
}

function Worlds() {
  return (
    <section id="worlds" className="section">
      <SectionHead no="03" kicker="Three worlds" title="Every night is a place.">
        Each world is staged end to end: set, sound, dress code, menu, and live AI visuals mapped onto our LED rigs.
      </SectionHead>
      <div className="worlds">
        {WORLDS.map((w) => (
          <article key={w.name} className="world rv" style={{ '--hue': w.hue }}>
            <div className="world-art" aria-hidden="true"><span>{w.no}</span></div>
            <p className="world-era">{w.era}</p>
            <h3>{w.name}</h3>
            <p>{w.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function FnB() {
  return (
    <section id="fnb" className="section split">
      <SectionHead no="04" kicker="Food & beverage" title="Five to seven stars. Party only.">
        We don’t run restaurants. We run the bar and the table on the nights that matter, to the standard of the
        best hotels in the world.
      </SectionHead>
      <ul className="list">
        {FNB.map((f) => (
          <li key={f} className="rv"><Star className="li-star" />{f}</li>
        ))}
      </ul>
    </section>
  );
}

function Tech() {
  return (
    <section id="tech" className="section">
      <SectionHead no="05" kicker="Tech, LED & AV" title="The rig is the room.">
        Led by twenty-eight years of AV and infrastructure engineering. Every show we build is specified, tested
        and certified, and the same equipment is available for your event.
      </SectionHead>
      <div className="specs rv">
        {TECH.map(([k, v]) => (
          <div key={k} className="spec">
            <h3>{k}</h3>
            <p>{v}</p>
          </div>
        ))}
      </div>
      <a href="#access" data-enquiry="LED, sound or lighting rental" className="cta-band rv">
        <span>
          <strong>Rent the rig.</strong> LED walls, sound and lighting for your event, with crew.
        </span>
        <span className="btn btn-solid">Get a quote</span>
      </a>
    </section>
  );
}

function Artists() {
  return (
    <section id="artists" className="section">
      <SectionHead no="06" kicker="Artist management" title="The roster.">
        Exclusive management and bookings across electronic, commercial and live fusion. First signings are
        announced with Season 01.
      </SectionHead>
      <div className="roster">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="artist rv">
            <div className="artist-ph" aria-hidden="true" />
            <p>Artist {String(i + 1).padStart(2, '0')}</p>
            <span>Announcing soon</span>
          </div>
        ))}
      </div>
      <p className="aside rv">
        Artist or agency? <a href="#access" data-enquiry="Artist booking">Talk to us</a>.
      </p>
    </section>
  );
}

function Work() {
  return (
    <section id="work" className="section">
      <SectionHead no="07" kicker="Selected work" title="Proof, in pictures." />
      <div className="work">
        {WORK.map((w, i) => (
          <figure key={w} className={`work-tile rv ${[0, 3, 4].includes(i) ? 'wide' : ''}`}>
            <div className="work-ph" aria-hidden="true"><Star className="work-star" /></div>
            <figcaption><span>{w}</span><em>Image coming soon</em></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Season() {
  return (
    <section id="season" className="section">
      <SectionHead no="08" kicker="Season 01 · 2027" title="Four nights. One summer.">
        Dates and venues go to the guestlist first.
      </SectionHead>
      <ol className="season">
        {SEASON.map((s) => (
          <li key={s.month} className="rv">
            <p className="s-month">{s.month}</p>
            <div>
              <h3>{s.title}</h3>
              <p className="s-world">{s.world}</p>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Founders() {
  return (
    <section id="founders" className="section">
      <SectionHead no="09" kicker="The house" title="Built by three." />
      <div className="founders">
        {FOUNDERS.map((f) => (
          <article key={f.name} className="founder rv">
            <div className="monogram" aria-hidden="true">
              {f.name.split(' ').map((p) => p[0]).join('')}
            </div>
            <p className="f-role">{f.role} · {f.lens}</p>
            <h3>{f.name}</h3>
            <p>{f.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Access() {
  return (
    <section id="access" className="section access">
      <SectionHead no="10" kicker="Request access" title="By invitation. Ask for yours.">
        Join the guestlist for Season 01, or tell us about your event, your rig, your artist or your brand.
      </SectionHead>
      <AccessForm />
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div>
          <Wordmark className="footer-wm" />
          <Tagline className="footer-tag" />
        </div>
        <div className="footer-cols">
          <div>
            <p className="eyebrow">Write to us</p>
            <a href={`mailto:${EMAILS.nonidh}`}>{EMAILS.nonidh}</a>
            <a href={`mailto:${EMAILS.manpreet}`}>{EMAILS.manpreet}</a>
          </div>
          <div>
            <p className="eyebrow">Find us</p>
            <a href={`https://${SITE}`}>{SITE}</a>
            <span>New Delhi, India</span>
          </div>
        </div>
      </div>
      <div className="footer-legal">
        <span>© 2026 {LEGAL_NAME}. All rights reserved.</span>
        <a href="/privacy">Privacy notice</a>
      </div>
    </footer>
  );
}

export default function App() {
  const canvasRef = useRef(null);

  // 3D hero
  useEffect(() => {
    let hero;
    let st;
    let cancelled = false;
    import('./hero/CubeWave.js')
      .then((m) => m.createCubeWave(canvasRef.current, { reducedMotion: reduced }))
      .then((h) => {
        if (cancelled) { h.dispose(); return; }
        hero = h;
        document.documentElement.classList.add('gl-ready');
        if (!reduced) gsap.to(h.uniforms.uAssemble, { value: 1, duration: 4.2, ease: 'power2.inOut', delay: 0.2 });
        st = ScrollTrigger.create({
          trigger: '.hero',
          start: 'top top',
          end: 'bottom top',
          onUpdate: (self) => h.setScroll(self.progress),
        });
        h.setScroll(Math.min(1, window.scrollY / window.innerHeight));
      })
      .catch(() => document.documentElement.classList.add('gl-failed'));
    return () => { cancelled = true; st && st.kill(); hero && hero.dispose(); };
  }, []);

  // Smooth scroll and reveals
  useEffect(() => {
    let lenis;
    if (!reduced) {
      lenis = new Lenis({ lerp: 0.1 });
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
      if (lenis) lenis.scrollTo(id === '#top' ? 0 : el, { offset: -70 });
      else el.scrollIntoView();
    };
    document.addEventListener('click', onClick);

    const ctx = gsap.context(() => {
      if (reduced) return;
      gsap.from('.hero-copy > *', { y: 30, opacity: 0, duration: 1.4, ease: 'power3.out', stagger: 0.15, delay: 1.6 });
      gsap.utils.toArray('.rv').forEach((el) => {
        gsap.from(el, {
          y: 36, opacity: 0, duration: 1.1, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        });
      });
    });
    return () => { document.removeEventListener('click', onClick); ctx.revert(); lenis && lenis.destroy(); };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="gl" aria-hidden="true" />
      <div className="gl-fallback" aria-hidden="true" />
      <a href="#perspective" className="skip">Skip to content</a>
      <Header />
      <main>
        <Hero />
        <div className="content">
          <Perspective />
          <Dimensions />
          <Worlds />
          <FnB />
          <Tech />
          <Artists />
          <Work />
          <Season />
          <Founders />
          <Access />
        </div>
      </main>
      <Footer />
    </>
  );
}
