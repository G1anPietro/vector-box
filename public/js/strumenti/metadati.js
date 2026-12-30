// js/strumenti/metadati.js — what a file says about you besides its content: reads it, takes it out, or writes other values. Nothing leaves the browser.
// inspect(blob, name) -> { type, found: [{ k, v, hot }], fields, can, warn }     rewrite(blob, fields | null) -> Blob
// The picture, the sound and the pages are never compressed again: only the hidden parts are taken out. fields null = nothing is written back.
(function () {
    'use strict';
    const utf = new TextDecoder(), enc = new TextEncoder(), latin = (b) => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };
    const view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength), join = (...p) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
    const is = (b, at, s) => at + s.length <= b.length && [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
    const u32 = (n, little) => { const b = new Uint8Array(4); view(b).setUint32(0, n, little); return b; }, u16 = (n, little) => { const b = new Uint8Array(2); view(b).setUint16(0, n, little); return b; };
    const tidy = (s) => String(s).replace(/\0+$/, '').replace(/[\0-\x08\x0b-\x1f]/g, ' ').trim();
    const FIELDS = ['title', 'author', 'copyright', 'date', 'place'];

    /* ---------- EXIF: the little archive that cameras put in JPEG, PNG, WebP and HEIC ---------- */
    const TAG = { 0x010e: 'title', 0x010f: 'maker', 0x0110: 'model', 0x0131: 'software', 0x0132: 'changed', 0x013b: 'author', 0x013c: 'computer', 0x8298: 'copyright', 0x9003: 'date', 0x9004: 'digitized', 0x9286: 'comment',
        0x829a: 'exposure', 0x829d: 'aperture', 0x8827: 'iso', 0x920a: 'focal', 0xa430: 'owner', 0xa431: 'serial', 0xa434: 'lens', 0xa435: 'lensSerial', 0xa420: 'imageId', 0x927c: 'makerNote', 0x9c9b: 'title', 0x9c9d: 'author', 0x9c9c: 'comment', 0x9c9e: 'keywords' };
    const SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
    function readExif(b) {
        const out = {}, v = view(b);
        if (is(b, 0, 'Exif\0\0')) return readExif(b.subarray(6));
        const le = is(b, 0, 'II'); if (!le && !is(b, 0, 'MM')) return out;
        const value = (at) => {
            const type = v.getUint16(at + 2, le), n = v.getUint32(at + 4, le), size = (SIZE[type] || 1) * n, p = size > 4 ? v.getUint32(at + 8, le) : at + 8;
            if (p + size > b.length) return null;
            const raw = b.subarray(p, p + size);
            if (type === 2) return tidy(utf.decode(raw));
            if (type === 5 || type === 10) return Array.from({ length: Math.min(n, 8) }, (_, i) => { const g = type === 5 ? 'getUint32' : 'getInt32', d = v[g](p + i * 8 + 4, le); return d ? v[g](p + i * 8, le) / d : 0; });
            if (type === 3) return v.getUint16(p, le); if (type === 4 || type === 9) return v.getUint32(p, le);
            return raw;
        };
        const dir = (at, fn) => { if (at < 8 || at + 2 > b.length) return 0; const n = v.getUint16(at, le); for (let i = 0; i < n && at + 14 + i * 12 <= b.length; i++) fn(v.getUint16(at + 2 + i * 12, le), at + 2 + i * 12); const end = at + 2 + n * 12; return end + 4 <= b.length ? v.getUint32(end, le) : 0; };
        const put = (tag, at) => {
            const k = TAG[tag]; let x = k && value(at);
            if (x == null || !k) return;
            if (tag >= 0x9c9b && tag <= 0x9c9e) x = tidy(new TextDecoder('utf-16le').decode(x));
            else if (k === 'comment') x = tidy(utf.decode(x.subarray(8)));
            else if (k === 'makerNote') x = x.length;
            else if (Array.isArray(x)) x = x[0];
            if (x !== '' && out[k] === undefined) out[k] = x;
        };
        const gps = {};
        try {
            const next = dir(v.getUint32(4, le), (tag, at) => {
                if (tag === 0x8769) dir(v.getUint32(at + 8, le), put);
                else if (tag === 0x8825) dir(v.getUint32(at + 8, le), (t, a) => { gps[t] = value(a); });
                else if (tag === 0x0112) out.orientation = value(at);
                else put(tag, at);
            });
            if (next) out.thumb = true;
        } catch (e) { /* cut short: what was read stays */ }
        const deg = (a) => (Array.isArray(a) && a.length >= 3 ? a[0] + a[1] / 60 + a[2] / 3600 : NaN), lat = deg(gps[2]) * (gps[1] === 'S' ? -1 : 1), lng = deg(gps[4]) * (gps[3] === 'W' ? -1 : 1);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) out.place = { lat: +lat.toFixed(7), lng: +lng.toFixed(7), ...(Array.isArray(gps[6]) ? { alt: gps[6][0] * (gps[5] && gps[5][0] === 1 ? -1 : 1) } : {}) };
        return out;
    }
    const exifDate = (d) => (/^\d{4}-\d\d-\d\d/.test(d || '') ? d.slice(0, 10).replace(/-/g, ':') + ' ' + ((d.slice(11, 19) || '12:00') + ':00').slice(0, 8) : '');
    const isoDate = (d) => { if (/^\d{4}$/.test(d || '')) return d + '-01-01T12:00'; const m = /^(\d{4})[:-](\d\d)[:-](\d\d)(?:[ T](\d\d:\d\d))?/.exec(d || ''); return m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4] || '12:00'}` : ''; };
    /** A new archive with these fields only; '' when there is nothing to write. */
    function writeExif(f, orientation) {
        const text = (s) => [2, enc.encode(s + '\0')], rat = (...n) => [5, join(...n.map(([a, d]) => join(u32(a), u32(d))))];
        const main = [], sub = [], gps = [], date = exifDate(f && f.date);
        if (f && f.title) main.push([0x010e, ...text(f.title)]);
        if (orientation > 1 && orientation < 9) main.push([0x0112, 3, join(u16(orientation), u16(0)), 1]);
        if (date) { main.push([0x0132, ...text(date)]); sub.push([0x9003, ...text(date)]); }
        if (f && f.author) main.push([0x013b, ...text(f.author)]);
        if (f && f.copyright) main.push([0x8298, ...text(f.copyright)]);
        if (f && f.place) {
            const dms = (x) => { x = Math.abs(x); let s = Math.round(x * 36e6); const d = Math.floor(s / 36e6); s -= d * 36e6; const m = Math.floor(s / 6e5); return rat([d, 1], [m, 1], [s - m * 6e5, 10000]); };
            gps.push([0, 1, new Uint8Array([2, 3, 0, 0]), 4], [1, ...text(f.place.lat < 0 ? 'S' : 'N')], [2, ...dms(f.place.lat)], [3, ...text(f.place.lng < 0 ? 'W' : 'E')], [4, ...dms(f.place.lng)]);
            if (Number.isFinite(f.place.alt)) gps.push([5, 1, new Uint8Array([f.place.alt < 0 ? 1 : 0, 0, 0, 0]), 1], [6, ...rat([Math.round(Math.abs(f.place.alt) * 100), 100])]);
        }
        if (!main.length && !sub.length && !gps.length) return null;
        const len = (d) => 2 + d.length * 12 + 4 + d.reduce((n, [, , data]) => n + (data.length > 4 ? data.length + data.length % 2 : 0), 0);
        const ifd = (d, at) => {
            let far = at + 2 + d.length * 12 + 4; const rows = [], more = [];
            for (const [tag, type, data, count] of d.sort((a, b) => a[0] - b[0])) {
                const big = data.length > 4;
                rows.push(join(u16(tag), u16(type), u32(count || data.length / SIZE[type]), big ? u32(far) : join(data, new Uint8Array(4 - data.length))));
                if (big) { more.push(data, new Uint8Array(data.length % 2)); far += data.length + data.length % 2; }
            }
            return join(u16(d.length), ...rows, u32(0), ...more);
        };
        const extra = (sub.length ? 1 : 0) + (gps.length ? 1 : 0), subAt = 8 + len(main) + extra * 12, gpsAt = subAt + (sub.length ? len(sub) : 0);
        if (sub.length) main.push([0x8769, 4, u32(subAt)]);
        if (gps.length) main.push([0x8825, 4, u32(gpsAt)]);
        return join(enc.encode('MM\0*'), u32(8), ifd(main, 8), ...(sub.length ? [ifd(sub, subAt)] : []), ...(gps.length ? [ifd(gps, gpsAt)] : []));
    }
    /* ---------- XMP: the same things again, as XML ---------- */
    function readXmp(s) {
        const out = {}, get = (k, name) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>|\\s${name}="([^"]*)"`).exec(s), t = m && tidy((m[1] || m[2] || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')); if (t && out[k] === undefined) out[k] = t; };
        for (const [k, n] of [['title', 'dc:title'], ['author', 'dc:creator'], ['copyright', 'dc:rights'], ['comment', 'dc:description'], ['keywords', 'dc:subject'], ['date', 'photoshop:DateCreated'], ['date', 'exif:DateTimeOriginal'], ['created', 'xmp:CreateDate'], ['changed', 'xmp:ModifyDate'], ['software', 'xmp:CreatorTool'], ['company', 'pdf:Producer'], ['city', 'photoshop:City'], ['imageId', 'xmpMM:DocumentID']]) get(k, n);
        const xy = (n) => { const m = new RegExp(`exif:GPS${n}(?:="|>)(\\d+),([\\d.]+)(?:,([\\d.]+))?([NSEW])`).exec(s); return m ? (+m[1] + m[2] / 60 + (m[3] || 0) / 3600) * (/[SW]/.test(m[4]) ? -1 : 1) : NaN; };
        if (Number.isFinite(xy('Latitude')) && Number.isFinite(xy('Longitude'))) out.place = { lat: xy('Latitude'), lng: xy('Longitude') };
        out.xmp = s.length;
        return out;
    }

    /* ---------- pictures: { info, build(exif) -> bytes } ---------- */
    function jpeg(b) {
        const keep = [], info = [], v = view(b);
        let at = 2;
        while (at + 4 <= b.length && b[at] === 0xff) {
            const m = b[at + 1]; if (m === 0xff) { at++; continue; }
            if (m === 0xd9) break;
            const len = v.getUint16(at + 2), end = at + 2 + len, body = b.subarray(at + 4, end);
            if (len < 2 || end > b.length) throw new Error('broken');
            const app = m >= 0xe0 && m <= 0xef, icc = m === 0xe2 && is(body, 0, 'ICC_PROFILE\0');
            if (m === 0xe1 && is(body, 0, 'Exif\0\0')) info.push(readExif(body));
            else if (m === 0xe1 && is(body, 0, 'http://ns.adobe.com/xap/')) info.push(readXmp(utf.decode(body)));
            else if (m === 0xfe) info.push({ comment: tidy(utf.decode(body)) });
            else if (m === 0xed) info.push({ iptc: body.length });
            else if (m === 0xeb) info.push({ c2pa: body.length });
            else if (app && !icc && m !== 0xe0 && m !== 0xee) info.push({ other: body.length });
            if (!((app && !icc && m !== 0xe0 && m !== 0xee) || m === 0xfe)) keep.push(m === 0xe0 && is(body, 0, 'JFIF\0') ? join(new Uint8Array([0xff, 0xe0, 0, 16]), body.subarray(0, 12), new Uint8Array(2)) : m === 0xe0 ? new Uint8Array(0) : b.subarray(at, end));   // the JFIF header may hold a small copy of the picture
            at = end;
            if (m === 0xda) {   // the picture itself, up to the next marker
                const from = at;
                while (at + 1 < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7))) at++;
                if (at + 1 >= b.length) at = b.length;
                keep.push(b.subarray(from, at));
            }
        }
        const rest = b.length - at - 2;   // after the end: the video of a "motion photo", other copies
        if (rest > 0) info.push({ tail: rest });
        return { info, build: (exif) => join(b.subarray(0, 2), ...(exif ? [join(new Uint8Array([0xff, 0xe1]), u16(exif.length + 8), enc.encode('Exif\0\0'), exif)] : []), ...keep, new Uint8Array([0xff, 0xd9])) };
    }
    let table = null;
    const crc = (b) => { table ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; }); let c = -1; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
    const inflate = async (b) => { try { return utf.decode(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch (e) { return ''; } };
    const PNG_KEEP = new Set('IHDR PLTE IDAT IEND tRNS cHRM gAMA iCCP sBIT sRGB cICP mDCV mDCv cLLI cLLi bKGD hIST pHYs sPLT acTL fcTL fdAT'.split(' '));
    async function png(b) {
        const keep = [], info = [], v = view(b);
        let at = 8;
        for (let name = ''; at + 12 <= b.length && name !== 'IEND';) {
            const len = v.getUint32(at), end = at + 12 + len; name = latin(b.subarray(at + 4, at + 8));
            if (end > b.length) throw new Error('broken');
            const body = b.subarray(at + 8, end - 4), nul = body.indexOf(0), key = nul > 0 ? latin(body.subarray(0, nul)) : '';
            if (name === 'eXIf') info.push(readExif(body));
            else if (name === 'tIME') info.push({ changed: `${v.getUint16(at + 8)}-${String(body[2]).padStart(2, '0')}-${String(body[3]).padStart(2, '0')}` });
            else if (/^[tiz]..t$/i.test(name) && key) {
                let text = '';
                if (name === 'tEXt') text = latin(body.subarray(nul + 1)); else if (name === 'zTXt') text = await inflate(body.subarray(nul + 2));
                else { let p = nul + 3; p = body.indexOf(0, p) + 1; p = body.indexOf(0, p) + 1; text = body[nul + 1] ? await inflate(body.subarray(p)) : utf.decode(body.subarray(p)); }
                const k = { Title: 'title', Author: 'author', Copyright: 'copyright', Description: 'comment', Comment: 'comment', Software: 'software', 'Creation Time': 'date' }[key];
                info.push(key === 'XML:com.adobe.xmp' ? readXmp(text) : { [k || 'text:' + key]: tidy(text) });
            } else if (!PNG_KEEP.has(name)) info.push(name === 'caBX' ? { c2pa: len } : { other: len });
            if (PNG_KEEP.has(name)) keep.push(b.subarray(at, end));
            at = end;
        }
        if (at < b.length) info.push({ tail: b.length - at });
        const chunk = (name, data) => { const x = join(enc.encode(name), data); return join(u32(data.length), x, u32(crc(x))); };
        return { info, build: (exif, f) => {
            const text = f ? [['Title', f.title], ['Author', f.author], ['Copyright', f.copyright]].filter(([, x]) => x).map(([k, x]) => chunk('iTXt', join(enc.encode(k + '\0\0\0\0\0'), enc.encode(x)))) : [];
            return join(b.subarray(0, 8), keep[0], ...(exif ? [chunk('eXIf', exif)] : []), ...text, ...keep.slice(1));
        } };
    }
    function webp(b) {
        const keep = [], info = [], v = view(b), end = Math.min(b.length, v.getUint32(4, true) + 8);
        for (let at = 12; at + 8 <= end;) {
            const name = latin(b.subarray(at, at + 4)), len = v.getUint32(at + 4, true), next = at + 8 + len + len % 2, body = b.subarray(at + 8, at + 8 + len);
            if (name === 'EXIF') info.push(readExif(body)); else if (name === 'XMP ') info.push(readXmp(utf.decode(body)));
            else if (['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ANIM', 'ANMF', 'ICCP'].includes(name)) keep.push([name, body]); else info.push({ other: len });
            at = next;
        }
        if (b.length > end) info.push({ tail: b.length - end });
        const chunk = (name, d) => join(enc.encode(name), u32(d.length, true), d, new Uint8Array(d.length % 2));
        return { info, build: (exif) => {
            const list = keep.map(([n, d]) => [n, d.slice()]);
            if (exif && list[0][0] !== 'VP8X') {   // the simple form has no room for anything else: the longer one needs the size of the picture
                const [n, d] = list[0], x = view(d), bits = n === 'VP8L' ? x.getUint32(1, true) : 0, w = n === 'VP8L' ? (bits & 0x3fff) : (x.getUint16(6, true) & 0x3fff) - 1, h = n === 'VP8L' ? (bits >>> 14 & 0x3fff) : (x.getUint16(8, true) & 0x3fff) - 1;
                list.unshift(['VP8X', new Uint8Array([n === 'VP8L' && bits >>> 28 & 1 ? 16 : 0, 0, 0, 0, w & 255, w >> 8, 0, h & 255, h >> 8, 0])]);
            }
            if (list[0][0] === 'VP8X') list[0][1][0] = list[0][1][0] & ~12 | (exif ? 8 : 0);
            const all = join(enc.encode('WEBP'), ...list.map(([n, d]) => chunk(n, d)), ...(exif ? [chunk('EXIF', exif)] : []));
            return join(enc.encode('RIFF'), u32(all.length, true), all);
        } };
    }
    function gif(b) {
        const keep = [], info = [];
        const colours = (flags) => (flags & 128 ? 3 * 2 ** ((flags & 7) + 1) : 0), blocks = (at) => { while (b[at]) at += b[at] + 1; return at + 1; };
        let at = 13 + colours(b[10]); keep.push(b.subarray(0, at));
        while (at < b.length && b[at] !== 0x3b) {
            const from = at;
            if (b[at] === 0x2c) at = blocks(at + 10 + colours(b[at + 9]) + 1);
            else if (b[at] === 0x21) {
                const kind = b[at + 1]; at = blocks(at + 2);
                if (kind === 0xfe) { info.push({ comment: tidy(utf.decode(b.subarray(from + 3, at - 1))) }); continue; }
                if (kind === 0xff && !is(b, from + 3, 'NETSCAPE') && !is(b, from + 3, 'ANIMEXTS')) { info.push(is(b, from + 3, 'XMP Data') ? readXmp(utf.decode(b.subarray(from + 14, at))) : { other: at - from }); continue; }
            } else throw new Error('broken');
            keep.push(b.subarray(from, at));
        }
        if (at + 1 < b.length) info.push({ tail: b.length - at - 1 });
        return { info, build: () => join(...keep, new Uint8Array([0x3b])) };
    }
    /** HEIC and AVIF: the places of every part are written in a table, so the hidden parts are emptied where they are. */
    function heic(b) {
        const v = view(b), info = [], spots = [], types = new Map();
        const boxes = (from, to, fn) => { for (let at = from; at + 8 <= to;) { let n = v.getUint32(at), h = 8; if (n === 1) { n = Number(v.getBigUint64(at + 8)); h = 16; } if (!n) n = to - at; if (n < h || at + n > to) return; fn(latin(b.subarray(at + 4, at + 8)), at + h, at + n); at += n; } };
        boxes(0, b.length, (name, from, to) => {
            if (name === 'uuid' || name === 'free' || name === 'skip') return;
            if (name === 'meta') boxes(from + 4, to, (n2, f2, t2) => {
                if (n2 === 'iinf') boxes(f2 + (b[f2] ? 8 : 6), t2, (n3, f3, t3) => { if (n3 !== 'infe' || b[f3] < 2) return; const wide = b[f3] > 2, p = f3 + (wide ? 10 : 8); types.set(wide ? v.getUint32(f3 + 4) : v.getUint16(f3 + 4), [latin(b.subarray(p, p + 4)), latin(b.subarray(p + 4, t3))]); });
            });
        });
        boxes(0, b.length, (name, from, to) => name === 'meta' && boxes(from + 4, to, (n2, f2) => {
            if (n2 !== 'iloc') return;
            const ver = b[f2], a = b[f2 + 4], c = b[f2 + 5], size = [a >> 4, a & 15, c >> 4, ver ? c & 15 : 0]; let p = f2 + 6;
            const num = (n) => { const x = n === 8 ? Number(v.getBigUint64(p)) : n === 4 ? v.getUint32(p) : n === 2 ? v.getUint16(p) : 0; p += n; return x; };
            for (let count = num(ver < 2 ? 2 : 4); count--;) {
                const id = num(ver < 2 ? 2 : 4), how = ver ? num(2) & 15 : 0; num(2);
                const base = num(size[2]), parts = Array.from({ length: num(2) }, () => { num(size[3]); return [base + num(size[0]), num(size[1])]; }), [type, more] = types.get(id) || [''];
                if (how || !parts.length || (type !== 'Exif' && !(type === 'mime' && /xml|c2pa/i.test(more)))) continue;
                if (parts.length > 1 || parts[0][0] + parts[0][1] > b.length) throw new Error('broken');
                spots.push([type, ...parts[0]]);
            }
        }));
        for (const [type, at, n] of spots) info.push(type === 'Exif' ? readExif(b.subarray(at + 4 + v.getUint32(at), at + n)) : readXmp(utf.decode(b.subarray(at, at + n))));
        const room = Math.max(0, ...spots.filter(([t]) => t === 'Exif').map(([, , n]) => n - 10));
        return { info, room, build: (exif) => {
            const o = b.slice(), empty = join(enc.encode('MM\0*'), u32(8), u16(0), u32(0));
            for (const [type, at, n] of spots) {
                o.fill(type === 'Exif' ? 0 : 32, at, at + n);
                if (type !== 'Exif') continue;
                const x = exif && exif.length + 10 <= n ? exif : empty;
                if (x.length + 10 <= n) { o.set(join(u32(6), enc.encode('Exif\0\0'), x), at); if (x === exif) exif = null; }
            }
            if (exif) throw new Error('room');
            return o;
        } };
    }

    /* ---------- sound ---------- */
    const ID3 = { TIT2: 'title', TPE1: 'author', TALB: 'album', TYER: 'date', TDRC: 'date', TCOP: 'copyright', TCON: 'genre', TENC: 'software', TSSE: 'software', TT2: 'title', TP1: 'author', TAL: 'album', TYE: 'date', COMM: 'comment', TPE2: 'author2', TCOM: 'author2' };
    function mp3(b) {
        const info = [], v = view(b); let from = 0, to = b.length;
        const synch = (at) => b[at] << 21 | b[at + 1] << 14 | b[at + 2] << 7 | b[at + 3];
        while (is(b, from, 'ID3')) {
            const ver = b[from + 3], end = from + 10 + synch(from + 6), old = ver === 2, head = old ? 6 : 10, out = {};
            for (let at = from + 10; at + head < end && b[at];) {
                const id = latin(b.subarray(at, at + (old ? 3 : 4))), n = old ? b[at + 3] << 16 | b[at + 4] << 8 | b[at + 5] : ver === 4 ? synch(at + 4) : v.getUint32(at + 4), d = b.subarray(at + head, Math.min(end, at + head + n));
                if (/^(APIC|PIC)$/.test(id)) out.cover = d.length;
                else if (/^(PRIV|UFID|GEOB|TXXX|WXXX|POPM|PCNT|W...)$/.test(id)) out.other = (out.other || 0) + d.length;
                else if (ID3[id] && d.length > 1) { let t = d.subarray(1); if (id === 'COMM') t = t.subarray(3); const x = tidy((d[0] === 1 ? new TextDecoder(t[0] === 0xfe ? 'utf-16be' : 'utf-16le') : d[0] === 2 ? new TextDecoder('utf-16be') : d[0] === 3 ? utf : { decode: latin }).decode(t).replace(/^\ufeff/, '')); if (x && out[ID3[id]] === undefined) out[ID3[id]] = x; }
                if (n <= 0) break;
                at += head + n;
            }
            info.push(out); from = Math.min(b.length, end);
        }
        for (let more = true; more;) {
            more = false;
            if (to - 128 >= from && is(b, to - 128, 'TAG')) { const t = (a, n) => tidy(latin(b.subarray(to - 128 + a, to - 128 + a + n))); const o = {}; for (const [k, a, n] of [['title', 3, 30], ['author', 33, 30], ['album', 63, 30], ['date', 93, 4], ['comment', 97, 28]]) if (t(a, n)) o[k] = t(a, n); info.push(o); to -= 128; more = true; }
            if (to - 32 >= from && is(b, to - 32, 'APETAGEX')) { const n = v.getUint32(to - 20, true) + (v.getUint32(to - 12, true) >>> 31 ? 32 : 0); if (n >= 32 && to - n >= from) { info.push({ other: n }); to -= n; more = true; } }
        }
        return { info, build: (exif, f) => {
            const frame = (id, s) => { const d = join(new Uint8Array([1, 0xff, 0xfe]), new Uint8Array(Uint16Array.from([...s].join('').split('').map((c) => c.charCodeAt(0))).buffer)); return join(enc.encode(id), u32(d.length), new Uint8Array(2), d); };
            const tags = f ? join(...[['TIT2', f.title], ['TPE1', f.author], ['TCOP', f.copyright], ['TYER', (f.date || '').slice(0, 4)]].filter(([, x]) => x).map(([k, x]) => frame(k, x))) : [], n = tags.length;
            return join(n ? join(enc.encode('ID3\x03\0\0'), new Uint8Array([n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]), tags) : [], b.subarray(from, to));
        } };
    }
    function flac(b) {
        const keep = [], info = [], v = view(b); let at = 4;
        for (let last = false; !last && at + 4 <= b.length;) {
            last = b[at] > 127; const type = b[at] & 127, n = b[at + 1] << 16 | b[at + 2] << 8 | b[at + 3], d = b.subarray(at + 4, at + 4 + n);
            if (type === 4) {
                const x = view(d), out = {}; let p = 4 + x.getUint32(0, true);
                for (let c = x.getUint32(p, true), i = (p += 4, 0); i < c && p + 4 <= d.length; i++) { const l = x.getUint32(p, true), s = utf.decode(d.subarray(p + 4, p + 4 + l)), eq = s.indexOf('='), k = { TITLE: 'title', ARTIST: 'author', ALBUM: 'album', DATE: 'date', COPYRIGHT: 'copyright', GENRE: 'genre', COMMENT: 'comment', DESCRIPTION: 'comment', ENCODER: 'software' }[s.slice(0, eq).toUpperCase()]; if (k) out[k] ??= s.slice(eq + 1); else out.other = (out.other || 0) + l; p += 4 + l; }
                info.push(out);
            } else if (type === 6) info.push({ cover: n }); else if (type === 2 || type > 6) info.push({ other: n }); else if (type !== 1) keep.push([type, d]);
            at += 4 + n;
        }
        const audio = b.subarray(at);
        return { info, build: (exif, f) => {
            const list = keep.slice(), said = f ? [['TITLE', f.title], ['ARTIST', f.author], ['COPYRIGHT', f.copyright], ['DATE', (f.date || '').slice(0, 10)]].filter(([, x]) => x).map(([k, x]) => enc.encode(k + '=' + x)) : [];
            if (said.length) list.push([4, join(u32(0, true), u32(said.length, true), ...said.flatMap((s) => [u32(s.length, true), s]))]);
            return join(b.subarray(0, 4), ...list.map(([t, d], i) => join(new Uint8Array([t | (i === list.length - 1 ? 128 : 0), d.length >> 16, d.length >> 8 & 255, d.length & 255]), d)), audio);
        } };
    }

    /* ---------- video: MP4, MOV, M4A. The parts are emptied where they are, so the rest does not move; a long video is not read whole ---------- */
    async function movie(blob) {
        const info = [], cuts = [], bytes = async (a, z) => new Uint8Array(await blob.slice(a, z).arrayBuffer());
        let warn = '';
        for (let at = 0; at + 8 <= blob.size;) {
            const h = await bytes(at, at + 16), v = view(h); let n = v.getUint32(0), head = 8; const name = latin(h.subarray(4, 8));
            if (n === 1) { n = Number(v.getBigUint64(8)); head = 16; } if (!n) n = blob.size - at;
            if (n < head) throw new Error('broken');
            if (name === 'uuid' || name === 'meta' || name === 'udta') { const d = await bytes(at, at + Math.min(n, 1 << 24)); if (name === 'uuid' && utf.decode(d).includes('xmpmeta')) info.push(readXmp(utf.decode(d))); else info.push({ other: n }); cuts.push([at, n, null]); }
            if (name === 'moov' || name === 'moof') {
                if (n > 1 << 28) throw new Error('big');
                const d = await bytes(at, at + n), x = view(d); let changed = false;
                const walk = (from, to) => {
                    for (let p = from; p + 8 <= to;) {
                        const l = x.getUint32(p), id = latin(d.subarray(p + 4, p + 8)); if (l < 8 || p + l > to) return;
                        if (['trak', 'mdia', 'traf', 'edts'].includes(id)) walk(p + 8, p + l);
                        else if (['mvhd', 'tkhd', 'mdhd'].includes(id)) {
                            const long = d[p + 8] === 1, t = long ? Number(x.getBigUint64(p + 12)) : x.getUint32(p + 12);
                            if (t) { if (id === 'mvhd') info.push({ date: new Date((t - 2082844800) * 1000).toISOString().slice(0, 16) }); else info.push({ dates: 1 }); }
                            const z = long ? 16 : 8; if (d.subarray(p + 12, p + 12 + z).some(Boolean)) { d.fill(0, p + 12, p + 12 + z); changed = true; }
                        } else if (id === 'hdlr') { if (['meta', 'mdta', 'tmcd', 'gpmd', 'camm'].includes(latin(d.subarray(p + 16, p + 20)))) warn = 'track'; }
                        else if (['udta', 'meta', 'uuid'].includes(id)) {
                            const raw = d.subarray(p + 8, p + l), text = latin(raw), iso = /([+-]\d{1,2}(?:\.\d+))([+-]\d{1,3}(?:\.\d+))([+-]\d+(?:\.\d+)?)?\//.exec(text), o = {};
                            if (iso) o.place = { lat: +iso[1], lng: +iso[2], ...(iso[3] ? { alt: +iso[3] } : {}) };
                            for (const [k, tag] of [['title', '\xa9nam'], ['author', '\xa9ART'], ['album', '\xa9alb'], ['date', '\xa9day'], ['comment', '\xa9cmt'], ['software', '\xa9too'], ['maker', '\xa9mak'], ['model', '\xa9mod'], ['software', '\xa9swr'], ['copyright', 'cprt']]) {
                                const i = text.indexOf(tag); if (i < 4) continue;
                                const size = view(raw).getUint32(i - 4), inner = raw.subarray(i + 4, i - 4 + size), t = tidy(utf.decode(is(inner, 4, 'data') ? inner.subarray(16) : inner.subarray(4))); if (t && o[k] === undefined) o[k] = t;
                            }
                            if (text.includes('covr')) o.cover = raw.length;
                            const apple = /com\.apple\.quicktime\.(make|model|software)/.test(text); if (apple && !o.model) o.model = 'Apple';
                            info.push(Object.keys(o).length ? o : { other: l });
                            d.set(enc.encode('free'), p + 4); d.fill(0, p + 8, p + l); changed = true;
                        }
                        p += l;
                    }
                };
                walk(8, n);
                if (changed) cuts.push([at, n, d]);
            }
            at += n;
        }
        return { info, warn, build: () => {
            const parts = []; let at = 0;
            for (const [from, n, d] of cuts) { parts.push(blob.slice(at, from)); if (d) parts.push(d); else parts.push(blob.slice(from, from + 4), enc.encode('free'), new Uint8Array(n - 8)); at = from + n; }
            parts.push(blob.slice(at)); return new Blob(parts, { type: blob.type });
        } };
    }

    /* ---------- documents: they need a library, loaded only when one is chosen ---------- */
    const picture = async (b) => (is(b, 0, '\xff\xd8') ? jpeg(b) : is(b, 0, '\x89PNG') ? png(b) : is(b, 0, 'RIFF') && is(b, 8, 'WEBP') ? webp(b) : null);
    /** The pictures inside a document carry their own data: the same cleaning, with the way they are turned. */
    const inner = async (b) => { try { const p = await picture(b); return p && p.info.length ? p.build(writeExif(null, Math.max(0, ...p.info.map((i) => i.orientation || 0)))) : null; } catch (e) { return null; } };
    const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    async function office(blob, lib) {
        const zip = await (await lib('jszip')).loadAsync(await blob.arrayBuffer()), info = [], names = Object.keys(zip.files), odf = !!zip.files['meta.xml'] && !!zip.files.mimetype, text = (n) => zip.files[n].async('string');
        if (!odf && !zip.files['[Content_Types].xml']) throw new Error('type');
        const pick = (s, list) => { const o = {}; for (const [k, n] of list) { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([^<]+)</${n}>`).exec(s), t = m && tidy(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')); if (t) o[k] ??= t; } if (Object.keys(o).length) info.push(o); };
        const WHO = /(\s(?:w|w15|w16cid|p15|p188)?:?(?:author|displayName|userId|providerId|initials|lastEditedBy)=")([^"]*)"/g;
        let people = new Set(), inside = 0;
        for (const n of names) {
            if (n === 'docProps/core.xml') pick(await text(n), [['title', 'dc:title'], ['author', 'dc:creator'], ['editor', 'cp:lastModifiedBy'], ['keywords', 'cp:keywords'], ['comment', 'dc:description'], ['date', 'dcterms:created'], ['changed', 'dcterms:modified'], ['revisions', 'cp:revision']]);
            else if (n === 'docProps/app.xml') pick(await text(n), [['company', 'Company'], ['manager', 'Manager'], ['software', 'Application'], ['minutes', 'TotalTime'], ['template', 'Template']]);
            else if (n === 'docProps/custom.xml') { if (/<property/.test(await text(n))) info.push({ other: 1 }); }
            else if (n === 'meta.xml' && odf) pick(await text(n), [['title', 'dc:title'], ['author', 'meta:initial-creator'], ['editor', 'dc:creator'], ['comment', 'dc:description'], ['keywords', 'meta:keyword'], ['date', 'meta:creation-date'], ['changed', 'dc:date'], ['software', 'meta:generator'], ['revisions', 'meta:editing-cycles']]);
            else if (/^(docProps\/|Thumbnails\/)thumbnail/i.test(n)) info.push({ thumb: true });
            else if (/\.xml$/.test(n) && /comment|people|person|document|footnotes|endnotes|header|footer|content|revision/i.test(n)) { const s = await text(n); for (const m of s.matchAll(WHO)) if (/author|displayName/.test(m[1]) && m[2] && m[2] !== 'Author') people.add(m[2]); for (const m of s.matchAll(/<(?:author|cmAuthor)(?:\s[^>]*?name="([^"]*)"[^>]*)?>(?:([^<]+)<\/author>)?/g)) if ((m[1] || m[2] || 'Author') !== 'Author') people.add(m[1] || m[2]); if (odf) for (const m of s.matchAll(/<dc:creator>([^<]+)</g)) if (m[1] !== 'Author') people.add(m[1]); }
            else if (/\.(jpe?g|png|webp)$/i.test(n) && await inner(await zip.files[n].async('uint8array'))) inside++;
        }
        if (people.size) info.push({ people: [...people].slice(0, 12).join(', ') });
        if (inside) info.push({ inside });
        return { info, build: async (exif, f) => {
            const out = new (await lib('jszip'))(), date = new Date(1980, 0, 1, 12), day = f && f.date ? `${f.date.slice(0, 16)}:00Z` : '', opt = (n) => ({ date, createFolders: false, compression: n === 'mimetype' ? 'STORE' : 'DEFLATE' });
            for (const n of names) {
                if (zip.files[n].dir) continue;
                const thumb = /^(docProps\/|Thumbnails\/)thumbnail/i.test(n); if (thumb) continue;
                let data = await zip.files[n].async('uint8array');
                if (n === 'docProps/core.xml') data = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${f && f.title ? `<dc:title>${xml(f.title)}</dc:title>` : ''}${f && f.author ? `<dc:creator>${xml(f.author)}</dc:creator>` : ''}${day ? `<dcterms:created xsi:type="dcterms:W3CDTF">${day}</dcterms:created>` : ''}</cp:coreProperties>`;
                else if (n === 'docProps/app.xml') data = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>';
                else if (n === 'docProps/custom.xml') data = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties"/>';
                else if (n === 'meta.xml' && odf) data = `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2"><office:meta>${f && f.title ? `<dc:title>${xml(f.title)}</dc:title>` : ''}${f && f.author ? `<meta:initial-creator>${xml(f.author)}</meta:initial-creator>` : ''}${day ? `<meta:creation-date>${day.slice(0, 19)}</meta:creation-date>` : ''}</office:meta></office:document-meta>`;
                else if (/\.(xml|rels)$/.test(n)) {
                    let s = utf.decode(data); const was = s;
                    if (n === '_rels/.rels' || n === 'META-INF/manifest.xml') s = s.replace(/<(?:Relationship|manifest:file-entry)\s[^>]*thumbnail[^>]*\/>/gi, '');
                    else if (!n.endsWith('.rels')) {
                        s = s.replace(WHO, '$1Author"').replace(/\sw:(?:rsid\w*|date)="[^"]*"/g, '').replace(/<w:rsids>[\s\S]*?<\/w:rsids>/g, '');
                        if (/comments?\d*\.xml$/i.test(n)) s = s.replace(/<author>[^<]*<\/author>/g, '<author>Author</author>');
                        if (/commentAuthors|authors/i.test(n)) s = s.replace(/(\s(?:name|initials)=")[^"]*"/g, '$1Author"');
                        if (odf && n === 'content.xml') s = s.replace(/<dc:creator>[^<]*<\/dc:creator>/g, '<dc:creator>Author</dc:creator>').replace(/<dc:date>[^<]*<\/dc:date>/g, '<dc:date>1980-01-01T12:00:00</dc:date>').replace(/<meta:creator-initials>[^<]*<\/meta:creator-initials>/g, '');
                    }
                    if (s !== was) data = s;
                } else if (/\.(jpe?g|png|webp)$/i.test(n)) data = await inner(data) || data;
                out.file(n, data, opt(n));
            }
            return new Uint8Array(await out.generateAsync({ type: 'arraybuffer' }));
        } };
    }
    async function pdf(blob, lib) {
        const L = await lib('pdf-lib'), open = async () => L.PDFDocument.load(await blob.arrayBuffer(), { updateMetadata: false }), N = (s) => L.PDFName.of(s);
        let doc; try { doc = await open(); } catch (e) { throw new Error(/encrypt/i.test(e.message) ? 'locked' : 'broken'); }
        const info = [], o = {}, say = (k, fn) => { try { const x = fn(); if (x) o[k] = tidy(x instanceof Date ? x.toISOString().slice(0, 16) : x); } catch (e) { /* badly written: it goes away all the same */ } };
        say('title', () => doc.getTitle()); say('author', () => doc.getAuthor()); say('comment', () => doc.getSubject()); say('keywords', () => doc.getKeywords()); say('software', () => doc.getCreator()); say('company', () => doc.getProducer()); say('date', () => doc.getCreationDate()); say('changed', () => doc.getModificationDate());
        if (Object.keys(o).length) info.push(o);
        const all = async (d, fix) => {
            let xmp = 0, inside = 0; const people = new Set(), extra = new Set();
            for (const [ref, x] of d.context.enumerateIndirectObjects()) {
                const dict = x instanceof L.PDFDict ? x : x.dict; if (!dict) continue;
                if (dict.get(N('Metadata'))) { xmp++; if (fix) { const m = dict.get(N('Metadata')); dict.delete(N('Metadata')); if (m instanceof L.PDFRef) extra.add(m); } }
                if (fix) for (const k of ['PieceInfo', 'LastModified']) dict.delete(N(k));
                if (dict.get(N('Subtype')) && dict.get(N('Rect')) && String(dict.get(N('Subtype'))) !== '/Widget') { const t = dict.lookup(N('T')); if (t && t.decodeText) people.add(t.decodeText()); if (fix) for (const k of ['T', 'M', 'CreationDate']) dict.delete(N(k)); }
                if (x.contents && String(dict.get(N('Filter'))).replace(/[[\] ]/g, '') === '/DCTDecode') { const c = await inner(x.contents); if (c) { inside++; if (fix) d.context.assign(ref, L.PDFRawStream.of(dict, c)); } }
            }
            for (const r of extra) d.context.delete(r);
            return { ...(xmp ? { xmp } : {}), ...(inside ? { inside } : {}), ...(people.size ? { people: [...people].join(', ') } : {}) };
        };
        const more = await all(doc, false); if (Object.keys(more).length) info.push(more);
        return { info, build: async (exif, f) => {
            const d = await open(), t = d.context.trailerInfo;
            await all(d, true);
            if (t.Info instanceof L.PDFRef) d.context.delete(t.Info); t.Info = undefined; t.ID = undefined;
            if (f && f.title) d.setTitle(f.title); if (f && f.author) d.setAuthor(f.author); if (f && f.date) d.setCreationDate(new Date(f.date + 'Z'));
            return d.save({ addDefaultPage: false, updateFieldAppearances: false });
        } };
    }

    /* ---------- one file ---------- */
    async function openFile(blob, lib) {
        const h = new Uint8Array(await blob.slice(0, 16).arrayBuffer()), all = async () => new Uint8Array(await blob.arrayBuffer()), ftyp = is(h, 4, 'ftyp') && latin(h.subarray(8, 12));
        if (is(h, 0, '\xff\xd8\xff')) return ['jpeg', jpeg(await all()), FIELDS];
        if (is(h, 0, '\x89PNG\r\n\x1a\n')) return ['png', await png(await all()), FIELDS];
        if (is(h, 0, 'RIFF') && is(h, 8, 'WEBP')) return ['webp', webp(await all()), FIELDS];
        if (is(h, 0, 'GIF8')) return ['gif', gif(await all()), []];
        if (ftyp && /^(hei|hev|mif1|msf1|avi)/.test(ftyp)) { const x = heic(await all()); return ['heic', x, x.room > 300 ? FIELDS : []]; }
        if (ftyp || is(h, 4, 'moov') || is(h, 4, 'mdat') || is(h, 4, 'wide')) return ['video', await movie(blob), []];
        if (is(h, 0, 'fLaC')) return ['flac', flac(await all()), FIELDS.slice(0, 4)];
        if (is(h, 0, 'ID3') || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return ['mp3', mp3(await all()), FIELDS.slice(0, 4)];
        if (is(h, 0, '%PDF')) return ['pdf', await pdf(blob, lib), ['title', 'author', 'date']];
        if (is(h, 0, 'PK\x03\x04')) return ['office', await office(blob, lib), ['title', 'author', 'date']];
        throw new Error('type');
    }
    const HOT = ['place', 'city', 'author', 'author2', 'editor', 'owner', 'serial', 'lensSerial', 'people', 'company', 'manager', 'computer', 'tail'];
    async function inspect(blob, lib) {
        const [type, x, can] = await openFile(blob, lib), seen = {};
        for (const i of x.info) for (const [k, v] of Object.entries(i)) if (v !== '' && v != null && seen[k] === undefined) seen[k] = v;
        const orientation = seen.orientation; delete seen.orientation;
        const fields = { title: seen.title || '', author: seen.author || '', copyright: seen.copyright || '', date: isoDate(seen.date || seen.changed), place: seen.place || null };
        return { type, can, warn: x.warn || '', orientation, fields, found: Object.entries(seen).map(([k, v]) => ({ k, v, hot: HOT.includes(k) })) };
    }
    async function rewrite(blob, f, lib) {
        const [, x] = await openFile(blob, lib), turned = Math.max(0, ...x.info.map((i) => i.orientation || 0));
        const out = await x.build(writeExif(f, turned), f);
        return out instanceof Blob ? out : new Blob([out], { type: blob.type });
    }
    const api = { inspect, rewrite };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    /* ---------- the page ---------- */
    const root = document.getElementById('tool-metadati');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { pick: 'Scegli i file', drop: 'oppure trascinali qui', kinds: 'Foto (JPEG, PNG, WebP, GIF, HEIC, AVIF), PDF, Word, Excel, PowerPoint, LibreOffice, video MP4 e MOV, MP3, M4A e FLAC.', work: 'Un momento…', none: 'Nessun dato nascosto trovato.', clean: 'Togli tutto', cleanAll: 'Togli tutto da tutti', edit: 'Modifica', write: 'Salva con questi dati', drop1: 'Togli dalla lista',
        done: 'Fatto: riletto il file nuovo, non è rimasto niente.', left: 'Fatto. Resta solo:', saved: 'Fatto: il file nuovo contiene solo questi dati.', get: 'Scarica', name: 'Il nome del file resta uguale: se dice qualcosa di te, cambialo.', map: 'Vedi sulla mappa', editHint: 'Tutto il resto viene tolto. Un campo vuoto non viene scritto.', noEdit: 'In questo formato si può solo togliere.', bad: 'Scrivi due numeri, per esempio 45.4642, 9.19',
        fields: { title: 'Titolo', author: 'Autore', copyright: 'Copyright', date: 'Data', place: 'Luogo (coordinate o link di una mappa)' }, bytes: 'dati', yes: 'sì',
        track: 'Questo video ha una traccia di dati (per esempio il percorso GPS di una videocamera) che qui non si può togliere.',
        err: { type: 'Non conosco questo tipo di file.', broken: 'Il file è rovinato o ha una forma che non conosco: non l\'ho toccato.', locked: 'Il PDF è protetto da password: togli prima la password.', big: 'Il file è troppo grande per questo dispositivo.', room: 'In questo file non c\'è spazio per questi dati: prova con testi più corti.', lib: 'Manca la connessione: serve una volta sola per aprire questo tipo di file.' },
        k: { title: 'Titolo', author: 'Autore', copyright: 'Copyright', date: 'Data', place: 'Luogo', maker: 'Marca', model: 'Modello', software: 'Programma', changed: 'Ultima modifica', created: 'Creato', digitized: 'Digitalizzato', comment: 'Commento', keywords: 'Parole chiave', exposure: 'Esposizione (s)', aperture: 'Diaframma', iso: 'ISO', focal: 'Focale (mm)', owner: 'Proprietario', serial: 'Numero di serie', lens: 'Obiettivo', lensSerial: 'Serie dell\'obiettivo', imageId: 'Codice unico', makerNote: 'Note della marca', computer: 'Computer', thumb: 'Anteprima nascosta', xmp: 'Dati XMP', iptc: 'Dati IPTC', c2pa: 'Certificato di origine (C2PA)', other: 'Altri dati', tail: 'Dati dopo la fine (per esempio il video di una foto animata)', city: 'Città', company: 'Azienda o programma', manager: 'Responsabile', editor: 'Modificato da', revisions: 'Revisioni', minutes: 'Minuti di lavoro', template: 'Modello usato', people: 'Nomi in commenti e revisioni', inside: 'Immagini con dati propri', cover: 'Copertina', album: 'Album', genre: 'Genere', author2: 'Altri autori', dates: 'Date delle tracce' } }
        : { pick: 'Choose the files', drop: 'or drag them here', kinds: 'Photos (JPEG, PNG, WebP, GIF, HEIC, AVIF), PDF, Word, Excel, PowerPoint, LibreOffice, MP4 and MOV videos, MP3, M4A and FLAC.', work: 'One moment…', none: 'No hidden data found.', clean: 'Remove everything', cleanAll: 'Remove everything from all', edit: 'Edit', write: 'Save with these details', drop1: 'Take off the list',
        done: 'Done: the new file was read again and nothing is left.', left: 'Done. All that is left:', saved: 'Done: the new file holds only these details.', get: 'Download', name: 'The name of the file stays the same: if it says something about you, change it.', map: 'See on the map', editHint: 'Everything else is removed. An empty field is not written.', noEdit: 'In this format the data can only be removed.', bad: 'Write two numbers, for example 45.4642, 9.19',
        fields: { title: 'Title', author: 'Author', copyright: 'Copyright', date: 'Date', place: 'Place (coordinates or a map link)' }, bytes: 'data', yes: 'yes',
        track: 'This video has a track of data (for example the GPS path of a camera) that cannot be removed here.',
        err: { type: 'I do not know this kind of file.', broken: 'The file is damaged or has a form I do not know: I did not touch it.', locked: 'The PDF has a password: remove the password first.', big: 'The file is too big for this device.', room: 'This file has no room for these details: try shorter texts.', lib: 'No connection: it is needed once to open this kind of file.' },
        k: { title: 'Title', author: 'Author', copyright: 'Copyright', date: 'Date', place: 'Place', maker: 'Brand', model: 'Model', software: 'Program', changed: 'Last change', created: 'Created', digitized: 'Digitized', comment: 'Comment', keywords: 'Keywords', exposure: 'Exposure (s)', aperture: 'Aperture', iso: 'ISO', focal: 'Focal length (mm)', owner: 'Owner', serial: 'Serial number', lens: 'Lens', lensSerial: 'Lens serial number', imageId: 'Unique code', makerNote: 'Notes of the brand', computer: 'Computer', thumb: 'Hidden preview', xmp: 'XMP data', iptc: 'IPTC data', c2pa: 'Certificate of origin (C2PA)', other: 'Other data', tail: 'Data after the end (for example the video of a motion photo)', city: 'City', company: 'Company or program', manager: 'Manager', editor: 'Edited by', revisions: 'Revisions', minutes: 'Minutes of work', template: 'Template used', people: 'Names in comments and revisions', inside: 'Pictures with data of their own', cover: 'Cover', album: 'Album', genre: 'Genre', author2: 'Other authors', dates: 'Dates of the tracks' } };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const size = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB');
    const libs = {}, LIB = { jszip: ['jszip.min.js?v=v3.10.1', 'JSZip'], 'pdf-lib': ['pdf-lib.min.js?v=v1.17.1', 'PDFLib'] };
    const lib = (n) => libs[n] ||= new Promise((ok, no) => { document.head.append(el('script', { src: '../js/vendor/' + LIB[n][0], onload: () => ok(window[LIB[n][1]]), onerror: () => { delete libs[n]; no(new Error('lib')); } })); });
    const say = (e) => T.err[e.message] || T.err.broken;
    const place = (p) => `${+p.lat.toFixed(6)}, ${+p.lng.toFixed(6)}`;
    const shown = ({ k, v }) => (k === 'place' ? place(v) + (v.alt !== undefined ? ` (${Math.round(v.alt)} m)` : '') : v === true ? T.yes : ['makerNote', 'xmp', 'iptc', 'c2pa', 'other', 'tail', 'cover'].includes(k) ? (v > 1 ? size(v) : T.yes) : k === 'exposure' && v > 0 && v < 1 ? '1/' + Math.round(1 / v) : typeof v === 'number' ? String(+v.toFixed(2)) : String(v).slice(0, 400).replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3'));
    const facts = (found) => el('dl', { className: 'mt-found' }, found.map((x) => el('div', { className: x.hot ? 'hot' : '' }, [el('dt', x.k.startsWith('text:') ? { textContent: x.k.slice(5), translate: false } : { textContent: T.k[x.k] || x.k }), el('dd', { translate: false }, [shown(x), ...(x.k === 'place' ? [' ', el('a', { href: `https://www.openstreetmap.org/?mlat=${x.v.lat}&mlon=${x.v.lng}#map=16/${x.v.lat}/${x.v.lng}`, target: '_blank', rel: 'noopener noreferrer', textContent: T.map, translate: true })] : [])])])));
    const jobs = [], list = el('ul', { className: 'mt-list' }), many = el('button', { type: 'button', className: 'btn', textContent: T.cleanAll, hidden: true });
    async function finish(job, fields) {
        job.out.replaceChildren(T.work);
        try {
            const blob = await rewrite(job.file, fields, lib), left = (await inspect(blob, lib)).found.filter((f) => !['thumb', 'inside'].includes(f.k));
            if (job.url) URL.revokeObjectURL(job.url);
            job.url = URL.createObjectURL(blob);
            const all = [el('p', { className: 'mt-ok', textContent: fields ? T.saved : left.length ? T.left : T.done })];
            if (fields || left.length) all.push(facts(left));
            job.out.replaceChildren(...all, el('a', { className: 'btn', href: job.url, download: job.file.name, textContent: T.get }), ' ', el('span', { className: 'hint', textContent: size(blob.size) }));
        } catch (e) { job.out.replaceChildren(el('p', { className: 'bad', textContent: say(e) })); }
    }
    function editor(job, x) {
        const typed = {}, bad = el('p', { className: 'bad' }); bad.setAttribute('role', 'alert');
        const form = el('form', { className: 'mt-edit', hidden: true, onsubmit: (e) => {
            e.preventDefault(); bad.textContent = '';
            const f = Object.fromEntries(x.can.map((k) => [k, typed[k].value.trim()]));
            if (f.place) { const p = window.VBMappe.coords(f.place); if (!p) { bad.textContent = T.bad; typed.place.focus(); return; } f.place = x.fields.place && place(x.fields.place) === f.place ? x.fields.place : p; } else f.place = null;
            finish(job, f);
        } }, [...x.can.map((k) => el('label', { className: 'md-field' }, [el('span', { textContent: T.fields[k] }), typed[k] = el('input', { className: 'input', type: k === 'date' ? 'datetime-local' : 'text', maxLength: k === 'place' ? 500 : 200, value: k === 'place' ? (x.fields.place ? place(x.fields.place) : '') : x.fields[k] })])), el('p', { className: 'hint', textContent: T.editHint }), bad, el('button', { className: 'btn', textContent: T.write })]);
        return form;
    }
    async function read(job) {
        try {
            const x = await inspect(job.file, lib), form = x.can.length ? editor(job, x) : null;
            job.ok = true;
            job.body.replaceChildren(...(x.found.length ? [facts(x.found)] : [el('p', { className: 'mt-ok', textContent: T.none })]), ...(x.warn ? [el('p', { className: 'bad', textContent: T[x.warn] })] : []),
                el('div', { className: 'mt-btns' }, [el('button', { type: 'button', className: 'btn', textContent: T.clean, onclick: () => finish(job, null) }), form ? el('button', { type: 'button', className: 'btn ghost', textContent: T.edit, ariaExpanded: 'false', onclick: (e) => { form.hidden = !form.hidden; e.currentTarget.ariaExpanded = String(!form.hidden); if (!form.hidden) form.querySelector('input').focus(); } }) : el('span', { className: 'hint', textContent: T.noEdit })]), ...(form ? [form] : []), job.out);
        } catch (e) { job.body.replaceChildren(el('p', { className: 'bad', textContent: say(e) })); }
        many.hidden = jobs.filter((j) => j.ok).length < 2;
    }
    let turn = Promise.resolve();   // one at a time: a phone has little memory
    function add(files) {
        for (const file of files) {
            const job = { file, body: el('div', { textContent: T.work }), out: el('div', { className: 'mt-out' }) };
            job.out.setAttribute('role', 'status');
            const row = el('li', {}, [el('div', { className: 'mt-head' }, [el('b', { textContent: file.name, translate: false }), el('span', { className: 'hint', textContent: size(file.size) }), el('button', { type: 'button', className: 'btn small ghost', textContent: '✕', title: T.drop1, ariaLabel: T.drop1, onclick: () => { if (job.url) URL.revokeObjectURL(job.url); jobs.splice(jobs.indexOf(job), 1); row.remove(); many.hidden = jobs.filter((j) => j.ok).length < 2; } })]), job.body]);
            jobs.push(job); list.append(row);
            turn = turn.then(() => read(job));
        }
    }
    many.addEventListener('click', async () => { many.disabled = true; for (const j of jobs.filter((x) => x.ok)) await finish(j, null); many.disabled = false; });
    const file = el('input', { type: 'file', multiple: true, className: 'im-file' });
    const zone = el('label', { className: 'im-zone' }, [el('b', { textContent: T.pick }), ' ', el('span', { textContent: T.drop }), file]);
    file.addEventListener('change', () => { add([...file.files]); file.value = ''; });
    for (const e of ['dragover', 'dragleave', 'drop']) zone.addEventListener(e, (ev) => { ev.preventDefault(); zone.classList.toggle('over', e === 'dragover'); if (e === 'drop') add([...ev.dataTransfer.files]); });
    root.append(zone, el('p', { className: 'hint', textContent: T.kinds }), many, list, el('p', { className: 'hint', textContent: T.name }));
})();
