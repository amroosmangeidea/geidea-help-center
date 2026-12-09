import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const api = async (path, body) => {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: SUPABASE_KEY, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
};
const bodies = {};
const getBody = id => bodies[id] || (bodies[id] = api(`articles?select=body_en,body_ar&id=eq.${id}`).then(r => r[0] || null));
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const L = {
  en: { ph: 'Search articles', home: 'Home', na: 'This article isn’t available in English yet.', nf: 'Article not found.', cnt: 'articles', none: 'No results', other: 'العربية', back: 'Back to home', wa: 'Chat with support on WhatsApp', tip: 'Need more help? Contact us now, we’d love to help! 👋', ae: 'United Arab Emirates', eg: 'Egypt' },
  ar: { ph: 'ابحث في المقالات', home: 'الرئيسية', na: 'هذا المقال غير متوفر بالعربية بعد.', nf: 'المقال غير موجود.', cnt: 'مقالات', none: 'لا توجد نتائج', other: 'English', back: 'العودة إلى الرئيسية', wa: 'تواصل مع الدعم عبر واتساب', tip: 'تحتاج مساعدة أكثر؟ تواصل معنا الآن، يسعدنا مساعدتك! 👋', ae: 'الإمارات العربية المتحدة', eg: 'مصر' }
};
const S = { lang: 'en', secs: [], arts: [], set: {}, open: new Set(), pick: null, q: '', res: [], sel: -1, done: '' };
const ar = () => S.lang === 'ar';
const t = k => L[S.lang][k];
const aTitle = a => (ar() ? a.title_ar : a.title_en);
const sName = s => (ar() ? s.name_ar : s.name_en);
const cfg = k => { const r = S.set[k]; return r ? (ar() && r.value_ar ? r.value_ar : r.value_en) : ''; };

const own = s => S.arts.filter(a => a.section_id === s.id && aTitle(a));
const kids = s => S.secs.filter(x => x.parent_id === s.id);
const count = s => own(s).length + kids(s).reduce((m, k) => m + count(k), 0);
const has = (s, id) => own(s).some(a => a.id === id) || kids(s).some(k => has(k, id));
const first = s => own(s)[0] || kids(s).map(first).find(Boolean);

const curId = () => +(location.hash.match(/a\/(\d+)/) || [])[1] || 0;
// Accordion: pick = null (show the current section), -1 (all closed) or the id of the section the visitor opened
const isOpen = (s, cur) => s.parent_id ? (S.open.has(s.id) || (S.pick === null && has(s, cur))) : (S.pick === null ? has(s, cur) : S.pick === s.id);
function toggleSec(id) {
  const s = S.secs.find(x => x.id === id);
  if (s.parent_id) S.open.has(id) ? S.open.delete(id) : S.open.add(id);
  else { S.pick = isOpen(s, curId()) ? -1 : id; S.open.clear(); }
}
function syncTree() {
  const cur = curId();
  document.querySelectorAll('.side .sec').forEach(el => el.classList.toggle('open', isOpen(S.secs.find(x => x.id === +el.dataset.id), cur)));
}
function tree(cur) {
  const sec = s => {
    const o = isOpen(s, cur);
    const items = own(s).map(a => `<a class="ti-item${a.id === cur ? ' cur' : ''}" href="#/${S.lang}/a/${a.id}">${esc(aTitle(a))}</a>`).join('')
      + kids(s).filter(count).map(sec).join('');
    return `<div class="sec${o ? ' open' : ''}${has(s, cur) ? ' here' : ''}" data-id="${s.id}"><button data-sec="${s.id}"><i class="ti ti-chevron-${ar() ? 'left' : 'right'}"></i>${esc(sName(s))}</button><div class="kw"><div class="kids">${items}</div></div></div>`;
  };
  return S.secs.filter(s => !s.parent_id && count(s)).map(sec).join('');
}

const hl = s => {
  const e = esc(s), q = esc(S.q.trim());
  const i = q ? e.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? e : e.slice(0, i) + '<mark>' + e.slice(i, i + q.length) + '</mark>' + e.slice(i + q.length);
};
function dd() {
  if (!S.q.trim()) return '';
  if (!S.res.length) return S.done === S.q.trim() ? `<div class="none">${t('none')}</div>` : '';
  return S.res.map((r, i) => `<a class="${i === S.sel ? 'sel' : ''}" href="#/${S.lang}/a/${r.id}"><b>${hl(r.title)}</b><small>${esc(r.section_name)}</small><span>${hl(r.snippet)}</span></a>`).join('');
}
const searchBox = () => `<div class="search"><div class="sin"><i class="ti ti-search"></i><input id="q" value="${esc(S.q)}" placeholder="${t('ph')}" autocomplete="off"></div><button class="sclose" id="sclose" aria-label="close"><i class="ti ti-x"></i></button><div class="dd" id="dd">${dd()}</div></div>`;

function head(home) {
  const logo = `<img src="${esc(cfg('logo_url') || 'assets/logo.png')}"${cfg('logo_url') ? '' : ' width="23" height="30"'} alt="">`;
  const dark = document.documentElement.dataset.theme === 'dark';
  return `<header class="top">${home ? '' : '<button id="menu" aria-label="menu"><i class="ti ti-menu-2"></i></button>'}
    <a class="brand" href="#/${S.lang}">${logo}<img class="wm" src="assets/wordmark.png" width="65" height="22" alt="${esc(cfg('site_name'))}"><span class="sub">${esc(cfg('site_subtitle'))}</span></a>
    <span class="sp"></span>${home ? '' : searchBox() + '<button id="sbtn" aria-label="search"><i class="ti ti-search"></i></button>'}
    <button id="lang" class="pill">${t('other')}</button>
    <button id="theme" aria-label="theme"><i class="ti ti-${dark ? 'sun' : 'moon'}"></i></button></header>`;
}
const foot = () => (cfg('footer_text') ? `<div class="foot">${esc(cfg('footer_text'))}</div>` : '');

function home() {
  const custom = cfg('hero_image_url');
  const bg = `--hero:url('${esc(custom || 'assets/pattern-orange-tile-v4.webp')}')`;
  const cards = S.secs.filter(s => !s.parent_id && count(s)).map(s =>
    `<a class="card" href="#/${S.lang}/a/${first(s).id}"><span class="ic"><i class="ti ${esc(s.icon)}"></i></span><span><b>${esc(sName(s))}</b><small>${count(s)} ${t('cnt')}</small></span></a>`).join('');
  return head(true) + `<section class="hero${custom ? ' custom' : ''}" style="${bg}"><h1>${esc(cfg('hero_title'))}</h1><p>${esc(cfg('hero_subtitle'))}</p>${searchBox()}</section><div class="cards">${cards}</div>` + foot();
}

async function render() {
  const m = location.hash.match(/^#\/(en|ar)(?:\/a\/(\d+))?\/?$/);
  if (!m) { location.replace('#/' + (localStorage.getItem('lang') || (navigator.language.startsWith('ar') ? 'ar' : 'en'))); return; }
  S.lang = m[1]; localStorage.setItem('lang', S.lang);
  S.q = ''; S.res = []; S.open.clear(); S.pick = null; document.body.classList.remove('menu', 'searching');
  const h = document.documentElement;
  h.lang = S.lang; h.dir = ar() ? 'rtl' : 'ltr';
  $('#wa-title').textContent = t('wa'); $('#wa-btn').setAttribute('aria-label', t('wa')); $('#wa-ae b').textContent = t('ae'); $('#wa-eg b').textContent = t('eg'); $('#wa-tipt').textContent = t('tip');
  h.style.setProperty('--ac', cfg('accent_color') || '#ff4d00');
  document.title = `${cfg('site_name')} ${cfg('site_subtitle')}`.trim();
  const id = m[2] ? +m[2] : 0;
  if (!id) { $('#app').innerHTML = home(); window.scrollTo(0, 0); return; }

  const meta = S.arts.find(a => a.id === id);
  let main;
  if (!meta) main = `<p class="na">${t('nf')}</p><a href="#/${S.lang}">${t('back')}</a>`;
  else if (!aTitle(meta)) main = `<p class="na">${t('na')}</p><a href="#/${S.lang}">${t('back')}</a>`;
  else {
    let data = null;
    try { data = await getBody(id); } catch (e) { delete bodies[id]; console.error(e); }
    const sec = S.secs.find(s => s.id === meta.section_id);
    const par = sec && S.secs.find(s => s.id === sec.parent_id);
    const crumb = [`<a href="#/${S.lang}">${t('home')}</a>`, par && esc(sName(par)), sec && esc(sName(sec))].filter(Boolean).join(' / ');
    main = `<div class="crumb">${crumb}</div><h1>${esc(aTitle(meta))}</h1><div class="body">${data ? opt((ar() ? data.body_ar : data.body_en) || '') : ''}</div>`;
  }
  $('#app').innerHTML = head(false) + `<div class="wrap"><nav class="side">${tree(id)}</nav><main class="main"><article class="art">${main}</article></main></div>` + foot();
  wireVideos();
  window.scrollTo(0, 0);
}

let vio;
function wireVideos() {
  if (vio) vio.disconnect();
  vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting) { v.muted = true; v.play().catch(() => {}); } else v.pause(); }), { rootMargin: '100px' });
  document.querySelectorAll('.body video').forEach(v => vio.observe(v));
}
const opt = h => {
  let first = true;
  const sm = a => { const w = +(a.match(/\swidth="(\d+)"/) || [])[1], t = +(a.match(/\sheight="(\d+)"/) || [])[1]; return w && (w < 500 || t > w) ? ' class="sm"' : ''; };
  return h
    .replace(/<img\b([^>]*)>/g, (m, a) => '<img' + (first ? (first = false, ' fetchpriority="high"') : ' loading="lazy"') + ' decoding="async"' + sm(a) + a + '>')
    .replace(/<video\b([^>]*)>/g, (m, a) => '<video preload="metadata"' + sm(a) + a.replace(/\sautoplay(?:="[^"]*")?/, '') + '>');
};
let timer;
const closeLb = () => { const l = $('#lb'); l.classList.remove('on'); l.innerHTML = ''; };
const waToggle = open => { $('#wa-menu').hidden = !open; $('#wa-btn').setAttribute('aria-expanded', open); };
const waTip = show => { $('#wa-tip').hidden = !show; if (!show) try { sessionStorage.setItem('waTip', '1'); } catch (e) {} };
document.addEventListener('click', e => {
  if (e.target.closest('#wa-tipx')) return waTip(false);
  if (e.target.closest('#wa-btn, #wa-tip')) { waTip(false); waToggle($('#wa-menu').hidden); }
  else if (!e.target.closest('#wa-menu')) waToggle(false);
});
try { if (!sessionStorage.getItem('waTip')) setTimeout(() => { if ($('#wa-menu').hidden) $('#wa-tip').hidden = false; }, 2500); } catch (e) {}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeLb(); waToggle(false); } });
document.addEventListener('input', e => {
  if (e.target.id !== 'q') return;
  S.q = e.target.value; clearTimeout(timer);
  timer = setTimeout(async () => {
    const q = S.q.trim();
    if (q.length < 2) S.res = [];
    else { let data = []; try { data = await api('rpc/search_articles', { q, lang: S.lang }); } catch (e) { console.error(e); } if (q !== S.q.trim()) return; S.res = data || []; }
    S.done = q; S.sel = -1; $('#dd').innerHTML = dd();
  }, 200);
});
document.addEventListener('keydown', e => {
  if (e.target.id !== 'q') return;
  if (e.key === 'Escape') { S.q = ''; S.res = []; e.target.value = ''; }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = S.res.length; if (n) S.sel = (S.sel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; }
  else if (e.key === 'Enter' && S.res[S.sel]) location.hash = `#/${S.lang}/a/${S.res[S.sel].id}`;
  $('#dd').innerHTML = dd();
});
document.addEventListener('click', e => {
  const x = e.target;
  if (!x.closest('.top .search') && !x.closest('#sbtn')) document.body.classList.remove('searching');
  if (document.body.classList.contains('menu') && !x.closest('.side') && !x.closest('#menu')) document.body.classList.remove('menu');
  if (!x.closest('.search') && S.q) { S.q = ''; S.res = []; const d = $('#dd'); if (d) d.innerHTML = ''; }
  const sec = x.closest('[data-sec]');
  if (sec) { const id = +sec.dataset.sec; toggleSec(id); syncTree(); }
  else if (x.closest('#sbtn')) { document.body.classList.add('searching'); $('#q').focus(); }
  else if (x.closest('#sclose')) { document.body.classList.remove('searching'); S.q = ''; S.res = []; $('#q').value = ''; $('#dd').innerHTML = ''; }
  else if (x.closest('#menu')) document.body.classList.toggle('menu');
  else if (x.closest('#lang')) {
    const o = ar() ? 'en' : 'ar', id = +(location.hash.match(/a\/(\d+)/) || [])[1], a = S.arts.find(v => v.id === id);
    location.hash = a && (o === 'ar' ? a.title_ar : a.title_en) ? `#/${o}/a/${id}` : `#/${o}`;
  } else if (x.closest('#theme')) {
    const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = n; localStorage.setItem('theme', n); render();
  } else if (x.matches('.body img, .body video')) {
    const x2 = '<i class="ti ti-x lbx"></i>';
    $('#lb').innerHTML = x.tagName === 'VIDEO' ? `<video src="${esc(x.currentSrc || x.src)}" controls autoplay loop playsinline></video>${x2}` : `<img src="${esc(x.src)}" alt="">${x2}`;
    $('#lb').classList.add('on');
  } else if (x.closest('#lb') && x.tagName !== 'VIDEO') closeLb();
});

(async () => {
  document.documentElement.dataset.theme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const m = location.hash.match(/\/a\/(\d+)/);
  if (m) getBody(+m[1]).then(d => { const l = (location.hash.match(/#\/(en|ar)/) || [])[1], h = d && d['body_' + l], i = h && h.match(/<img[^>]*\ssrc="([^"]+)"/); if (i) new Image().src = i[1]; }).catch(() => {});
  try {
    const [a, b, c] = await Promise.all([api('sections?select=*&order=position'), api('articles?select=id,section_id,position,title_en,title_ar&order=position'), api('settings?select=*')]);
    S.secs = a; S.arts = b; S.set = Object.fromEntries(c.map(r => [r.key, r]));
  } catch (e) { $('#app').textContent = 'Could not load content.'; console.error(e); return; }
  addEventListener('hashchange', render);
  render();
})();
