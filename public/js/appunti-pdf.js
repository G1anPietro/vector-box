// public/js/appunti-pdf.js — PDF viewer of the class archive: zoom (buttons, pinch, Ctrl+wheel), light/dark page and a
// "Testo" view that re-sets the text like the AI notes (bold, italic, headings from the font size) for easy reading on a phone.
// pdf.js comes from cdnjs, as in the book reader (the CSP already allows it). window.AppuntiPdf.view(url, name) -> element
(() => {
    'use strict';
    const { el } = window.AppuntiCommon;
    const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    const THEME_KEY = 'vb_pdf_dark';
    const ZOOMS = [0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3];
    let loading = null;

    // A worker can't carry integrity="": fetch it, check its SHA-384 like the <script> tag does, and run it from a blob: URL.
    let workerUrl = null;
    function verifiedPdfWorker() {
        workerUrl = workerUrl || fetch('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js', { credentials: 'omit' })
            .then((r) => { if (!r.ok) throw new Error('pdf worker ' + r.status); return r.arrayBuffer(); })
            .then(async (buf) => {
                const got = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-384', buf))));
                if (got !== 'SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2') throw new Error('pdf worker: integrity check failed');
                return URL.createObjectURL(new Blob([buf], { type: 'text/javascript' }));
            })
            .catch((e) => { workerUrl = null; throw e; });
        return workerUrl;
    }

    function loadLib() {
        if (window.pdfjsLib) return Promise.resolve();
        if (!loading) {
            loading = new Promise((resolve, reject) => {
                const s = el('script', { src: PDFJS + 'pdf.min.js', integrity: 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e', crossorigin: 'anonymous' });
                s.onload = () => verifiedPdfWorker().then((u) => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = u; resolve(); }, (e) => { loading = null; reject(e); });
                s.onerror = () => { loading = null; reject(new Error(VBLang.t('cannot_load_the_pdf_reader'))); };
                document.head.append(s);
            });
        }
        return loading;
    }
    const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

    /**
     * Lines of text with their style, rebuilt from the pdf.js text items. Pages laid out in columns (a CV, a worksheet) are
     * read one column after the other instead of line by line across the page.
     */
    async function pageLines(page) {
        const tc = await page.getTextContent();
        const rows = [];
        for (const it of tc.items) {
            if (!it.str) continue;
            const size = Math.abs(it.transform[3]) || it.height || 10;
            const fam = (tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily) || '';
            const name = (it.fontName || '') + ' ' + fam;
            rows.push({ y: Math.round(it.transform[5]), x: it.transform[4], w: it.width, size, str: it.str,
                bold: /bold|black|heavy|semibold|demi/i.test(name), italic: /italic|oblique/i.test(name) });
        }
        const real = rows;
        // 1) pieces on the same baseline, split wherever there is a wide gap: one segment per column cell
        const lines = [];
        for (const r of real.slice().sort((a, b) => b.y - a.y || a.x - b.x)) {
            let line = lines.find((l) => Math.abs(l.y - r.y) <= Math.max(2, r.size * 0.4));
            if (!line) { line = { y: r.y, pieces: [] }; lines.push(line); }
            line.pieces.push(r);
        }
        const segments = [];
        for (const l of lines) {
            l.pieces.sort((a, b) => a.x - b.x);
            let seg = null;
            for (const p of l.pieces) {
                const gap = seg ? p.x - (seg.parts[seg.parts.length - 1].x + seg.parts[seg.parts.length - 1].w) : 0;
                if (!seg || gap > Math.max(p.size, 8) * 2.5) { seg = { y: l.y, x0: p.x, size: 0, parts: [] }; segments.push(seg); }
                else if (gap > p.size * 0.15 && !/\s$/.test(seg.parts[seg.parts.length - 1].str) && !/^\s/.test(p.str)) seg.parts.push({ x: p.x, w: 0, str: ' ', size: p.size, bold: false, italic: false });
                seg.size = Math.max(seg.size, p.size);
                seg.parts.push(p);
            }
        }
        // 2) column anchors: left edges shared by at least three segments, and not just the indent of a paragraph
        const xs = segments.map((s) => s.x0).sort((a, b) => a - b);
        const anchors = [];
        for (const x of xs) {
            const last = anchors[anchors.length - 1];
            if (last && x - last.x < 14) last.n++;
            else anchors.push({ x, n: 1 });
        }
        const cols = anchors.filter((a) => a.n >= 3).map((a) => a.x);
        if (!cols.length) cols.push(0);
        const colOf = (x) => { let c = 0; cols.forEach((cx, i) => { if (x >= cx - 14) c = i; }); return c; };
        segments.sort((a, b) => colOf(a.x0) - colOf(b.x0) || b.y - a.y);
        return segments.map((s) => ({ y: s.y, size: s.size, col: colOf(s.x0), parts: s.parts }));
    }

    /** Joins the lines of every page into blocks: headings (bigger or all-bold short lines), paragraphs, bullets. */
    async function buildText(pdf, onProgress) {
        const pages = [];
        const sizes = [];
        for (let n = 1; n <= pdf.numPages; n++) {
            const rows = await pageLines(await pdf.getPage(n));
            pages.push(rows);
            rows.forEach((r) => sizes.push(r.size));
            onProgress(n, pdf.numPages);
        }
        sizes.sort((a, b) => a - b);
        const body = sizes[Math.floor(sizes.length / 2)] || 10;
        const out = el('div', { class: 'md pdf-text' });
        let para = null;
        const flush = () => { if (para && para.childNodes.length) out.append(para); para = null; };
        for (const rows of pages) {
            let prevY = null; let prevCol = -1;
            for (const r of rows) {
                if (r.col !== prevCol) { flush(); prevY = null; prevCol = r.col; }
                const text = r.parts.map((p) => p.str).join('').replace(/\s+/g, ' ').trim();
                if (!text) { flush(); continue; }
                const allBold = r.parts.filter((p) => p.str.trim()).every((p) => p.bold);
                const level = r.size >= body * 1.5 ? 'h2' : r.size >= body * 1.2 || (allBold && text.length < 70) ? 'h3' : null;
                if (level) { flush(); out.append(el(level, { text })); prevY = r.y; continue; }
                const bullet = /^([•▪◦\-–*]|\d+[.)])\s+/.test(text);
                // a bigger gap than a normal line starts a new paragraph
                const gap = prevY !== null && (prevY - r.y) > r.size * 1.9;
                if (!para || bullet || gap) { flush(); para = el('p'); } else para.append(' ');
                for (const p of r.parts) {
                    if (!p.str) continue;
                    para.append(p.bold && p.italic ? el('strong', {}, el('em', { text: p.str })) : p.bold ? el('strong', { text: p.str }) : p.italic ? el('em', { text: p.str }) : p.str);
                }
                prevY = r.y;
            }
            flush();
        }
        if (!out.children.length) out.append(el('p', { class: 'empty', text: VBLang.t('this_pdf_has_no_selectable_text') }));
        return out;
    }

    function view(url, name) {
        const pages = el('div', { class: 'pdf-pages', tabindex: '0', 'aria-label': name });
        const textBox = el('div', { class: 'pdf-textbox', hidden: true });
        let pdf = null; let zoom = 1; let dark = get(THEME_KEY) !== '0'; let mode = 'pages'; let textFont = 1;
        // how PDFs open is a personal choice (Impostazioni): by default the readable text on a phone, the pages on a computer
        const pref = get('vb_pdf_mode') || 'auto';
        let auto = pref === 'auto' || pref === 'text';
        const startText = pref === 'text' || (pref === 'auto' && window.matchMedia('(max-width: 760px)').matches);
        const zoomLabel = el('span', { class: 'pdf-zoom-label', text: '100%' });
        const root = el('div', { class: 'pdf-view' });
        const btn = (text, title, onclick) => el('button', { type: 'button', class: 'ghost mini', text, title, 'aria-label': title, onclick });
        const darkBtn = btn('', VBLang.t('dark'), () => { dark = !dark; put(THEME_KEY, dark ? '1' : '0'); paintTheme(); });
        const modeBtn = btn(VBLang.t('text'), VBLang.t('switch_to_easy_to_read_text'), () => setMode(mode === 'pages' ? 'text' : 'pages'));
        const zoomBox = el('span', { class: 'pdf-group' }, btn('–', VBLang.t('zoom_out'), () => stepZoom(-1)), zoomLabel, btn('+', VBLang.t('zoom_in'), () => stepZoom(1)), btn(VBLang.t('fit'), VBLang.t('fit_to_width'), () => setZoom(1)));
        const fontBox = el('span', { class: 'pdf-group', hidden: true }, btn('A–', VBLang.t('smaller_text'), () => setFont(-0.1)), btn('A+', VBLang.t('larger_text'), () => setFont(0.1)));
        const bar = el('div', { class: 'pdf-bar' }, zoomBox, fontBox, darkBtn, modeBtn);
        root.append(bar, pages, textBox);

        function paintTheme() {
            root.classList.toggle('pdf-dark', dark);
            darkBtn.textContent = dark ? VBLang.t('light') : VBLang.t('dark');
            darkBtn.title = dark ? VBLang.t('light_pages') : VBLang.t('dark_pages');
        }
        function setFont(d) { textFont = Math.min(1.8, Math.max(0.8, textFont + d)); textBox.style.fontSize = `${Math.round(textFont * 100)}%`; }
        function stepZoom(d) {
            const i = ZOOMS.reduce((best, z, k) => (Math.abs(z - zoom) < Math.abs(ZOOMS[best] - zoom) ? k : best), 0);
            setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, i + d))]);
        }
        let io = null;
        function setZoom(z) {
            zoom = Math.min(3, Math.max(0.5, z));
            zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
            if (pdf) drawPages();
        }
        async function drawPages() {
            if (io) io.disconnect();
            const keepTop = pages.scrollTop / Math.max(1, pages.scrollHeight);
            const width = Math.max(240, pages.clientWidth - 4);
            const first = await pdf.getPage(1);
            const base = width / first.getViewport({ scale: 1 }).width;
            const holders = [];
            for (let n = 1; n <= pdf.numPages; n++) {
                const h = el('div', { class: 'pdf-page', 'data-n': n });
                const vp = first.getViewport({ scale: base * zoom });
                h.style.width = `${Math.floor(vp.width)}px`; h.style.height = `${Math.floor(vp.height)}px`;
                holders.push(h);
            }
            pages.replaceChildren(...holders);
            pages.scrollTop = keepTop * pages.scrollHeight;
            io = new IntersectionObserver((entries) => {
                for (const e of entries) {
                    if (!e.isIntersecting || e.target.dataset.done) continue;
                    e.target.dataset.done = '1';
                    renderOne(e.target, base * zoom);
                }
            }, { root: pages, rootMargin: '600px 0px' });
            holders.forEach((h) => io.observe(h));
        }
        async function renderOne(holder, scale) {
            const page = await pdf.getPage(Number(holder.dataset.n));
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            const vp = page.getViewport({ scale: scale * ratio });
            const canvas = el('canvas', { 'aria-label': VBLang.t('page', { n: holder.dataset.n }) });
            canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
            canvas.style.width = '100%'; canvas.style.height = '100%';
            await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
            holder.replaceChildren(canvas);
        }
        async function setMode(m) {
            mode = m;
            pages.hidden = m !== 'pages'; textBox.hidden = m !== 'text';
            zoomBox.hidden = m !== 'pages'; fontBox.hidden = m !== 'text';
            modeBtn.textContent = m === 'pages' ? VBLang.t('text') : VBLang.t('pages');
            if (m === 'text' && !textBox.dataset.ready && pdf) {
                textBox.replaceChildren(el('p', { class: 'muted', text: VBLang.t('preparing_the_text') }));
                try {
                    const t = await buildText(pdf, (n, tot) => { textBox.firstChild.textContent = VBLang.t('preparing_the_text_of', { done: n, total: tot }); });
                    textBox.replaceChildren(t);
                    if (t.querySelector('.empty') && auto) { auto = false; textBox.dataset.ready = ''; setMode('pages'); return; }   // a scan: nothing to re-set, show the pages
                    window.AppuntiCommon.addIndex(textBox, 'pdf' + name);
                    textBox.dataset.ready = '1';
                } catch (e) { textBox.replaceChildren(el('p', { class: 'err', text: VBLang.t('cannot_read_the_text_of_this') })); }
            }
        }

        // pinch on a phone, Ctrl+wheel on a computer
        let pinch = null;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        pages.addEventListener('touchstart', (ev) => { if (ev.touches.length === 2) pinch = { d: dist(ev.touches), z: zoom }; }, { passive: true });
        pages.addEventListener('touchmove', (ev) => {
            if (pinch && ev.touches.length === 2) { pinch.next = pinch.z * dist(ev.touches) / pinch.d; }
        }, { passive: true });
        pages.addEventListener('touchend', () => { if (pinch && pinch.next) setZoom(pinch.next); pinch = null; });
        pages.addEventListener('wheel', (ev) => { if (ev.ctrlKey) { ev.preventDefault(); setZoom(zoom * (ev.deltaY < 0 ? 1.1 : 0.9)); } }, { passive: false });

        paintTheme();
        pages.append(el('p', { class: 'muted', text: VBLang.t('loading_the_pdf') }));
        loadLib().then(() => window.pdfjsLib.getDocument({ url, isEvalSupported: false }).promise).then((doc) => { pdf = doc; drawPages(); if (startText) setMode('text'); })
            .catch((e) => { pages.replaceChildren(el('p', { class: 'err', text: e.message || VBLang.t('pdf_cannot_be_read') }), el('a', { class: 'ghost-link', href: url, target: '_blank', rel: 'noopener', text: VBLang.t('open_it_in_a_new_tab') })); });
        return root;
    }

    window.AppuntiPdf = { view };
})();
