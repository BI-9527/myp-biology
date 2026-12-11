/* =====================================================================
   Live answers · Grade 11 Ecology interactive sheet
   - Students: every answer is encrypted in the browser with the teacher's
     PUBLIC key (ECDH P-256 + AES-GCM) and sent through a relay (ntfy.sh).
     Nobody without the teacher key can read answers, not even other students
     reading the page code.
   - Teacher: opens the private "teacher link" once (key kept only in this
     browser). A hidden side drawer shows live answers, marks them, saves them
     on this computer and exports CSV/JSON. The teacher can reveal correct
     answers to students part by part.
   ===================================================================== */
(function () {
  const CFG = window.LIVE_CFG;
  const qs = new URLSearchParams(location.search);
  const RELAY = (qs.get('relay') || CFG.relay).replace(/\/$/, '');
  const TOPIC = CFG.topic, CTL = CFG.topic + '-ctl';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const ub64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const today = () => new Date().toISOString().slice(0, 10);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const subtle = crypto && crypto.subtle;

  /* ---------------- crypto ---------------- */
  async function seal(obj) {
    const pub = await subtle.importKey('jwk', CFG.pub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const eph = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
    const key = await subtle.deriveKey({ name: 'ECDH', public: pub }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
    const e = await subtle.exportKey('jwk', eph.publicKey);
    return ['E2', e.x, e.y, b64u(iv), b64u(ct)].join('.');
  }
  async function unseal(str, prvKey) {
    if (!str || str.slice(0, 3) !== 'E2.') return null;
    const [, x, y, i, c] = str.split('.'); const o = { x, y, i, c };
    const epk = await subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: o.x, y: o.y }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const key = await subtle.deriveKey({ name: 'ECDH', public: epk }, prvKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const pt = await subtle.decrypt({ name: 'AES-GCM', iv: ub64(o.i) }, key, ub64(o.c));
    return JSON.parse(dec.decode(pt));
  }

  /* ---------------- teacher mode detection ---------------- */
  let teacherJwk = null;
  const hm = location.hash.match(/[#&]t=([A-Za-z0-9_-]+)/);
  if (hm) { try { teacherJwk = JSON.parse(dec.decode(ub64(hm[1]))); LS.set('eco.tkey', teacherJwk); } catch (e) {} history.replaceState(null, '', location.pathname + location.search); }
  if (!teacherJwk) teacherJwk = LS.get('eco.tkey', null);
  const TEACHER = !!teacherJwk;

  /* ---------------- question registry ---------------- */
  const QS = CFG.questions;                 // [{id, part, label, type}]
  const QMAP = Object.fromEntries(QS.map(q => [q.id, q]));
  const PARTS = CFG.parts;                  // [{id, name}]

  /* ===================================================================== STUDENT SIDE */
  const ME = LS.get('eco.me', null) || { sid: 's' + Math.random().toString(36).slice(2, 10), name: '' };
  const ANS = LS.get('eco.ans', {});        // id -> {v, t, sent}
  let queue = LS.get('eco.queue', []);
  let revealed = LS.get('eco.revealed', {}); // id -> key
  const saveMe = () => LS.set('eco.me', ME), saveAns = () => LS.set('eco.ans', ANS), saveQ = () => LS.set('eco.queue', queue);
  let online = navigator.onLine, sending = false;

  function progress() { return QS.filter(q => ANS[q.id] && hasVal(ANS[q.id].v)).length; }
  function hasVal(v) { return Array.isArray(v) ? v.some(x => String(x).trim() !== '') : String(v == null ? '' : v).trim() !== ''; }
  function setStatus(id, s) { const b = $(`[data-q="${id}"] .qstat`); if (!b) return; b.dataset.s = s; b.textContent = { sent: '✓ sent to teacher', wait: 'sending…', queued: '⚠ saved, will send when online', '': '' }[s] || ''; }
  function netBadge() { const n = $('#netBadge'); if (!n) return; const q = queue.length; n.className = 'net ' + (q ? 'warn' : 'ok'); n.textContent = q ? `⚠ ${q} answer(s) waiting to send` : '● Connected · answers go live to your teacher'; }

  async function publish(topic, body) {
    const r = await fetch(`${RELAY}/${topic}`, { method: 'POST', body });
    if (!r.ok) throw new Error('relay ' + r.status);
  }
  async function flush() {
    if (sending || !queue.length) { netBadge(); return; }
    sending = true;
    try {
      while (queue.length) {
        const item = queue[0];
        await publish(TOPIC, await seal(item));
        queue = queue.filter(x => x !== item); saveQ();
        const newer = queue.some(x => x.k === 'ans' && x.q === item.q);
        if (item.k === 'ans' && !newer) { ANS[item.q] && (ANS[item.q].sent = true); saveAns(); setStatus(item.q, 'sent'); }
      }
    } catch (e) { queue.forEach(it => it.k === 'ans' && setStatus(it.q, 'queued')); setTimeout(() => { sending = false; flush(); }, 8000); netBadge(); return; }
    sending = false; netBadge();
  }
  function send(k, extra) {
    if (TEACHER && !CFG.teacherCanAnswer) return;
    const item = Object.assign({ k, sid: ME.sid, n: ME.name || '(no name)', ses: today(), t: Date.now(), p: progress(), of: QS.length }, extra || {});
    if (k === 'ans') queue = queue.filter(it => !(it.k === 'ans' && it.q === extra.q)); // keep only latest per question
    if (k === 'hb') queue = queue.filter(it => it.k !== 'hb');
    queue.push(item); saveQ(); flush();
  }
  function answer(id, v, opt = {}) {
    if (!QMAP[id]) return;
    const cut = x => typeof x === 'string' ? x.slice(0, 800) : x; v = Array.isArray(v) ? v.map(cut) : cut(v);
    ANS[id] = { v, t: Date.now(), sent: false }; saveAns();
    setStatus(id, 'wait'); paintProgress();
    send('ans', { q: id, v });
    if (revealed[id] !== undefined) markOne(id);
  }
  window.LIVE = { answer, get name() { return ME.name; }, teacher: TEACHER };

  /* ---- wire question widgets ---- */
  function wire() {
    $$('[data-q]').forEach(box => {
      const id = box.dataset.q, type = (QMAP[id] || {}).type; if (!type) return;
      if (!$('.qstat', box)) { const s = document.createElement('span'); s.className = 'qstat'; box.appendChild(s); }
      const prev = ANS[id];
      if (type === 'mcq' || type === 'rating') {
        $$('.opt', box).forEach(b => { b.type = 'button'; if (prev && prev.v === b.dataset.v) b.classList.add('sel');
          b.onclick = () => { $$('.opt', box).forEach(x => x.classList.toggle('sel', x === b)); answer(id, b.dataset.v); }; });
      } else if (type === 'num' || type === 'text') {
        const inp = $('input,textarea', box); if (prev) inp.value = prev.v;
        let t; const go = () => answer(id, inp.value.trim());
        inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, type === 'num' ? 1200 : 3500); });
        inp.addEventListener('change', () => { clearTimeout(t); go(); });
      } else if (type === 'multi') {
        const els = $$('select,input,textarea', box).filter(e => !e.closest('.opt'));
        if (prev && Array.isArray(prev.v)) els.forEach((e, i) => { if (prev.v[i] != null) e.value = prev.v[i]; });
        let t; const go = () => answer(id, els.map(e => e.value.trim()));
        els.forEach(e => { e.addEventListener('change', () => { clearTimeout(t); go(); }); if (e.tagName !== 'SELECT') e.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 2500); }); });
      } else if (type === 'pick') {
        if (prev) { const o = $('.pickval', box); if (o) o.textContent = prev.v; }
      }
      if (prev) setStatus(id, prev.sent ? 'sent' : 'queued');
    });
  }
  function paintProgress() {
    const n = progress(), el = $('#progBar'); if (el) { el.style.setProperty('--p', (n / QS.length * 100) + '%'); $('#progTxt').textContent = `${n} / ${QS.length} answered`; }
    PARTS.forEach(p => { const qq = QS.filter(q => q.part === p.id), d = qq.filter(q => ANS[q.id] && hasVal(ANS[q.id].v)).length; const c = $(`[data-partprog="${p.id}"]`); if (c) c.textContent = `${d}/${qq.length}`; });
  }

  /* ---- answer checking (only after the teacher reveals a part) ---- */
  function check(id, v, key) {
    const q = QMAP[id]; if (!q || key == null) return null;
    if (q.type === 'text' || key.open) return null;
    const one = (val, k) => {
      if (k == null) return null;
      if (typeof k === 'object' && !Array.isArray(k)) {
        if ('min' in k) { const n = parseFloat(String(val).replace(/,/g, '').replace(/[^0-9.\-]/g, '')); return !isNaN(n) && n >= k.min && n <= k.max; }
        if (k.any) return k.any.includes(String(val).trim().toLowerCase());
      }
      return String(val).trim().toLowerCase() === String(k).trim().toLowerCase();
    };
    if (Array.isArray(key.a)) { if (!Array.isArray(v)) return false; const r = key.a.map((k, i) => one(v[i], k)); return r.every(x => x === true) ? true : r.some(x => x) ? 'part' : false; }
    return one(v, key.a);
  }
  function markOne(id) {
    const box = $(`[data-q="${id}"]`), key = revealed[id]; if (!box || key == null) return;
    const a = ANS[id], ok = a ? check(id, a.v, key) : null;
    box.classList.remove('ok', 'no', 'part'); if (ok === true) box.classList.add('ok'); else if (ok === 'part') box.classList.add('part'); else if (ok === false) box.classList.add('no');
    let r = $('.revealbox', box); if (!r) { r = document.createElement('div'); r.className = 'revealbox'; box.appendChild(r); }
    r.innerHTML = `<b>${ok === true ? '✓ Correct' : ok === 'part' ? '◐ Partly correct' : ok === false ? '✗ Not quite' : '📝 Model answer'}</b> · ${key.show}`;
  }
  function onReveal(msg) {
    if (msg.k === 'reveal' && msg.keys) { Object.assign(revealed, msg.keys); LS.set('eco.revealed', revealed); Object.keys(msg.keys).forEach(markOne);
      const p = PARTS.find(x => x.id === msg.part); toast(`🔓 Your teacher revealed the answers for ${p ? p.name : 'a part'}`); }
    if (msg.k === 'hide') { revealed = {}; LS.set('eco.revealed', revealed); $$('.revealbox').forEach(e => e.remove()); $$('[data-q]').forEach(b => b.classList.remove('ok', 'no', 'part')); }
  }
  function listenCtl() {
    if (!window.EventSource) return;
    let es; const open = () => { es = new EventSource(`${RELAY}/${CTL}/sse?since=12h`);
      es.onmessage = e => { try { const d = JSON.parse(e.data); if (d.event && d.event !== 'message') return; const m = JSON.parse(d.message); if (m.ses && m.ses !== today()) return; onReveal(m); } catch (err) {} }; };
    open();
  }
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.classList.add('in'), 20); setTimeout(() => { d.classList.remove('in'); setTimeout(() => d.remove(), 500); }, 4200); }

  /* ---- identity: name in the school header ---- */
  function identity() {
    const nameIn = $('#stuName'), dateEl = $('#stuDate');
    if (dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB');
    if (nameIn) { nameIn.value = ME.name; nameIn.addEventListener('change', () => { ME.name = nameIn.value.trim(); saveMe(); send('join', {}); }); }
    if (!ME.name && !TEACHER) {
      const ov = document.createElement('div'); ov.className = 'namegate';
      ov.innerHTML = `<div class="ng"><img src="assets/his-letterhead.png" alt="Al-Hayat International School"><h2>Welcome to today's online session</h2><p>Type your <b>full name</b> so your teacher can follow your answers live.</p><input id="ngName" placeholder="First and last name" autocomplete="name" maxlength="40"><button class="btn big" id="ngGo">Start ▶</button><p class="caption">Your answers are saved on this device and sent securely to your teacher only.</p></div>`;
      document.body.appendChild(ov); const i = $('#ngName', ov); setTimeout(() => i.focus(), 100);
      const go = () => { const v = i.value.trim(); if (v.length < 3) { i.classList.add('bad'); return; } ME.name = v; saveMe(); if (nameIn) nameIn.value = v; ov.remove(); send('join', {}); };
      $('#ngGo', ov).onclick = go; i.onkeydown = e => { if (e.key === 'Enter') go(); };
    } else if (!TEACHER) send('join', {});
  }

  /* ---- heartbeat with current section ---- */
  let curPart = PARTS[0].id;
  function heartbeat() {
    if (TEACHER) return;
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) curPart = e.target.dataset.part; }), { threshold: .35 });
    $$('section[data-part]').forEach(s => io.observe(s));
    setInterval(() => { if (!document.hidden && ME.name) send('hb', { at: curPart }); }, 90000);
  }
  /* ---- fallback: download my answers ---- */
  function myFile() {
    const rows = QS.map(q => `${q.label}: ${ANS[q.id] ? (Array.isArray(ANS[q.id].v) ? ANS[q.id].v.join(' | ') : ANS[q.id].v) : ''}`);
    const blob = new Blob([`Grade 11 Ecology · ${ME.name} · ${new Date().toLocaleString()}\n\n` + rows.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `ecology-answers-${(ME.name || 'student').replace(/\s+/g, '-')}.txt`; a.click();
  }
  window.LIVE.download = myFile;
  window.LIVE.finish = () => { send('done', {}); toast('✓ Sheet submitted. Well done!'); };

  /* ===================================================================== TEACHER SIDE */
  async function teacher() {
    let prv; try { prv = await subtle.importKey('jwk', teacherJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); } catch (e) { console.warn('bad teacher key'); return; }
    let KEY = {}; try { KEY = await unseal(CFG.keyBlob, prv); } catch (e) { console.warn('cannot open answer key'); }
    const EV = LS.get('eco.t.events', {});           // msgId -> event
    const MARK = LS.get('eco.t.marks', {});          // sid|q -> true/false (teacher marks for open answers)
    let filterSes = today(), view = 'grid', selQ = QS[0].id, selCell = null, connected = false, lastId = LS.get('eco.t.last', 'all');
    const saveEv = () => LS.set('eco.t.events', EV);

    // drawer UI
    const tab = document.createElement('button'); tab.id = 'tTab'; tab.className = 'ttab'; tab.innerHTML = '📊<span>Live</span><b id="tCount">0</b>';
    const dr = document.createElement('aside'); dr.id = 'tDrawer'; dr.className = 'tdrawer'; dr.setAttribute('aria-label', 'Teacher live dashboard');
    dr.innerHTML = `<div class="tdh"><b>Teacher live dashboard</b><span class="tconn" id="tConn">connecting…</span><button class="tx" id="tClose" title="Close (Esc)">✕</button></div>
      <div class="tdbar"><select id="tSes"></select>
        <div class="tseg"><button data-v="grid" class="on">Students</button><button data-v="q">By question</button><button data-v="feed">Feed</button><button data-v="ctl">Controls</button></div></div>
      <div class="tbody" id="tBody"></div>`;
    document.body.append(tab, dr);
    let hoverT; const openD = o => { dr.classList.toggle('open', o); tab.classList.toggle('on', o); if (o) render(); };
    tab.onclick = () => openD(!dr.classList.contains('open'));
    tab.onmouseenter = () => { hoverT = setTimeout(() => openD(true), 650); }; tab.onmouseleave = () => clearTimeout(hoverT);
    $('#tClose').onclick = () => openD(false);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') openD(false); if (e.altKey && (e.key === 'd' || e.key === 'D' || e.code === 'KeyD')) { e.preventDefault(); openD(!dr.classList.contains('open')); } });
    $$('.tseg button', dr).forEach(b => b.onclick = () => { view = b.dataset.v; $$('.tseg button', dr).forEach(x => x.classList.toggle('on', x === b)); render(); });
    $('#tSes').onchange = e => { filterSes = e.target.value; render(); };

    const evs = () => Object.values(EV).filter(e => filterSes === 'all' || e.ses === filterSes).sort((a, b) => a.t - b.t);
    function students() {
      const S = {};
      evs().forEach(e => { const s = S[e.sid] || (S[e.sid] = { sid: e.sid, name: e.n, ans: {}, last: 0, at: '', done: false, joined: e.t });
        s.name = e.n || s.name; s.last = Math.max(s.last, e.t); if (e.at) s.at = e.at; if (e.k === 'ans') s.ans[e.q] = { v: e.v, t: e.t }; if (e.k === 'done') s.done = true; });
      return Object.values(S).sort((a, b) => a.name.localeCompare(b.name));
    }
    const fmtV = v => Array.isArray(v) ? v.map(x => x || '–').join(' | ') : (v || '');
    function grade(sid, q, v) { const m = MARK[sid + '|' + q]; if (m !== undefined) return m; return check(q, v, KEY[q]); }
    function cellCls(sid, q, a) { if (!a || !hasVal(a.v)) return 'c0'; const g = grade(sid, q, a.v); return g === true ? 'cok' : g === 'part' ? 'cpart' : g === false ? 'cno' : 'copen'; }
    function sesOptions() { const set = new Set(Object.values(EV).map(e => e.ses)); set.add(today()); const arr = [...set].sort().reverse();
      $('#tSes').innerHTML = arr.map(s => `<option value="${s}" ${s === filterSes ? 'selected' : ''}>${s === today() ? 'Today · ' + s : s}</option>`).join('') + `<option value="all" ${filterSes === 'all' ? 'selected' : ''}>All saved sessions</option>`; }

    function render() {
      sesOptions(); const S = students(), now = Date.now();
      $('#tCount').textContent = S.filter(s => now - s.last < 5 * 60e3).length;
      const B = $('#tBody');
      if (view === 'grid') {
        const head = PARTS.map(p => `<th colspan="${QS.filter(q => q.part === p.id).length}" class="ph">${esc(p.short || p.name)}</th>`).join('');
        const qh = QS.map(q => `<th title="${esc(q.label)}">${esc(q.label.split(' ')[0])}</th>`).join('');
        B.innerHTML = `<div class="tsum">${S.length} student(s) · ${S.filter(s => now - s.last < 5 * 60e3).length} active in the last 5 min · click a cell to read the answer</div>
          <div class="tgridw"><table class="tgrid"><thead><tr><th rowspan="2">Student</th><th rowspan="2">Done</th>${head}</tr><tr>${qh}</tr></thead><tbody>
          ${S.map(s => { const n = QS.filter(q => s.ans[q.id] && hasVal(s.ans[q.id].v)).length, okc = QS.filter(q => s.ans[q.id] && grade(s.sid, q.id, s.ans[q.id].v) === true).length;
            return `<tr><td class="sn"><span class="dot ${now - s.last < 5 * 60e3 ? 'on' : ''}"></span>${esc(s.name)}<small>${PARTS.find(p => p.id === s.at) ? (PARTS.find(p => p.id === s.at).short) : ''}</small></td><td class="pg">${n}/${QS.length}<small>✓${okc}</small>${s.done ? ' 🏁' : ''}</td>` +
              QS.map(q => `<td class="cell ${cellCls(s.sid, q.id, s.ans[q.id])}" data-sid="${s.sid}" data-q="${q.id}"></td>`).join('') + '</tr>'; }).join('') || `<tr><td colspan="${QS.length + 2}" class="empty">Waiting for students… Share the student link.</td></tr>`}
          </tbody></table></div><div id="tCell" class="tcell"></div>`;
        $$('.tgrid td.cell', B).forEach(td => td.onclick = () => { selCell = [td.dataset.sid, td.dataset.q]; showCell(); });
        if (selCell) showCell();
      } else if (view === 'q') {
        const q = QMAP[selQ], k = KEY[selQ];
        B.innerHTML = `<div class="trow"><select id="tQ">${QS.map(x => `<option value="${x.id}" ${x.id === selQ ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></div>
          <div class="tkey"><b>Answer key:</b> ${k ? k.show : '–'}</div>
          <div class="tlist">${S.map(s => { const a = s.ans[selQ]; const c = cellCls(s.sid, selQ, a); return `<div class="tli ${c}"><b>${esc(s.name)}</b><span>${a ? esc(fmtV(a.v)) : '<i>no answer yet</i>'}</span>${a && hasVal(a.v) ? `<em><button data-m="1" data-sid="${s.sid}">✓</button><button data-m="0" data-sid="${s.sid}">✗</button></em>` : ''}</div>`; }).join('') || '<p class="empty">No students yet.</p>'}</div>
          <div class="tsum">${(() => { const an = S.filter(s => s.ans[selQ] && hasVal(s.ans[selQ].v)); const ok = an.filter(s => grade(s.sid, selQ, s.ans[selQ].v) === true).length; return `${an.length}/${S.length} answered · ${ok} correct`; })()}</div>`;
        $('#tQ').onchange = e => { selQ = e.target.value; render(); };
        $$('.tli button', B).forEach(b => b.onclick = () => { MARK[b.dataset.sid + '|' + selQ] = b.dataset.m === '1'; LS.set('eco.t.marks', MARK); render(); });
        void q;
      } else if (view === 'feed') {
        const list = evs().filter(e => e.k !== 'hb').slice(-80).reverse();
        B.innerHTML = `<div class="tfeed">${list.map(e => `<div><time>${new Date(e.t).toLocaleTimeString()}</time><b>${esc(e.n)}</b> ${e.k === 'join' ? 'joined' : e.k === 'done' ? 'submitted the sheet 🏁' : `answered <u>${esc((QMAP[e.q] || {}).label || e.q)}</u>: ${esc(fmtV(e.v)).slice(0, 140)}`}</div>`).join('') || '<p class="empty">Nothing yet.</p>'}</div>`;
      } else {
        const stuUrl = location.origin + location.pathname;
        B.innerHTML = `<div class="tctl">
          <p><b>Student link</b> (safe to share):<br><code>${esc(stuUrl)}</code> <button class="tb" id="tCopy">Copy</button></p>
          <p><b>Reveal correct answers to students</b> (they see ✓/✗ and the model answer):</p>
          <div class="tbtns">${PARTS.filter(p => QS.some(q => q.part === p.id && KEY[q.id])).map(p => `<button class="tb" data-rev="${p.id}">🔓 ${esc(p.name)}</button>`).join('')}<button class="tb ghost" id="tHide">🔒 Hide all answers again</button></div>
          <p><b>Save results</b> (also kept automatically on this computer):</p>
          <div class="tbtns"><button class="tb" id="tCsv">⬇ Excel / CSV</button><button class="tb" id="tJson">⬇ Backup (JSON)</button><label class="tb ghost">⬆ Import backup<input type="file" id="tImp" accept=".json" hidden></label></div>
          <p><b>Relay</b>: ${esc(RELAY.replace('https://', ''))} · answers are encrypted end-to-end. The relay keeps messages for about 12 hours; this dashboard keeps everything it has received.</p>
          <div class="tbtns"><button class="tb ghost" id="tResync">↻ Re-load last 12 h</button><button class="tb ghost" id="tWipe">🗑 Delete saved results on this computer</button><button class="tb ghost" id="tForget">Forget teacher key on this computer</button></div></div>`;
        $('#tCopy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(stuUrl).then(() => toast('Student link copied'));
        $$('[data-rev]', B).forEach(b => b.onclick = async () => { const pid = b.dataset.rev, keys = {}; QS.filter(q => q.part === pid).forEach(q => { if (KEY[q.id]) keys[q.id] = KEY[q.id]; });
          try { await publish(CTL, JSON.stringify({ k: 'reveal', part: pid, keys, ses: today() })); toast('Answers revealed: ' + PARTS.find(p => p.id === pid).name); } catch (e) { toast('⚠ Could not reach the relay'); } });
        $('#tHide').onclick = async () => { try { await publish(CTL, JSON.stringify({ k: 'hide', ses: today() })); toast('Answers hidden'); } catch (e) { toast('⚠ Could not reach the relay'); } };
        $('#tCsv').onclick = exportCsv; $('#tJson').onclick = () => dl(`ecology-results-${filterSes}.json`, JSON.stringify({ events: EV, marks: MARK }, null, 1), 'application/json');
        $('#tImp').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(t => { const o = JSON.parse(t); Object.assign(EV, o.events || {}); Object.assign(MARK, o.marks || {}); saveEv(); LS.set('eco.t.marks', MARK); render(); toast('Backup imported'); }); };
        $('#tResync').onclick = () => { lastId = '12h'; connect(true); };
        let arm = 0; $('#tWipe').onclick = e => { if (!arm) { arm = 1; e.target.textContent = 'Click again to delete'; return; } Object.keys(EV).forEach(k => delete EV[k]); saveEv(); render(); };
        $('#tForget').onclick = () => { localStorage.removeItem('eco.tkey'); location.reload(); };
      }
    }
    function showCell() {
      const [sid, q] = selCell, s = students().find(x => x.sid === sid), a = s && s.ans[q], k = KEY[q], box = $('#tCell'); if (!box || !s) return;
      box.innerHTML = `<b>${esc(s.name)}</b> · ${esc(QMAP[q].label)}<div class="tans">${a ? esc(fmtV(a.v)) : '<i>no answer yet</i>'}</div><div class="tkey"><b>Key:</b> ${k ? k.show : '–'}</div>
        ${a && hasVal(a.v) ? `<div class="tbtns"><button class="tb" data-m="1">Mark ✓</button><button class="tb ghost" data-m="0">Mark ✗</button><button class="tb ghost" data-m="x">Auto</button></div>` : ''}`;
      $$('[data-m]', box).forEach(b => b.onclick = () => { const kk = sid + '|' + q; if (b.dataset.m === 'x') delete MARK[kk]; else MARK[kk] = b.dataset.m === '1'; LS.set('eco.t.marks', MARK); render(); });
    }
    function dl(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }
    function exportCsv() {
      const S = students(), cq = s => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
      const head = ['Name', 'Session', 'Answered', 'Correct (auto + teacher marks)', 'Last activity', ...QS.flatMap(q => [q.label, q.label + ' ✓'])];
      const rows = S.map(s => [s.name, filterSes, QS.filter(q => s.ans[q.id] && hasVal(s.ans[q.id].v)).length, QS.filter(q => s.ans[q.id] && grade(s.sid, q.id, s.ans[q.id].v) === true).length, new Date(s.last).toLocaleString(),
        ...QS.flatMap(q => { const a = s.ans[q.id]; const g = a ? grade(s.sid, q.id, a.v) : null; return [a ? fmtV(a.v) : '', g === true ? 'correct' : g === 'part' ? 'partly' : g === false ? 'incorrect' : a ? 'to review' : '']; })]);
      dl(`ecology-results-${filterSes}.csv`, '﻿' + [head, ...rows].map(r => r.map(cq).join(',')).join('\r\n'), 'text/csv');
    }
    // receive
    let es = null, rt = null;
    async function handle(d) {
      if (!d || d.event !== 'message' || EV[d.id]) return;
      try { const e = await unseal(d.message, prv); if (!e || !e.sid) return; e.id = d.id; EV[d.id] = e; saveEv(); lastId = d.id; LS.set('eco.t.last', lastId);
        clearTimeout(rt); rt = setTimeout(() => { if (dr.classList.contains('open')) render(); else { $('#tCount').textContent = students().filter(s => Date.now() - s.last < 5 * 60e3).length; tab.classList.add('ping'); setTimeout(() => tab.classList.remove('ping'), 900); } }, 300);
      } catch (err) { /* not for us */ }
    }
    function connect(force) {
      if (es) es.close();
      const since = force ? '12h' : (lastId && lastId !== 'all' ? lastId : '12h');
      es = new EventSource(`${RELAY}/${TOPIC}/sse?since=${since}`);
      es.onopen = () => { connected = true; $('#tConn').textContent = '● live'; $('#tConn').className = 'tconn ok'; };
      es.onerror = () => { connected = false; $('#tConn').textContent = 'reconnecting…'; $('#tConn').className = 'tconn bad'; };
      es.onmessage = ev => { try { handle(JSON.parse(ev.data)); } catch (e) {} };
    }
    connect(false);
    setInterval(() => { if (dr.classList.contains('open') && view === 'grid') render(); else $('#tCount').textContent = students().filter(s => Date.now() - s.last < 5 * 60e3).length; }, 20000);
    document.body.classList.add('is-teacher');
    window.__teacher = { EV, render, KEY: () => KEY, open: () => openD(true) };
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', () => {
    if (!subtle) { const n = $('#netBadge'); if (n) { n.className = 'net warn'; n.textContent = '⚠ This browser cannot send answers securely. Please use Chrome, Edge, Safari or Firefox.'; } }
    wire(); paintProgress(); identity(); heartbeat(); netBadge();
    Object.keys(revealed).forEach(markOne);
    if (!TEACHER) { listenCtl(); flush(); window.addEventListener('online', flush); }
    else teacher();
  });
})();
