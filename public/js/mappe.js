// js/mappe.js — what the pages with a map share. window.VBMappe = { tiles(headers), coords(text) }.
// tiles() -> a Leaflet layer with the pictures of api/mappa.php (OpenStreetMap, through this site); headers() = who is asking, {} for an account.
(function () {
    'use strict';
    function tiles(headers) {
        // Four at a time and again after "too many requests": a screen of map is twenty requests at once, and the web server counts them.
        const queue = [];
        let busy = 0;
        function next() {
            while (busy < 4 && queue.length) {
                const job = queue.shift();
                if (job.stop.signal.aborted) continue;
                busy++;
                load(job).finally(() => { busy--; next(); });
            }
        }
        async function load(job, tries = 0) {
            const { x, y, z } = job.at;
            try {
                const res = await fetch(`../api/mappa.php?z=${z}&x=${x}&y=${y}`, { headers: headers(), credentials: 'same-origin', signal: AbortSignal.any ? AbortSignal.any([job.stop.signal, AbortSignal.timeout(12000)]) : job.stop.signal });
                if (!res.ok) throw Object.assign(new Error(String(res.status)), { final: res.status !== 429 && res.status < 500 });
                const url = URL.createObjectURL(await res.blob());
                job.img.onload = () => { URL.revokeObjectURL(url); job.done(null, job.img); };
                job.img.onerror = () => { URL.revokeObjectURL(url); job.done(new Error('picture'), job.img); };
                job.img.src = url;
            } catch (e) {   // a weak network outdoors: again, a little later each time
                if (e.final || tries >= 5 || job.stop.signal.aborted) job.done(e, job.img);
                else { await new Promise((r) => setTimeout(r, (700 + Math.random() * 900) * (tries + 1))); if (!job.stop.signal.aborted) return load(job, tries + 1); }
            }
            return null;
        }
        return window.L.GridLayer.extend({
            createTile(at, done) {
                const img = document.createElement('img');
                img.alt = '';
                img.job = { at, img, done, stop: new AbortController() };
                queue.push(img.job);
                setTimeout(next, 0);
                return img;
            },
        });
    }
    /** "45.4642, 9.19", a link of Google Maps or OpenStreetMap -> { lat, lng } or null */
    function coords(s) {
        const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) || /[?&]mlat=(-?[\d.]+)&mlon=(-?[\d.]+)/.exec(s) || /(-?\d{1,2}(?:\.\d+)?)\s*[,;/ ]\s*(-?\d{1,3}(?:\.\d+)?)/.exec(s.replace(/^.*?(?:@|#map=[\d.]+\/|[?&](?:q|query|ll)=)/, ''));
        return m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180 ? { lat: +m[1], lng: +m[2] } : null;
    }
    const api = { tiles, coords };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.VBMappe = api;
})();
