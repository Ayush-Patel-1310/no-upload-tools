/* ATS Mirror — feature extraction + 12 platform scoring profiles.
   Every profile is a SIMULATION modelled on public documentation and widely reported behaviour.
   Rules version: 2026-11-29 */
(function (global) {
  'use strict';
  const RULES_VERSION = '2026-11-29';

  // ---------------- dictionaries ----------------
  const SKILLS = ['python','java','javascript','typescript','c++','c#','golang','rust','ruby','php','kotlin','swift','scala','matlab','sql','nosql','mysql','postgresql','mongodb','redis','oracle','sql server','snowflake','bigquery','redshift','databricks','spark','hadoop','kafka','airflow','dbt','etl','data warehousing','data modeling','data analysis','data analytics','data visualization','data science','machine learning','deep learning','nlp','computer vision','generative ai','llm','prompt engineering','tensorflow','pytorch','scikit-learn','pandas','numpy','statistics','a/b testing','excel','advanced excel','vba','power bi','tableau','looker','google analytics','html','css','react','angular','vue','next.js','node.js','express','django','flask','fastapi','spring','spring boot','.net','graphql','rest api','microservices','aws','azure','gcp','docker','kubernetes','terraform','jenkins','ci/cd','git','github','linux','devops','sre','agile','scrum','kanban','jira','confluence','sdlc','product management','product strategy','roadmap','roadmapping','user research','ux','ui','figma','wireframing','prototyping','stakeholder management','project management','program management','pmp','prince2','six sigma','lean','business analysis','requirements gathering','brd','prd','user stories','salesforce','hubspot','crm','erp','sap','sap fico','tally','gst','accounting','financial modeling','financial analysis','budgeting','forecasting','fp&a','valuation','audit','taxation','ifrs','gaap','risk management','compliance','seo','sem','ppc','google ads','meta ads','content marketing','email marketing','social media marketing','digital marketing','copywriting','branding','market research','growth marketing','performance marketing','b2b','b2c','saas','e-commerce','lead generation','sales','business development','account management','customer success','negotiation','recruitment','talent acquisition','onboarding','payroll','hrms','employee engagement','supply chain','logistics','procurement','inventory management','operations','quality assurance','manual testing','automation testing','selenium','cypress','playwright','jest','unit testing','api testing','postman','security','cybersecurity','networking','autocad','solidworks','embedded systems','iot','android','ios','flutter','react native','blockchain','okrs','kpis','p&l','go-to-market','pricing','analytics','dashboarding','mlops','langchain','rag','openai','microsoft office','powerpoint','communication skills'];
  const SOFT = ['leadership','communication','collaboration','teamwork','problem solving','problem-solving','critical thinking','analytical','adaptability','time management','ownership','mentoring','mentorship','presentation','stakeholder','cross-functional','attention to detail','creativity','decision making','decision-making','interpersonal','negotiation','strategic thinking','customer focus','initiative','accountability','empathy','conflict resolution','organizational','self-motivated'];
  const VERBS = ['led','managed','built','developed','designed','created','launched','delivered','drove','improved','increased','reduced','decreased','optimized','optimised','automated','implemented','engineered','architected','established','spearheaded','owned','scaled','streamlined','negotiated','analyzed','analysed','generated','grew','achieved','accelerated','coordinated','directed','executed','founded','initiated','introduced','mentored','coached','trained','hired','orchestrated','pioneered','redesigned','restructured','resolved','saved','secured','shipped','simplified','transformed','won','authored','championed','collaborated','conducted','consolidated','converted','cut','defined','deployed','enabled','expanded','facilitated','formulated','identified','integrated','maintained','migrated','modernized','partnered','planned','presented','produced','programmed','published','researched','revamped','set','structured','supervised','tested','upgraded','validated','wrote','headed','oversaw','boosted','closed','earned','exceeded','delivering','leading','managing','building'];
  const BUZZ = ['go-getter','hardworking','hard-working','team player','results-driven','result-oriented','results oriented','detail-oriented','self-starter','synergy','think outside the box','dynamic','passionate','motivated','go to person','go-to person','rockstar','ninja','guru','best of breed','value add','proactive','dedicated','enthusiastic'];
  const WEAK = ['responsible for','worked on','helped','assisted','duties included','involved in','participated in','tasked with','in charge of'];
  const SAFE_FONTS = ['arial','calibri','cambria','georgia','helvetica','times','garamond','verdana','tahoma','trebuchet','book antiqua','lato','roboto','open sans','carlito','liberation','segoe','aptos','inter','source sans','noto sans','dejavu','palatino','century gothic','symbol','wingdings'];
  const SYN = { 'javascript':['js'], 'typescript':['ts'], 'machine learning':['ml'], 'generative ai':['genai','gen ai'], 'kubernetes':['k8s'], 'node.js':['nodejs','node js'], 'react':['react.js','reactjs'], 'postgresql':['postgres'], 'aws':['amazon web services'], 'gcp':['google cloud'], 'azure':['microsoft azure'], 'ci/cd':['continuous integration','continuous delivery','ci cd'], 'power bi':['powerbi'], 'excel':['ms excel','microsoft excel'], 'ux':['user experience'], 'ui':['user interface'], 'seo':['search engine optimization'], 'crm':['customer relationship management'], 'nlp':['natural language processing'], 'llm':['large language model','llms'], 'a/b testing':['ab testing','a/b tests','experimentation'], 'golang':['go'], 'rest api':['restful','rest apis','rest'], 'kpis':['kpi'], 'okrs':['okr'], 'stakeholder management':['stakeholders','stakeholder'], 'data visualization':['data visualisation','dashboards','dashboarding'], 'fp&a':['financial planning and analysis'], 'e-commerce':['ecommerce'], 'scikit-learn':['sklearn'] };

  const HEADINGS = {
    summary:        { std: ['summary','professional summary','profile','objective','career objective','career summary','professional profile'], alt: ['about me','about','who i am','introduction','overview','personal statement','executive summary'] },
    experience:     { std: ['experience','work experience','professional experience','employment history','work history','employment','experience summary'], alt: ['career history','where i have worked',"where i've worked",'my journey','career journey','professional background','relevant experience','internships','internship','internship experience'] },
    education:      { std: ['education','educational qualifications','academic qualifications','education and training','qualifications'], alt: ['academics','academic background','academic history','learning','schooling'] },
    skills:         { std: ['skills','technical skills','key skills','core skills','it skills'], alt: ['core competencies','competencies','areas of expertise','expertise','skills & tools','tools','tech stack','toolbox','what i bring','strengths','skill set','skillset','technologies'] },
    projects:       { std: ['projects','academic projects','key projects','personal projects'], alt: ['selected work','portfolio','things i have built'] },
    certifications: { std: ['certifications','certificates','licenses','licenses and certifications','courses'], alt: ['credentials','training','trainings','learning & development'] },
    achievements:   { std: ['achievements','awards','accomplishments','honors','honours','awards and achievements'], alt: ['recognition','highlights','wins'] },
  };

  const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
  const RE_DATE_MON = new RegExp('\\b' + MONTH + "\\s*'?\\d{2,4}\\b", 'gi');
  const RE_DATE_NUM = /\b(0?[1-9]|1[0-2])[\/\-.](19|20)\d{2}\b/g;
  const RE_DATE_YR = /\b(19|20)\d{2}\s*(?:-|–|—|to)\s*((19|20)\d{2}|present|current|now|till date)\b/gi;

  // ---------------- helpers ----------------
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reFor = kw => new RegExp('(?<![A-Za-z0-9])' + esc(kw) + '(?![A-Za-z0-9])', 'gi');
  const count = (text, kw) => (text.match(reFor(kw)) || []).length;
  const stem = w => w.toLowerCase().replace(/(ments?|ing|ers?|ed|ly|ies|es|s)$/,'').slice(0, 7);
  const clamp = v => Math.max(0, Math.min(1, v));
  const uniq = a => Array.from(new Set(a));

  function headingOf(line) {
    const clean = line.toLowerCase().replace(/[^a-z&' ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean || clean.split(' ').length > 5 || line.length > 48) return null;
    const look = s => {
      for (const [sec, d] of Object.entries(HEADINGS)) {
        if (d.std.includes(s)) return { sec, std: true };
        if (d.alt.includes(s)) return { sec, std: false };
      }
      return null;
    };
    const one = look(clean);
    if (one) return Object.assign(one, { label: line.trim() });
    // combined headings: "Education and Certifications", "Skills & Tools"
    const parts = clean.split(/ and | & |&/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 2) {
      const a = look(parts[0]), b = look(parts[1]);
      if (a) return { sec: a.sec, std: a.std && !!(b && b.std), label: line.trim() };
    }
    return null;
  }

  function doubleLetters(s) { return s.split('').map(c => c === ' ' ? ' ' : c + c).join(''); }

  // ---------------- text-level features (per parser view) ----------------
  function textFeatures(text) {
    const lines = text.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const words = text.match(/[A-Za-z][A-Za-z+#.'\-]*/g) || [];
    const f = { lines, wordCount: words.length, chars: text.replace(/\s/g, '').length };
    const head = lines.slice(0, 12).join(' \n ');
    f.email = (text.match(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/) || [null])[0];
    f.phone = ((text.match(/(?:\+?\d{1,3}[\s\-.]?)?\(?\d{2,5}\)?[\s\-.]?\d{3,5}(?:[\s\-.]?\d{2,5})?/g) || []).find(m => { const d = m.replace(/\D/g, '').length; return d >= 10 && d <= 13; })) || null;
    if (f.phone && f.phone.replace(/\D/g, '').length < 10) f.phone = null;
    f.linkedin = /linkedin\.com\/in\/|linkedin:/i.test(text);
    f.portfolio = /github\.com|behance|dribbble|portfolio|\.dev\b|\.io\b/i.test(text);
    f.proEmail = f.email ? !(/\d{4,}|cool|sexy|babe|cute|king|queen|rock|lover|hot|angel/i.test(f.email.split('@')[0])) : false;
    f.contactInTop = !!(f.email && head.includes(f.email.split('@')[0]));

    // sections
    f.sections = {}; f.headingOrder = []; f.unknownHeadings = [];
    lines.forEach((l, i) => {
      const h = headingOf(l.replace(/[:|•]+$/, ''));
      if (h) { if (!f.sections[h.sec]) { f.sections[h.sec] = h; f.headingOrder.push(h.sec); } }
      else if (/^[A-Z][A-Z &'/]{3,30}$/.test(l) && l.split(' ').length <= 4 && i > 1 && !/@|\d/.test(l)) f.unknownHeadings.push(l);
    });
    f.letterSpaced = lines.filter(l => /^([A-Za-z] ){3,}[A-Za-z]$/.test(l)).length;

    // dates
    const mon = text.match(RE_DATE_MON) || [], num = text.match(RE_DATE_NUM) || [], yr = text.match(RE_DATE_YR) || [];
    f.dateCount = mon.length + num.length + yr.length;
    const types = [mon.length, num.length].filter(n => n > 0);
    const dominant = Math.max(mon.length, num.length);
    f.dateConsistent = types.length <= 1 || dominant / (mon.length + num.length) >= 0.85;

    // bullets & content quality
    // merge visually wrapped lines into logical bullets/paragraphs
    const BUL = /^[•●▪◦\-*–►➢✓✔■□○·>]\s*/;
    const blocks = []; let cur = null;
    for (const l of lines) {
      if (headingOf(l)) { cur = null; continue; }
      const prev = cur && cur[cur.length - 1];
      const cont = cur && !BUL.test(l) && prev.length > 45 && (/^[a-z(&,]/.test(l) || !/[.!?:;]$/.test(prev));
      if (cont) cur.push(l); else { cur = [l]; blocks.push(cur); }
    }
    const bl = blocks.map(b => b.join(' ').replace(BUL, '')).filter(l => l.split(' ').length >= 6);
    f.bullets = bl.length;
    const first = bl.map(l => (l.split(' ')[0] || '').toLowerCase().replace(/[^a-z]/g, ''));
    const isVerb = w => VERBS.includes(w) || (/^[a-z]{4,}ed$/.test(w) && !['need','seed','speed','feed','based','skilled','detailed','experienced','dedicated','motivated','talented','interested','certified','used'].includes(w));
    f.actionRatio = bl.length ? first.filter(isVerb).length / bl.length : 0;
    const quant = /\d+(\.\d+)?\s?%|[$₹€£]\s?\d|\b\d+(\.\d+)?\s?(k|m|mn|bn|cr|lakh|lakhs|crore|crores|x)\b|\b\d{2,}\b/i;
    f.quantRatio = bl.length ? bl.filter(l => quant.test(l)).length / bl.length : 0;
    const vc = {}; first.forEach(w => { if (VERBS.includes(w)) vc[w] = (vc[w] || 0) + 1; });
    f.repeatedVerbs = Object.entries(vc).filter(([, n]) => n >= 3).map(([w, n]) => `${w} (${n}×)`);
    const lt = text.toLowerCase();
    f.weak = WEAK.filter(w => lt.includes(w));
    f.buzz = BUZZ.filter(w => lt.includes(w));
    f.pronouns = (text.match(/\b(I|me|my|myself|mine)\b/g) || []).length;
    const lens = bl.map(l => l.split(' ').length);
    f.avgBullet = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
    f.longBullets = lens.filter(n => n > 35).length;

    f.skills = uniq(SKILLS.filter(s => count(text, s) > 0));
    f.soft = uniq(SOFT.filter(s => count(text, s) > 0));
    f.degree = /\b(b\.?\s?tech|b\.?\s?e\.?|bachelor|master|m\.?\s?tech|mba|pgdm|b\.?\s?sc|m\.?\s?sc|bca|mca|ph\.?\s?d|diploma|b\.?\s?com|m\.?\s?com|bba|b\.?a\.?|m\.?a\.?|ca|cfa|12th|hsc|ssc|class x)\b/i.test(text);
    f.eduYear = f.degree && /\b(19|20)\d{2}\b/.test(text);
    return f;
  }

  // ---------------- job description ----------------
  const STOP = new Set('the and for with you your our are will this that from have has job role team work years year experience strong ability skills skill knowledge must should good excellent who what we us an a to of in on as or be by at is it any all can etc using use within across including such based other new more well also not into their they them about plus preferred required responsibilities requirements qualifications candidate company help make build'.split(' '));

  const CAPS_STOP = new Set(['AND','THE','FOR','YOU','OUR','WHO','WHAT','ROLE','JOB','ABOUT','INR','USD','LPA','CTC','LLC','INC','LTD','PVT','USA','UK','EU','US','IN','OR','TO','OF','AT','AS','IS','IT','WE','BE','BY','NA','HR','ETC','NOTE','KEY','MUST','NICE','PLUS','YEARS','REMOTE']);

  function jdKeywords(jd) {
    if (!jd || jd.trim().length < 60) return null;
    const hard = {};
    for (const s of SKILLS) { const n = count(jd, s); if (n) hard[s] = n; }
    // acronyms / capitalised tools not in dictionary (e.g. "HubSpot", "SOX", "Kafka")
    const caps = jd.match(/\b[A-Z][A-Za-z0-9+#.]*[A-Z0-9+#][A-Za-z0-9+#.]*\b|\b[A-Z]{2,}\b/g) || [];
    const cc = {}; caps.forEach(c => { const k = c.replace(/\.$/, ''); if (k.length > 1 && !STOP.has(k.toLowerCase())) cc[k] = (cc[k] || 0) + 1; });
    for (const [k, n] of Object.entries(cc)) {
      const low = k.toLowerCase();
      const allCaps = /^[A-Z]+$/.test(k);
      if (allCaps && (k.length > 5 || CAPS_STOP.has(k))) continue;
      if (!hard[low] && !Object.keys(hard).some(h => h.includes(low)) && k.length <= 20) hard[low] = n;
    }
    // drop subsumed single words (e.g. "management" when "project management" present)
    // position + "nice-to-have" context decide which skills are primary
    const low = jd.toLowerCase();
    const sentences = low.split(/[.\n;]/);
    const optional = k => sentences.some(s => reFor(k).test(s) && /\b(plus|nice to have|good to have|preferred|bonus|advantage|desirable)\b/.test(s));
    let list = Object.entries(hard).map(([k, n]) => ({ k, n, pos: low.search(reFor(k)), optional: optional(k) }))
      .sort((a, b) => (a.optional - b.optional) || (b.n - a.n) || (a.pos - b.pos)).slice(0, 25);
    const soft = SOFT.filter(s => count(jd, s) > 0).map(k => ({ k, n: count(jd, k) }));
    const eduReq = /\b(bachelor|master|degree|b\.?\s?tech|m\.?\s?tech|mba|ph\.?d|graduate)\b/i.test(jd);
    const firstLine = jd.trim().split('\n')[0].trim();
    const guessTitle = firstLine.split(' ').length <= 8 && firstLine.length < 70 ? firstLine.replace(/^(job title|role|position)\s*[:\-]\s*/i, '') : '';
    return { hard: list, soft, eduReq, guessTitle };
  }

  function matchKw(text, kws) {
    return kws.map(({ k, n, optional }) => {
      const exact = count(text, k);
      let variant = 0;
      if (!exact) {
        for (const s of (SYN[k] || [])) variant += count(text, s);
        for (const [base, syns] of Object.entries(SYN)) if (syns.includes(k)) variant += count(text, base);
        if (!variant) {
          const parts = k.split(/[\s\-]+/).filter(p => p.length > 2).map(stem);
          if (parts.length) {
            const tw = new Set((text.match(/[A-Za-z]+/g) || []).map(stem));
            if (parts.every(p => tw.has(p))) variant = 1;
          }
        }
      }
      return { k, jdCount: n, exact, variant, optional: !!optional };
    });
  }

  // ---------------- build analysis context ----------------
  function analyze(doc, jdText, targetTitle) {
    const fauxRatio = doc.duplicateItems / Math.max(1, doc.totalItems + doc.duplicateItems);
    const multiColumn = doc.multiColumnPages > 0;

    // What each parser class "sees"
    let strictText = multiColumn ? doc.strictText : doc.rawText;
    if (doc.dupStrings && doc.dupStrings.length) {
      const ds = uniq(doc.dupStrings.filter(s => s.trim().length >= 2)).sort((a, b) => b.length - a.length);
      for (const s of ds) strictText = strictText.split(s).join(doubleLetters(s));
    }
    const views = { strict: textFeatures(strictText), modern: textFeatures(doc.rawText) };
    views.lenient = views.modern;
    if (doc.headerContact && doc.fileType === 'docx') { views.strict.email = null; views.strict.phone = null; }

    const jd = jdKeywords(jdText);
    const title = (targetTitle || (jd && jd.guessTitle) || '').trim();
    const kw = {};
    if (jd) for (const v of ['strict', 'modern']) kw[v] = { hard: matchKw(v === 'strict' ? strictText : doc.rawText, jd.hard), soft: matchKw(v === 'strict' ? strictText : doc.rawText, jd.soft) };
    kw.lenient = kw.modern;

    const fonts = doc.fonts || [];
    const badFonts = fonts.filter(fn => !SAFE_FONTS.some(s => fn.toLowerCase().replace(/[^a-z ]/g, ' ').includes(s)));
    const meta = {
      fileType: doc.fileType, fileName: doc.fileName, fileSize: doc.fileSize, pages: doc.pages,
      multiColumn, tables: doc.tables, textBoxes: doc.textBoxes, images: doc.images, headerContact: doc.headerContact,
      fauxRatio, dupWords: uniq((doc.dupStrings || []).join(' ').split(/\s+/).filter(w => w.length > 2)).slice(0, 12),
      iconChars: doc.iconChars, garbled: doc.garbledChars, fonts, badFonts, title,
      rawText: doc.rawText, strictText,
    };
    const ctxFor = parser => ({ f: views[parser], m: meta, jd, kw: kw[parser] || null, title, parser });
    const results = PROFILES.map(p => scoreProfile(p, ctxFor(p.parser)));
    return { meta, views, jd, results, rulesVersion: RULES_VERSION, plan: buildPlan(results) };
  }

  // ---------------- checks library ----------------
  // each returns {v: 0..1 | null (not applicable), label, detail, fix}
  const CHECKS = {
    parseable: c => ({ v: c.f.chars >= 400 ? 1 : c.f.chars >= 150 ? 0.4 : 0, label: 'Text is machine-readable', detail: `${c.f.chars} characters extracted`, fix: 'Your file looks scanned or image-based. Export it again from Word/Google Docs as a text PDF or DOCX.' }),
    singleColumn: c => ({ v: c.m.multiColumn ? 0 : 1, label: 'Single-column layout', detail: c.m.multiColumn ? 'Two or more columns detected: text from both columns gets merged line by line' : 'Single column', fix: 'Move to a single-column layout. Put the sidebar (skills, contact) into normal sections in the main flow.' }),
    noTables: c => ({ v: c.m.tables ? (c.m.tables > 2 ? 0 : 0.4) : 1, label: 'No tables', detail: c.m.tables ? `${c.m.tables} table(s) found` : 'None found', fix: 'Replace tables with plain lines (e.g. "Python, SQL, Power BI").' }),
    noTextBoxes: c => ({ v: c.m.textBoxes ? 0 : 1, label: 'No text boxes', detail: c.m.textBoxes ? `${c.m.textBoxes} text box(es) found: often skipped entirely` : 'None found', fix: 'Remove text boxes; type that content directly into the page body.' }),
    noImages: c => ({ v: c.m.images === 0 ? 1 : c.m.images <= 2 ? 0.6 : 0.2, label: 'No images / graphics', detail: c.m.images ? `${c.m.images} image(s), icon(s) or graphic(s) found` : 'None found', fix: 'Remove photo, logos, skill bars and icons. Graphics carry no readable text.' }),
    noHeaderContact: c => ({ v: c.m.headerContact ? 0 : 1, label: 'Contact details in body (not header/footer)', detail: c.m.headerContact ? 'Email/phone sits in the page header or footer' : 'Contact in body', fix: 'Move name, email and phone out of the header/footer into the first lines of the page.' }),
    noFauxBold: c => ({ v: c.m.fauxRatio < 0.01 ? 1 : c.m.fauxRatio < 0.05 ? 0.4 : 0, label: 'Bold text extracts cleanly', detail: c.m.fauxRatio >= 0.01 ? `Fake-bold detected (${Math.round(c.m.fauxRatio * 100)}% of text drawn twice). Naive parsers read e.g. "${c.m.dupWords[0] || 'Python'}" as "${doubleLetters(c.m.dupWords[0] || 'Python')}"` : 'No duplicate-drawn text', fix: `Use a font that has a real Bold weight (Calibri, Arial, Lato) or remove bold from keywords. Affected words: ${c.m.dupWords.slice(0, 6).join(', ')}` }),
    noIcons: c => ({ v: c.m.iconChars ? 0.3 : 1, label: 'No icon-font / emoji characters', detail: c.m.iconChars ? `${c.m.iconChars} icon/emoji glyph(s): parse as junk characters` : 'None', fix: 'Replace phone/email/location icons with plain words ("Phone:", "Email:").' }),
    safeFonts: c => ({ v: c.m.badFonts.length ? 0.5 : (c.m.fonts.length > 4 ? 0.7 : 1), label: 'Standard fonts', detail: c.m.fonts.length ? `Fonts: ${c.m.fonts.slice(0, 5).join(', ')}` : 'Could not read font names', fix: `Use one standard font (Calibri, Arial, Garamond). Unusual: ${c.m.badFonts.slice(0, 3).join(', ')}` }),
    noLetterSpacing: c => ({ v: c.f.letterSpaced ? 0.3 : 1, label: 'No letter-spaced headings', detail: c.f.letterSpaced ? `${c.f.letterSpaced} heading(s) like "S K I L L S"` : 'None', fix: 'Remove character spacing from headings: "S K I L L S" is read as five one-letter words.' }),
    fileTypeDocx: c => ({ v: c.m.fileType === 'docx' ? 1 : c.m.fileType === 'pdf' ? 0.75 : 0.6, label: 'Preferred file type (DOCX)', detail: c.m.fileType.toUpperCase(), fix: 'Legacy systems parse DOCX most reliably. Keep a DOCX copy for these portals.' }),
    fileTypeAny: c => ({ v: ['pdf', 'docx'].includes(c.m.fileType) ? 1 : 0.6, label: 'Accepted file type', detail: c.m.fileType.toUpperCase(), fix: 'Upload PDF or DOCX.' }),
    fileSize: c => ({ v: c.m.fileSize <= 1e6 ? 1 : c.m.fileSize <= 2.5e6 ? 0.6 : 0, label: 'File size under 2.5 MB', detail: `${(c.m.fileSize / 1024).toFixed(0)} KB`, fix: 'Compress the file: remove images and embedded fonts.' }),
    fileName: c => { const ok = /resume|cv/i.test(c.m.fileName) && !/final|copy|\(\d\)|untitled|document|new/i.test(c.m.fileName); return { v: ok ? 1 : 0.4, label: 'Professional file name', detail: c.m.fileName, fix: 'Rename to Firstname_Lastname_Resume.pdf' }; },
    email: c => ({ v: c.f.email ? 1 : 0, label: 'Email found', detail: c.f.email || 'Not found by this parser', fix: 'Add your email as plain text near the top.' }),
    proEmail: c => ({ v: c.f.email ? (c.f.proEmail ? 1 : 0.3) : 0, label: 'Professional email', detail: c.f.email || 'none', fix: 'Use a name-based email (firstname.lastname@…).' }),
    phone: c => ({ v: c.f.phone ? 1 : 0, label: 'Phone found', detail: c.f.phone || 'Not found by this parser', fix: 'Add your phone number as plain text, e.g. +91 98765 43210.' }),
    linkedin: c => ({ v: c.f.linkedin ? 1 : 0, label: 'LinkedIn URL', detail: c.f.linkedin ? 'Found' : 'Missing', fix: 'Add linkedin.com/in/your-name in the contact line.' }),
    headingsCore: c => { const need = ['experience', 'education', 'skills']; const s = c.f.sections; const got = need.filter(n => s[n] || (n === 'experience' && s.projects)); return { v: got.length / need.length, label: 'Core sections recognised', detail: `Found: ${Object.keys(s).join(', ') || 'none'}`, fix: `Add clearly labelled sections: ${need.filter(n => !got.includes(n)).map(n => n[0].toUpperCase() + n.slice(1)).join(', ')}.` }; },
    headingsStandard: c => { const s = Object.values(c.f.sections); const core = ['experience','education','skills']; const coreFound = core.filter(n => c.f.sections[n]).length; const nonstd = s.filter(h => !h.std).map(h => `"${h.label}"`); const v = s.length ? (s.filter(h => h.std).length / s.length) * (0.4 + 0.6 * coreFound / 3) : 0; return { v, label: 'Standard section headings', detail: nonstd.length ? `Non-standard: ${nonstd.join(', ')}` : `${s.length} standard heading(s)`, fix: `Rename headings to exact standard words: Summary, Work Experience, Education, Skills, Projects, Certifications.${nonstd.length ? ' Change ' + nonstd.join(', ') + '.' : ''}` }; },
    unknownHeadings: c => ({ v: c.f.unknownHeadings.length ? (c.f.unknownHeadings.length > 2 ? 0.3 : 0.6) : 1, label: 'No unrecognised headings', detail: c.f.unknownHeadings.slice(0, 4).join(', ') || 'None', fix: 'Replace creative headings with standard ones.' }),
    summary: c => ({ v: c.f.sections.summary ? 1 : 0, label: 'Summary / profile section', detail: c.f.sections.summary ? 'Present' : 'Missing', fix: 'Add a 3-4 line Summary with your title, years of experience and top 5 skills.' }),
    sectionOrder: c => { const o = c.f.headingOrder; const ei = o.indexOf('experience'), di = o.indexOf('education'); const ok = ei === -1 || di === -1 || ei < di || !o.includes('experience'); return { v: ok ? 1 : 0.6, label: 'Logical section order', detail: o.join(' → ') || 'n/a', fix: 'Order: Summary → Experience → Skills → Projects → Education (freshers may lead with Education).' }; },
    datesPresent: c => ({ v: c.f.dateCount >= 4 ? 1 : c.f.dateCount >= 2 ? 0.6 : 0, label: 'Employment dates detected', detail: `${c.f.dateCount} date(s)`, fix: 'Add start and end dates to every role, e.g. "Jan 2022 – Present".' }),
    dateConsistency: c => ({ v: c.f.dateCount === 0 ? 0.5 : c.f.dateConsistent ? 1 : 0.4, label: 'Consistent date format', detail: c.f.dateConsistent ? 'Consistent' : 'Mixed formats (e.g. "Jan 2022" and "01/2022")', fix: 'Use one date format everywhere: "Mon YYYY – Mon YYYY".' }),
    length: c => { const w = c.f.wordCount, p = c.m.pages; const v = (w >= 350 && w <= 900 ? 1 : w < 250 || w > 1300 ? 0.3 : 0.7) * (p <= 2 ? 1 : 0.6); return { v, label: 'Resume length', detail: `${w} words, ${p} page(s)`, fix: w < 350 ? 'Too thin: add 2-3 achievement bullets per recent role.' : 'Too long: cut to 1 page (<5 yrs) or 2 pages max.' }; },
    bullets: c => ({ v: c.f.bullets >= 8 ? 1 : c.f.bullets >= 4 ? 0.6 : 0.2, label: 'Enough achievement bullets', detail: `${c.f.bullets} content lines`, fix: 'Write 3-6 bullets per role instead of paragraphs.' }),
    bulletLength: c => ({ v: c.f.avgBullet >= 8 && c.f.avgBullet <= 28 && c.f.longBullets <= 1 ? 1 : c.f.longBullets > 3 ? 0.3 : 0.6, label: 'Bullet length (1-2 lines)', detail: `avg ${c.f.avgBullet.toFixed(0)} words; ${c.f.longBullets} over 35 words`, fix: 'Keep bullets to 12-25 words; split long ones.' }),
    actionVerbs: c => ({ v: clamp(c.f.actionRatio / 0.6), label: 'Bullets start with action verbs', detail: `${Math.round(c.f.actionRatio * 100)}% of bullets`, fix: 'Start bullets with strong verbs: Led, Built, Reduced, Launched, Automated.' }),
    quantified: c => ({ v: clamp(c.f.quantRatio / 0.5), label: 'Quantified impact', detail: `${Math.round(c.f.quantRatio * 100)}% of bullets contain numbers`, fix: 'Add numbers to at least half your bullets: %, ₹/$, time saved, users, team size.' }),
    repetition: c => ({ v: c.f.repeatedVerbs.length === 0 ? 1 : c.f.repeatedVerbs.length === 1 ? 0.6 : 0.3, label: 'No over-used verbs', detail: c.f.repeatedVerbs.join(', ') || 'None', fix: `Vary verbs: ${c.f.repeatedVerbs.join(', ')}.` }),
    weakPhrases: c => ({ v: c.f.weak.length === 0 ? 1 : c.f.weak.length <= 2 ? 0.5 : 0.2, label: 'No duty-style phrases', detail: c.f.weak.join(', ') || 'None', fix: `Replace "${c.f.weak.join('", "')}" with what you achieved.` }),
    pronouns: c => ({ v: c.f.pronouns === 0 ? 1 : c.f.pronouns <= 2 ? 0.6 : 0.2, label: 'No personal pronouns', detail: `${c.f.pronouns} found`, fix: 'Drop "I / my / me": write "Led a team of 6", not "I led my team".' }),
    buzzwords: c => ({ v: c.f.buzz.length <= 1 ? 1 : c.f.buzz.length <= 3 ? 0.6 : 0.3, label: 'No clichés / buzzwords', detail: c.f.buzz.join(', ') || 'None', fix: `Cut clichés (${c.f.buzz.join(', ')}). Show them with evidence instead.` }),
    softSkills: c => ({ v: c.f.soft.length >= 3 ? 1 : c.f.soft.length >= 1 ? 0.6 : 0.2, label: 'Soft skills evidenced', detail: c.f.soft.join(', ') || 'None', fix: 'Show leadership, communication and collaboration inside bullets.' }),
    skillsSection: c => ({ v: c.f.sections.skills ? 1 : 0, label: 'Dedicated Skills section', detail: c.f.sections.skills ? `"${c.f.sections.skills.label}"` : 'Missing', fix: 'Add a "Skills" section listing 10-20 skills, comma-separated.' }),
    skillCount: c => ({ v: c.f.skills.length >= 15 ? 1 : c.f.skills.length >= 8 ? 0.7 : 0.35, label: 'Number of recognised skills', detail: `${c.f.skills.length} skills recognised`, fix: 'List 15-20 relevant skills (tools, methods, domains).' }),
    educationYear: c => ({ v: c.f.eduYear ? 1 : c.f.degree ? 0.6 : 0, label: 'Degree with year', detail: c.f.degree ? (c.f.eduYear ? 'Degree + year found' : 'Degree found, year unclear') : 'No degree found', fix: 'Write the degree, institute and passing year on one line.' }),
    genericSkills: c => ({ v: clamp(c.f.skills.length / 12), label: 'Skill keyword density (no JD)', detail: `${c.f.skills.length} skills recognised`, fix: 'Paste the job description to get real keyword matching.' }),
    kwHardExact: c => kwCheck(c, 'hard', true),
    kwHardSemantic: c => kwCheck(c, 'hard', false),
    kwSoft: c => kwCheck(c, 'soft', false),
    titleMatch: c => {
      if (!c.title) return { v: null, label: 'Job title match', detail: 'Add a target job title', fix: '' };
      const t = c.title.toLowerCase(); const top = c.f.lines.slice(0, 15).join(' ').toLowerCase();
      if (count(c.f.lines.join('\n'), c.title)) return { v: 1, label: 'Job title match', detail: `"${c.title}" found`, fix: '' };
      const parts = t.split(/\s+/).filter(p => p.length > 2); const hit = parts.filter(p => top.includes(p)).length / Math.max(1, parts.length);
      return { v: hit * 0.6, label: 'Job title match', detail: `"${c.title}" not found exactly`, fix: `Put the exact title "${c.title}" in your summary or headline.` };
    },
    eduReq: c => { if (!c.jd || !c.jd.eduReq) return { v: null, label: 'Education requirement', detail: '', fix: '' }; return { v: c.f.degree ? 1 : 0, label: 'Education requirement', detail: c.f.degree ? 'Degree found' : 'JD asks for a degree; none found', fix: 'Spell out your degree in full (e.g. "Bachelor of Technology (B.Tech)").' }; },
    kwStuffing: c => { if (!c.kw) return { v: null, label: 'No keyword stuffing', detail: '', fix: '' }; const st = c.kw.hard.filter(k => k.exact > 8).map(k => k.k); return { v: st.length ? 0.4 : 1, label: 'No keyword stuffing', detail: st.join(', ') || 'None', fix: `Reduce repetition of: ${st.join(', ')}.` }; },
    parseRate: c => { let v = 1; if (c.m.multiColumn) v -= 0.15; if (c.m.fauxRatio >= 0.01) v -= 0.2; if (c.m.iconChars) v -= 0.05; if (c.m.textBoxes) v -= 0.15; if (c.m.tables) v -= 0.1; if (c.f.chars < 400) v = 0; return { v: clamp(v), label: 'Parse rate', detail: `~${Math.round(clamp(v) * 100)}% of content parsed cleanly`, fix: 'Fix the layout issues listed under this platform to raise parse rate.' }; },
  };

  function kwCheck(c, type, exactOnly) {
    const lbl = type === 'hard' ? (exactOnly ? 'Hard skills: exact match' : 'Hard skills match') : 'Soft skills match';
    if (!c.kw) return { v: null, label: lbl, detail: 'Paste a job description to score this', fix: '', needsJD: true };
    const arr = c.kw[type];
    if (!arr.length) return { v: null, label: lbl, detail: 'No keywords found in JD', fix: '' };
    const tot = arr.reduce((a, k) => a + Math.min(k.jdCount, 3), 0);
    const got = arr.reduce((a, k) => a + (k.exact ? Math.min(k.jdCount, 3) : (!exactOnly && k.variant ? Math.min(k.jdCount, 3) * 0.85 : 0)), 0);
    const missing = arr.filter(k => !k.exact && (exactOnly || !k.variant)).map(k => k.k);
    const nearOnly = exactOnly ? arr.filter(k => !k.exact && k.variant).map(k => k.k) : [];
    const matched = arr.filter(k => k.exact || (!exactOnly && k.variant)).length;
    return { v: got / tot, label: lbl, detail: `${matched} of ${arr.length} matched${nearOnly.length ? `; close variants not counted: ${nearOnly.slice(0, 4).join(', ')}` : ''}`, fix: `Add these exact words from the JD (where true): ${missing.concat(nearOnly).slice(0, 10).join(', ')}.`, matched, total: arr.length, missing };
  }

  // ---------------- profiles ----------------
  // parser: strict = row-by-row reading, no faux-bold de-dup, drops header/footer (DOCX)
  //         modern = column-aware, de-dups (Textkernel-class) ; lenient = modern + human review
  const PROFILES = [
    { id: 'jobscan', name: 'Jobscan', kind: 'Resume checker', group: 'B', parser: 'modern', needsJD: true,
      basis: 'Match rate vs one JD. Hard skills weighted most, then job title, education, soft skills (documented). Target 75%.',
      w: { kwHardExact: 42, titleMatch: 12, eduReq: 6, kwSoft: 8, email: 3, phone: 3, linkedin: 2, headingsStandard: 6, datesPresent: 4, dateConsistency: 2, singleColumn: 3, noTables: 3, noHeaderContact: 3, noImages: 2, kwStuffing: 2 },
      noJD: { genericSkills: 30 } },
    { id: 'resumeworded', name: 'Resume Worded', kind: 'Resume checker', group: 'B', parser: 'lenient', needsJD: false,
      basis: 'Generic writing-quality score, 20+ weighted checks: impact, brevity, style, sections, soft skills (documented). Target 85+.',
      w: { quantified: 18, actionVerbs: 12, repetition: 6, weakPhrases: 8, length: 8, bulletLength: 8, bullets: 6, buzzwords: 6, pronouns: 6, dateConsistency: 5, softSkills: 4, headingsCore: 8, summary: 3, parseable: 2 } },
    { id: 'enhancv', name: 'Enhancv', kind: 'Resume checker', group: 'B', parser: 'modern', needsJD: false,
      basis: 'Parse rate + issues found across ATS essentials, sections, content and tailoring (documented, 27 checks).',
      w: { parseRate: 24, fileTypeAny: 2, fileSize: 2, proEmail: 3, linkedin: 3, fileName: 2, dateConsistency: 4, singleColumn: 4, noImages: 2, headingsCore: 6, email: 2, phone: 2, sectionOrder: 3, quantified: 9, repetition: 5, bulletLength: 5, actionVerbs: 6, kwHardSemantic: 10, kwSoft: 4, titleMatch: 3 } },
    { id: 'naukri', name: 'Naukri', kind: 'Job portal score', group: 'A', parser: 'modern', needsJD: false,
      basis: 'Profile completeness, key-skill count, keywords, structure and content (partly documented; 90%+ advised).',
      w: { skillsSection: 12, skillCount: 14, summary: 10, headingsCore: 10, email: 4, phone: 6, educationYear: 8, length: 6, datesPresent: 6, quantified: 6, fileTypeDocx: 4, singleColumn: 5, noFauxBold: 3, noImages: 3, kwHardSemantic: 10 },
      noJD: { genericSkills: 10 } },
    { id: 'linkedin', name: 'LinkedIn', kind: 'Skills match', group: 'B', parser: 'lenient', needsJD: true,
      basis: '"X of Y skills match": exact skill names vs the job\'s skills (documented). Shown here as a 0-100 equivalent.',
      w: { kwHardExact: 55, titleMatch: 15, summary: 8, skillsSection: 10, quantified: 7, linkedin: 5 },
      noJD: { genericSkills: 40 } },
    { id: 'greenhouse', name: 'Greenhouse / Lever', kind: 'ATS · human review', group: 'B', parser: 'lenient', needsJD: false,
      basis: 'No auto-reject; parse fails on graphics, tables, columns, header contact details, letter-spacing, files over 2.5 MB (Greenhouse docs). Humans read it.',
      w: { fileSize: 8, noImages: 8, noLetterSpacing: 6, noTables: 6, singleColumn: 5, noHeaderContact: 8, headingsCore: 8, email: 5, phone: 5, linkedin: 4, quantified: 10, actionVerbs: 6, bulletLength: 5, length: 5, kwHardSemantic: 8 } },
    { id: 'workday', name: 'Workday', kind: 'ATS · ~40% of Fortune 500', group: 'A', parser: 'strict', needsJD: false,
      basis: 'Parses into form fields; columns, tables and header/footer contact details widely reported to fail. Ranking only with the HiredScore add-on (A–D grades).',
      w: { parseable: 10, singleColumn: 14, noTables: 10, noHeaderContact: 10, noTextBoxes: 6, headingsStandard: 10, dateConsistency: 8, datesPresent: 6, email: 4, phone: 4, noImages: 3, noFauxBold: 5, kwHardSemantic: 14, titleMatch: 6 } },
    { id: 'taleo', name: 'Oracle Taleo', kind: 'ATS · strict legacy', group: 'A', parser: 'strict', needsJD: true,
      basis: 'Strictest legacy parser: literal keywords ("Project Manager" ≠ "Project Management"), exact headings, single column (widely reported).',
      w: { kwHardExact: 30, headingsStandard: 12, singleColumn: 12, noTables: 8, noTextBoxes: 6, safeFonts: 4, noIcons: 4, noFauxBold: 6, dateConsistency: 6, fileTypeDocx: 4, noHeaderContact: 4, titleMatch: 4 },
      noJD: { genericSkills: 15 }, cap: c => c.m.multiColumn ? { max: 55, why: 'Multi-column layout: Taleo-style parsers scramble reading order' } : null },
    { id: 'icims', name: 'iCIMS', kind: 'ATS · Role Fit', group: 'A', parser: 'modern', needsJD: true,
      basis: 'Textkernel-class parser; "Role Fit" scores skills + experience match per job (documented).',
      w: { kwHardSemantic: 30, titleMatch: 10, datesPresent: 8, email: 5, phone: 5, headingsCore: 10, noTables: 6, noHeaderContact: 6, singleColumn: 5, noFauxBold: 4, noImages: 3, fileSize: 3 },
      noJD: { genericSkills: 15 } },
    { id: 'successfactors', name: 'SAP SuccessFactors', kind: 'ATS · Textkernel', group: 'A', parser: 'modern', needsJD: true,
      basis: 'Uses Textkernel parsing (SAP KBA); unmapped fields get lumped together; stack ranking from skills + prescreen.',
      w: { kwHardSemantic: 28, headingsCore: 10, headingsStandard: 6, datesPresent: 8, dateConsistency: 6, educationYear: 6, email: 5, phone: 5, noTables: 6, noTextBoxes: 5, fileTypeAny: 3, parseable: 6, singleColumn: 4 },
      noJD: { genericSkills: 15 } },
    { id: 'indeed', name: 'Indeed', kind: 'Job portal parser', group: 'A', parser: 'strict', needsJD: false,
      basis: 'Parses uploads into fixed profile fields; failures appear as blank or garbled fields (inferred from general guidance).',
      w: { parseable: 10, email: 8, phone: 8, headingsStandard: 12, datesPresent: 10, dateConsistency: 6, educationYear: 8, skillsSection: 8, singleColumn: 10, noTables: 8, noTextBoxes: 6, noHeaderContact: 6, noIcons: 4 } },
    { id: 'zoho', name: 'Zoho Recruit (Zia)', kind: 'ATS · India SMB', group: 'A', parser: 'modern', needsJD: true,
      basis: 'Zia match: base score adjusted by skills; a missing primary skill disqualifies (documented in Zoho community).',
      w: { kwHardSemantic: 45, kwSoft: 5, titleMatch: 10, skillsSection: 10, headingsCore: 10, email: 5, phone: 5, datesPresent: 5, singleColumn: 5 },
      noJD: { genericSkills: 30 },
      cap: c => { if (!c.kw || !c.kw.hard.length) return null; const prim = c.kw.hard.filter(k => !k.optional).slice(0, 3).filter(k => !k.exact && !k.variant).map(k => k.k); return prim.length ? { max: 35, why: `Primary skill missing: ${prim.join(', ')} (Zia disqualifies)` } : null; } },
  ];

  function scoreProfile(p, ctx) {
    const hasJD = !!ctx.kw;
    const weights = Object.assign({}, p.w, (!hasJD && p.noJD) ? p.noJD : {});
    const checks = [];
    let tw = 0, got = 0;
    for (const [id, w] of Object.entries(weights)) {
      const r = CHECKS[id](ctx);
      if (r.v === null || r.v === undefined) continue;
      checks.push(Object.assign({ id, w }, r, { lost: w * (1 - r.v) }));
      tw += w; got += w * r.v;
    }
    let score = tw ? Math.round((got / tw) * 100) : 0;
    // without a JD, keyword-match systems can only be estimated: keep them honest
    if (p.needsJD && !hasJD) score = Math.min(score, 75);
    const cap = p.cap ? p.cap(ctx) : null;
    if (cap) score = Math.min(score, cap.max);
    const lostSorted = checks.filter(c => c.v < 0.85).sort((a, b) => b.lost - a.lost);
    const kwc = checks.find(c => c.id === 'kwHardExact' || c.id === 'kwHardSemantic');
    return {
      id: p.id, name: p.name, kind: p.kind, group: p.group, parser: p.parser, basis: p.basis,
      partial: p.needsJD && !hasJD, score, cap, checks, deductions: lostSorted,
      skillsLine: kwc && kwc.total ? `${kwc.matched} of ${kwc.total} skills match` : null,
      band: score >= 80 ? 'good' : score >= 60 ? 'ok' : 'bad',
    };
  }

  // ---------------- two-version plan ----------------
  function buildPlan(results) {
    const groups = { A: results.filter(r => r.group === 'A'), B: results.filter(r => r.group === 'B') };
    const plan = {};
    for (const g of ['A', 'B']) {
      const agg = {};
      for (const r of groups[g]) for (const d of r.deductions) {
        if (!d.fix) continue;
        const key = d.id === 'kwHardExact' ? 'kwHardSemantic' : d.id;
        const a = agg[key] || (agg[key] = { id: key, label: key === 'kwHardSemantic' ? 'Hard skills from the JD' : d.label, fix: d.fix, lost: 0, platforms: [] });
        if (d.id === 'kwHardExact') a.fix = d.fix; // exact list is the stricter, more useful one
        a.lost += d.lost; a.platforms.push(r.name);
      }
      const avg = Math.round(groups[g].reduce((s, r) => s + r.score, 0) / groups[g].length);
      plan[g] = { avg, platforms: groups[g].map(r => r.name), edits: Object.values(agg).sort((a, b) => b.lost - a.lost).slice(0, 7) };
    }
    plan.universal = plan.A.avg >= 80 && plan.B.avg >= 80;
    const all = results.map(r => r.score);
    plan.min = Math.min(...all); plan.max = Math.max(...all);
    return plan;
  }

  // ---------------- ATS-safe rebuild ----------------
  function rebuild(analysis) {
    const lines = analysis.views.modern.lines;
    const f = analysis.views.modern;
    const out = { name: lines[0] || 'Your Name', contact: [f.email, f.phone].filter(Boolean), sections: [] };
    const ln = (analysis.meta.rawText.match(/linkedin\.com\/in\/[A-Za-z0-9\-_%]+/i) || [])[0];
    if (ln) out.contact.push(ln);
    const LABEL = { summary: 'SUMMARY', experience: 'WORK EXPERIENCE', education: 'EDUCATION', skills: 'SKILLS', projects: 'PROJECTS', certifications: 'CERTIFICATIONS', achievements: 'ACHIEVEMENTS' };
    let cur = { sec: 'summary', body: [] }; const secs = [cur];
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      const h = headingOf(l.replace(/[:|•]+$/, ''));
      if (h) { cur = { sec: h.sec, body: [] }; secs.push(cur); continue; }
      if (/^(contact|contact me|contact info|personal details|get in touch)$/i.test(l)) continue;
      if (f.email && l.includes(f.email) && i < 6) continue;
      if (f.phone && l.includes(f.phone) && i < 6) continue;
      cur.body.push(l.replace(/^[•●▪◦*–►➢✓✔■□○·>]+\s*/, ''));
    }
    const order = ['summary', 'experience', 'skills', 'projects', 'education', 'certifications', 'achievements'];
    const merged = {};
    for (const s of secs) if (s.body.length) (merged[s.sec] = merged[s.sec] || []).push(...s.body);
    for (const k of order) if (merged[k]) out.sections.push({ title: LABEL[k], body: merged[k] });
    return out;
  }

  global.ATSEngine = { analyze, rebuild, PROFILES, RULES_VERSION };
})(window);
