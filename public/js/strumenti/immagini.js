// js/strumenti/immagini.js — makes pictures lighter: smaller size, another format, no hidden data (place, phone). All in the browser with a canvas.
(function () {
    'use strict';
    /** The size that fits in `max` pixels on the long side (0 = as it is). */
    const fit = (w, h, max) => { const k = max > 0 ? Math.min(1, max / Math.max(w, h)) : 1; return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
    const size = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
    const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
    const rename = (name, type) => (name.replace(/\.[^.]*$/, '') || 'image') + '.' + EXT[type];
    const api = { fit, size, rename };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-immagini');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { pick: 'Scegli le immagini', drop: 'oppure trascinale qui', format: 'Formato', q: 'Qualità', max: 'Lato lungo', keep: 'Come l\'originale', save: 'Scarica', bad: 'Questa immagine non si apre in questo browser.', bigger: 'Viene più pesante dell\'originale: prova WebP o meno qualità.', note: 'Le immagini nuove non contengono più il luogo, la data e il modello del telefono.', work: 'Un momento…', less: 'in meno' }
        : { pick: 'Choose the pictures', drop: 'or drag them here', format: 'Format', q: 'Quality', max: 'Long side', keep: 'As the original', save: 'Download', bad: 'This picture does not open in this browser.', bigger: 'It gets heavier than the original: try WebP or less quality.', note: 'The new pictures no longer hold the place, the date and the model of the phone.', work: 'One moment…', less: 'less' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const file = el('input', { type: 'file', accept: 'image/*', multiple: true, className: 'im-file' });
    const zone = el('label', { className: 'im-zone' }, [el('b', { textContent: T.pick }), ' ', el('span', { textContent: T.drop }), file]);
    const format = el('select', { className: 'input' }, [['image/webp', 'WebP'], ['image/jpeg', 'JPEG'], ['image/png', 'PNG']].map(([value, textContent]) => el('option', { value, textContent })));
    const q = el('input', { type: 'range', min: 30, max: 95, step: 5, value: 80 }), qv = el('b', { textContent: '80%' });
    const max = el('select', { className: 'input' }, [[0, T.keep], [2560, '2560 px'], [1920, '1920 px'], [1280, '1280 px'], [800, '800 px']].map(([value, textContent]) => el('option', { value, textContent, selected: value === 1920 })));
    const list = el('ul', { className: 'im-list' });
    const field = (label, ...x) => el('label', { className: 'md-field' }, [el('span', { textContent: label }), ...x]);
    const jobs = [];
    let round = 0;
    async function make(job, me) {
        job.note.textContent = T.work;
        let bmp;
        try { bmp = await createImageBitmap(job.file, { imageOrientation: 'from-image' }); } catch (e) { job.note.textContent = T.bad; job.link.hidden = true; return; }
        if (me !== round) { bmp.close(); return; }
        const [w, h] = fit(bmp.width, bmp.height, +max.value), type = format.value, c = el('canvas', { width: w, height: h }), g = c.getContext('2d');
        if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }   // JPEG has no transparency
        g.imageSmoothingQuality = 'high';
        g.drawImage(bmp, 0, 0, w, h);
        bmp.close();
        const blob = await new Promise((ok) => c.toBlob(ok, type, q.value / 100));
        if (me !== round) return;
        if (!blob || blob.type !== type) { job.note.textContent = T.bad; job.link.hidden = true; return; }
        if (job.link.href) URL.revokeObjectURL(job.link.href);
        job.link.href = job.img.src = URL.createObjectURL(blob);
        job.link.download = rename(job.file.name, type);
        job.link.hidden = false;
        const less = Math.round((1 - blob.size / job.file.size) * 100);
        job.note.replaceChildren(el('span', { textContent: `${w}×${h}` }), ' ', el('span', { textContent: `${size(job.file.size)} → ${size(blob.size)}` }), ' ', ...(less >= 0 ? [el('b', { textContent: less + '%' }), ' ', el('span', { textContent: T.less })] : [el('span', { textContent: T.bigger })]));
    }
    async function all() { const me = ++round; for (const j of jobs) { if (me !== round) return; await make(j, me); } }   // one at a time: a phone has little memory
    function add(files) {
        for (const f of files) {
            if (!f.type.startsWith('image/')) continue;
            const j = { file: f, img: el('img', { alt: '' }), note: el('p', { className: 'im-note' }), link: el('a', { className: 'btn small', textContent: T.save, hidden: true }) };
            jobs.push(j);
            list.append(el('li', {}, [j.img, el('div', {}, [el('b', { textContent: f.name, translate: false }), j.note]), j.link]));
        }
        all();
    }
    file.addEventListener('change', () => { add(file.files); file.value = ''; });
    for (const e of ['dragover', 'dragleave', 'drop']) zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.toggle('over', e === 'dragover'); if (e === 'drop') add(ev.dataTransfer.files); });
    q.addEventListener('input', () => { qv.textContent = q.value + '%'; });
    q.addEventListener('change', all); max.addEventListener('change', all);
    format.addEventListener('change', () => { q.disabled = format.value === 'image/png'; all(); });
    root.append(zone, el('div', { className: 'md-row' }, [field(T.format, format), field(T.max, max), el('label', { className: 'md-field' }, [el('span', {}, [el('span', { textContent: T.q }), ' ', qv]), q])]), list, el('p', { className: 'hint', textContent: T.note }));
})();
