// Theme toggle
const root = document.documentElement;
const themeBtn = document.getElementById('theme');
function syncThemeBtn() {
  const dark = root.dataset.theme === 'dark';
  themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  themeBtn.querySelector('use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
}
themeBtn.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('theme', root.dataset.theme);
  syncThemeBtn();
});
syncThemeBtn();

// Mobile menu
const menuBtn = document.getElementById('menuBtn');
const menu = document.getElementById('menu');
menuBtn.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', open);
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
menu.addEventListener('click', (e) => {
  if (e.target.tagName === 'A') { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
});

// Scroll reveal (staggered)
const io = new IntersectionObserver((entries) => {
  entries.forEach((entry, i) => {
    if (entry.isIntersecting) {
      entry.target.style.transitionDelay = `${i * 70}ms`;
      entry.target.classList.add('in');
      io.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
root.classList.add('js');
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
// Safety net: never leave content hidden if the observer doesn't fire
setTimeout(() => document.querySelectorAll('.reveal:not(.in)').forEach((el) => el.classList.add('in')), 2500);

document.getElementById('year').textContent = new Date().getFullYear();

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Project filters
const grid = document.querySelector('.projects');
const chips = document.querySelectorAll('.chip');
const filterStatus = document.getElementById('filterStatus');
chips.forEach((chip) => chip.addEventListener('click', () => {
  const f = chip.dataset.filter;
  chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
  let shown = 0;
  grid.querySelectorAll('.project').forEach((p) => {
    const on = f === 'all' || p.dataset.cat === f;
    p.hidden = !on;
    if (on) { shown++; p.classList.add('in'); }
  });
  grid.classList.toggle('filtered', f !== 'all');
  filterStatus.textContent = `Showing ${shown} project${shown === 1 ? '' : 's'}`;
}));

// Screenshot lightbox (native <dialog>: focus trap + Esc built in)
const lb = document.getElementById('lightbox');
const lbImg = document.getElementById('lbImg');
const lbCap = document.getElementById('lbCap');
let lastTrigger = null;
document.querySelectorAll('button.thumb').forEach((btn) => btn.addEventListener('click', () => {
  lastTrigger = btn;
  lbImg.src = btn.dataset.full;
  lbImg.alt = btn.dataset.caption;
  lbCap.textContent = btn.dataset.caption;
  lb.showModal();
}));
document.getElementById('lbClose').addEventListener('click', () => lb.close());
lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
lb.addEventListener('close', () => lastTrigger && lastTrigger.focus());

// Highlight the nav link for the section in view
const links = [...document.querySelectorAll('#menu a')];
const spy = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (!e.isIntersecting) return;
    links.forEach((a) => a.toggleAttribute('aria-current', a.getAttribute('href') === `#${e.target.id}`));
    links.forEach((a) => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true'); });
  });
}, { rootMargin: '-45% 0px -50% 0px' });
links.forEach((a) => { const s = document.querySelector(a.getAttribute('href')); if (s) spy.observe(s); });

// Hero parallax: layers move at different speeds while the hero is on screen
const layers = document.querySelectorAll('.hero [data-depth]');
let ticking = false;
function parallax() {
  ticking = false;
  if (reduceMotion.matches) return;
  const y = window.scrollY;
  if (y > window.innerHeight) return;
  layers.forEach((el) => { el.style.translate = `0 ${(y * parseFloat(el.dataset.depth) * 0.4).toFixed(1)}px`; });
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(parallax); } }, { passive: true });

// Code card: values type out, delete, and switch to the next word, one line at a time
(() => {
  const pre = document.querySelector('.code-card pre');
  const items = [...document.querySelectorAll('.code-card .cycle')].map((el) => ({
    el, words: JSON.parse(el.dataset.words), i: 0,
  }));
  if (!pre || !items.length) return;

  // Reserve the tallest layout so the card never jumps in height
  function reserveHeight() {
    pre.style.minHeight = '';
    const saved = items.map((it) => it.el.textContent);
    let max = pre.offsetHeight;
    const longest = items.map((it) => it.words.reduce((a, b) => (b.length > a.length ? b : a)));
    items.forEach((it, k) => { it.el.textContent = longest[k]; });
    max = Math.max(max, pre.offsetHeight);
    items.forEach((it, k) => { it.el.textContent = saved[k]; });
    pre.style.minHeight = max + 'px';
  }
  reserveHeight();
  addEventListener('resize', reserveHeight);

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function run() {
    let k = 0;
    await wait(1800);
    for (;;) {
      if (document.hidden) { await wait(500); continue; }
      const it = items[k];
      const next = it.words[(it.i + 1) % it.words.length];
      it.i = (it.i + 1) % it.words.length;
      if (still()) {
        it.el.textContent = next;
      } else {
        it.el.classList.add('typing');
        for (let t = it.el.textContent; t.length; t = t.slice(0, -1)) { it.el.textContent = t.slice(0, -1); await wait(28); }
        await wait(220);
        for (let n = 1; n <= next.length; n++) { it.el.textContent = next.slice(0, n); await wait(55 + Math.random() * 45); }
        await wait(600);
        it.el.classList.remove('typing');
      }
      k = (k + 1) % items.length;
      await wait(still() ? 2500 : 900);
    }
  }
  run();
})();
