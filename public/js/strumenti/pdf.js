// js/strumenti/pdf.js — puts PDFs and pictures together, takes out pages, turns them. All in the browser, with pdf-lib (loaded when a file is chosen).
(function () {
    'use strict';
    /** "1-3, 5, 9-7" of n pages -> [0,1,2,4,8,7,6]; empty = all; null when it does not make sense. */
    function pages(text, n) {
        const all = Array.from({ length: n }, (_, i) => i), out = [];
        if (!text.trim()) return all;
        for (const part of text.replace(/\s*[-–]\s*/g, '-').split(/[,;\s]+/).filter(Boolean)) {
            const m = /^(\d+)(?:-(\d*))?$/.exec(part);
            if (!m) return null;
            const a = +m[1], b = m[2] === undefined ? a : m[2] === '' ? n : +m[2];
            if (a < 1 || b < 1 || a > n || b > n) return null;
            for (let i = a; ; i += a <= b ? 1 : -1) { out.push(i - 1); if (i === b) break; }
        }
        return out.length ? out : null;
    }
    const api = { pages };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-pdf');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { pick: 'Scegli PDF e immagini', drop: 'oppure trascinali qui', which: 'Pagine (vuoto = tutte)', turn: 'Ruota', no: 'No', up: 'Più su', down: 'Più giù', off: 'Togli', one: 'Un PDF solo', each: 'Un file per ogni pagina', out: 'Risultato', make: 'Crea il PDF', work: 'Un momento…', get: 'Scarica', page: 'pagina', pages: 'pagine', bad: 'Controlla le pagine: scrivi per esempio 1-3, 5', locked: 'è protetto da password.', broken: 'non si apre.', lib: 'Manca la connessione: serve una volta sola per caricare questo strumento.', type: 'non è un PDF né un\'immagine.', name: 'documento', hint: 'I file vengono uniti nell\'ordine della lista. Con “9-1” le pagine escono al contrario, con “4-” dalla quarta alla fine.' }
        : { pick: 'Choose PDFs and pictures', drop: 'or drag them here', which: 'Pages (empty = all)', turn: 'Turn', no: 'No', up: 'Move up', down: 'Move down', off: 'Remove', one: 'One PDF', each: 'One file for each page', out: 'Result', make: 'Make the PDF', work: 'One moment…', get: 'Download', page: 'page', pages: 'pages', bad: 'Check the pages: write for example 1-3, 5', locked: 'has a password.', broken: 'does not open.', lib: 'No connection: it is needed once to load this tool.', type: 'is neither a PDF nor a picture.', name: 'document', hint: 'The files are joined in the order of the list. "9-1" gives the pages in reverse, "4-" goes from the fourth to the end.' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const libs = {}, lib = (src, name) => libs[name] ||= new Promise((ok, no) => { document.head.append(el('script', { src: '../js/vendor/' + src, onload: () => ok(window[name]), onerror: () => { delete libs[name]; no(new Error('lib')); } })); });
    const pdfLib = () => lib('pdf-lib.min.js?v=v1.17.1', 'PDFLib');
    const jobs = [], list = el('ol', { className: 'pf-list' }), msg = el('p', { className: 'bad' }), out = el('div', { className: 'pf-out' });
    msg.setAttribute('role', 'alert'); out.setAttribute('role', 'status');
    const mode = el('select', { className: 'input' }, [el('option', { value: 'one', textContent: T.one }), el('option', { value: 'each', textContent: T.each })]);
    const make = el('button', { type: 'button', className: 'btn', textContent: T.make });
    const tools = el('div', { hidden: true }, [el('div', { className: 'md-row' }, [el('label', { className: 'md-field' }, [el('span', { textContent: T.out }), mode]), make])]);
    let url = '';
    const stale = () => { out.replaceChildren(); msg.textContent = ''; if (url) { URL.revokeObjectURL(url); url = ''; } };
    /** A picture becomes a page of its own size, not wider or taller than an A4 sheet; through a canvas, so it is the right way up and without hidden data. */
    async function pictureDoc(L, file) {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height)), c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)), doc = await L.PDFDocument.create(), pic = await doc.embedJpg(await blob.arrayBuffer());
        const wide = pic.width > pic.height, s = Math.min((wide ? 842 : 595) / pic.width, (wide ? 595 : 842) / pic.height);
        doc.addPage([pic.width * s, pic.height * s]).drawImage(pic, { x: 0, y: 0, width: pic.width * s, height: pic.height * s });
        return doc;
    }
    async function add(files) {
        stale();
        for (const file of files) {
            try {
                const L = await pdfLib(), head = new TextDecoder().decode(await file.slice(0, 1024).arrayBuffer());
                let doc;
                if (head.includes('%PDF-')) { try { doc = await L.PDFDocument.load(await file.arrayBuffer()); } catch (e) { throw new Error(/encrypt/i.test(e.message) ? 'locked' : 'broken'); } }
                else if (file.type.startsWith('image/')) { try { doc = await pictureDoc(L, file); } catch (e) { throw new Error('broken'); } } else throw new Error('type');
                const n = doc.getPageCount(), job = { doc, which: el('input', { className: 'input', type: 'text', placeholder: n > 1 ? '1-' + n : '1', autocomplete: 'off', oninput: stale }), turn: el('select', { className: 'input', onchange: stale }, [0, 90, 180, 270].map((v) => el('option', { value: v, textContent: v ? v + '°' : T.no }))) };
                const move = (d) => { const i = jobs.indexOf(job), j = i + d; if (j < 0 || j >= jobs.length) return; jobs.splice(i, 1); jobs.splice(j, 0, job); list.replaceChildren(...jobs.map((x) => x.row)); stale(); };
                const btn = (sign, name, fn) => el('button', { type: 'button', className: 'btn small ghost', textContent: sign, title: name, ariaLabel: name, onclick: (e) => { fn(); e.target.focus(); } });
                job.row = el('li', {}, [el('div', { className: 'pf-head' }, [el('b', { textContent: file.name, translate: false }), el('span', { className: 'hint' }, [String(n), ' ', el('span', { textContent: n === 1 ? T.page : T.pages })]), el('span', { className: 'pf-btns' }, [btn('↑', T.up, () => move(-1)), btn('↓', T.down, () => move(1)), btn('✕', T.off, () => { jobs.splice(jobs.indexOf(job), 1); job.row.remove(); tools.hidden = !jobs.length; stale(); })])]),
                    el('div', { className: 'md-row' }, [el('label', { className: 'md-field' }, [el('span', { textContent: T.which }), job.which]), el('label', { className: 'md-field' }, [el('span', { textContent: T.turn }), job.turn])])]);
                jobs.push(job); list.append(job.row); tools.hidden = false;
            } catch (e) { msg.replaceChildren(...(e.message === 'lib' ? [T.lib] : [el('span', { textContent: file.name, translate: false }), ' ', el('span', { textContent: T[e.message] || T.broken })])); }
        }
    }
    make.addEventListener('click', async () => {
        stale();
        const wanted = jobs.map((j) => pages(j.which.value, j.doc.getPageCount())), wrong = wanted.indexOf(null);
        if (wrong >= 0) { msg.textContent = T.bad; jobs[wrong].which.focus(); return; }
        make.disabled = true; out.textContent = T.work;
        try {
            const L = await pdfLib(), each = mode.value === 'each', files = [];
            let doc = each ? null : await L.PDFDocument.create(), count = 0;
            for (const [i, j] of jobs.entries()) {
                for (const group of each ? wanted[i].map((n) => [n]) : [wanted[i]]) {
                    if (each) doc = await L.PDFDocument.create();
                    for (const p of await doc.copyPages(j.doc, group)) { if (+j.turn.value) p.setRotation(L.degrees((p.getRotation().angle + +j.turn.value) % 360)); doc.addPage(p); count++; }
                    if (each) files.push(await doc.save());
                }
            }
            let blob, name = T.name + '.pdf';
            if (each && files.length > 1) { const zip = new (await lib('jszip.min.js?v=v3.10.1', 'JSZip'))(); files.forEach((f, i) => zip.file(`${T.name}-${String(i + 1).padStart(String(files.length).length, '0')}.pdf`, f)); blob = await zip.generateAsync({ type: 'blob' }); name = T.name + '.zip'; }
            else blob = new Blob([each ? files[0] : await doc.save()], { type: 'application/pdf' });
            url = URL.createObjectURL(blob);
            out.replaceChildren(el('a', { className: 'btn', href: url, download: name, textContent: T.get }), ' ', el('span', { className: 'hint' }, [String(count), ' ', el('span', { textContent: count === 1 ? T.page : T.pages }), ` · ${blob.size < 1048576 ? Math.ceil(blob.size / 1024) + ' KB' : (blob.size / 1048576).toFixed(1) + ' MB'}`]));
        } catch (e) { out.replaceChildren(); msg.textContent = e.message === 'lib' ? T.lib : 'PDF: ' + T.broken; }
        make.disabled = false;
    });
    const file = el('input', { type: 'file', multiple: true, accept: 'application/pdf,.pdf,image/*', className: 'im-file' });
    const zone = el('label', { className: 'im-zone' }, [el('b', { textContent: T.pick }), ' ', el('span', { textContent: T.drop }), file]);
    file.addEventListener('change', () => { add([...file.files]); file.value = ''; });
    for (const e of ['dragover', 'dragleave', 'drop']) zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.toggle('over', e === 'dragover'); if (e === 'drop') add([...ev.dataTransfer.files]); });
    mode.addEventListener('change', stale);
    root.append(zone, msg, list, tools, out, el('p', { className: 'hint', textContent: T.hint }));
})();
