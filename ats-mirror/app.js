/* ATS Mirror — Resume Intelligence Lab (UI layer)
   Every number shown here comes from ATSExtract.extract() + ATSEngine.analyze(). Nothing is invented.
   The scoring engine (engine.js) and extraction (extract.js) are untouched apart from an optional progress hook. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uniq = a => Array.from(new Set(a));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAX_BYTES = 10 * 1024 * 1024;
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  // ---------------------------------------------------------------- lenses
  // Each check in the engine belongs to one "lens": what kind of thing the system is looking at.
  const LENSES = {
    keywords: { name: 'Keywords', c: '#d9b98c', about: 'Does your wording match the job? Exact or semantic overlap with JD skills, job title and required education.' },
    writing: { name: 'Writing', c: '#e8894a', about: 'Is it persuasive? Quantified impact, action verbs, bullet length, clichés and pronouns.' },
    parsing: { name: 'Parsing', c: '#86a9d6', about: 'Can a machine read the file? Columns, tables, text boxes, fake-bold, icons, file type and size.' },
    structure: { name: 'Structure', c: '#9da59c', about: 'Can it find the facts? Standard headings, dates, contact details and section order.' },
  };
  const LENS_OF = {};
  [['keywords', 'kwHardExact kwHardSemantic kwSoft titleMatch eduReq genericSkills skillCount kwStuffing skillsSection'],
   ['writing', 'quantified actionVerbs repetition weakPhrases pronouns buzzwords bulletLength bullets length softSkills summary'],
   ['parsing', 'parseable singleColumn noTables noTextBoxes noImages noHeaderContact noFauxBold noIcons safeFonts noLetterSpacing fileTypeDocx fileTypeAny fileSize fileName parseRate'],
   ['structure', 'headingsCore headingsStandard unknownHeadings sectionOrder datesPresent dateConsistency email proEmail phone linkedin educationYear']]
    .forEach(([l, ids]) => ids.split(' ').forEach(id => { LENS_OF[id] = l; }));
  const lensShares = weights => {
    const s = { keywords: 0, writing: 0, parsing: 0, structure: 0 }; let t = 0;
    for (const [id, w] of Object.entries(weights)) { s[LENS_OF[id] || 'structure'] += w; t += w; }
    for (const k in s) s[k] = t ? s[k] / t : 0;
    return s;
  };
  const lensBar = sh => Object.keys(LENSES).map(k => `<span style="width:${(sh[k] * 100).toFixed(1)}%;background:${LENSES[k].c}" title="${LENSES[k].name} ${Math.round(sh[k] * 100)}%"></span>`).join('');
  const band = s => s >= 80 ? { k: 'good', t: 'Strong compatibility', c: 'var(--good)' } : s >= 60 ? { k: 'warn', t: 'Improvement recommended', c: 'var(--warn)' } : { k: 'bad', t: 'Critical issues', c: 'var(--bad)' };

  const state = { file: null, a: null, recs: [], reviewed: new Set(), filter: 'all', focus: null };

  // ================================================================ SCREEN 01 · landing
  function buildMirror() {
    const box = $('#mirror'); if (!box || getComputedStyle(box).display === 'none') return;
    const W = box.clientWidth, H = box.clientHeight;
    const P = ATSEngine.PROFILES, n = P.length;
    const rx = W * (W < 520 ? 0.40 : 0.42), ry = H * 0.38, cx = W / 2, cy = H / 2;
    let nodes = '', links = '';
    P.forEach((p, i) => {
      const a = (-90 + (360 / n) * i + 8) * Math.PI / 180;
      const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      const sh = lensShares(p.w);
      const top = Object.entries(sh).sort((m, q) => q[1] - m[1])[0][0];
      nodes += `<div class="node" style="left:${x}px;top:${y}px;animation-delay:${0.25 + i * 0.06}s"><span class="dot"></span><span>${h(p.name.replace(' / Lever', ''))}</span><span class="lens">${lensBar(sh)}</span><span class="tip"><b style="color:var(--ink)">${h(p.name)}</b> leans on <b style="color:${LENSES[top].c}">${LENSES[top].name.toLowerCase()}</b>. ${h(p.basis)}</span></div>`;
      const mx = (cx + x) / 2 + (y - cy) * 0.12, my = (cy + y) / 2 - (x - cx) * 0.12;
      const d = `M${cx},${cy} Q${mx},${my} ${x},${y}`;
      links += `<path class="lnk" d="${d}"/><path class="pulse" d="${d}" style="animation-delay:${(i * 0.37) % 4}s"/>`;
    });
    $('#mirrorNodes').innerHTML = nodes;
    const svg = $('#mirrorLinks'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = links;
    $('#lensKey').innerHTML = Object.values(LENSES).map(l => `<span style="--c:${l.c}">${l.name}</span>`).join('');
  }

  const drop = $('#drop'), input = $('#file'), go = $('#go');
  function showErr(msg) { const e = $('#err'); e.textContent = msg || ''; e.classList.toggle('show', !!msg); }
  function kb(n) { return n > 1024 * 1024 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function setFile(f) {
    showErr('');
    if (f) {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (ext === 'doc') { showErr('Old .doc files can\'t be read in the browser. Open it in Word or Google Docs and save as .docx or PDF.'); f = null; }
      else if (!['pdf', 'docx', 'txt'].includes(ext)) { showErr(`"${f.name}" isn't a PDF, DOCX or TXT file.`); f = null; }
      else if (f.size === 0) { showErr('That file is empty.'); f = null; }
      else if (f.size > MAX_BYTES) { showErr(`That file is ${kb(f.size)}. Please keep it under 10 MB (most ATS reject anything over 2.5 MB anyway).`); f = null; }
    }
    state.file = f || null;
    go.disabled = !state.file;
    drop.classList.toggle('has', !!state.file);
    $('#mirrorDoc').classList.toggle('loaded', !!state.file);
    $('#mirrorName').textContent = state.file ? state.file.name : 'your_resume.pdf';
    $('#dropText').innerHTML = state.file
      ? `<b style="word-break:break-all">${h(state.file.name)}</b><span class="file-meta"><span>${kb(state.file.size)} · ${h((state.file.name.split('.').pop() || '').toUpperCase())}</span><span class="ok">● READY</span><button type="button" class="x" data-act="replace">Replace</button><button type="button" class="x" data-act="remove">Remove</button></span>`
      : `<b>Drop your resume here</b><span id="dropHint">or click to choose a file · up to 10 MB</span>`;
    if (!state.file) input.value = '';
  }
  drop.addEventListener('click', e => {
    const act = e.target.closest('[data-act]');
    if (act) { e.stopPropagation(); if (act.dataset.act === 'remove') setFile(null); else input.click(); return; }
    input.click();
  });
  drop.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === drop) { e.preventDefault(); input.click(); } });
  input.addEventListener('change', () => setFile(input.files[0] || null));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) setFile(f); });
  $('#jd').addEventListener('input', e => { const w = (e.target.value.match(/\S+/g) || []).length; $('#jdCount').textContent = w ? `${w} words` : 'optional'; });
  $('#uploadForm').addEventListener('submit', e => { e.preventDefault(); if (state.file) runAnalysis(); });

  // ================================================================ SCREEN 02 · lab
  const STAGES = [
    { id: 'read', t: 'Reading your document', why: 'Opening the file inside this browser tab.' },
    { id: 'extract', t: 'Extracting resume content', why: 'Finding the information hidden between the lines.' },
    { id: 'structure', t: 'Checking document structure', why: 'Columns, fonts and bold rendering: is it readable to machines?' },
    { id: 'keywords', t: 'Analysing keywords', why: 'Comparing what you wrote with what the job asks for.' },
    { id: 'score', t: 'Scoring 12 system simulations', why: 'Different systems. Different rules.' },
    { id: 'compare', t: 'Comparing interpretations', why: 'Where the systems agree, and where they don\'t.' },
    { id: 'recs', t: 'Preparing recommendations', why: 'Turning findings into a prioritised plan.' },
  ];
  let stageClock = 0;
  async function setStage(id, cls, out) {
    const el = $(`#st-${id}`); if (!el) return;
    if (cls === 'run') stageClock = performance.now();
    if (cls === 'done' || cls === 'skip') { const wait = (REDUCED ? 0 : 420) - (performance.now() - stageClock); if (wait > 0) await sleep(wait); }
    el.className = 'stage ' + cls;
    if (out != null) $('.out', el).textContent = out;
  }

  // chaos field: the user's own words, scattered, then structured
  let drift = null;
  function seedChaos(text, sections) {
    const box = $('#chaos'); const W = box.clientWidth, H = box.clientHeight;
    const STOPW = new Set('the and for with from that this then into your their have been were will what when where which while about after before over under also more most than them they there these those other such only just very much many some each both every doing done made make using used across within through between being back like even well still upon onto'.split(' '));
    const all = uniq((text.match(/[A-Za-z][A-Za-z+#.&/-]{3,}/g) || []).filter(w => w.length <= 16 && !STOPW.has(w.toLowerCase())));
    const words = all.filter(w => /^[A-Z]/.test(w)).concat(all.filter(w => !/^[A-Z]/.test(w)));
    const heads = Object.values(sections).map(s => s.label.toUpperCase());
    const pick = [];
    for (let i = 0; i < words.length && pick.length < (W < 500 ? 26 : 44); i += Math.max(1, Math.floor(words.length / 46))) pick.push(words[i]);
    const tokens = heads.map(t => ({ t, cls: 'h caps' })).concat(pick.map((t, i) => ({ t, cls: i % 7 === 0 ? 'serif' : i % 5 === 0 ? 'caps' : '' })));
    box.innerHTML = tokens.map(k => `<span class="frag ${k.cls}">${h(k.t)}</span>`).join('');
    const frags = $$('.frag', box);
    const scatter = () => frags.forEach(f => {
      const x = Math.random() * (W - 120) + 10, y = Math.random() * (H - 30) + 10, r = (Math.random() - 0.5) * 18;
      f.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`;
    });
    scatter();
    if (!REDUCED) drift = setInterval(scatter, 1400);
    return frags;
  }
  function structureChaos() {
    clearInterval(drift);
    const box = $('#chaos'); const W = box.clientWidth; const frags = $$('.frag', box);
    let x = 22, y = 24; const lh = 22;
    frags.forEach(f => {
      const isHead = f.classList.contains('h');
      const w = f.offsetWidth + 10;
      if (isHead) { x = 22; y += y > 24 ? lh * 0.9 : 0; }
      else if (x + w > W - 18) { x = 34; y += lh; }
      f.style.transform = `translate(${x}px,${y}px) rotate(0deg)`;
      if (isHead) { y += lh; x = 34; } else x += w;
    });
  }
  function markChaosKeywords(found) {
    const set = new Set(found.map(k => k.toLowerCase()));
    $$('.frag', $('#chaos')).forEach(f => { if (set.has(f.textContent.toLowerCase())) f.classList.add('k'); });
  }

  async function runAnalysis() {
    const file = state.file;
    showErr('');
    $('#labFile').textContent = file.name;
    $('#stages').innerHTML = STAGES.map(s => `<li class="stage" id="st-${s.id}"><span class="s-ico" aria-hidden="true"></span><div><b>${s.t}</b><span class="why">${s.why}</span></div><span class="out"></span></li>`).join('');
    $('#chaos').innerHTML = '';
    $('#landing').style.display = 'none'; $('#results').classList.remove('show'); $('#lab').classList.add('show');
    window.scrollTo(0, 0);
    try {
      await setStage('read', 'run');
      let extractStarted = false;
      const doc = await ATSExtract.extract(file, (ev, d) => {
        if (ev === 'read') { setStage('read', 'done', kb(d.bytes)); }
        if (!extractStarted && (ev === 'pages' || ev === 'docx' || ev === 'done')) { extractStarted = true; const el = $('#st-extract'); el.className = 'stage run'; stageClock = performance.now(); }
        if (ev === 'pages') $('#st-extract .out').textContent = `0 / ${d.total} pages`;
        if (ev === 'page') $('#st-extract .out').textContent = `page ${d.page} / ${d.total}`;
        if (ev === 'docx') $('#st-extract .out').textContent = 'reading DOCX XML';
      });
      const words = (doc.rawText.match(/\S+/g) || []).length;
      await setStage('read', 'done');
      await setStage('extract', 'done', `${words} words`);
      if (words < 30) $('#labLede').textContent = 'Very little text came out of this file. It may be scanned or image-based.';

      await setStage('structure', 'run');
      // a quick structural read (the full one happens inside analyze) to seed the visual with real headings
      const pre = ATSEngine.analyze(doc, '', '');
      seedChaos(doc.rawText, pre.views.modern.sections);
      await frame(); await sleep(REDUCED ? 0 : 500);
      structureChaos();
      const sflags = [doc.multiColumnPages ? 'multi-column' : 'single column', doc.duplicateItems ? 'fake-bold found' : null, `${Object.keys(pre.views.modern.sections).length} sections`].filter(Boolean).join(' · ');
      await setStage('structure', 'done', sflags);

      const jdText = $('#jd').value, title = $('#title').value;
      await setStage('keywords', 'run');
      await frame();
      const a = ATSEngine.analyze(doc, jdText, title);
      if (a.jd) {
        const hard = a.jd.hard.map(k => k.k), text = a.meta.rawText.toLowerCase();
        const found = hard.filter(k => new RegExp('(?<![a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(text));
        markChaosKeywords(found);
        await setStage('keywords', 'done', `${found.length} of ${hard.length} JD keywords found`);
      } else await setStage('keywords', 'skip', 'no JD · skill dictionary only');
      await setStage('score', 'run'); await setStage('score', 'done', `${a.results.length} systems scored`);
      await setStage('compare', 'run'); await setStage('compare', 'done', `spread ${a.plan.min}–${a.plan.max}`);
      await setStage('recs', 'run');
      state.a = a; state.doc = doc; state.recs = buildRecs(a); state.reviewed = new Set(); state.filter = 'all';
      await setStage('recs', 'done', `${state.recs.length} actions`);
      await sleep(REDUCED ? 0 : 450);
      renderResults();
    } catch (e) {
      console.error(e);
      clearInterval(drift);
      $('#lab').classList.remove('show'); $('#landing').style.display = '';
      showErr(e && e.message ? `We couldn't read this file: ${e.message}` : 'We couldn\'t read this file. Try exporting it again as PDF or DOCX.');
      buildMirror();
    }
  }

  // ================================================================ recommendations (from real deductions)
  const CRIT = new Set(['parseable', 'noFauxBold', 'singleColumn', 'email', 'phone', 'noHeaderContact', 'noTextBoxes']);
  const KW = new Set(['kwHardExact', 'kwHardSemantic', 'kwSoft', 'titleMatch', 'eduReq', 'genericSkills', 'skillCount', 'kwStuffing', 'skillsSection']);
  const FORMAT = new Set(['singleColumn', 'noTables', 'noTextBoxes', 'noImages', 'noHeaderContact', 'noFauxBold', 'noIcons', 'safeFonts', 'noLetterSpacing', 'fileTypeAny', 'fileSize', 'headingsStandard', 'headingsCore', 'unknownHeadings', 'dateConsistency', 'datesPresent', 'sectionOrder', 'parseRate', 'parseable']);
  const OPTIONAL = new Set(['fileName', 'linkedin', 'proEmail', 'fileTypeDocx']);
  const WHY = {
    parseable: 'If no text comes out of the file, every system sees a blank page, whatever your experience.',
    noFauxBold: 'Fake bold draws every letter twice. Naive parsers read doubled letters, so your bolded keywords stop matching.',
    singleColumn: 'Strict parsers read straight across the page, so two columns get merged line by line and sections end up mixed together.',
    email: 'Without a parsed email, a recruiter can find your profile but can\'t contact you.',
    phone: 'Phone is a required field in most ATS profiles; a missed one gets left blank or flagged.',
    noHeaderContact: 'Many parsers skip page headers and footers entirely, so contact details placed there vanish.',
    noTextBoxes: 'Text boxes are often skipped by field parsers, so anything inside them is invisible.',
    noTables: 'Tables are read cell by cell and often merged into one confusing line.',
    noImages: 'Images, icons and skill bars carry no readable text, and some parsers fail on them.',
    noIcons: 'Icon fonts turn into junk characters, so "📞 98…" may not be recognised as a phone number.',
    safeFonts: 'Unusual fonts can lack proper character maps, which garbles extracted text.',
    noLetterSpacing: 'Spaced-out headings like "S K I L L S" are read as single letters, so the section isn\'t found.',
    fileTypeAny: 'Only PDF and DOCX are reliably accepted everywhere.', fileSize: 'Several ATS reject files over 2.5 MB.',
    headingsStandard: 'Parsers map sections by recognising exact heading words. Creative headings get dropped into "Other".',
    headingsCore: 'Systems need clearly labelled Experience, Education and Skills to fill their fields.',
    unknownHeadings: 'Unrecognised headings make the content beneath them hard to classify.',
    dateConsistency: 'Mixed date formats confuse experience-length calculations.',
    datesPresent: 'Without dates, systems can\'t calculate your years of experience or check recency.',
    sectionOrder: 'Unexpected ordering can make parsers attach content to the wrong section.',
    parseRate: 'Enhancv-style scores start from how much of the document parsed cleanly.',
    kwHardSemantic: 'Keyword overlap with the job description is the single heaviest factor in most ranking systems.',
    kwHardExact: 'Literal systems (Taleo, LinkedIn, Jobscan) don\'t credit close variants, only exact words.',
    kwSoft: 'Soft skills named in the JD are matched as keywords too.', titleMatch: 'Recruiters search by title first; an exact title match lifts your ranking.',
    eduReq: 'The JD asks for a degree; if it isn\'t clearly stated, filters can exclude you.',
    genericSkills: 'Without a JD, systems can only gauge general skill density.', skillCount: 'Naukri-style profiles reward a full, recognisable skill list.',
    kwStuffing: 'Repeating a keyword many times reads as stuffing to both systems and humans.', skillsSection: 'A dedicated Skills section is where most parsers look for skills.',
    quantified: 'Numbers are the fastest proof of impact for both scoring tools and recruiters.',
    actionVerbs: 'Bullets that start with a verb read as achievements, not duties.',
    repetition: 'Repeating the same verb weakens each bullet and is flagged by writing checkers.',
    weakPhrases: '"Responsible for" describes a duty, not a result, and checkers penalise it.',
    pronouns: 'Resumes are written in implied first person; "I / my" reads as informal.',
    buzzwords: 'Clichés use up space without proof and are flagged by writing checkers.',
    bulletLength: 'Bullets longer than two lines get skimmed; short ones lack substance.',
    bullets: 'Achievement bullets are easier for systems and people to scan than paragraphs.',
    length: 'Too short looks thin; too long buries your best work.', softSkills: 'Evidence of collaboration and leadership is scored by writing checkers.',
    summary: 'A summary is the first text most systems index, so it should carry your title and top skills.',
    educationYear: 'Degree plus year lets systems fill the education fields correctly.',
    fileName: 'A clean file name looks professional when recruiters download it.', linkedin: 'Many checkers and recruiters look for a LinkedIn URL.',
    proEmail: 'A name-based email looks more professional.', fileTypeDocx: 'Legacy systems parse DOCX most reliably.',
  };
  const ILLUS = {
    quantified: ['Managed the onboarding process for new clients.', 'Redesigned client onboarding for 40+ accounts, cutting setup time from 10 days to 4.'],
    actionVerbs: ['Responsible for managing the development team.', 'Led a cross-functional team of 8 to deliver product features, improving delivery efficiency by 25%.'],
    weakPhrases: ['Responsible for managing the development team.', 'Led a cross-functional team of 8 to deliver product features, improving delivery efficiency by 25%.'],
    repetition: ['Managed… Managed… Managed…', 'Led… Negotiated… Streamlined…'],
    pronouns: ['I managed my team\'s sprint planning.', 'Ran sprint planning for a team of 6 across 2 time zones.'],
    buzzwords: ['Results-driven team player with a passion for excellence.', 'Product manager who shipped 3 launches in 2024, reaching 20k users.'],
    dateConsistency: ['01/2022 – Mar 2023 · 2021 - 2022', 'Jan 2022 – Mar 2023 · Jan 2021 – Dec 2021'],
    noIcons: ['📞 98765 43210   ✉ name@mail.com', 'Phone: +91 98765 43210 | Email: name@mail.com'],
    summary: ['(no summary)', 'Product Manager with 5 years in fintech: SQL, A/B testing, roadmapping, stakeholder management.'],
  };
  const LABEL_STD = { summary: 'SUMMARY', experience: 'WORK EXPERIENCE', education: 'EDUCATION', skills: 'SKILLS', projects: 'PROJECTS', certifications: 'CERTIFICATIONS', achievements: 'ACHIEVEMENTS' };

  function realExample(id, a) {
    const lines = a.views.modern.lines;
    const find = re => lines.find(l => re.test(l) && l.split(' ').length >= 4);
    if (id === 'weakPhrases') { const l = find(/responsible for|worked on|helped|assisted|duties included|involved in|participated in|tasked with|in charge of/i); if (l) return [l, ILLUS.weakPhrases[1], true]; }
    if (id === 'pronouns') { const l = find(/\b(I|my|me|myself)\b/); if (l) return [l, ILLUS.pronouns[1], true]; }
    if (id === 'buzzwords') { const l = find(/team player|results-driven|result-oriented|hard-?working|passionate|go-getter|dynamic|self-starter|detail-oriented|motivated/i); if (l) return [l, ILLUS.buzzwords[1], true]; }
    if (id === 'headingsStandard' || id === 'unknownHeadings') {
      const non = Object.values(a.views.modern.sections).filter(s => !s.std);
      if (non.length) return [non.map(s => s.label).join(' · '), non.map(s => LABEL_STD[s.sec]).join(' · '), 'exact'];
    }
    if (id === 'noFauxBold' && a.meta.dupWords.length) return [a.meta.dupWords.slice(0, 4).map(w => w.split('').map(c => c + c).join('')).join(' · '), a.meta.dupWords.slice(0, 4).join(' · '), 'exact'];
    if (id === 'noLetterSpacing') { const l = a.views.strict.lines.find(x => /^([A-Za-z] ){3,}[A-Za-z]$/.test(x)); if (l) return [l, l.replace(/ /g, ''), 'exact']; }
    if (ILLUS[id]) return [ILLUS[id][0], ILLUS[id][1], false];
    return null;
  }

  function buildRecs(a) {
    const agg = {};
    for (const r of a.results) {
      const tw = r.checks.reduce((s, c) => s + c.w, 0) || 1;
      for (const d of r.deductions) {
        if (!d.fix) continue;
        const key = d.id === 'kwHardExact' ? 'kwHardSemantic' : d.id;
        const g = agg[key] || (agg[key] = { id: key, label: key === 'kwHardSemantic' ? 'Hard skills from the job description' : d.label, fix: d.fix, detail: d.detail, pts: 0, systems: [], worst: 1 });
        g.pts += (d.lost / tw) * 100; g.systems.push(r.name); g.worst = Math.min(g.worst, d.v);
        if (d.id === 'kwHardExact') { g.fix = d.fix; g.detail = d.detail; }
      }
      if (r.cap) {
        const key = 'cap-' + r.id;
        agg[key] = { id: key, label: r.cap.why.split(':')[0], fix: r.cap.why, detail: `${r.name} caps your score at ${r.cap.max}.`, pts: Math.max(0, 100 - r.cap.max) / 3, systems: [r.name], worst: 0, cap: true };
      }
    }
    return Object.values(agg).map(g => {
      g.systems = uniq(g.systems); g.pts = Math.round(g.pts);
      g.bucket = g.cap || (CRIT.has(g.id) && g.worst <= 0.4) ? 'critical'
        : OPTIONAL.has(g.id) || g.pts < 3 ? 'optional'
        : g.pts >= 14 ? 'high'
        : KW.has(g.id) ? 'keywords' : FORMAT.has(g.id) ? 'format' : 'content';
      g.why = WHY[g.id] || 'This check is weighted by the systems listed.';
      g.example = g.cap ? null : realExample(g.id, a);
      return g;
    }).filter(g => g.pts > 0 || g.cap).sort((x, y) => y.pts - x.pts);
  }

  // ================================================================ RESULTS
  const NAV = [['overview', 'Overview'], ['scores', 'ATS Scores'], ['differences', 'System Differences'], ['parsing', 'Resume Parsing'], ['improvements', 'Improvements'], ['final', 'Final Resume']];

  function renderResults() {
    const a = state.a;
    $('#lab').classList.remove('show');
    $('#results').classList.add('show');
    $('#sideNav').innerHTML = NAV.map(([id, t], i) => `<a href="#${id}" data-sec="${id}"><span>0${i + 1}</span>${t}</a>`).join('');
    $('#mNav').innerHTML = NAV.map(([id, t]) => `<a href="#${id}" data-sec="${id}">${t}</a>`).join('');
    $('#sideFile').textContent = a.meta.fileName;
    $('#report').innerHTML = [secOverview(a), secScores(a), secDifferences(a), secParsing(a), secImprovements(a), secFinal(a), footer(a)].join('');
    window.scrollTo(0, 0);
    wireResults();
  }

  const chapter = (n, t) => `<span class="chapter">0${n} — ${t}</span>`;

  // ---------- 01 overview
  function spreadReasons(a) {
    const r = [], m = a.meta;
    if (!a.jd) r.push('No job description was added, so the keyword-matching systems (Jobscan, LinkedIn, Taleo, iCIMS, SuccessFactors, Zoho) are only estimated and capped at 75.');
    if (m.multiColumn) r.push('Multi-column layout: strict parsers (Workday, Taleo, Indeed) read straight across both columns and mix up your sections; modern parsers cope.');
    if (m.fauxRatio >= 0.01) r.push(`Fake-bold text: ${Math.round(m.fauxRatio * 100)}% of your text is drawn twice. Naive parsers see doubled letters, so bolded keywords vanish. That's the "bold changes my score" effect.`);
    if (m.headerContact) r.push('Contact details sit in the header or footer, which some ATS never read.');
    if (m.tables || m.textBoxes) r.push(`${m.tables ? m.tables + ' table(s) ' : ''}${m.textBoxes ? m.textBoxes + ' text box(es) ' : ''}confuse field parsers but not keyword checkers.`);
    if (m.images) r.push(`${m.images} image or icon(s): harmless to keyword checkers, but penalised by parsers and human-review ATS.`);
    const A = a.plan.A.avg, B = a.plan.B.avg;
    if (Math.abs(A - B) >= 10) r.push(A > B ? 'Your layout parses well, but the content- and keyword-driven checkers want more impact and tailoring.' : 'Your content is strong, but your layout loses points with enterprise parsers.');
    if (!r.length) r.push('Each system weights different things (keywords, writing, parsing, structure). Your resume is fairly balanced across them.');
    return r;
  }
  function arc(cx, cy, r, a0, a1) {
    const p = d => [cx + r * Math.cos(d * Math.PI / 180), cy + r * Math.sin(d * Math.PI / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  function dialSVG(a) {
    const cx = 200, cy = 200, R = 150, ang = s => 135 + s * 2.7;
    let ticks = '';
    for (let s = 0; s <= 100; s += 5) {
      const d = ang(s) * Math.PI / 180, long = s % 25 === 0;
      const r1 = R - (long ? 12 : 6), r2 = R - 1;
      ticks += `<line x1="${cx + r1 * Math.cos(d)}" y1="${cy + r1 * Math.sin(d)}" x2="${cx + r2 * Math.cos(d)}" y2="${cy + r2 * Math.sin(d)}" stroke="rgba(244,241,235,${long ? .4 : .16})"/>`;
      if (long) ticks += `<text x="${cx + (R - 26) * Math.cos(d)}" y="${cy + (R - 26) * Math.sin(d) + 3}" text-anchor="middle">${s}</text>`;
    }
    const sorted = a.results.slice().sort((x, y) => x.score - y.score);
    const used = {};
    const marks = sorted.map((r, i) => {
      const k = Math.round(r.score / 3); used[k] = (used[k] || 0) + 1;
      const rr = R + 14 + (used[k] - 1) * 12, d = ang(r.score) * Math.PI / 180;
      const c = r.group === 'A' ? '#86a9d6' : '#d9b98c';
      return `<g class="mk" style="transition-delay:${0.4 + i * 0.07}s"><circle cx="${cx + rr * Math.cos(d)}" cy="${cy + rr * Math.sin(d)}" r="4.5" fill="${c}" stroke="#090807" stroke-width="1.5"><title>${h(r.name)} · ${r.score}</title></circle></g>`;
    }).join('');
    const bandLen = (a.plan.max - a.plan.min) * 2.7 * Math.PI / 180 * R;
    return `<svg viewBox="0 0 400 400" role="img" aria-label="Scores range from ${a.plan.min} to ${a.plan.max}">
      <path d="${arc(cx, cy, R, 135, 405)}" fill="none" stroke="rgba(244,241,235,.08)" stroke-width="2"/>
      ${ticks}
      <path class="bandarc" d="${arc(cx, cy, R + 6, ang(a.plan.min), Math.max(ang(a.plan.min) + 0.5, ang(a.plan.max)))}" fill="none" stroke="url(#sg)" stroke-width="6" stroke-linecap="round" style="stroke-dasharray:${bandLen + 40};stroke-dashoffset:${bandLen + 40}"/>
      <defs><linearGradient id="sg" x1="0" x2="1"><stop offset="0" stop-color="#d9b98c" stop-opacity=".5"/><stop offset="1" stop-color="#f1d9ae"/></linearGradient></defs>
      ${marks}
    </svg>`;
  }
  function secOverview(a) {
    const p = a.plan, gap = p.max - p.min;
    const interp = gap >= 25 ? 'That\'s a wide spread: these systems are reading your resume very differently, and the reasons are fixable.' : gap >= 12 ? 'A moderate spread: most systems agree, but a few read you noticeably lower.' : 'A tight spread: the systems mostly agree about your resume.';
    return `<section class="sec" id="overview">
      <div class="sec-head reveal">${'<div>' + chapter(1, 'Overview') + `<h2 class="h2">One resume. <em>${p.min}–${p.max}</em> across twelve readers.</h2></div>`}<p class="lede">${interp} There's no single "ATS score". This range is what twelve different systems would plausibly make of the same file.</p></div>
      <div class="ov">
        <div class="dial reveal" id="dial">${dialSVG(a)}<div class="center"><span class="label">score spread</span><span class="range num">${p.min}<small>–</small>${p.max}</span><span class="label">${a.results.length} simulations</span></div></div>
        <div class="verdict reveal">
          <div class="groups">
            <div><span class="label blue">● Version A · parser-safe</span><div class="num" style="color:${band(p.A.avg).c};margin-top:10px">${p.A.avg}</div><p>Average of ${p.A.platforms.length} enterprise parsers &amp; portals</p></div>
            <div><span class="label sand">● Version B · impact</span><div class="num" style="color:${band(p.B.avg).c};margin-top:10px">${p.B.avg}</div><p>Average of ${p.B.platforms.length} checkers &amp; human-review ATS</p></div>
          </div>
          <div><span class="label">Why the numbers differ</span><ul class="reasons" style="margin-top:8px">${spreadReasons(a).map(x => `<li>${h(x)}</li>`).join('')}</ul></div>
          <div class="sim-note"><b>Simulation</b><span>Each score is modelled on the platform's public documentation and widely reported behaviour. They're directional, not official scores, and every point lost is explained below.</span></div>
        </div>
      </div>
    </section>`;
  }

  // ---------- 02 scores
  function tile(r, i) {
    const b = band(r.score), sh = lensShares(Object.fromEntries(r.checks.map(c => [c.id, c.w])));
    const top = r.deductions[0], tw = r.checks.reduce((s, c) => s + c.w, 0) || 1;
    const bars = r.checks.slice().sort((x, y) => (LENS_OF[x.id] || '').localeCompare(LENS_OF[y.id] || '')).map(c => `<i style="--w:${c.w};--v:${c.v.toFixed(2)};--c:${c.v >= .85 ? LENSES[LENS_OF[c.id] || 'structure'].c : c.v >= .5 ? 'var(--warn)' : 'var(--bad)'}" title="${h(c.label)}"></i>`).join('');
    return `<article class="tile reveal" data-id="${r.id}" data-group="${r.group}" data-score="${r.score}" data-partial="${r.partial ? 1 : 0}" style="transition-delay:${(i % 6) * 0.05}s">
      <div class="top"><div><div class="nm">${h(r.name)}</div><div class="kd">${h(r.kind)}</div></div>
        <div class="ring" style="--c:${b.c}"><svg viewBox="0 0 64 64"><circle class="tr" cx="32" cy="32" r="28"/><circle class="vl" cx="32" cy="32" r="28" data-v="${r.score}"/></svg><b>${r.score}</b></div></div>
      <div class="badges"><span class="badge ${b.k}">${b.t}</span>${r.partial ? '<span class="badge warn">needs JD</span>' : ''}${r.cap ? `<span class="badge bad">capped ${r.cap.max}</span>` : ''}${r.skillsLine ? `<span class="badge">${h(r.skillsLine)}</span>` : ''}</div>
      <div><div class="barcode" aria-hidden="true">${bars}</div><div class="barcode-k" style="margin-top:4px"><span>${r.checks.length} checks · ${r.parser} parser</span><span style="color:${LENSES[Object.entries(sh).sort((x, y) => y[1] - x[1])[0][0]].c}">${LENSES[Object.entries(sh).sort((x, y) => y[1] - x[1])[0][0]].name.toLowerCase()}-led</span></div></div>
      ${top ? `<div class="issue"><span class="pts">−${Math.round(top.lost / tw * 100)}</span><span>${h(top.label)}<span class="muted" style="display:block;font-size:12px">${h(top.detail)}</span></span></div>` : `<div class="issue"><span class="pts" style="color:var(--good)">✓</span><span>No meaningful deductions.</span></div>`}
      <button class="open" type="button" data-open="${r.id}">Open analysis</button>
    </article>`;
  }
  function secScores(a) {
    const res = a.results.slice().sort((x, y) => y.score - x.score);
    return `<section class="sec" id="scores">
      <div class="sec-head reveal"><div>${chapter(2, 'ATS Scores')}<h2 class="h2">Twelve readers, <em>twelve verdicts.</em></h2></div><p class="lede">Each tile's barcode is that system's real checklist: bar width is how much a check weighs, height and colour show how you did. Open any tile to see every point it took.</p></div>
      <div class="filters" id="filters" role="toolbar" aria-label="Filter systems">
        <button class="chip on" data-f="all">All 12</button><button class="chip" data-f="A">Version A · parsers</button><button class="chip" data-f="B">Version B · checkers</button><button class="chip" data-f="risk">Below 60</button><button class="chip" data-f="partial">Needs JD</button><span id="customFilter"></span>
      </div>
      <div class="tiles" id="tiles">${res.map(tile).join('')}</div>
    </section>`;
  }
  function openDrawer(id) {
    const a = state.a, r = a.results.find(x => x.id === id); if (!r) return;
    const b = band(r.score), tw = r.checks.reduce((s, c) => s + c.w, 0) || 1;
    const sh = lensShares(Object.fromEntries(r.checks.map(c => [c.id, c.w])));
    const passed = r.checks.filter(c => c.v >= .85).length;
    const lost = Math.round(r.checks.reduce((s, c) => s + c.lost, 0) / tw * 100);
    const rows = r.checks.slice().sort((x, y) => y.lost - x.lost).map(c => {
      const icon = c.v >= .85 ? '<span style="color:var(--good)">✓</span>' : c.v >= .5 ? '<span style="color:var(--warn)">◐</span>' : '<span style="color:var(--bad)">✗</span>';
      return `<tr><td class="st">${icon}</td><td>${h(c.label)} <span class="badge" style="font-size:9px;padding:1px 5px;border-color:transparent;color:${LENSES[LENS_OF[c.id] || 'structure'].c}">${LENSES[LENS_OF[c.id] || 'structure'].name}</span><span class="d">${h(c.detail)}</span>${c.v < .85 && c.fix ? `<span class="fx">→ ${h(c.fix)}</span>` : ''}</td><td class="pt">${(c.v * c.w / tw * 100).toFixed(1)} / ${(c.w / tw * 100).toFixed(1)}</td></tr>`;
    }).join('');
    $('#drawerPanel').innerHTML = `<button class="close" data-close aria-label="Close">×</button>
      <span class="label ${r.group === 'A' ? 'blue' : 'sand'}">${r.group === 'A' ? 'Version A · parser' : 'Version B · checker'} · ${h(r.kind)}</span>
      <h2 class="h2" id="drawerTitle" style="margin-top:10px">${h(r.name)}</h2>
      <p class="muted" style="margin:0">${h(r.basis)}</p>
      <div class="kv"><div><span class="label">score</span><b style="color:${b.c}">${r.score}</b></div><div><span class="label">checks passed</span><b>${passed}/${r.checks.length}</b></div><div><span class="label">points lost</span><b>${lost}</b></div></div>
      ${r.cap ? `<div class="iss" style="--c:var(--bad);margin-bottom:14px"><b>Score capped at ${r.cap.max}</b>${h(r.cap.why)}</div>` : ''}
      ${r.partial ? `<div class="iss" style="--c:var(--warn);margin-bottom:14px"><b>Estimated without a job description</b>This system matches against a specific job. Add a JD and re-run for a real score (capped at 75 until then).</div>` : ''}
      <span class="label">What it evaluates</span>
      <div class="lensbar">${lensBar(sh)}</div>
      <div class="lens-key" style="position:static">${Object.keys(LENSES).map(k => `<span style="--c:${LENSES[k].c}">${LENSES[k].name} ${Math.round(sh[k] * 100)}%</span>`).join('')}</div>
      <h3 class="h3" style="margin-top:28px">Where the points went</h3>
      <table class="ck">${rows}</table>`;
    const d = $('#drawer'); d.classList.add('show'); document.body.style.overflow = 'hidden';
    setTimeout(() => $('#drawerPanel').focus(), 50);
    d.dataset.ret = id;
  }
  function closeDrawer() {
    const d = $('#drawer'); if (!d.classList.contains('show')) return;
    d.classList.remove('show'); document.body.style.overflow = '';
    const btn = $(`[data-open="${d.dataset.ret}"]`); if (btn) btn.focus();
  }

  // ---------- 03 differences
  function lensScores(a) {
    const s = {}; for (const k in LENSES) s[k] = { got: 0, w: 0 };
    for (const r of a.results) for (const c of r.checks) { const l = LENS_OF[c.id] || 'structure'; s[l].got += c.w * c.v; s[l].w += c.w; }
    const out = {}; for (const k in s) out[k] = s[k].w ? Math.round(s[k].got / s[k].w * 100) : null;
    return out;
  }
  function secDifferences(a) {
    const ls = lensScores(a);
    const res = a.results.slice().sort((x, y) => y.score - x.score);
    return `<section class="sec" id="differences">
      <div class="sec-head reveal"><div>${chapter(3, 'System Differences')}<h2 class="h2">They're not grading <em>the same exam.</em></h2></div><p class="lede">Every check in every simulation looks through one of four lenses. Below is how your resume does through each lens, pooled across all twelve systems, and how heavily each system leans on each one.</p></div>
      <div class="lenses reveal">${Object.keys(LENSES).map(k => `<button class="lensbtn" type="button" data-lens="${k}" style="--c:${LENSES[k].c}"><span class="lname">${LENSES[k].name}</span><span class="num" style="color:${ls[k] == null ? 'var(--mute)' : band(ls[k]).c}">${ls[k] == null ? '–' : ls[k]}</span><span class="lsub">your resume through this lens</span></button>`).join('')}</div>
      <div class="diff">
        <div class="wire reveal" id="wire"><svg id="wireSvg"></svg>
          <div class="wire-grid"><div class="wire-doc" id="wireDoc">${h(a.meta.fileName)}</div>
            <div class="sys-list">${res.map(r => { const sh = lensShares(Object.fromEntries(r.checks.map(c => [c.id, c.w]))); return `<button class="sysrow" type="button" data-sys="${r.id}"><span class="sn">${h(r.name)}</span><span class="lensbar">${lensBar(sh)}</span><span class="sc" style="color:${band(r.score).c}">${r.score}</span></button>`; }).join('')}</div>
          </div>
        </div>
        <aside class="explain reveal" id="explain"></aside>
      </div>
    </section>`;
  }
  function explainSystem(id) {
    const a = state.a, r = a.results.find(x => x.id === id), ls = lensScores(a);
    const sh = lensShares(Object.fromEntries(r.checks.map(c => [c.id, c.w])));
    const per = {}; for (const k in LENSES) { const cs = r.checks.filter(c => (LENS_OF[c.id] || 'structure') === k); const w = cs.reduce((s, c) => s + c.w, 0); per[k] = w ? Math.round(cs.reduce((s, c) => s + c.w * c.v, 0) / w * 100) : null; }
    const topL = Object.entries(sh).sort((x, y) => y[1] - x[1])[0][0];
    const best = a.results.slice().sort((x, y) => y.score - x.score)[0], worst = a.results.slice().sort((x, y) => x.score - y.score)[0];
    const bestL = Object.entries(lensShares(Object.fromEntries(best.checks.map(c => [c.id, c.w])))).sort((x, y) => y[1] - x[1])[0][0];
    let story = `${r.name} puts <b style="color:${LENSES[topL].c}">${Math.round(sh[topL] * 100)}%</b> of its weight on ${LENSES[topL].name.toLowerCase()}, where it scores you <b>${per[topL] == null ? '–' : per[topL]}</b>.`;
    if (r.id !== best.id && bestL !== topL) story += ` ${best.name} (${best.score}) leans on ${LENSES[bestL].name.toLowerCase()} instead. That's why they disagree by ${best.score - r.score} points.`;
    else if (r.id === worst.id && r.id !== best.id) story += ` It's your lowest reader.`;
    $('#explain').innerHTML = `<span class="label ${r.group === 'A' ? 'blue' : 'sand'}">${h(r.kind)}</span><h3 class="h3">${h(r.name)} <span class="num" style="color:${band(r.score).c};font-family:var(--sans)">${r.score}</span></h3>
      <p style="margin:0;color:var(--ink-2);font-size:14px">${story}</p>
      <div class="lensrows">${Object.keys(LENSES).map(k => `<div class="lensrow" style="--c:${LENSES[k].c}"><span>${LENSES[k].name}</span><span class="track" title="weight ${Math.round(sh[k] * 100)}%"><i style="width:${per[k] == null ? 0 : per[k]}%"></i></span><span>${Math.round(sh[k] * 100)}%</span></div>`).join('')}</div>
      <p class="label" style="margin:0 0 6px">bar = your score in that lens · % = how much ${h(r.name)} weighs it</p>
      <p class="muted" style="font-size:13px;margin:12px 0 14px">${h(r.basis)}</p>
      <button class="btn small" type="button" data-open="${r.id}">Full analysis →</button>`;
    $$('.sysrow').forEach(el => el.classList.toggle('on', el.dataset.sys === id));
    drawWires(id, null);
  }
  function explainLens(k) {
    const a = state.a, ls = lensScores(a);
    const ranked = a.results.map(r => ({ r, s: lensShares(Object.fromEntries(r.checks.map(c => [c.id, c.w])))[k] })).sort((x, y) => y.s - x.s);
    const heavy = ranked.filter(x => x.s >= 0.3);
    $('#explain').innerHTML = `<span class="label" style="color:${LENSES[k].c}">Lens</span><h3 class="h3">${LENSES[k].name} <span class="num" style="font-family:var(--sans);color:${ls[k] == null ? 'var(--mute)' : band(ls[k]).c}">${ls[k] == null ? '–' : ls[k]}</span></h3>
      <p style="margin:0;color:var(--ink-2);font-size:14px">${LENSES[k].about}</p>
      <p style="font-size:14px;color:var(--ink-2)">${heavy.length ? `Systems that lean on it (30%+ of their weight): <b>${heavy.map(x => h(x.r.name)).join(', ')}</b>. ${ls[k] != null && ls[k] < 70 ? 'This lens is pulling those scores down.' : 'You do well here, which lifts those scores.'}` : 'No system leans heavily on this lens.'}</p>
      <div class="lensrows">${ranked.slice(0, 6).map(x => `<div class="lensrow" style="--c:${LENSES[k].c}"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${h(x.r.name)}</span><span class="track"><i style="width:${Math.round(x.s * 100)}%"></i></span><span>${Math.round(x.s * 100)}%</span></div>`).join('')}</div>
      <p class="label" style="margin:0">bar = share of that system's weight</p>`;
    $$('.lensbtn').forEach(b => b.classList.toggle('on', b.dataset.lens === k));
    $$('.sysrow').forEach(el => { const x = ranked.find(q => q.r.id === el.dataset.sys); el.classList.toggle('cold', x.s < 0.3); el.classList.remove('on'); });
    drawWires(null, new Set(heavy.map(x => x.r.id)));
  }
  function drawWires(sel, hotSet) {
    const wire = $('#wire'), svg = $('#wireSvg'), docEl = $('#wireDoc'); if (!wire || !docEl) return;
    const W = wire.clientWidth, H = wire.clientHeight, wr = wire.getBoundingClientRect(), dr = docEl.getBoundingClientRect();
    const vertical = dr.width > W * 0.6;
    const sx = vertical ? dr.left - wr.left + dr.width / 2 : dr.right - wr.left, sy = vertical ? dr.bottom - wr.top : dr.top - wr.top + dr.height / 2;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = $$('.sysrow').map(el => {
      const r = el.getBoundingClientRect(); const ex = r.left - wr.left, ey = r.top - wr.top + r.height / 2;
      const hot = sel ? el.dataset.sys === sel : hotSet ? hotSet.has(el.dataset.sys) : false;
      const cold = (sel || hotSet) && !hot;
      const d = vertical ? '' : `M${sx},${sy} C${sx + (ex - sx) * 0.5},${sy} ${sx + (ex - sx) * 0.5},${ey} ${ex},${ey}`;
      return d ? `<path class="wl ${hot ? 'hot' : ''} ${cold ? 'cold' : ''}" d="${d}"/>` : '';
    }).join('');
  }

  // ---------- 04 parsing
  function parsingIssues(a) {
    const m = a.meta, s = a.views.strict, mo = a.views.modern, out = [];
    const lostSecs = Object.keys(mo.sections).filter(k => !s.sections[k]);
    if (mo.chars < 400) out.push(['var(--bad)', 'Almost no text extracted', `${mo.chars} characters came out. The file is likely scanned or image-based.`]);
    if (m.multiColumn) out.push(['var(--bad)', 'Multi-column layout', 'Strict parsers read across columns, so lines from both sides get merged.']);
    if (lostSecs.length) out.push(['var(--bad)', `${lostSecs.length} section(s) lost by strict parsers`, `Found by modern parsers but not strict ones: ${lostSecs.join(', ')}.`]);
    if (m.fauxRatio >= 0.01) out.push(['var(--bad)', 'Fake-bold text', `${Math.round(m.fauxRatio * 100)}% of the text is drawn twice. Affected words: ${m.dupWords.slice(0, 6).join(', ')}.`]);
    if (mo.email && !s.email) out.push(['var(--bad)', 'Email lost by strict parsers', 'Your email sits in a header/footer region that strict parsers skip.']);
    if (!mo.email) out.push(['var(--bad)', 'No email found', 'No email address was recognised anywhere in the text.']);
    if (!mo.phone) out.push(['var(--warn)', 'No phone found', 'No 10–13 digit phone number was recognised.']);
    if (m.headerContact) out.push(['var(--warn)', 'Contact in header/footer', 'Some systems never read those zones.']);
    if (m.tables) out.push(['var(--warn)', `${m.tables} table(s)`, 'Read cell by cell; content can be merged or reordered.']);
    if (m.textBoxes) out.push(['var(--bad)', `${m.textBoxes} text box(es)`, 'Often skipped entirely by field parsers.']);
    if (m.images) out.push(['var(--warn)', `${m.images} image(s) / graphic(s)`, 'No readable text; some parsers fail on them.']);
    if (m.iconChars) out.push(['var(--warn)', `${m.iconChars} icon / emoji glyph(s)`, 'Extracted as junk characters.']);
    if (mo.unknownHeadings.length) out.push(['var(--warn)', 'Unrecognised headings', mo.unknownHeadings.slice(0, 4).join(', ')]);
    if (m.badFonts.length) out.push(['var(--warn)', 'Unusual fonts', m.badFonts.slice(0, 3).join(', ')]);
    if (!out.length) out.push(['var(--good)', 'Clean extraction', 'Strict and modern parsers read the same sections and contact details.']);
    return out;
  }
  function highlight(text, a) {
    const ranges = [];
    const add = (re, cls) => { let m; re.lastIndex = 0; while ((m = re.exec(text))) { if (!m[0].length) { re.lastIndex++; continue; } ranges.push([m.index, m.index + m[0].length, cls]); } };
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const secLabels = uniq(Object.values(a.views.modern.sections).map(s => s.label)).filter(Boolean);
    if (secLabels.length) add(new RegExp('^\\s*(' + secLabels.map(esc).join('|') + ')\\s*:?\\s*$', 'gmi'), 'hl-sec');
    if (a.views.modern.unknownHeadings.length) add(new RegExp('^(' + a.views.modern.unknownHeadings.map(esc).join('|') + ')$', 'gm'), 'hl-unk');
    add(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, 'hl-ct');
    if (a.views.modern.phone) add(new RegExp(esc(a.views.modern.phone), 'g'), 'hl-ct');
    add(/linkedin\.com\/in\/[A-Za-z0-9\-_%]+/gi, 'hl-ct');
    if (a.meta.dupWords.length) add(new RegExp('(' + a.meta.dupWords.map(w => esc(w.split('').map(c => c + c).join(''))).join('|') + ')', 'g'), 'hl-dup');
    if (a.jd) add(new RegExp('(?<![A-Za-z0-9])(' + a.jd.hard.map(k => esc(k.k)).join('|') + ')(?![A-Za-z0-9])', 'gi'), 'hl-kw');
    ranges.sort((x, y) => x[0] - y[0] || (y[1] - y[0]) - (x[1] - x[0]));
    let out = '', pos = 0;
    for (const [s, e, c] of ranges) { if (s < pos) continue; out += h(text.slice(pos, s)) + `<span class="${c}">${h(text.slice(s, e))}</span>`; pos = e; }
    out += h(text.slice(pos));
    return out.split('\n').map(l => `<span class="ln">${l || ' '}</span>`).join('');
  }
  function secParsing(a) {
    const iss = parsingIssues(a);
    const kwChips = a.jd ? a.jd.hard.map(k => { const re = new RegExp('(?<![A-Za-z0-9])' + k.k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'i'); const ok = re.test(a.meta.strictText); return `<span class="badge ${ok ? 'good' : 'bad'}">${ok ? '✓' : '✗'} ${h(k.k)}${k.optional ? ' · nice-to-have' : ''}</span>`; }).join('') : '';
    return `<section class="sec" id="parsing">
      <div class="sec-head reveal"><div>${chapter(4, 'Resume Parsing')}<h2 class="h2">What machines <em>actually see.</em></h2></div><p class="lede">On the left, your document as people see it. On the right, the raw text a parser pulls out of it. Strict parsers (Workday-, Taleo-, Indeed-style) read straight across the page and don't clean up fake bold.</p></div>
      <div class="issues reveal">${iss.map(([c, t, d]) => `<div class="iss" style="--c:${c}"><b>${h(t)}</b>${h(d)}</div>`).join('')}</div>
      <div class="compare reveal">
        <div class="pane"><div class="pane-h"><span class="label">Original · ${h(a.meta.fileType.toUpperCase())} · ${a.meta.pages} page${a.meta.pages > 1 ? 's' : ''}</span></div><div class="paper ${a.meta.fileType === 'pdf' ? '' : 'text'}" id="origPaper">${a.meta.fileType === 'pdf' ? '<span class="label" style="color:#57524b">rendering…</span>' : h(a.meta.rawText)}</div></div>
        <div class="pane"><div class="pane-h"><span class="label">Extracted text</span><div class="tabs" role="tablist"><button class="tab on" data-view="strict" role="tab" aria-selected="true">Strict parser</button><button class="tab" data-view="modern" role="tab" aria-selected="false">Modern parser</button></div></div>
          <pre class="code" id="parsed">${highlight(a.meta.strictText, a)}</pre>
          <div class="legend"><span style="--c:var(--sand)">section found</span><span style="--c:var(--blue)">contact</span>${a.jd ? '<span style="--c:var(--good)">JD keyword</span>' : ''}<span style="--c:var(--warn)">unrecognised heading</span><span style="--c:var(--bad)">broken text</span></div></div>
      </div>
      ${a.jd ? `<div class="reveal" style="margin-top:22px"><span class="label">JD keywords, as a strict parser finds them (exact match)</span><div class="kwcloud">${kwChips}</div></div>` : ''}
    </section>`;
  }
  async function renderOriginal() {
    const a = state.a, box = $('#origPaper'); if (!box || a.meta.fileType !== 'pdf' || !state.file) return;
    try {
      const buf = await state.file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise;
      box.innerHTML = '';
      for (let p = 1; p <= Math.min(pdf.numPages, 3); p++) {
        const page = await pdf.getPage(p);
        const w = Math.min(box.clientWidth - 28, 620);
        const vp0 = page.getViewport({ scale: 1 }), scale = (w / vp0.width) * (window.devicePixelRatio || 1);
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = w + 'px';
        box.appendChild(c);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      }
    } catch (e) { box.classList.add('text'); box.textContent = a.meta.rawText; }
  }

  // ---------- 05 improvements
  const BUCKETS = [['critical', 'Critical fixes', 'var(--bad)', 'blocking how systems read you'], ['high', 'High-impact improvements', 'var(--warn)', 'biggest score lifts'], ['keywords', 'Keyword improvements', 'var(--sand)', 'match the job'], ['format', 'Formatting improvements', 'var(--blue)', 'help the parser'], ['content', 'Content & writing', '#e8894a', 'help the reader'], ['optional', 'Optional enhancements', 'var(--mute)', 'small polish']];
  function recHTML(g, i) {
    const ex = g.example;
    const exHTML = ex ? `<div class="ba"><div class="b4"><span class="label">${ex[2] ? 'Before · from your resume' : 'Before · example'}</span>${h(ex[0])}</div><div class="af"><span class="label">${ex[2] === 'exact' ? 'After' : 'After · pattern to follow'}</span>${h(ex[1])}</div>${ex[2] !== 'exact' ? '<span class="note">Illustrative example. Rewrite with your own real numbers; never invent results.</span>' : ''}</div>` : '';
    return `<details class="rec reveal" data-rec="${i}" style="--c:${BUCKETS.find(b => b[0] === g.bucket)[2]}">
      <summary><span class="pts">−${g.pts} pts</span><span class="rt"><b>${h(g.label)}</b><span>${g.systems.length} system${g.systems.length > 1 ? 's' : ''} · ${h(g.detail || '')}</span></span><span class="chev" aria-hidden="true">⌄</span></summary>
      <div class="rb">
        <div class="qa"><div><span class="label">What's wrong</span>${h(g.detail || g.label)}</div><div><span class="label">Why it matters</span>${h(g.why)}</div><div><span class="label">Systems affected</span>${h(g.systems.join(', '))}</div><div><span class="label">What to change</span>${h(g.fix)}</div></div>
        ${exHTML}
        <div class="rec-actions"><button class="btn small" type="button" data-review="${i}">✓ Mark as reviewed</button><button class="btn small" type="button" data-copy="${i}">Copy suggestion</button><button class="btn small" type="button" data-affected="${i}">View affected systems</button></div>
      </div></details>`;
  }
  function secImprovements(a) {
    const recs = state.recs;
    const total = recs.reduce((s, g) => s + g.pts, 0);
    return `<section class="sec" id="improvements">
      <div class="sec-head reveal"><div>${chapter(5, 'Improvements')}<h2 class="h2">From analysis <em>to action.</em></h2></div><p class="lede">${recs.length} changes, ranked by the points they cost you across all twelve systems (${total} points in total). Start at the top. <span class="label sand" id="revCount" style="display:block;margin-top:10px">0 of ${recs.length} reviewed</span></p></div>
      <div class="prio">${BUCKETS.map(([k, t, c, sub]) => { const list = recs.map((g, i) => [g, i]).filter(([g]) => g.bucket === k); return list.length ? `<div class="bucket" style="--c:${c}"><h3>${t} <small>· ${list.length} · ${sub}</small></h3>${list.map(([g, i]) => recHTML(g, i)).join('')}</div>` : ''; }).join('') || '<p class="muted">No meaningful deductions. Nothing to fix.</p>'}</div>
    </section>`;
  }

  // ---------- 06 final
  function rebuildText(a) {
    const r = ATSEngine.rebuild(a);
    return [r.name, r.contact.join(' | '), ''].concat(...r.sections.map(s => [s.title, ...s.body.map(b => (s.title === 'SKILLS' ? b : (b.split(' ').length >= 6 && !isRoleLine(b) ? '• ' + b : b))), ''])).join('\r\n');
  }
  function secFinal(a) {
    const r = ATSEngine.rebuild(a), p = a.plan;
    const preview = `<div class="nm">${h(r.name)}</div><div class="ct">${h(r.contact.join('  |  '))}</div>` + r.sections.map(s => `<h5>${h(s.title)}</h5>${s.body.map(b => `<p class="${s.title !== 'SKILLS' && s.title !== 'SUMMARY' && b.split(' ').length >= 6 && !isRoleLine(b) ? 'b' : ''}">${s.title !== 'SKILLS' && s.title !== 'SUMMARY' && b.split(' ').length >= 6 && !isRoleLine(b) ? '• ' : ''}${h(b)}</p>`).join('')}`).join('');
    const ver = (g, t, purpose, c) => `<div class="ver reveal" style="--c:${c}"><div class="vhead"><div><span class="label" style="color:${c}">Version ${g}</span><h3 class="h3" style="margin-top:6px">${t}</h3><p class="muted" style="margin:6px 0 0;font-size:13px">${purpose}</p></div><div class="num" style="color:${band(p[g].avg).c}">${p[g].avg}</div></div>
      <div class="badges" style="margin-top:12px">${p[g].platforms.map(n => `<span class="badge">${h(n)}</span>`).join('')}</div>
      ${p[g].edits.length ? `<ol>${p[g].edits.slice(0, 5).map(e => `<li><b>${h(e.label)}</b>: ${h(e.fix)}</li>`).join('')}</ol>` : '<p class="muted" style="font-size:13px">No significant fixes needed for this group.</p>'}</div>`;
    const arrow = '<div class="arr" aria-hidden="true"><svg viewBox="0 0 40 12"><path d="M0 6h37M32 1l5 5-5 5" fill="none" stroke="currentColor"/></svg></div>';
    return `<section class="sec" id="final">
      <div class="sec-head reveal"><div>${chapter(6, 'Final Resume')}<h2 class="h2">Your next version <em>starts here.</em></h2></div><p class="lede">${p.universal ? 'Both groups already average 80+. One resume works everywhere, so polish it and keep it.' : 'The systems split into two groups that reward different things. Keep two versions and send each one where it scores best.'}</p></div>
      <div class="versions">${ver('A', 'Parser-safe', 'For enterprise ATS and job portals: single column, plain DOCX, exact headings and keywords.', '#86a9d6')}${ver('B', 'Impact & keywords', 'For checkers, LinkedIn and human-review ATS: tailored to the JD, quantified, strong verbs.', '#d9b98c')}</div>
      <div class="final-flow reveal">
        <div class="fcol orig"><div class="pane-h"><span class="label">01 · Original (as parsed)</span></div><div class="scroll">${h(a.meta.rawText)}</div></div>${arrow}
        <div class="fcol"><div class="pane-h"><span class="label sand">02 · Recommended changes</span></div><div class="scroll"><ol>${state.recs.slice(0, 8).map(g => `<li><b>${h(g.label)}</b><br><span class="muted">${h(g.fix)}</span></li>`).join('') || '<li>Nothing significant.</li>'}</ol></div></div>${arrow}
        <div class="fcol"><div class="pane-h"><span class="label" style="color:var(--good)">03 · ATS-safe rebuild</span></div><div class="scroll new">${preview}</div></div>
      </div>
      <div class="dlbar reveal">
        <div class="grow"><span class="label sand">Version A base · DOCX</span><h3 class="h3" style="margin-top:6px">Download improved resume</h3><p>Your same content, rebuilt as a single-column, standard-heading, parser-safe DOCX. Apply the recommendations above to finish your next version. No tool can guarantee you'll pass any ATS.</p></div>
        <button class="btn primary" type="button" id="dlDocx">Download improved resume <span class="arrow" aria-hidden="true">↓</span></button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;width:100%">
          <button class="btn small" type="button" id="dlTxt">Plain text (.txt)</button>
          <button class="btn small" type="button" id="copyTxt">Copy updated content</button>
          <a class="btn small" href="#improvements">Review recommendations</a>
          <button class="btn small" type="button" id="rerun">↺ Re-run analysis</button>
        </div>
      </div>
    </section>`;
  }
  function footer(a) {
    return `<footer class="foot"><div class="row"><span class="wordmark"><svg viewBox="0 0 26 26" aria-hidden="true"><rect x="3" y="2" width="9.5" height="22" rx="1" fill="#d9b98c"/><rect x="13.5" y="2.5" width="9" height="21" rx="1" fill="none" stroke="#d9b98c" stroke-opacity=".5"/></svg><span><b>ATS</b> <i>Mirror</i></span></span><span class="label">Designed &amp; built by <a href="https://ayushpatel.co.in/" style="color:var(--sand)">Ayush Patel</a></span></div>
      <p style="margin:0">Scores are <b>simulations</b> built from each platform's public documentation and widely reported behaviour (rules version ${h(a.rulesVersion)}). They are not official scores. ATS Mirror is not affiliated with, endorsed by, or connected to Naukri, Jobscan, Resume Worded, Enhancv, LinkedIn, Indeed, Workday, Oracle, iCIMS, SAP, Greenhouse, Lever or Zoho; names are used only to identify the systems compared. Many real rejections come from screening questions, not resume text. Your resume never left this browser tab.</p></footer>`;
  }

  // ================================================================ wiring
  let io, navIo;
  function wireResults() {
    const a = state.a;
    // reveal + animate on view
    io && io.disconnect();
    io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target; el.classList.add('in'); io.unobserve(el);
      $$('.vl', el).forEach(c => { c.style.strokeDasharray = `${(+c.dataset.v) * 1.759} 200`; });
      if (el.id === 'wire') setTimeout(() => { const on = $('.sysrow.on'); drawWires(on ? on.dataset.sys : null, null); }, 950);
      if (el.id === 'dial') { const b = $('.bandarc', el); if (b) { b.style.transition = 'stroke-dashoffset 1.6s cubic-bezier(.22,1,.36,1)'; b.style.strokeDashoffset = '0'; } $$('.mk', el).forEach(m => { m.style.opacity = 1; }); }
    }), { threshold: 0.12 });
    $$('.mk').forEach(m => { m.style.opacity = REDUCED ? 1 : 0; m.style.transition = 'opacity .6s'; });
    $$('.reveal').forEach(el => io.observe(el));

    // nav state + read progress
    navIo && navIo.disconnect();
    navIo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('[data-sec]').forEach(l => l.classList.toggle('on', l.dataset.sec === e.target.id)); }), { rootMargin: '-35% 0px -60% 0px' });
    NAV.forEach(([id]) => navIo.observe($('#' + id)));
    const prog = () => { const max = document.documentElement.scrollHeight - innerHeight; $('#readBar').style.width = (max > 0 ? Math.min(100, scrollY / max * 100) : 0) + '%'; const on = $('.mnav a.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' }); };
    window.removeEventListener('scroll', state.prog || (() => {})); state.prog = prog; window.addEventListener('scroll', prog, { passive: true });

    // tiles
    $('#tiles').addEventListener('mousemove', e => { const t = e.target.closest('.tile'); if (!t) return; const r = t.getBoundingClientRect(); t.style.setProperty('--mx', (e.clientX - r.left) + 'px'); t.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
    $('#tiles').addEventListener('click', e => { const t = e.target.closest('.tile'); if (t) openDrawer(t.dataset.id); });
    $('#filters').addEventListener('click', e => { const c = e.target.closest('[data-f]'); if (c) applyFilter(c.dataset.f); });

    // differences
    $$('.lensbtn').forEach(b => b.addEventListener('click', () => explainLens(b.dataset.lens)));
    $$('.sysrow').forEach(b => { b.addEventListener('click', () => explainSystem(b.dataset.sys)); b.addEventListener('mouseenter', () => { if (matchMedia('(hover:hover)').matches) drawWires(b.dataset.sys, null); }); });
    $('#wire').addEventListener('mouseleave', () => { const on = $('.sysrow.on'); drawWires(on ? on.dataset.sys : null, null); });
    explainSystem(a.results.slice().sort((x, y) => x.score - y.score)[0].id);

    // parsing tabs
    $$('.tab').forEach(t => t.addEventListener('click', () => {
      $$('.tab').forEach(x => { x.classList.toggle('on', x === t); x.setAttribute('aria-selected', x === t); });
      $('#parsed').innerHTML = highlight(t.dataset.view === 'strict' ? a.meta.strictText : a.meta.rawText, a);
    }));
    renderOriginal();

    // improvements
    $('#improvements').addEventListener('click', e => {
      const rv = e.target.closest('[data-review]'), cp = e.target.closest('[data-copy]'), af = e.target.closest('[data-affected]');
      if (rv) { const i = +rv.dataset.review; const card = rv.closest('.rec'); if (state.reviewed.has(i)) { state.reviewed.delete(i); rv.textContent = '✓ Mark as reviewed'; } else { state.reviewed.add(i); rv.textContent = '↺ Unmark'; card.open = false; } card.classList.toggle('done', state.reviewed.has(i)); $('#revCount').textContent = `${state.reviewed.size} of ${state.recs.length} reviewed`; }
      if (cp) { const g = state.recs[+cp.dataset.copy]; copy(`${g.label}\n${g.fix}`); }
      if (af) { const g = state.recs[+af.dataset.affected]; applyFilter('custom', g.systems, g.label); $('#scores').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' }); }
    });

    // final
    $('#dlDocx').addEventListener('click', () => downloadDocx(a));
    $('#dlTxt').addEventListener('click', () => save(new Blob([rebuildText(a)], { type: 'text/plain' }), baseName(a) + '_ATS.txt'));
    $('#copyTxt').addEventListener('click', () => copy(rebuildText(a)));
    $('#rerun').addEventListener('click', backToLanding);
    setTimeout(() => drawWires($('.sysrow.on') && $('.sysrow.on').dataset.sys, null), 300);
  }
  function applyFilter(f, names, label) {
    state.filter = f;
    $$('#filters .chip').forEach(c => c.classList.toggle('on', c.dataset.f === f));
    $('#customFilter').innerHTML = f === 'custom' ? `<button class="chip on" data-f="all" title="Clear filter">Affected by: ${h(label)} ×</button>` : '';
    $$('.tile').forEach(t => {
      const show = f === 'all' ? true : f === 'A' || f === 'B' ? t.dataset.group === f : f === 'risk' ? +t.dataset.score < 60 : f === 'partial' ? t.dataset.partial === '1' : names.includes(state.a.results.find(r => r.id === t.dataset.id).name);
      t.classList.toggle('dim', !show);
    });
  }
  function backToLanding() {
    $('#results').classList.remove('show'); $('#landing').style.display = '';
    $('#jobDetails').open = true; window.scrollTo(0, 0); buildMirror();
    toast('Edit the job details or replace the file, then analyse again.');
  }
  $('#rerunSide').addEventListener('click', backToLanding);
  $('#drawer').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); const o = e.target.closest('[data-open]'); if (o) openDrawer(o.dataset.open); });
  document.addEventListener('click', e => { const o = e.target.closest('#explain [data-open]'); if (o) openDrawer(o.dataset.open); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if ($('#landing').style.display !== 'none') buildMirror(); if (state.a && $('#results').classList.contains('show')) { const on = $('.sysrow.on'); drawWires(on ? on.dataset.sys : null, null); } }, 150); });

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2600); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Copied to clipboard'); } catch (e2) { toast('Copy failed. Select the text manually.'); } ta.remove(); }
  }

  // ================================================================ downloads (unchanged behaviour)
  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a'); el.href = url; el.download = name; document.body.appendChild(el); el.click();
    setTimeout(() => { URL.revokeObjectURL(url); el.remove(); }, 500);
    toast(`Downloaded ${name}`);
  }
  const baseName = a => (a.meta.fileName || 'Resume').replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_\-]+/g, '_');
  const isRoleLine = b => /\b(19|20)\d{2}\b.*(present|current|\b(19|20)\d{2}\b)/i.test(b) && b.split(' ').length <= 12;
  async function downloadDocx(a) {
    const r = ATSEngine.rebuild(a);
    const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const para = (t, o = {}) => `<w:p><w:pPr><w:spacing w:before="${o.before || 0}" w:after="${o.after == null ? 60 : o.after}"/>${o.center ? '<w:jc w:val="center"/>' : ''}${o.border ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>' : ''}${o.bullet ? '<w:ind w:left="360" w:hanging="220"/>' : ''}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${o.bold ? '<w:b/>' : ''}<w:sz w:val="${o.size || 22}"/></w:rPr><w:t xml:space="preserve">${x((o.bullet ? '• ' : '') + t)}</w:t></w:r></w:p>`;
    let body = para(r.name, { bold: true, size: 32, center: true, after: 40 }) + para(r.contact.join('  |  '), { center: true, after: 160 });
    for (const s of r.sections) {
      body += para(s.title, { bold: true, size: 24, before: 200, after: 80, border: true });
      for (const b of s.body) body += para(b, { bullet: s.title !== 'SKILLS' && s.title !== 'SUMMARY' && b.split(' ').length >= 6 && !isRoleLine(b) });
    }
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file('word/document.xml', doc);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    save(blob, baseName(a) + '_ATS.docx');
  }

  // boot
  if (window.ResizeObserver) { let last = ''; new ResizeObserver(es => { const r = es[0].contentRect; const k = Math.round(r.width) + 'x' + Math.round(r.height); if (k !== last) { last = k; buildMirror(); } }).observe($('#mirror')); }
  else buildMirror();
})();
