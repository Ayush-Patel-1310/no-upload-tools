/* ATS Mirror — document extraction (runs 100% in the browser). */
(function (global) {
  'use strict';

  const PRIVATE_USE = /[-]/g;           // icon fonts (FontAwesome etc.)
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
  const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F�]/g;

  function normalise(s) {
    return (s || '').normalize('NFKC').replace(/ /g, ' ');
  }

  // ---------- PDF ----------
  async function extractPdf(buf, progress) {
    const pdfjsLib = global.pdfjsLib;
    const pdf = await pdfjsLib.getDocument({ data: buf, disableFontFace: true, isEvalSupported: false }).promise;
    progress('pages', { total: pdf.numPages });
    const out = {
      fileType: 'pdf', pages: pdf.numPages, fonts: new Set(), boldItems: 0, totalItems: 0,
      duplicateItems: 0, images: 0, multiColumnPages: 0, splitLines: 0, totalLines: 0,
      repeatedEdgeLines: 0, rawText: '', strictText: '', tables: 0, textBoxes: 0,
      headerContact: false, docxColumns: false, dupStrings: [],
    };
    const edgeSeen = new Map();
    const strictPages = [], smartPages = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const W = vp.width, H = vp.height;
      progress('page', { page: p, total: pdf.numPages });
      let ops = null;
      try { ops = await page.getOperatorList(); } catch (e) { /* ignore */ }
      if (ops) {
        const O = pdfjsLib.OPS;
        for (const fn of ops.fnArray) {
          if (fn === O.paintImageXObject || fn === O.paintJpegXObject || fn === O.paintInlineImageXObject || fn === O.paintImageMaskXObject) out.images++;
        }
      }
      const tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items) {
        if (!('str' in it)) continue;
        const str = normalise(it.str);
        if (!str.trim()) continue;
        const x = it.transform[4], y = it.transform[5];
        const h = Math.abs(it.transform[3]) || it.height || 10;
        let fontName = '';
        try {
          const f = page.commonObjs.has(it.fontName) ? page.commonObjs.get(it.fontName) : null;
          fontName = (f && (f.name || f.loadedName)) || '';
        } catch (e) { fontName = ''; }
        if (!fontName && tc.styles && tc.styles[it.fontName]) fontName = tc.styles[it.fontName].fontFamily || '';
        fontName = fontName.replace(/^[A-Z]{6}\+/, '');
        items.push({ str, x, y, w: it.width || str.length * h * 0.5, h, fontName });
      }

      // faux-bold detection: same string drawn again at (almost) the same spot
      const seen = new Map();
      const kept = [];
      for (const it of items) {
        const key = it.str + '|' + Math.round(it.y);
        const prev = seen.get(key);
        if (prev && prev.some(px => Math.abs(px - it.x) < 2.5)) { out.duplicateItems++; out.dupStrings.push(it.str); continue; }
        if (prev) prev.push(it.x); else seen.set(key, [it.x]);
        kept.push(it);
      }
      for (const it of kept) {
        out.totalItems++;
        if (it.fontName) {
          out.fonts.add(it.fontName.replace(/[-,](Bold|Italic|BoldItalic|Regular|Medium|Light|Semibold|SemiBold|Black|Oblique|BoldOblique|MT|PSMT)+$/i, '').replace(/(MT|PSMT|PS)$/,'') );
          if (/bold|black|heavy|semibold/i.test(it.fontName)) out.boldItems++;
        }
      }

      // group into visual lines (y tolerance)
      kept.sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      for (const it of kept) {
        const ln = lines.find(l => Math.abs(l.y - it.y) < Math.max(2, it.h * 0.4));
        if (ln) ln.items.push(it); else lines.push({ y: it.y, items: [it] });
      }
      lines.sort((a, b) => b.y - a.y);
      let split = 0;
      const leftCol = [], rightCol = [];
      let splitX = null;
      const strictLines = [];
      for (const ln of lines) {
        ln.items.sort((a, b) => a.x - b.x);
        let text = '', segs = [[]], lastEnd = null;
        for (const it of ln.items) {
          if (lastEnd !== null) {
            const gap = it.x - lastEnd;
            if (gap > W * 0.07) segs.push([]);
            text += gap > 1 ? ' ' : '';
          }
          text += it.str;
          segs[segs.length - 1].push(it);
          lastEnd = it.x + it.w;
        }
        strictLines.push(text.replace(/\s+/g, ' ').trim());
        const segText = segs.map(s => s.map(i => i.str).join(' ').trim());
        if (segs.length >= 2 && segText.filter(t => t.length >= 3).length >= 2) {
          split++;
          if (splitX === null) splitX = segs[1][0].x;
        }
        // edge (header/footer) lines
        if (ln.y > H * 0.94 || ln.y < H * 0.05) {
          const k = text.trim().toLowerCase();
          edgeSeen.set(k, (edgeSeen.get(k) || 0) + 1);
        }
      }
      out.splitLines += split;
      out.totalLines += lines.length;

      // column detection: many lines start well right of the left margin AND lines are split
      const starts = lines.map(l => l.items[0].x);
      const minX = Math.min(...starts);
      const rightStarters = starts.filter(x => x - minX > W * 0.28).length;
      const isMulti = lines.length > 8 && (split / lines.length > 0.22 || rightStarters / lines.length > 0.25);
      if (isMulti) out.multiColumnPages++;

      // column-aware reading order (what a smart parser sees)
      let smart;
      if (isMulti) {
        const cut = splitX || (minX + W * 0.4);
        for (const ln of lines) {
          const L = ln.items.filter(i => i.x < cut - 2).map(i => i.str).join(' ').trim();
          const R = ln.items.filter(i => i.x >= cut - 2).map(i => i.str).join(' ').trim();
          if (L) leftCol.push(L);
          if (R) rightCol.push(R);
        }
        smart = leftCol.concat([''], rightCol).join('\n');
      } else smart = strictLines.join('\n');
      strictPages.push(strictLines.join('\n'));
      smartPages.push(smart);
    }
    // in a PDF, only contact text repeated in the top/bottom band of several pages is a real running header/footer
    for (const [k, n] of edgeSeen) if (n >= 2 && pdf.numPages >= 2) { out.repeatedEdgeLines++; if (/@|\+?\d[\d\s-]{8,}/.test(k)) out.headerContact = true; }
    out.rawText = smartPages.join('\n');
    out.strictText = strictPages.join('\n');
    return out;
  }

  // ---------- DOCX ----------
  async function extractDocx(buf, progress) {
    progress('docx', {});
    const out = {
      fileType: 'docx', pages: 0, fonts: new Set(), boldItems: 0, totalItems: 0, duplicateItems: 0,
      images: 0, multiColumnPages: 0, splitLines: 0, totalLines: 0, repeatedEdgeLines: 0,
      rawText: '', strictText: '', tables: 0, textBoxes: 0, headerContact: false, docxColumns: false, dupStrings: [],
    };
    const raw = await global.mammoth.extractRawText({ arrayBuffer: buf });
    out.rawText = normalise(raw.value).replace(/\n{3,}/g, '\n\n');
    out.strictText = out.rawText;
    try {
      const zip = await global.JSZip.loadAsync(buf);
      const docXml = (await zip.file('word/document.xml')?.async('string')) || '';
      out.tables = (docXml.match(/<w:tbl>/g) || []).length;
      out.textBoxes = (docXml.match(/<w:txbxContent/g) || []).length;
      out.images = (docXml.match(/<pic:pic/g) || []).length;
      const cols = docXml.match(/<w:cols [^>]*w:num="(\d+)"/);
      out.docxColumns = !!(cols && +cols[1] > 1);
      if (out.docxColumns) out.multiColumnPages = 1;
      (docXml.match(/w:ascii="([^"]+)"/g) || []).forEach(m => out.fonts.add(m.slice(9, -1)));
      out.boldItems = (docXml.match(/<w:b\/>|<w:b w:val="(1|true)"\/>/g) || []).length;
      out.totalItems = (docXml.match(/<w:r>|<w:r /g) || []).length;
      const pageBreaks = (docXml.match(/w:type="page"|<w:lastRenderedPageBreak\/>/g) || []).length;
      out.pages = Math.max(1, Math.min(pageBreaks + 1, 6));
      for (const name of Object.keys(zip.files)) {
        if (/^word\/(header|footer)\d*\.xml$/.test(name)) {
          const x = await zip.file(name).async('string');
          const t = (x.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map(s => s.replace(/<[^>]+>/g, '')).join(' ');
          if (/@|\+?\d[\d\s-]{8,}/.test(t)) out.headerContact = true;
        }
      }
      const theme = (await zip.file('word/styles.xml')?.async('string')) || '';
      (theme.match(/w:ascii="([^"]+)"/g) || []).slice(0, 3).forEach(m => out.fonts.add(m.slice(9, -1)));
    } catch (e) { /* structure checks are best-effort */ }
    if (!out.pages) out.pages = Math.max(1, Math.round(out.rawText.split(/\s+/).length / 550));
    return out;
  }

  // onProgress (optional) only reports real events: 'read', 'pages', 'page', 'docx', 'done'
  async function extract(file, onProgress) {
    const progress = (ev, data) => { try { onProgress && onProgress(ev, data); } catch (e) { /* UI errors never break extraction */ } };
    const buf = await file.arrayBuffer();
    progress('read', { bytes: buf.byteLength });
    const name = file.name || 'resume';
    const lower = name.toLowerCase();
    let doc;
    if (lower.endsWith('.pdf') || file.type === 'application/pdf') doc = await extractPdf(buf.slice(0), progress);
    else if (lower.endsWith('.docx')) doc = await extractDocx(buf, progress);
    else if (lower.endsWith('.txt')) {
      const t = normalise(new TextDecoder().decode(buf));
      doc = { fileType: 'txt', pages: Math.max(1, Math.round(t.split(/\s+/).length / 550)), fonts: new Set(), boldItems: 0, totalItems: 0, duplicateItems: 0, images: 0, multiColumnPages: 0, splitLines: 0, totalLines: 0, repeatedEdgeLines: 0, rawText: t, strictText: t, tables: 0, textBoxes: 0, headerContact: false, docxColumns: false, dupStrings: [] };
    } else throw new Error('Please upload a PDF, DOCX or TXT file. (.doc is not supported — save it as .docx.)');
    doc.fileName = name;
    doc.fileSize = file.size;
    doc.iconChars = ((doc.rawText.match(PRIVATE_USE) || []).length) + ((doc.rawText.match(EMOJI) || []).length);
    doc.garbledChars = (doc.rawText.match(CONTROL) || []).length;
    doc.rawText = doc.rawText.replace(PRIVATE_USE, ' ').replace(CONTROL, '');
    doc.strictText = doc.strictText.replace(PRIVATE_USE, ' ').replace(CONTROL, '');
    doc.fonts = Array.from(doc.fonts).filter(Boolean);
    progress('done', {});
    return doc;
  }

  global.ATSExtract = { extract };
})(window);
