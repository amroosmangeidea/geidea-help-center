import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const S = { secs: [], arts: [], set: {}, cur: null, lang: 'en', dirty: false, drag: null, range: null };
document.documentElement.dataset.theme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const msg = (t, err) => { const m = $('#msg'); if (!m) return alert(t); m.textContent = t; m.style.color = err ? '#c0392b' : 'var(--mu)'; clearTimeout(msg.t); msg.t = setTimeout(() => (m.textContent = ''), 5000); };
const curArt = () => S.arts.find(a => a.id === S.cur);
const kids = s => S.secs.filter(x => x.parent_id === s.id);
const arts = s => S.arts.filter(a => a.section_id === s.id);
const okLeave = () => !S.dirty || confirm('You have unsaved changes. Discard them?');
window.addEventListener('beforeunload', e => { if (S.dirty) e.preventDefault(); });

function login(err) {
  $('#app').innerHTML = `<form id="lf" class="login"><h2>Admin login</h2><input id="em" type="email" placeholder="Email" required><input id="pw" type="password" placeholder="Password" required><button class="pri">Log in</button><p class="err">${esc(err || '')}</p></form>`;
  $('#lf').onsubmit = async e => { e.preventDefault(); const { error } = await sb.auth.signInWithPassword({ email: $('#em').value, password: $('#pw').value }); error ? login(error.message) : boot(); };
}
async function load() {
  const [a, b, c] = await Promise.all([
    sb.from('sections').select('*').order('position'),
    sb.from('articles').select('*').order('position'),
    sb.from('settings').select('*')]);
  if (a.error || b.error || c.error) return msg('Could not load data', 1);
  S.secs = a.data; S.arts = b.data; S.set = Object.fromEntries(c.data.map(r => [r.key, r]));
}
async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return login();
  const { data: ok } = await sb.rpc('is_admin');
  if (!ok) { await sb.auth.signOut(); return login('This account is not an admin.'); }
  await load();
  $('#app').innerHTML = `<header class="top"><b>Admin</b><span id="msg" class="mu"></span><span class="sp"></span>
    <button data-act="settings"><i class="ti ti-settings"></i> Settings</button><button data-act="export"><i class="ti ti-download"></i> Export backup</button>
    <a href="index.html" target="_blank" class="pill" style="padding:6px 10px;border-radius:6px;text-decoration:none"><i class="ti ti-external-link"></i> View site</a>
    <button data-act="logout">Log out</button></header><div class="ad"><aside id="tree"></aside><section id="ed"></section></div>`;
  tree(); editor();
}

/* ---------- structure tree ---------- */
function secHtml(s) {
  return `<div class="sx"><div class="sh" draggable="true" data-t="s" data-id="${s.id}"><i class="ti ti-grip-vertical"></i><i class="ti ${esc(s.icon)}"></i><span>${esc(s.name_en)}</span><span class="ar">${esc(s.name_ar)}</span><span class="sp"></span>
    <button data-act="editsec" data-id="${s.id}" title="Edit section"><i class="ti ti-pencil"></i></button><button data-act="delsec" data-id="${s.id}" title="Delete section"><i class="ti ti-trash"></i></button></div>`
    + arts(s).map(a => `<div class="ai${a.id === S.cur ? ' cur' : ''}" draggable="true" data-t="a" data-id="${a.id}" data-act="open"><i class="ti ti-grip-vertical"></i>${esc(a.title_en || a.title_ar)}<small>${a.title_en ? 'EN' : ''} ${a.title_ar ? 'AR' : ''}</small></div>`).join('')
    + kids(s).map(secHtml).join('')
    + `<button class="add" data-act="newart" data-id="${s.id}"><i class="ti ti-plus"></i> New article</button></div>`;
}
function tree() {
  $('#tree').innerHTML = S.secs.filter(s => !s.parent_id).map(secHtml).join('') + `<button class="add" style="margin:10px 0" data-act="newsec"><i class="ti ti-plus"></i> New section</button>`;
}

document.addEventListener('dragstart', e => { const el = e.target.closest?.('[data-t]'); if (el) S.drag = { t: el.dataset.t, id: +el.dataset.id }; });
document.addEventListener('dragover', e => { const el = e.target.closest?.('[data-t]'); if (el && S.drag) { e.preventDefault(); document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); el.classList.add('over'); } });
document.addEventListener('dragend', () => { S.drag = null; document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); });
document.addEventListener('drop', async e => {
  const el = e.target.closest?.('[data-t]'); if (!el || !S.drag) return; e.preventDefault();
  const d = S.drag, tt = el.dataset.t, tid = +el.dataset.id; S.drag = null;
  if (d.t === tt && d.id === tid) return;
  if (d.t === 'a') {
    const a = S.arts.find(x => x.id === d.id);
    const secId = tt === 'a' ? S.arts.find(x => x.id === tid).section_id : tid;
    const ids = arts({ id: secId }).map(x => x.id).filter(x => x !== d.id);
    tt === 'a' ? ids.splice(ids.indexOf(tid), 0, d.id) : ids.push(d.id);
    if (a.section_id !== secId) await sb.from('articles').update({ section_id: secId }).eq('id', d.id);
    await sb.rpc('reorder_articles', { ids });
  } else {
    if (tt !== 's') return;
    const s = S.secs.find(x => x.id === d.id), tg = S.secs.find(x => x.id === tid);
    if (tg.parent_id === s.id) return;
    if (tg.parent_id && kids(s).length) return msg('A section that has subsections can’t become a subsection.', 1);
    if (s.parent_id !== tg.parent_id) await sb.from('sections').update({ parent_id: tg.parent_id }).eq('id', s.id);
    const ids = S.secs.filter(x => x.parent_id === tg.parent_id && x.id !== s.id).map(x => x.id);
    ids.splice(ids.indexOf(tg.id), 0, s.id);
    await sb.rpc('reorder_sections', { ids });
  }
  await load(); tree(); msg('Order saved');
});

/* ---------- editor ---------- */
function editor() {
  const a = curArt(), ed = $('#ed');
  if (!a) { ed.innerHTML = '<p class="mu">Select an article on the left, or create a new one.</p>'; return; }
  const L = S.lang, name = L === 'ar' ? 'Arabic' : 'English';
  const tabs = `<div class="tabs">${['en', 'ar'].map(l => `<button class="tab${l === L ? ' on' : ''}" data-act="lang" data-l="${l}">${l === 'en' ? 'English' : 'العربية'}${a['title_' + l] ? '' : ' (not created)'}</button>`).join('')}</div>`;
  if (a['title_' + L] == null) { ed.innerHTML = tabs + `<div class="empty"><p>There is no ${name} version of this article yet.</p><button class="pri" data-act="mkver">Create the ${name} version</button></div>`; return; }
  const b = (cmd, ic, t) => `<button data-cmd="${cmd}" title="${t}"><i class="ti ti-${ic}"></i></button>`;
  ed.innerHTML = tabs + `<div class="tb">${b('h2', 'h-2', 'Heading')}${b('h3', 'h-3', 'Subheading')}${b('p', 'pilcrow', 'Paragraph')}${b('bold', 'bold', 'Bold')}${b('italic', 'italic', 'Italic')}${b('insertUnorderedList', 'list', 'Bullets')}${b('insertOrderedList', 'list-numbers', 'Numbers')}${b('link', 'link', 'Link')}${b('removeFormat', 'clear-formatting', 'Clear formatting')}<span class="sp"></span>${b('image', 'photo', 'Add screenshot')}${b('video', 'video', 'Add video clip')}</div>
    <input id="ti" dir="${L === 'ar' ? 'rtl' : 'ltr'}" value="${esc(a['title_' + L])}" placeholder="Title">
    <div id="body" class="body" contenteditable="true" dir="${L === 'ar' ? 'rtl' : 'ltr'}">${a['body_' + L]}</div>
    <div class="acts"><button class="pri" data-act="save"><i class="ti ti-check"></i> Save</button><a href="index.html#/${L}/a/${a.id}" target="_blank">View on site</a><span class="sp"></span><button data-act="delart" style="color:#c0392b"><i class="ti ti-trash"></i> Delete article</button></div>
    <input type="file" id="file" hidden>`;
}
document.addEventListener('input', e => { if (e.target.id === 'ti' || e.target.id === 'body') S.dirty = true; });
document.addEventListener('selectionchange', () => { const b = $('#body'), s = getSelection(); if (b && s.rangeCount && b.contains(s.anchorNode)) S.range = s.getRangeAt(0).cloneRange(); });
/* ---------- paste: keep headings, lists, bold, italic and links; drop everything else ---------- */
const P_KEEP = { h2: 'h2', h3: 'h3', p: 'p', div: 'div', ul: 'ul', ol: 'ol', li: 'li', b: 'b', strong: 'b', i: 'i', em: 'i', br: 'br' };
const P_MAP = { h1: 'h2', h4: 'h3', h5: 'h3', h6: 'h3', tr: 'p' };
const P_DROP = new Set(['script', 'style', 'meta', 'title', 'head', 'link', 'noscript', 'img', 'video', 'audio', 'iframe', 'svg', 'canvas', 'object', 'embed', 'button', 'input', 'select', 'textarea', 'form']);
const P_BLOCK = '(?:p|div|ul|ol|li|h2|h3)';
function cleanPaste(html) {
  const src = new DOMParser().parseFromString(html, 'text/html'), out = document.createElement('div');
  const walk = (node, parent) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { parent.append(n.textContent.replace(/[ \t\r\n\u00a0]+/g, ' ')); continue; }
      if (n.nodeType !== 1) continue;
      let t = n.tagName.toLowerCase();
      if (P_DROP.has(t)) continue;
      t = P_MAP[t] || t;
      const st = n.getAttribute('style') || '';
      if (t === 'b' && /font-weight:\s*(normal|[1-5]00)/i.test(st)) t = 'span'; // Google Docs wraps everything in a "normal" <b>
      let tag = P_KEEP[t], href = '';
      if (t === 'a') { href = n.getAttribute('href') || ''; if (/^(https?:|mailto:|tel:|#|\/)/i.test(href)) tag = 'a'; }
      let target = parent;
      if (tag === 'br') { parent.append(document.createElement('br')); continue; }
      if (tag) { const el = document.createElement(tag); if (tag === 'a') el.setAttribute('href', href); parent.append(el); target = el; }
      if (t === 'span' && /font-weight:\s*(bold|[6-9]00)/i.test(st)) { const el = document.createElement('b'); target.append(el); target = el; }
      if (t === 'span' && /font-style:\s*italic/i.test(st)) { const el = document.createElement('i'); target.append(el); target = el; }
      walk(n, target);
      if (t === 'td' || t === 'th') parent.append(' ');
    }
  };
  walk(src.body, out);
  out.querySelectorAll('h2 b, h3 b').forEach(b => b.replaceWith(...b.childNodes));  // headings are already bold
  out.querySelectorAll('li').forEach(li => { if (li.children.length === 1 && li.firstElementChild.tagName === 'P') li.firstElementChild.replaceWith(...li.firstElementChild.childNodes); });  // Google Docs puts a <p> inside every <li>
  [...out.querySelectorAll('*')].reverse().forEach(el => { if (el.tagName !== 'BR' && !el.textContent.trim()) el.remove(); });
  if (out.children.length === 1 && /^(P|DIV)$/.test(out.firstElementChild.tagName) && out.childNodes.length === 1) return out.firstElementChild.innerHTML.trim();  // one plain line: paste inline
  return out.innerHTML
    .replace(new RegExp(`(<\\/?${P_BLOCK}>)\\s+(?=<\\/?${P_BLOCK}[ >])`, 'g'), '$1')
    .replace(new RegExp(`(<${P_BLOCK}>)\\s+`, 'g'), '$1')
    .replace(new RegExp(`\\s+(<\\/${P_BLOCK}>)`, 'g'), '$1').trim();
}
document.addEventListener('paste', e => {
  if (!e.target.closest?.('#body')) return;
  e.preventDefault();
  const cd = e.clipboardData, h = cd.getData('text/html'), clean = h ? cleanPaste(h) : '';
  if (clean) { document.execCommand('insertHTML', false, clean); msg('Pasted with formatting (headings, lists, bold kept)'); }
  else { document.execCommand('insertText', false, cd.getData('text/plain')); msg('The clipboard had no formatting, so it was pasted as plain text'); }
});
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's' && $('#body')) { e.preventDefault(); save(); } });
document.addEventListener('mousedown', e => { if (e.target.closest('.tb button')) e.preventDefault(); });

// Puts media on its own line: after the block the cursor is in (never inside a heading or list)
function insBlock(html) {
  const b = $('#body'); b.focus();
  let n = S.range && b.contains(S.range.startContainer) ? S.range.startContainer : null;
  while (n && n.parentNode !== b) n = n.parentNode;
  const w = document.createElement('div'); w.innerHTML = `<p>${html}</p>`;
  const p = w.firstChild;
  const empty = n && n.nodeType === 1 && !n.querySelector('img,video') && !n.textContent.trim();
  if (!n) b.append(p); else if (empty) n.replaceWith(p); else n.after(p);
  if (!p.nextElementSibling) { const e = document.createElement('p'); e.innerHTML = '<br>'; p.after(e); }
  const r = document.createRange(); r.setStart(p.nextElementSibling, 0); r.collapse(true);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r); S.range = r.cloneRange(); S.dirty = true;
}
async function upload(file) {
  if (file.size > 50 * 1024 * 1024) { msg('File is larger than 50 MB.', 1); return null; }
  const name = Date.now() + '-' + file.name.replace(/[^\w.\-]+/g, '_');
  const { error } = await sb.storage.from('media').upload(name, file, { cacheControl: '31536000' });
  if (error) { msg(error.message, 1); return null; }
  return sb.storage.from('media').getPublicUrl(name).data.publicUrl;
}
async function prep(file) {
  if (!file.type.startsWith('image/') || /^image\/(gif|svg)/.test(file.type)) return { file, w: 0, h: 0 };
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / bmp.width);
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.85));
    if (blob && blob.size < file.size) return { file: new File([blob], file.name.replace(/\.\w+$/, '') + '.webp', { type: 'image/webp' }), w, h };
    return { file, w: bmp.width, h: bmp.height };
  } catch (e) { return { file, w: 0, h: 0 }; }
}
const vdim = f => new Promise(r => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { r({ w: v.videoWidth, h: v.videoHeight }); URL.revokeObjectURL(v.src); }; v.onerror = () => r({ w: 0, h: 0 }); v.src = URL.createObjectURL(f); });
function cmd(c) {
  if (['h2', 'h3', 'p'].includes(c)) document.execCommand('formatBlock', false, c);
  else if (c === 'link') { const u = prompt('Link address (leave empty to remove the link):', 'https://'); if (u) document.execCommand('createLink', false, u); else if (u === '') document.execCommand('unlink'); }
  else if (c === 'image' || c === 'video') { const f = $('#file'); f.accept = c === 'image' ? 'image/*' : 'video/*'; f.dataset.kind = c; f.value = ''; f.click(); }
  else document.execCommand(c);
  S.dirty = true;
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  const f = e.target.files[0], img = e.target.dataset.kind === 'image'; msg('Optimizing and uploading…');
  const p = img ? await prep(f) : { file: f, ...(await vdim(f)) };
  const url = await upload(p.file); if (!url) return;
  const d = p.w ? ` width="${p.w}" height="${p.h}"` : '';
  insBlock(img ? `<img src="${url}"${d} alt="">` : `<video src="${url}"${d} autoplay loop muted playsinline></video>`); msg('Uploaded. Remember to save.');
});
async function save() {
  const a = curArt(), L = S.lang, title = $('#ti').value.trim();
  if (!title) return msg('The title can’t be empty.', 1);
  const { error } = await sb.from('articles').update({ ['title_' + L]: title, ['body_' + L]: $('#body').innerHTML }).eq('id', a.id);
  if (error) return msg(error.message, 1);
  S.dirty = false; await load(); tree(); msg('Saved');
}

/* ---------- dialogs ---------- */
function ask(title, fields, ok = 'Save') {
  return new Promise(res => {
    const o = document.createElement('div'); o.className = 'ov';
    o.innerHTML = `<form class="md"><h3>${title}</h3>${fields.map(f => `<label>${f.l}${f.sel
      ? `<select name="${f.n}">${f.sel.map(([v, t]) => `<option value="${v}"${String(v) === String(f.v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
      : `<input name="${f.n}" value="${esc(f.v || '')}"${f.dir ? ` dir="${f.dir}"` : ''}>`}${f.up ? `<input type="file" accept="image/*" data-fill="${f.n}">` : ''}</label>`).join('')}
      <div class="row"><button type="button" class="x">Cancel</button><button class="pri">${ok}</button></div></form>`;
    document.body.append(o);
    const f = o.querySelector('form'), done = v => { o.remove(); res(v); };
    f.querySelector('input,select').focus();
    f.querySelector('.x').onclick = () => done(null);
    f.onsubmit = e => { e.preventDefault(); done(Object.fromEntries(new FormData(f))); };
    f.addEventListener('change', async e => { if (e.target.type === 'file' && e.target.files[0]) { msg('Uploading…'); const u = await upload((await prep(e.target.files[0])).file); if (u) f.elements[e.target.dataset.fill].value = u; msg('Uploaded'); } });
  });
}
const secFields = s => [
  { n: 'name_en', l: 'Name (English)', v: s?.name_en },
  { n: 'name_ar', l: 'Name (Arabic)', v: s?.name_ar, dir: 'rtl' },
  { n: 'icon', l: 'Icon (a name from tabler-icons.io, like ti-printer)', v: s?.icon || 'ti-folder' },
  { n: 'parent_id', l: 'Parent section', v: s?.parent_id || '', sel: [['', 'None (top level)'], ...(s && kids(s).length ? [] : S.secs.filter(x => !x.parent_id && x.id !== s?.id).map(x => [x.id, x.name_en]))] }];

async function act(a, el) {
  const id = +el.dataset.id;
  if (a === 'open') { if (id !== S.cur && !okLeave()) return; S.cur = id; S.dirty = false; tree(); editor(); }
  else if (a === 'lang') { if (!okLeave()) return; S.lang = el.dataset.l; S.dirty = false; editor(); }
  else if (a === 'save') save();
  else if (a === 'mkver') {
    const L = S.lang, { error } = await sb.from('articles').update({ ['title_' + L]: L === 'ar' ? 'مقال جديد' : 'New article', ['body_' + L]: '' }).eq('id', S.cur);
    if (error) return msg(error.message, 1); await load(); tree(); editor();
  }
  else if (a === 'delart') {
    if (!confirm('Delete this article (both languages)? This can’t be undone.')) return;
    const { error } = await sb.from('articles').delete().eq('id', S.cur);
    if (error) return msg(error.message, 1); S.cur = null; S.dirty = false; await load(); tree(); editor(); msg('Deleted');
  }
  else if (a === 'newart') {
    const v = await ask('New article', [{ n: 'en', l: 'Title (English)' }, { n: 'ar', l: 'Title (Arabic)', dir: 'rtl' }], 'Create');
    if (!v || (!v.en.trim() && !v.ar.trim())) return;
    const { data, error } = await sb.from('articles').insert({ section_id: id, position: arts({ id }).length + 1, title_en: v.en.trim() || null, title_ar: v.ar.trim() || null }).select().single();
    if (error) return msg(error.message, 1);
    if (!okLeave()) return; S.cur = data.id; S.lang = v.en.trim() ? 'en' : 'ar'; S.dirty = false; await load(); tree(); editor();
  }
  else if (a === 'newsec' || a === 'editsec') {
    const s = a === 'editsec' ? S.secs.find(x => x.id === id) : null;
    const v = await ask(s ? 'Edit section' : 'New section', secFields(s)); if (!v) return;
    if (!v.name_en.trim() || !v.name_ar.trim()) return msg('Both names are required.', 1);
    const row = { name_en: v.name_en.trim(), name_ar: v.name_ar.trim(), icon: v.icon.trim() || 'ti-folder', parent_id: v.parent_id ? +v.parent_id : null };
    const { error } = s ? await sb.from('sections').update(row).eq('id', s.id) : await sb.from('sections').insert({ ...row, position: S.secs.length + 1 });
    if (error) return msg(error.message, 1); await load(); tree();
  }
  else if (a === 'delsec') {
    if (!confirm('Delete this section?')) return;
    const { error } = await sb.from('sections').delete().eq('id', id);
    if (error) return msg('Move or delete the articles and subsections inside it first.', 1); await load(); tree();
  }
  else if (a === 'settings') settings();
  else if (a === 'export') exportAll();
  else if (a === 'logout') { await sb.auth.signOut(); location.reload(); }
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-cmd]'); if (c) return cmd(c.dataset.cmd);
  const el = e.target.closest('[data-act]'); if (el) act(el.dataset.act, el);
});

/* ---------- settings and export ---------- */
const PAIRS = [['site_name', 'Site name'], ['site_subtitle', 'Subtitle'], ['hero_title', 'Homepage headline'], ['hero_subtitle', 'Homepage subtitle'], ['footer_text', 'Footer text']];
const ONE = [['accent_color', 'Accent colour (hex, e.g. #FF4D00)'], ['logo_url', 'Logo'], ['hero_image_url', 'Homepage background image']];
async function settings() {
  const g = (k, l) => S.set[k]?.['value_' + l] || '';
  const fields = [...PAIRS.flatMap(([k, t]) => [{ n: k + '_en', l: t + ' (English)', v: g(k, 'en') }, { n: k + '_ar', l: t + ' (Arabic)', v: g(k, 'ar'), dir: 'rtl' }]),
    ...ONE.map(([k, t]) => ({ n: k, l: t, v: g(k, 'en'), up: k !== 'accent_color' }))];
  const v = await ask('Site settings', fields); if (!v) return;
  const rows = [...PAIRS.map(([k]) => ({ key: k, value_en: v[k + '_en'], value_ar: v[k + '_ar'] })), ...ONE.map(([k]) => ({ key: k, value_en: v[k].trim(), value_ar: v[k].trim() }))];
  const { error } = await sb.from('settings').upsert(rows);
  if (error) return msg(error.message, 1); await load(); msg('Settings saved');
}
async function exportAll() {
  await load();
  const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), sections: S.secs, articles: S.arts, settings: Object.values(S.set) }, null, 1)], { type: 'application/json' });
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = `geidea-help-center-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(u);
}

boot();
