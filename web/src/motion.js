// Text and UI motion for the site. GSAP (free incl. SplitText + ScrambleText since 2025).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin';

gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin);
export { gsap, ScrollTrigger };

/** Headings: characters rise out of a line mask. */
export function splitReveal(root) {
  root.querySelectorAll('[data-split]').forEach((el) => {
    const split = SplitText.create(el, { type: 'lines,words,chars', mask: 'lines', linesClass: 'sl', wordsClass: 'sword' });
    gsap.from(split.chars, {
      yPercent: 115, rotate: 6, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: { each: 0.018 },
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
}

/** Statements: words light up one by one as you scroll through them. */
export function scrubWords(root) {
  root.querySelectorAll('[data-scrub]').forEach((el) => {
    const split = SplitText.create(el, { type: 'words', wordsClass: 'sw' });
    gsap.fromTo(split.words, { opacity: 0.12, filter: 'blur(6px)' }, {
      opacity: 1, filter: 'blur(0px)', ease: 'none', stagger: 0.1,
      scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true },
    });
  });
}

/** Mono labels: scramble into place like a departure board. */
export function scrambleLabels(root) {
  root.querySelectorAll('[data-scramble]').forEach((el) => {
    const text = el.textContent;
    gsap.fromTo(el, { scrambleText: { text: ' ', chars: '░▒▓01<>/' } }, {
      scrambleText: { text, chars: 'ADT01▒░', revealDelay: 0.2, speed: 0.6 }, duration: 1.2, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });
}

/** Fades and lifts for everything else marked .rv; media wipes in with a clip-path. */
export function reveals(root) {
  root.querySelectorAll('.rv').forEach((el) => {
    gsap.from(el, { y: 40, opacity: 0, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });
  root.querySelectorAll('[data-wipe]').forEach((el) => {
    gsap.fromTo(el, { clipPath: 'inset(18% 12% 18% 12% round 28px)' }, {
      clipPath: 'inset(0% 0% 0% 0% round 18px)', ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 35%', scrub: true },
    });
    const media = el.querySelector('video, img');
    if (media) gsap.fromTo(media, { scale: 1.25 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count);
    const o = { v: 0 };
    gsap.to(o, { v: to, duration: 1.6, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-IN'); }, scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
}

/** Videos play only while on screen. */
export function lazyVideos(root) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const io = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) {
        if (target.preload === 'none') { target.preload = 'auto'; target.load(); }
        target.play().then(() => target.classList.add('is-playing')).catch(() => {});
      } else target.pause();
    });
  }, { rootMargin: '200px 0px' });
  root.querySelectorAll('video[data-lazy]').forEach((v) => io.observe(v));
  return () => io.disconnect();
}

/** Marquee bands lean with scroll velocity. */
export function marquees(root) {
  const bands = root.querySelectorAll('.marquee-track');
  if (!bands.length) return;
  const skew = gsap.quickTo(bands, 'skewX', { duration: 0.4, ease: 'power3' });
  ScrollTrigger.create({ onUpdate: (self) => skew(gsap.utils.clamp(-8, 8, self.getVelocity() / -260)) });
}

/** Buttons drift toward the cursor. */
export function magnetic(root) {
  root.querySelectorAll('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); x((e.clientX - r.left - r.width / 2) * 0.3); y((e.clientY - r.top - r.height / 2) * 0.4); });
    el.addEventListener('pointerleave', () => { x(0); y(0); });
  });
}

/** A ring cursor that grows and labels media ("Play", "View"). Desktop pointers only. */
export function cursor() {
  if (!window.matchMedia('(pointer: fine)').matches) return () => {};
  const c = document.createElement('div');
  c.className = 'cursor';
  c.innerHTML = '<span></span>';
  document.body.appendChild(c);
  const label = c.firstChild;
  const x = gsap.quickTo(c, 'x', { duration: 0.35, ease: 'power3' });
  const y = gsap.quickTo(c, 'y', { duration: 0.35, ease: 'power3' });
  const move = (e) => {
    x(e.clientX); y(e.clientY);
    const t = e.target.closest('[data-cursor], a, button, input, select, textarea');
    c.classList.toggle('is-link', !!t && !t.dataset.cursor);
    c.classList.toggle('is-media', !!t?.dataset.cursor);
    label.textContent = t?.dataset.cursor || '';
  };
  window.addEventListener('pointermove', move, { passive: true });
  document.documentElement.classList.add('has-cursor');
  return () => { window.removeEventListener('pointermove', move); c.remove(); document.documentElement.classList.remove('has-cursor'); };
}
