// js/vero.js — True or made up?: a headline, you say if it really happened. The headlines are in js/vero-titoli.js (five languages).
// The rules (no DOM) are at the top and can be tested from Node.
(function (root) {
    'use strict';
    const ROUND = 10;

    /** The next round: n ids never seen; when the list is about to end, the ones left and then a new lap. Returns { ids, seen }. */
    function deal(all, seen, n, rng) {
        const rand = rng || Math.random;
        const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const fresh = mix(all.filter((id) => !seen.includes(id)));
        if (fresh.length >= n) return { ids: fresh.slice(0, n), seen: seen.filter((id) => all.includes(id)) };
        return { ids: [...fresh, ...mix(all.filter((id) => !fresh.includes(id)))].slice(0, n), seen: [] };
    }
    /** One answer: changes the saved record { seen, streak, long, best } and the round { right }. */
    function answer(rec, round, item, saysTrue) {
        const ok = saysTrue === !!item.u;
        if (!rec.seen.includes(item.id)) rec.seen.push(item.id);
        rec.streak = ok ? rec.streak + 1 : 0;
        rec.long = Math.max(rec.long, rec.streak);
        if (ok) round.right++;
        return ok;
    }
    /** The saved record, whatever is in the storage. */
    function record(raw) {
        let r = null;
        try { r = JSON.parse(raw); } catch (e) { /* damaged: from zero */ }
        const num = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
        r = r && typeof r === 'object' ? r : {};
        return { seen: Array.isArray(r.seen) ? r.seen.filter((x) => typeof x === 'string') : [], streak: num(r.streak), long: num(r.long), best: Math.min(ROUND, num(r.best)) };
    }

    const api = { ROUND, deal, answer, record };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Vero = api;
    VBI18N.add('it', {
        title: 'Vero o inventato? — Talvera · vector-box', desc: 'Una notizia assurda alla volta: è successa davvero o ce la siamo inventata? Gioco gratis, da soli o da leggere ad alta voce. Le vere hanno la fonte.',
        back: '← Giochi', h1: 'Vero o inventato?', new: 'Nuova', n: 'Notizia', right: 'Giuste', streak: 'Di fila', long: 'Record',
        yes: 'È successo', no: 'Inventato', next: 'Prossima', finish: 'Com\'è andata',
        help: 'Dieci notizie assurde: alcune sono successe davvero, altre no. Da tastiera: V vero, I inventato, Invio per andare avanti.',
        s_yes: 'Vero', s_no: 'Inventato', hit: 'Ci hai preso.', miss: 'Ci sei cascato.', source: 'Leggi la fonte: {s}, {y}', opens: 'si apre in una nuova scheda',
        end: '{k} su {n}', best_new: 'È il tuo record.', best_old: 'Il tuo record è {b} su {n}.',
        e0: 'Il mondo è più strano di quanto credi.', e1: 'Come tirare una monetina, ma con più fatica.', e2: 'Hai fiuto per le stupidaggini.', e3: 'Non ti si può raccontare niente.',
    });
    VBI18N.add('en', {
        next: 'Next', finish: 'See how it went',
        s_yes: 'True', s_no: 'Made up', hit: 'You got it.', miss: 'It got you.', source: 'Read the source: {s}, {y}', opens: 'opens in a new tab',
        end: '{k} out of {n}', best_new: 'That is your record.', best_old: 'Your record is {b} out of {n}.',
        e0: 'The world is stranger than you think.', e1: 'Same as tossing a coin, only more work.', e2: 'You have a nose for nonsense.', e3: 'Nobody can fool you.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_vero';
        const LIST = new Map(root.VeroTitoli.map((x) => [x.id, x]));
        let rec, round, at, said;   // said: null until answered, then true (it happened) or false
        try { rec = record(localStorage.getItem(KEY)); } catch (e) { rec = record(null); }
        const save = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ } };
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const item = () => LIST.get(round.ids[at]);

        function paint() {
            const it = item(), over = at >= ROUND, done = said !== null;
            $('vr-n').textContent = Math.min(at + 1, ROUND) + '/' + ROUND;
            $('vr-right').textContent = String(round.right);
            $('vr-streak').textContent = String(rec.streak);
            $('vr-long').textContent = String(rec.long);
            $('vr-answer').hidden = over;
            const head = $('vr-head');
            if (over) {
                const k = round.right;
                head.translate = true; head.removeAttribute('lang');
                head.textContent = T('end', { k, n: ROUND });
                $('vr-out').replaceChildren(el('p', 'vr-why', T(k < 5 ? 'e0' : k < 7 ? 'e1' : k < 10 ? 'e2' : 'e3')), el('p', 'vr-src', T(round.record ? 'best_new' : 'best_old', { b: rec.best, n: ROUND })));
                $('vr-next').hidden = true;
                return;
            }
            const text = it[VBLang.ui] || it.en;
            head.translate = false; head.lang = VBLang.ui; head.textContent = text[0];
            for (const [id, v] of [['vr-yes', true], ['vr-no', false]]) { $(id).disabled = done; $(id).classList.toggle('right', done && v === !!it.u); }
            $('vr-next').hidden = !done;
            $('vr-next').textContent = T(at + 1 < ROUND ? 'next' : 'finish');
            if (!done) { $('vr-out').replaceChildren(); return; }
            const why = el('p', 'vr-why', text[1]); why.translate = false; why.lang = VBLang.ui;
            const out = [el('span', 'vr-stamp ' + (it.u ? 'yes' : 'no'), T(it.u ? 's_yes' : 's_no')), el('span', 'vr-hit', T(said === !!it.u ? 'hit' : 'miss')), why];
            if (it.u) {
                const p = el('p', 'vr-src'), a = el('a', '', T('source', { s: it.s, y: it.y }));
                a.href = it.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = T('opens');
                p.append(a); out.push(p);
            }
            $('vr-out').replaceChildren(...out);
        }
        function start() {
            const d = deal([...LIST.keys()], rec.seen, ROUND);
            rec.seen = d.seen; round = { ids: d.ids, right: 0, record: false }; at = 0; said = null;
            VBFx.endClear(); paint();
        }
        function say(v) {
            if (at >= ROUND || said !== null) return;
            said = v;
            VBFx.play(answer(rec, round, item(), v) ? 'good' : 'bad');
            save(); paint();
            $('vr-next').focus({ preventScroll: true });
            $('vr-next').scrollIntoView({ block: 'nearest' });
        }
        function next() {
            if (said === null) return;
            at++; said = null;
            if (at >= ROUND) {
                round.record = round.right > rec.best; rec.best = Math.max(rec.best, round.right);
                save(); paint(); VBFx.play(round.right >= 7 ? 'win' : 'line'); VBFx.end($('vr-new'), false, $('vr-out'));
                document.querySelector('#ar-end button').focus({ preventScroll: true });
            } else { paint(); $('vr-head').focus({ preventScroll: true }); }   // not on a button: a second Enter must not answer
            $('vr-top').scrollIntoView({ block: 'nearest' });
        }
        $('vr-yes').addEventListener('click', () => say(true));
        $('vr-no').addEventListener('click', () => say(false));
        $('vr-next').addEventListener('click', next);
        $('vr-new').addEventListener('click', start);
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
            const k = e.key.toLowerCase(), it = VBLang.lang === 'it';
            if (k === (it ? 'v' : 't')) say(true); else if (k === (it ? 'i' : 'm')) say(false);
        });
        addEventListener('vb-lang', paint);
        start();
    });
})(typeof window !== 'undefined' ? window : globalThis);
