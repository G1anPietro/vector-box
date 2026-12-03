// tests/phishing.test.js — Phish or not?: the messages (both languages, fields, about half phishing, only invented brands and
// reserved domains), the round builder (half and half, mixed, no repeats), the score and missed clues, the page and the lists
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startSite } = require('./helpers');
const { looksItalian, looksEnglish } = require('./lang-helpers');

const BANK = require('../public/js/phishing-data.js');
const P = require('../public/js/phishing.js');

// real brands that must never appear (the game uses only invented ones); brands that are also common words (subito, argo...) are left out
const REAL = ['poste', 'postepay', 'poste italiane', 'amazon', 'paypal', 'netflix', 'spotify', 'disney', 'dazn', 'youtube', 'instagram', 'facebook', 'meta',
    'whatsapp', 'telegram', 'tiktok', 'snapchat', 'twitter', 'linkedin', 'discord', 'google', 'gmail', 'apple', 'icloud', 'iphone', 'microsoft', 'outlook',
    'hotmail', 'windows', 'chrome', 'android', 'samsung', 'intesa', 'sanpaolo', 'unicredit', 'bnl', 'fineco', 'mediolanum', 'satispay', 'revolut', 'n26',
    'nexi', 'mastercard', 'visa', 'american express', 'western union', 'dhl', 'ups', 'fedex', 'gls', 'brt', 'bartolini', 'sda', 'vodafone', 'tim', 'iliad',
    'fastweb', 'windtre', 'coinbase', 'binance', 'bitpanda', 'steam', 'fortnite', 'roblox', 'playstation', 'xbox', 'nintendo', 'ebay', 'zalando', 'shein',
    'temu', 'vinted', 'aliexpress', 'spaggiari', 'classeviva', 'inps', 'agenzia delle entrate', 'spid', 'enel', 'trenitalia', 'glovo', 'deliveroo',
    'just eat', 'uber', 'airbnb', 'chatgpt', 'openai'];
const KINDS = ['email', 'sms', 'chat'];
const rng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const allText = (s) => JSON.stringify(s);

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

test('messages: 40 or more, unique ids, every field in it and en, about half phishing, both levels', () => {
    assert.ok(BANK.length >= 40 && BANK.length <= 200, 'messages: ' + BANK.length);
    assert.equal(new Set(BANK.map((s) => s.id)).size, BANK.length, 'unique ids');
    const ph = BANK.filter((s) => s.phish).length;
    assert.ok(ph / BANK.length > 0.4 && ph / BANK.length < 0.6, 'phishing share ' + ph);
    for (const lv of ['easy', 'hard']) for (const f of [true, false]) assert.ok(BANK.filter((s) => s.level === lv && s.phish === f).length >= P.ROUNDS / 2, lv + ' ' + f);
    for (const k of KINDS) assert.ok(BANK.filter((s) => s.kind === k).length >= 8, k);
    for (const s of BANK) {
        const at = s.id;
        assert.ok(['easy', 'hard'].includes(s.level) && KINDS.includes(s.kind) && typeof s.phish === 'boolean', at);
        assert.ok(s.from && s.addr, at + ': sender');
        if (s.kind === 'chat') assert.ok(s.app, at + ': chat app');
        assert.ok(Array.isArray(s.tags) && s.tags.every((t) => P.TAGS.includes(t)), at + ': known tags');
        assert.equal(s.tags.length > 0, s.phish, at + ': phishing has clue tags, legit has none');
        for (const l of ['it', 'en']) {
            const x = s[l];
            assert.ok(x && Array.isArray(x.body) && x.body.length && x.body.every((p) => typeof p === 'string' && p.trim()), `${at}.${l}: body`);
            assert.equal(typeof x.subj === 'string' && x.subj.length > 3, s.kind === 'email', `${at}.${l}: subject only on e-mails`);
            assert.ok(typeof x.why === 'string' && x.why.length > 30, `${at}.${l}: why`);
            assert.ok(Array.isArray(x.clues) && x.clues.length >= 2, `${at}.${l}: clues`);
            assert.ok(x.why.startsWith(s.phish ? 'Phishing' : (l === 'it' ? 'Legittimo' : 'Legit')) || (s.phish && /phishing/i.test(x.why)), `${at}.${l}: the explanation agrees with the answer`);
        }
        assert.equal(s.it.body.length, s.en.body.length, at + ': same paragraphs');
        assert.equal(s.it.clues.length, s.en.clues.length, at + ': same clues');
        assert.equal(!!s.it.ctx, !!s.en.ctx, at + ': situation in both');
        const exp = [s.en.why, ...s.en.clues].join(' '), ita = [s.it.why, ...s.it.clues].join(' ');
        assert.ok(looksEnglish(exp) && !looksItalian(exp), at + ': English text is English');
        assert.ok(looksItalian(ita), at + ': Italian text is Italian');
        // links: same targets in both languages
        const links = (l) => s[l].body.flatMap((p) => P.splitLinks(p).filter((x) => x.href).map((x) => x.href));
        assert.deepEqual(links('it'), links('en'), at + ': same links');
    }
});

test('messages: only invented brands, reserved domains, fictional phone numbers, no clickable real links', () => {
    for (const s of BANK) {
        const text = allText(s).toLowerCase();
        for (const b of REAL) assert.ok(!new RegExp('(^|[^a-z0-9])' + b.replace(/ /g, '\\s+') + '($|[^a-z0-9])').test(text), `${s.id}: real brand "${b}"`);
        // every domain-looking word ends in .example or .test
        for (const m of text.matchAll(/\b[a-z0-9.Ѐ-ӿ-]+\.(?:[a-z]{2,})(?=[/\s"<>?]|$)/g)) {
            const d = m[0];
            if (/\.(pdf|exe|html|docx|zip)$/.test(d) || /^(prof|ssa|p\.v|n)\b/.test(d) || !d.includes('.')) continue;
            assert.match(d, /\.(example|test)$/, `${s.id}: domain ${d}`);
        }
        for (const l of ['it', 'en']) for (const p of s[l].body) for (const part of P.splitLinks(p)) if (part.href) assert.match(part.href, /^https?:\/\/[^/]+\.(example|test)(\/|$)/, s.id + ' link ' + part.href);
        if (s.qr) assert.match(s.qr, /^https?:\/\/[^/]+\.(example|test)\//, s.id + ' qr');
        for (const m of text.matchAll(/\+\d[\d ]{7,}/g)) assert.match(m[0], /^\+44 7700 900\d{3}/, `${s.id}: phone ${m[0]} must be in the fictional range`);
    }
});

test('rounds: 10 messages, half phishing, no repeats, mixed kinds, the level honoured', () => {
    for (let seed = 1; seed <= 200; seed++) {
        for (const lv of P.LEVELS) {
            const r = P.buildRound(BANK, lv, rng(seed * 7 + lv.length));
            assert.equal(r.length, P.ROUNDS);
            assert.equal(r.filter((s) => s.phish).length, P.ROUNDS / 2, 'half phishing');
            assert.equal(new Set(r.map((s) => s.id)).size, P.ROUNDS, 'no repeats');
            assert.ok(new Set(r.map((s) => s.kind)).size >= 2, 'more than one kind');
            if (lv !== 'mix') assert.ok(r.every((s) => s.level === lv), 'level');
        }
    }
    const a = P.buildRound(BANK, 'mix', rng(1)).map((s) => s.id).join(), b = P.buildRound(BANK, 'mix', rng(2)).map((s) => s.id).join();
    assert.notEqual(a, b, 'different seeds, different rounds');
    assert.equal(P.newGame(BANK, 'bogus').level, 'mix');
});

test('score: right and wrong answers, missed clues counted from the phishing taken for legit, false alarms, nothing after the end', () => {
    const g = P.newGame(BANK, 'mix', rng(5));
    const wrongAt = new Set([0, 3, 6]);
    g.list.forEach((s, k) => assert.equal(P.answer(g, wrongAt.has(k) ? !s.phish : s.phish), !wrongAt.has(k)));
    assert.equal(g.score, 7); assert.equal(g.done, true);
    assert.equal(P.answer(g, true), null, 'game over');
    assert.equal(g.answers.length, 10);
    const missedPhish = [...wrongAt].map((k) => g.list[k]).filter((s) => s.phish);
    const want = {};
    for (const s of missedPhish) for (const t of s.tags) want[t] = (want[t] || 0) + 1;
    assert.deepEqual(Object.fromEntries(P.missedClues(g)), want);
    const counts = P.missedClues(g).map((x) => x[1]);
    assert.deepEqual(counts, [...counts].sort((x, y) => y - x), 'most missed first');
    assert.equal(P.falseAlarms(g), [...wrongAt].filter((k) => !g.list[k].phish).length);
    assert.deepEqual([0, 4, 5, 7, 8, 9, 10].map(P.rating), ['r0', 'r0', 'r1', 'r1', 'r2', 'r2', 'r3']);
});

test('links: "[[text|target]]" keeps the shown text and the real target apart', () => {
    assert.deepEqual(P.splitLinks('Pay [[now|https://a.test/x]] or [[https://b.example/]].'),
        [{ text: 'Pay ' }, { text: 'now', href: 'https://a.test/x' }, { text: ' or ' }, { text: 'https://b.example/', href: 'https://b.example/' }, { text: '.' }]);
    assert.deepEqual(P.splitLinks('plain'), [{ text: 'plain' }]);
    // at least some phishing hides its target behind different text (the hover mechanic has something to show)
    assert.ok(BANK.filter((s) => s.phish && s.en.body.some((p) => P.splitLinks(p).some((x) => x.href && x.href !== x.text))).length >= 8);
});

test('page: served, no inline script, no HTML sinks, no outside links; in the game list and the sitemap', async () => {
    const html = await (await fetch(`${site.base}/pages/phishing.html`)).text();
    assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline scripts');
    for (const f of ['/js/phishing.js', '/js/phishing-data.js', '/css/phishing.css', '/assets/phishing/icon.svg']) assert.equal((await fetch(site.base + f)).status, 200, f);
    const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'phishing.js'), 'utf8');
    assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write|\.href\s*=|window\.open|location\s*=/.test(js), 'no HTML sinks, never navigates');
    assert.ok(!/<a\s/.test(js), 'no anchors');
    assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('phishing.html'));
    assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/phishing.html'));
});
