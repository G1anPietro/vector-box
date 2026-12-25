// public/js/scansiona.js — pages/scansiona.php: the camera looks for the QR of a room (inviteUrl() in js/spia/app.js) and opens its page.
// The browser reads the code by itself where it can (BarcodeDetector), elsewhere vendor/jsqr.js does. No camera: a photo is read the same way.

/** The page of a room from the text of a QR: "vergogna.html?room=ABCD", or null. Only the name of the page and the code are kept, so a QR never leads out of this site. */
function roomLink(text) {
    let u;
    try { u = new URL(String(text).trim()); } catch { return null; }
    const page = /^\/pages\/([a-z0-9_-]+\.(?:html|php))$/.exec(u.pathname), room = u.searchParams.get('room') || '';
    return page && /^https?:$/.test(u.protocol) && /^[A-Za-z0-9_-]{4,64}$/.test(room) ? `${page[1]}?room=${room}` : null;
}
if (typeof module !== 'undefined') module.exports = { roomLink };

(() => {
    'use strict';
    if (typeof document === 'undefined') return;   // loaded by the tests for roomLink only
    const video = document.getElementById('scan-video'), photo = document.getElementById('scan-photo'), jsqr = document.currentScript.dataset.jsqr;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    let stream = null, read = null, timer = 0, done = false, starting = false, left = false, room = null;

    const say = (which) => document.querySelectorAll('[data-msg]').forEach((p) => { p.hidden = p.dataset.msg !== which; });

    /** The function that finds a QR in the canvas: chosen once, the library is loaded only where it is needed. */
    async function reader() {
        if (window.BarcodeDetector && (await window.BarcodeDetector.getSupportedFormats().catch(() => [])).includes('qr_code')) {
            const d = new window.BarcodeDetector({ formats: ['qr_code'] });
            return async () => ((await d.detect(canvas))[0] || {}).rawValue;
        }
        await new Promise((ok, no) => { const s = document.createElement('script'); s.src = jsqr; s.onload = ok; s.onerror = no; document.head.append(s); });
        return async () => (window.jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) || {}).data;
    }

    /** The text of the QR in a picture (a video frame or a photo), made smaller first. */
    async function look(source, w, h, max) {
        read = read || reader();
        read.catch(() => { read = null; });   // the library did not arrive: the next try asks again
        const find = await read, k = Math.min(1, max / Math.max(w, h));
        canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        return find();
    }

    function open(text) {
        const to = roomLink(text);
        if (!to) { say('notroom'); return; }
        done = true; stop(); say('found');
        if (navigator.vibrate) navigator.vibrate(60);
        if (kept()) { room = to; history.back(); } else location.replace(to);   // our entry goes away first: Back from the room must not come here
    }

    function stop() {
        clearTimeout(timer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        stream = null; video.srcObject = null;
    }

    async function frame() {
        if (!stream || done) return;
        const text = video.videoWidth ? await look(video, video.videoWidth, video.videoHeight, 720).catch(() => null) : null;
        if (!stream || done) return;
        if (text) open(text);
        if (!done) timer = setTimeout(frame, 160);
    }

    /** Is our own history entry the current one? */
    const kept = () => !!(history.state && history.state.scan);

    async function start() {
        if (stream || starting || done || left || document.hidden) return;
        starting = true;
        try {
            const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
            stream = s;
            if (left || document.hidden) { stop(); starting = false; return; }   // the person went away while the camera was starting
            video.srcObject = s; await video.play();
            video.parentNode.classList.remove('off');
            if (!kept()) history.pushState({ scan: true }, '');
            say('look'); frame();
        } catch (e) {
            stop();
            if (left || document.hidden) { starting = false; return; }   // turned off by us, not a camera that does not work
            video.parentNode.classList.add('off');
            say(e && e.name === 'NotAllowedError' ? 'denied' : 'nocam');
        }
        starting = false;
        if (document.hidden) stop();
    }

    photo.addEventListener('change', async () => {
        const file = photo.files[0]; photo.value = '';
        if (!file) return;
        try {
            const img = await createImageBitmap(file), text = await look(img, img.width, img.height, 1400);
            if (text) open(text); else say('nophoto');
        } catch { say('nophoto'); }
    });
    // the camera is on only while the page is looked at; back from the room it starts again
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    // Off before the page changes, not while it changes: Firefox for Android kept its "the camera is on" notice in the next page. So Back first finds an
    // entry of ours, the camera goes off, and a moment later we really go back; a link turns it off as it is tapped. beforeunload is for the rest.
    window.addEventListener('popstate', () => {
        if (kept()) return;
        stop();
        if (room) location.replace(room); else setTimeout(() => (history.length > 2 ? history.back() : location.replace('giochi.php')), 300);   // opened by itself: nothing to go back to
    });
    document.addEventListener('click', (e) => { if (e.target.closest('a[href]')) stop(); });
    const leave = () => { left = true; stop(); };
    window.addEventListener('beforeunload', leave);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', (e) => { if (e.persisted) { done = left = false; say('wait'); start(); } });
    start();
})();
