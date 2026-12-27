// tests/vergogna.test.js — "Cards Without Shame" rooms: the cards in five languages, hands nobody else sees, one or two cards, answers without
// names (only the winner's comes out), the judge, the clock, who leaves, one shared phone, the News setting, the admin LIVE view, texts and page
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { startSite, Client, makeAdmin } = require('./helpers');

let site;
test.before(async () => { site = await startSite(); });
test.after(() => site.stop());

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const BANK = JSON.parse(read('lib/vergogna-q.json'));
const DECKS = read('public/api/vergogna_lib.php').match(/const VERGOGNA_DECKS = \[([^\]]+)\]/)[1].match(/\w+/g), COUNTRIES = DECKS.slice(3).filter((d) => d !== 'world' && d !== 'meme'), WORLD = DECKS.indexOf('world'), MEME = DECKS.indexOf('meme');
const gaps = (s) => s.split('____').length - 1;

class Phone {
    constructor(c) { this.c = c; this.token = null; }
    static async fresh() { return new Phone(await new Client(site).init()); }
    h() { return this.token ? { 'X-Spia-Device': this.token } : {}; }
    async post(body) {
        const r = await this.c.post('/api/spia.php', body, { headers: this.h() });
        if (r.json && r.json.token) this.token = r.json.token;
        return r;
    }
    async state() { return (await this.c.get('/api/spia.php?action=state', { headers: this.h() })).json; }
}

/** n players, one per phone, the match started. black = the number of the black card to put on the table. */
async function room({ n = 3, settings = {}, black = 0 } = {}) {
    try { site.db('DELETE FROM rate_limits'); } catch (e) { /* not created yet */ }
    const a = await Phone.fresh(), phones = [a];
    const code = (await a.post({ action: 'create', game: 'vergogna', players: ['P1'], settings: { goal: 5, time: 60, adult: false, ...settings } })).json.code;
    for (let i = 2; i <= n; i++) { const p = await Phone.fresh(); await p.post({ action: 'join', code }); await p.post({ action: 'player_add', name: 'P' + i }); phones.push(p); }
    assert.equal((await a.post({ action: 'start' })).status, 200);
    const where = 'room_id = (SELECT id FROM spia_rooms WHERE code = ?)';
    const r = {
        a, code, phones, game: () => JSON.parse(site.db(`SELECT state FROM vergogna_games WHERE ${where}`, [code])[0].state),
        set: (f) => { const g = r.game(); f(g); site.db(`UPDATE vergogna_games SET state = ? WHERE ${where}`, [JSON.stringify(g), code]); },
    };
    r.set((g) => { g.deck.black = g.deck.black.filter((x) => x !== black); if (g.black !== black) g.deck.black.push(g.black); g.black = black; });
    const ids = (await a.state()).players.map((p) => p.id);
    r.phone = (id) => phones[ids.indexOf(id)];
    r.players = () => { const g = r.game(); return g.order.filter((p) => p !== g.judge && !g.gone.includes(p)); };
    r.play = (id, cards) => r.phone(id).post({ action: 'play', player_id: id, cards: cards || r.game().hands[id].slice(0, Math.max(1, gaps(BANK.black[r.game().black][2]))) });
    r.choose = (idx, by = r.game().judge) => r.phone(by).post({ action: 'choose', player_id: by, idx });
    r.late = () => r.set((g) => { g.q.deadline = 1; if (g.next_at) g.next_at = 1; });
    r.view = async (id) => (await (id ? r.phone(id) : a).state()).vergogna;
    return r;
}

test('the cards: five languages, the same gaps in each, no repeats, enough for 20 hands without the news', () => {
    for (const [kind, max] of [['black', 130], ['white', 80]]) {
        for (const [i, c] of BANK[kind].entries()) {
            assert.equal(c.length, 6, kind + i); assert.ok(c[0] in DECKS);
            for (const x of c.slice(1)) assert.ok(typeof x === 'string' && x === x.trim() && x && [...x].length <= max && !/[<>|]/.test(x), `${kind} ${i}: ${x}`);
            assert.equal(new Set(c.slice(1).map(gaps)).size, 1, 'the same gaps: ' + c[1]);
            assert.ok(gaps(c[1]) <= (kind === 'black' ? 2 : 0));
        }
        for (let l = 1; l < 6; l++) assert.equal(new Set(BANK[kind].map((c) => c[l])).size, BANK[kind].length, kind + ' repeated, language ' + l);
        assert.ok(BANK[kind].some((c) => c[0] === 1)); assert.ok(BANK[kind].some((c) => c[0] === 2));
    }
    // a white card starts with an article: "di ____" would read "di il gatto"
    for (const c of BANK.black) assert.ok(!/(^|\s)(di|a|da|in|su|de|von|mit) ____/i.test(c.slice(1).join(' ')), c[1]);
    assert.ok(BANK.white.filter((c) => c[0] === 0).length >= 20 * 7 + 19, 'twenty hands and one more card each');
});

test('settings are cleaned, three players are needed; the news and the 18+ cards are in the match only with their setting', async () => {
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'vergogna', players: ['A', 'B'], settings: { goal: 99, time: 1, news: 'no', adult: 1 } });
    assert.deepEqual((await a.state()).settings, { goal: 0, time: 0, news: true, adult: true, world: true, meme: true, write: false, ...Object.fromEntries(COUNTRIES.map((c) => [c, false])) });
    const no = await a.post({ action: 'start' });
    assert.equal(no.status, 409); assert.equal(no.json.error, 'need_players_vergogna');
    const decks = (g) => [...g.deck.white, ...Object.values(g.hands).flat()].map((i) => BANK.white[i][0]).concat([...g.deck.black, g.black].map((i) => BANK.black[i][0]));
    assert.ok(!decks((await room({ settings: { news: false } })).game()).includes(1));
    const usual = decks((await room()).game());
    assert.ok(usual.includes(1)); assert.ok(!usual.includes(2), 'the 18+ cards are off until the host turns them on');
    assert.ok(decks((await room({ settings: { adult: true } })).game()).includes(2));
    assert.ok(usual.includes(WORLD) && usual.includes(MEME)); assert.ok(!decks((await room({ settings: { world: false } })).game()).includes(WORLD)); assert.ok(!decks((await room({ settings: { meme: false } })).game()).includes(MEME));
    assert.ok(!usual.some((d) => d > 2 && d !== WORLD && d !== MEME), 'the cards of a country are for who asks for them');
    for (const [i, c] of COUNTRIES.entries()) assert.deepEqual([...new Set(decks((await room({ settings: { [c]: true } })).game()))].filter((d) => d > 2 && d !== WORLD && d !== MEME), [i + 3], c);
});

test('a round: secret hands, answers without names, only the winner is named, the hands are full again and the judge changes', async () => {
    const r = await room({ n: 4 });
    const judge = r.game().judge, [p1, p2, p3] = r.players();
    const mine = await r.view(p1);
    assert.equal(mine.me[0].hand.length, 10); assert.deepEqual(Object.keys(mine.me[0].hand[0].text), ['it', 'en', 'es', 'fr', 'de']);
    const secret = BANK.white[r.game().hands[p2][0]][2];
    assert.ok(!JSON.stringify(await r.view(p1)).includes(JSON.stringify(secret)), 'the hand of another player');
    assert.equal((await r.play(judge, [1])).json.error, 'judge_waits');
    assert.equal((await r.play(p1, r.game().hands[p2].slice(0, 1))).json.error, 'bad_cards');
    for (const bad of [[], 'x', [r.game().hands[p1][0], r.game().hands[p1][1]], ['1'], { a: 1 }]) assert.equal((await r.play(p1, bad)).json.error, 'bad_cards');
    assert.equal((await r.phone(p1).post({ action: 'play', player_id: p2, cards: [1] })).status, 403, 'somebody else’s player');
    assert.equal((await r.play(p2)).status, 200);
    assert.equal((await r.play(p2)).json.error, 'already_played');
    let v = await r.view(p1);
    assert.deepEqual(v.played, [p2]); assert.equal(v.answers, null);
    assert.ok(!JSON.stringify(v).includes(JSON.stringify(secret)), 'what was played');
    await r.play(p1); await r.play(p3);
    v = await r.view(p1);
    assert.equal(v.phase, 'judge'); assert.equal(v.answers.length, 3); assert.equal(v.reveal, null);
    assert.ok(!('show' in v) && !('plays' in v));
    const no = await r.choose(0, p1);
    assert.equal(no.status, 403); assert.equal(no.json.error, 'not_judge');
    assert.equal((await r.choose(9)).json.error, 'bad_target');
    const at = r.game().show.indexOf(p2);
    assert.equal((await r.choose(at)).status, 200);
    v = await r.view(p1);
    assert.deepEqual(v.reveal, { p: p2, i: at, last: false }); assert.equal(v.answers[at][0].en, secret); assert.equal(v.scores[p2], 1);
    assert.equal((await r.phones[1].post({ action: 'next' })).status, 403);
    assert.equal((await r.a.post({ action: 'next' })).status, 200);
    const g = r.game();
    assert.equal(g.round, 2); assert.notEqual(g.judge, judge); assert.equal(g.used.white.length, 3);
    for (const p of g.order) assert.equal(g.hands[p].length, 10);
});

test('a black card with two gaps wants two cards and keeps their order', async () => {
    const r = await room({ black: BANK.black.findIndex((c) => gaps(c[1]) === 2) });
    const [p1, p2] = r.players(), hand = r.game().hands[p1];
    assert.equal((await r.view(p1)).black.pick, 2);
    assert.equal((await r.play(p1, [hand[0]])).json.error, 'bad_cards');
    assert.equal((await r.play(p1, [hand[0], hand[0]])).json.error, 'bad_cards');
    assert.equal((await r.play(p1, [hand[4], hand[1]])).status, 200);
    await r.play(p2);
    assert.deepEqual((await r.view()).answers[r.game().show.indexOf(p1)].map((x) => x.en), [hand[4], hand[1]].map((i) => BANK.white[i][2]));
});

test('the first one with enough points wins; a new match can start', async () => {
    const r = await room({ settings: { goal: 3 } }), [star] = r.players();
    r.set((g) => { g.scores[star] = 2; });
    for (const p of r.players()) await r.play(p);
    await r.choose(r.game().show.indexOf(star));
    assert.equal((await r.view()).reveal.last, true);
    r.late();
    const v = await r.view();
    assert.equal(v.status, 'ended'); assert.equal(v.result.reason, 'finished'); assert.deepEqual(v.result.winners, [star]); assert.equal(v.result.rows[0].p, star);
    assert.deepEqual(v.me[0].hand, []);
    assert.equal((await r.a.post({ action: 'start' })).status, 200);
    assert.equal((await r.view()).match, 2);
});

test('the clock: who does not play is skipped, a judge who does not choose gives no point, three empty rounds end the match', async () => {
    const r = await room(), [p1] = r.players();
    await r.play(p1); r.late();
    let v = await r.view();
    assert.equal(v.phase, 'judge'); assert.equal(v.answers.length, 1);
    r.late(); v = await r.view();
    assert.equal(v.phase, 'reveal'); assert.equal(v.reveal.p, null); assert.ok(Object.values(v.scores).every((n) => n === 0));
    r.late(); assert.equal((await r.view()).round, 2);
    r.late(); assert.equal((await r.view()).phase, 'reveal', 'nobody played: no judge');
    r.late(); await r.view(); r.late();
    assert.equal((await r.view()).reveal.last, true);
    r.late(); v = await r.view();
    assert.equal(v.result.reason, 'idle'); assert.deepEqual(v.result.winners, []);
});

test('without points and without time (the start): nothing runs out, anybody goes on, the host skips who is missing and says when it is over', async () => {
    const r = await room({ settings: { goal: 0, time: 0 } }), later = () => r.set((g) => { assert.equal(g.q.deadline, null); assert.equal(g.next_at, null); });
    let v = await r.view(), [p1, p2] = r.players();
    assert.deepEqual(v.q, { time: 0, left: null });
    await r.play(p1);
    assert.equal((await r.view()).phase, 'play', 'it waits for the other one');
    const guest = r.phones[1];
    assert.equal((await guest.post({ action: 'skip', phase: 'play' })).status, 403);
    assert.equal((await r.a.post({ action: 'skip', phase: 'judge' })).json.error, 'not_now');
    assert.equal((await r.a.post({ action: 'skip', phase: 'play' })).status, 200);
    assert.equal((await r.view()).phase, 'judge');
    assert.equal((await r.a.post({ action: 'skip', phase: 'play' })).json.error, 'not_now', 'a double tap skips once');
    later();
    await r.choose(0); later();
    v = await r.view(); assert.equal(v.phase, 'reveal'); assert.equal(v.next_left, null);
    const out = await Phone.fresh(); await out.post({ action: 'join', code: r.code });
    assert.equal((await out.post({ action: 'next' })).status, 403, 'only who is playing');
    assert.equal((await guest.post({ action: 'next' })).status, 200);
    assert.equal((await r.view()).round, 2);
    for (let i = 0; i < 4; i++) { await r.a.post({ action: 'skip', phase: 'play' }); assert.equal((await r.view()).reveal.last, false); await r.a.post({ action: 'next' }); }
    r.set((g) => { g.scores[p1] = 40; });
    [p1] = r.players(); await r.play(p1); await r.a.post({ action: 'skip', phase: 'play' }); await r.choose(0);
    assert.equal((await r.view()).reveal.last, false, 'no number of points ends it');
    await r.a.post({ action: 'end' });
    v = await r.view(); assert.equal(v.result.reason, 'finished'); assert.equal(v.result.winners.length, 1);
    const timed = await room();
    assert.equal((await timed.a.post({ action: 'skip', phase: 'play' })).json.error, 'not_now');
    await timed.play(timed.players()[0]); await timed.play(timed.players()[1]); await timed.choose(0);
    assert.equal((await timed.phones.find((p) => p !== timed.a).post({ action: 'next' })).status, 403);
});

test('who leaves: without the judge the round starts again; under three players it is over; the host excludes and ends', async () => {
    const r = await room({ n: 5 }), host = r.game().order.find((p) => r.phone(p) === r.a);
    r.set((g) => { g.judge = g.order.find((p) => p !== host); });
    const judge = r.game().judge, [p1] = r.players();
    await r.play(p1);
    await r.phone(judge).post({ action: 'leave' });
    let g = r.game();
    assert.equal(g.round, 2); assert.notEqual(g.judge, judge); assert.deepEqual(Object.keys(g.plays), []); assert.deepEqual(g.hands[judge], []);
    assert.equal(g.hands[p1].length, 10);
    const out = g.order.filter((p) => p !== host && !g.gone.includes(p));
    assert.equal((await r.phone(out[0]).post({ action: 'exclude', player_id: host })).status, 403);
    assert.equal((await r.a.post({ action: 'exclude', player_id: out[0] })).status, 200);
    assert.equal((await r.play(out[0], [1])).json.error, 'you_are_out');
    await r.a.post({ action: 'exclude', player_id: out[1] });
    assert.equal((await r.view()).result.reason, 'too_few');
    const e = await room();
    assert.equal((await e.phones[1].post({ action: 'end' })).status, 403);
    await e.a.post({ action: 'end' });
    assert.equal((await e.view()).result.reason, 'host_ended');
    g = e.game(); assert.equal([...g.deck.white, ...g.used.white, ...Object.values(g.hands).flat(), ...Object.values(g.plays).flat()].length, BANK.white.filter((c) => c[0] < 2 || c[0] === WORLD || c[0] === MEME).length, 'no card is lost');
});

test('many rounds with a short deck: no card is lost or doubled, the used ones come back', async () => {
    const r = await room({ n: 3 });
    r.set((g) => { g.deck.white = g.deck.white.slice(0, 3); g.used.white = []; });
    const total = () => { const g = r.game(), all = [...g.deck.white, ...g.used.white, ...Object.values(g.hands).flat(), ...Object.values(g.plays).flat()]; assert.equal(new Set(all).size, all.length); return all.length; };
    const start = total();
    for (let i = 0; i < 6; i++) {
        for (const p of r.players()) assert.equal((await r.play(p)).status, 200);
        await r.choose(0); await r.a.post({ action: 'next' });
        assert.equal(total(), start);
        if (r.game().status === 'ended') return;
    }
});

test('one phone for everybody: each one plays in turn with the whole time, then the judge chooses', async () => {
    const a = await Phone.fresh();
    await a.post({ action: 'create', game: 'vergogna', players: ['X', 'Y', 'Z'] });
    await a.post({ action: 'start' });
    let v = (await a.state()).vergogna;
    assert.equal(v.me.length, 3);
    for (const m of v.me.filter((x) => !x.judge)) assert.equal((await a.post({ action: 'play', player_id: m.player_id, cards: m.hand.slice(0, v.black.pick).map((x) => x.c) })).status, 200);
    v = (await a.state()).vergogna;
    assert.equal(v.phase, 'judge');
    assert.equal((await a.post({ action: 'choose', player_id: v.judge, idx: 1 })).status, 200);
    assert.ok((await a.state()).vergogna.reveal.p);
});

test('the admin LIVE view shows who played what', async () => {
    const r = await room(), [p1] = r.players(), card = r.game().hands[p1][0];
    await r.play(p1);
    const admin = await makeAdmin(site, 'vergogna_admin');
    const live = (await admin.get('/api/spia.php?action=live')).json.rooms.find((x) => x.code === r.code);
    assert.equal(live.vergogna.plays[p1][0].it, BANK.white[card][1]);
    assert.match((await admin.get('/api/spia.php?action=ext')).text, /vergognaCard/);
});

test('texts: the same keys and placeholders in five languages, every key the game uses exists; the sentence is put together well', () => {
    const dict = { it: {}, en: {}, es: {}, fr: {}, de: {} }, window = { SpiaI18n: { strings: dict } };
    vm.runInNewContext(read('public/js/vergogna/texts.js'), { window });
    const keys = Object.keys(dict.en), holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    for (const l of Object.keys(dict)) for (const k of keys) { assert.ok(dict[l][k] && dict[l][k].trim(), `${l}.${k}`); assert.equal(holes(dict[l][k]), holes(dict.en[k]), `${l}.${k}`); assert.ok(!/[<>]/.test(dict[l][k])); }
    const js = read('public/js/vergogna/game.js'), lib = read('public/api/vergogna_lib.php');
    for (const [, k] of js.matchAll(/'(vg_[a-z_]+)'/g)) assert.ok(k.endsWith('_') || keys.includes(k), k);
    for (const e of ['start', 'win', 'left', 'excluded']) assert.ok(keys.includes('vg_ev_' + e));
    for (const e of ['finished', 'host_ended', 'too_few', 'idle']) assert.ok(keys.includes('vg_reason_' + e));
    for (const e of ['need_players_vergogna', 'judge_waits', 'already_played', 'bad_cards', 'not_judge', 'bad_target']) assert.ok(keys.includes('err_' + e) && lib.includes(`'${e}'`), e);
    assert.deepEqual(js.match(/const DECKS = \[([^\]]+)\]/)[1].match(/\w+/g), DECKS, 'the same decks in the page and in the server');
    for (const c of COUNTRIES) assert.ok(keys.includes('vg_set_' + c), c);
    for (const l of Object.keys(dict)) {   // a new room has the country of the language it is opened in
        const w = { SpiaApp: { lang: l } }; vm.runInNewContext(js, { window: w });
        const on = Object.keys(Object.values(w).find((x) => x.init).init({}).lobbySettings());
        assert.deepEqual(on, { it: ['italy'], es: ['spain'], fr: ['france'], de: ['germany'], en: ['uk', 'usa'] }[l]);
    }
    assert.ok(!/innerHTML|insertAdjacentHTML/.test(js));
    const say = (b, ...w) => window.VergognaFill(b, w).map((p) => p.t).join('');
    assert.equal(say('Prima ____, poi ____.', 'un gatto', 'la fine'), 'Prima un gatto, poi la fine.');
    assert.equal(say('Che cos’è?', 'un gatto'), 'Che cos’è? Un gatto');
    assert.equal(say('____ è tornato.', 'un gatto'), 'Un gatto è tornato.');
    assert.equal(window.VergognaFill('Che cos’è?', []).at(-1).k, 'gap');
});

test('the page and its files are served, the game is in the list and in the sitemap', async () => {
    const html = await (await fetch(`${site.base}/pages/vergogna.html`)).text();
    assert.match(html, /<html lang="en" data-game="vergogna">/); assert.ok(!/js\/dieci|css\/dieci/.test(html));
    for (const f of ['/js/vergogna/game.js', '/js/vergogna/texts.js', '/css/vergogna.css', '/assets/vergogna/icon.svg', '/assets/vergogna/manifest.json']) assert.equal((await fetch(site.base + f)).status, 200, f);
    assert.ok((await (await fetch(`${site.base}/pages/giochi.php`)).text()).includes('vergogna.html'));
    assert.ok((await (await fetch(`${site.base}/sitemap.php`)).text()).includes('pages/vergogna.html'));
});

test('how many cards there are: in the room for every deck, and the right numbers in the guide', async () => {
    const r = await room(), n = (kind, d) => BANK[kind].filter((c) => c[0] === d).length;
    assert.deepEqual((await r.a.state()).cards.decks, DECKS.map((x, d) => [n('black', d), n('white', d)]));
    const page = fs.readFileSync(path.join(__dirname, '../public/pages/vergogna.html'), 'utf8'), [b, w] = [BANK.black.length, BANK.white.length], adult = n('black', 2) + n('white', 2);
    assert.ok(page.includes(`There are ${b + w} cards: ${b} black and ${w} white. ${adult} of them`)); assert.ok(page.includes(`Le carte sono ${b + w}: ${b} nere e ${w} bianche. Di queste, ${adult} sono`));
});

test('people write cards: they are in the matches of their room, and in everybody\'s deck (same language) only when an admin approves them', async () => {
    const OWN = 1000000, admin = await makeAdmin(site, 'vg_admin');
    const all = (g) => ({ white: [...g.deck.white, ...Object.values(g.hands).flat()], black: [...g.deck.black, g.black] });
    const r = await room(), [a, b] = r.phones;
    const add = (p, kind, text) => p.post({ action: 'card_add', kind, text });
    assert.equal((await add(a, 'white', '  a  parrot\u202E with   a lawyer ')).status, 200, 'also during a match');
    assert.deepEqual((await a.state()).cards.mine.map((c) => [c.kind, c.text]), [['white', 'a parrot with a lawyer']]);
    assert.equal((await b.state()).cards.n, 1); assert.deepEqual((await b.state()).cards.mine, [], 'nobody sees who wrote what');
    for (const [kind, text, err] of [['white', 'a parrot with a lawyer', 'card_exists'], ['white', 'a ____ card', 'bad_card'], ['white', 'x', 'bad_card'], ['white', 'x'.repeat(81), 'bad_card'],
        ['black', '__ and ___ and ____', 'bad_card'], ['black', '____.', 'bad_card'], ['black', ['x'], 'bad_card']]) assert.equal((await add(b, kind, text)).json.error, err, kind + ' ' + text);
    assert.equal((await add(b, 'black', 'My neighbour hides __ and _______.')).status, 200);
    const [w, k] = site.db('SELECT id, text, lang FROM vergogna_cards ORDER BY id');
    assert.equal(k.text, 'My neighbour hides ____ and ____.');
    assert.equal((await b.post({ action: 'card_remove', id: k.id })).status, 409, 'not during a match');
    assert.ok(!all(r.game()).white.includes(OWN + w.id), 'the match that was on is as it was');
    await a.post({ action: 'end' }); await a.post({ action: 'start' });
    let g = r.game();
    assert.ok(all(g).white.includes(OWN + w.id) && all(g).black.includes(OWN + k.id));
    assert.ok(g.deck.white.indexOf(OWN + w.id) === -1 || g.deck.white.length - g.deck.white.indexOf(OWN + w.id) <= 22, 'it comes out early');
    r.set((x) => { x.black = OWN + k.id; });
    const v = await r.view(); assert.equal(v.black.pick, 2); assert.equal(v.black.text.it, k.text); assert.equal(v.black.text.de, k.text);

    // the admin
    assert.equal((await new Client(site).init().then((c) => c.get('/api/vergogna_carte.php'))).status, 403);
    const set = (id, body, o) => admin.post('/api/vergogna_carte.php', { id, ...body }, o);
    assert.equal((await set(w.id, { status: 'ok', deck: 0 }, { csrf: false })).status, 403);
    assert.equal((await set(w.id, { status: 'ok', deck: DECKS.length })).status, 400); assert.equal((await set(w.id, { status: 'ok', deck: 0, text: '____' })).status, 400);
    assert.equal((await set(99999, { status: 'ok', deck: 0 })).status, 404);
    assert.deepEqual((await admin.get('/api/vergogna_carte.php')).json.cards.map((c) => [c.id, c.status]), [[k.id, 'new'], [w.id, 'new']]);
    assert.ok(!all((await room()).game()).white.includes(OWN + w.id), 'not approved: only its room has it');
    assert.equal((await set(w.id, { status: 'ok', deck: 2, text: 'a parrot with two lawyers' })).status, 200);
    assert.ok(!all((await room()).game()).white.includes(OWN + w.id), 'an 18+ card waits for its setting');
    assert.ok(all((await room({ settings: { adult: true } })).game()).white.includes(OWN + w.id));
    assert.equal((await (await room()).a.state()).cards.decks[2][1], BANK.white.filter((c) => c[0] === 2).length + 1, 'an approved card is counted');
    site.db("UPDATE vergogna_cards SET lang = 'de' WHERE id = ?", [w.id]);
    assert.ok(!all((await room({ settings: { adult: true } })).game()).white.includes(OWN + w.id), 'only for who reads the site in that language');
    await set(k.id, { status: 'no', deck: 0 });
    assert.deepEqual((await admin.get('/api/vergogna_carte.php')).json.cards.map((c) => c.text), ['a parrot with two lawyers']);

    // written with no match on: its phone can take it back, another one cannot
    await a.post({ action: 'end' }); await add(a, 'white', 'a typo');
    const id = (await a.state()).cards.mine.at(-1).id;
    await b.post({ action: 'card_remove', id }); assert.equal((await a.state()).cards.n, 3);
    await a.post({ action: 'card_remove', id }); assert.equal((await a.state()).cards.n, 2);

    // one notification for all the new cards, an hour after the first
    await add(a, 'white', 'one'); await add(a, 'white', 'two');
    const worker = () => execFileSync('php', [path.join(site.root, 'bin/appunti-ai.php'), '--bells-only'], { encoding: 'utf8' });
    const told = () => site.db("SELECT title FROM notifications WHERE kind = 'idea' AND user_id = (SELECT id FROM accounts WHERE username = 'vg_admin')").map((n) => n.title);
    worker(); assert.equal(told().length, 0);
    site.db('UPDATE vergogna_cards SET created_at = created_at - 3700'); worker(); worker();
    assert.equal(told().length, 1); assert.match(told()[0], /^2 /);
});

test('with "write" a card is written during the match: the white one by who plays, the black one by the judge before anybody has played', async () => {
    const r = await room({ n: 4, settings: { write: true } }), [p1, p2, p3] = r.players(), judge = r.game().judge, OWN = 1000000;
    const hand = r.game().hands[p1], black = (by, text) => r.phone(by).post({ action: 'black', player_id: by, text });
    assert.equal((await black(p1, 'My turn: ____.')).status, 403); assert.equal((await black(judge, '____')).json.error, 'bad_card');
    const before = r.game().black;
    assert.equal((await black(judge, 'The judge says ___ and __.')).status, 200);
    let g = r.game(); assert.ok(g.black > OWN); assert.ok(g.used.black.includes(before)); assert.equal((await r.view()).black.text.it, 'The judge says ____ and ____.');
    const play = (id, cards, more) => r.phone(id).post({ action: 'play', player_id: id, cards, ...more });
    assert.equal((await play(p1, [hand[0], 'a goat'], { black: before })).json.error, 'black_changed');
    for (const [bad, e] of [[['a goat', 'a  goat'], 'bad_cards'], [['a ____', 'a goat'], 'bad_card'], [['a goat'], 'bad_cards'], [[hand[0], null], 'bad_cards']]) assert.equal((await play(p1, bad)).json.error, e, JSON.stringify(bad));
    assert.equal((await play(p1, [hand[0], ' a  goat '], { black: g.black })).status, 200);
    assert.equal((await black(judge, 'Too late: ____.')).json.error, 'not_now');
    g = r.game(); assert.equal(g.hands[p1].length, 9, 'only the card of the hand is gone');
    await play(p2, ['a goat', 'a boat']); await play(p3, r.game().hands[p3].slice(0, 2));
    const v = await r.view(); assert.equal(v.phase, 'judge'); assert.equal(v.answers.flat().filter((x) => x.en === 'a goat').length, 2);
    const rows = site.db("SELECT text, status FROM vergogna_cards WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?) AND kind = 'white' ORDER BY id", [r.code]).map((c) => c.text + ' ' + c.status);
    assert.deepEqual(rows, ['a goat new', 'a goat no', 'a boat new'], 'the same words go to the admin once');
    assert.equal((await r.a.state()).cards.n, 3);
    await r.a.post({ action: 'end' }); await r.a.post({ action: 'start' }); g = r.game();
    const texts = [...g.deck.white, ...Object.values(g.hands).flat()].filter((c) => c > OWN); assert.equal(texts.length, 2, 'they stay in the room, once each');
    const off = await room(), [q] = off.players();
    assert.equal((await off.phone(q).post({ action: 'play', player_id: q, cards: ['a goat'] })).json.error, 'bad_cards');
    assert.equal((await off.phone(off.game().judge).post({ action: 'black', player_id: off.game().judge, text: 'No: ____.' })).json.error, 'not_now');
    // the ones saved on a phone go into another room all together
    const cards = [{ kind: 'white', text: 'a goat' }, { kind: 'black', text: 'Again ____.' }, { kind: 'white', text: '____' }, 7, { kind: 'white', text: 'a goat' }];
    assert.equal((await off.a.post({ action: 'card_add', cards })).status, 200);
    assert.deepEqual((await off.a.state()).cards.mine.map((c) => c.text), ['a goat', 'Again ____.']);
});

test('cards can be changed: up to four a round, before playing, never by the judge; new round, four more', async () => {
    const r = await room({ n: 4 }), [p1, p2] = r.players(), judge = r.game().judge;
    const swap = (id, cards, by = id) => r.phone(by).post({ action: 'swap', player_id: id, cards });
    const before = r.game().hands[p1], total = (g) => [...g.deck.white, ...g.used.white, ...Object.values(g.hands).flat(), ...Object.values(g.plays).flat()].sort().join();
    const all = total(r.game());
    assert.equal((await swap(judge, r.game().hands[judge].slice(0, 1))).json.error, 'judge_waits');
    assert.equal((await swap(p1, before.slice(0, 1), p2)).status, 403);
    for (const bad of [[], 'x', ['1'], [before[0], before[0]], r.game().hands[p2].slice(0, 1)]) assert.equal((await swap(p1, bad)).json.error, 'bad_cards');
    assert.equal((await swap(p1, before.slice(0, 5))).json.error, 'too_many_swaps');
    assert.equal((await swap(p1, before.slice(0, 3))).status, 200);
    let g = r.game();
    assert.equal(g.hands[p1].length, 10); assert.ok(!before.slice(0, 3).some((c) => g.hands[p1].includes(c))); assert.ok(before.slice(3).every((c) => g.hands[p1].includes(c)));
    assert.equal(total(g), all, 'no card is lost'); assert.equal((await r.view(p1)).me[0].swaps, 1);
    assert.equal((await swap(p1, g.hands[p1].slice(0, 2))).json.error, 'too_many_swaps');
    await r.play(p1); assert.equal((await swap(p1, r.game().hands[p1].slice(0, 1))).json.error, 'already_played');
    r.set((x) => { x.deck.white = []; x.used.white = []; });
    assert.equal((await swap(p2, r.game().hands[p2].slice(0, 2))).status, 200); assert.equal((await r.view(p2)).me[0].swaps, 4, 'no new cards: the hand stays');
    r.set((x) => { x.phase = 'reveal'; x.reveal = { p: null, i: null, last: false }; });
    await r.a.post({ action: 'next' });
    assert.equal((await r.view(r.players()[0])).me[0].swaps, 4);
});

test('somebody joins in the middle of a round: cards at once, the round waits for them', async () => {
    const r = await room({ n: 3 }), [p1, p2] = r.players();
    const come = async (name) => { const p = await Phone.fresh(); await p.post({ action: 'join', code: r.code }); return [p, await p.post({ action: 'player_add', name })]; };
    await r.play(p1);
    const [late, added] = await come('Late'); assert.equal(added.status, 200);
    let v = (await late.state()).vergogna; const me = v.me[0];
    assert.equal(me.hand.length, 10); assert.equal(v.scores[me.player_id], 0); assert.ok(v.active.includes(me.player_id)); assert.ok(v.events.some((e) => e.t === 'joined' && e.p === me.player_id));
    await r.play(p2); assert.equal((await r.view()).phase, 'play', 'the new one has not played yet');
    const pick = Math.max(1, gaps(BANK.black[r.game().black][2]));
    assert.equal((await late.post({ action: 'play', player_id: me.player_id, cards: me.hand.slice(0, pick).map((x) => x.c) })).status, 200);
    assert.equal((await r.view()).phase, 'judge');
    const [later] = await come('Later'); v = (await later.state()).vergogna;
    assert.equal(v.me[0].hand.length, 10); assert.equal(v.answers.length, 3, 'the answers on the table stay the same');
    assert.equal((await later.post({ action: 'play', player_id: v.me[0].player_id, cards: [v.me[0].hand[0].c] })).json.error, 'not_now');
    await r.choose(0); await r.a.post({ action: 'next' });
    v = (await later.state()).vergogna; assert.equal(v.round, 2); assert.equal(v.active.length, 5); assert.ok(!v.me[0].played);
});

test('twenty players with only the base deck: everybody has a hand', async () => {
    const r = await room({ n: 20, settings: { news: false, adult: false } }), sizes = Object.values(r.game().hands).map((x) => x.length);
    assert.equal(new Set(sizes).size, 1); assert.ok(sizes[0] >= 7);
});

test('which white cards win: totals only, for the admin', async () => {
    const admin = await makeAdmin(site);
    site.db('DELETE FROM vergogna_wins');
    const r = await room({ n: 4, settings: { write: true } }), [p1, p2, p3] = r.players(), en = (p) => BANK.white[r.game().hands[p][0]][2];
    const won = en(p1), lost = en(p2);
    await r.play(p1); await r.play(p2); await r.play(p3, ['a card of mine']);
    const at = r.game().show.indexOf(p1);
    assert.equal((await r.choose(at)).status, 200);
    const rows = Object.fromEntries(site.db('SELECT * FROM vergogna_wins').map((w) => [w.card, [w.played, w.won, w.due.toFixed(2)]]));
    assert.deepEqual(rows, { [won]: [1, 1, '0.33'], [lost]: [1, 0, '0.33'] }, 'a card that somebody wrote is not kept here');
    const all = async () => (await admin.get('/api/vergogna_carte.php?all=1')).json.cards, find = async (en) => (await all()).find((c) => c.kind === 'white' && c.en === en);
    const wonCard = await find(won);
    assert.equal((await find(lost)).score, 0);
    assert.equal((await all()).length, BANK.black.length + BANK.white.length);
    assert.deepEqual(['played', 'won', 'score'].map((k) => wonCard[k]), [1, 1, 3]);
    // one answer alone wins nothing
    site.db('DELETE FROM vergogna_wins');
    const q = await room({ settings: { time: 60 } }), [one] = q.players();
    await q.play(one); q.late(); await q.view(); await q.choose(0);
    assert.equal(q.game().phase, 'reveal'); assert.deepEqual(site.db('SELECT * FROM vergogna_wins'), []);
});

test('the admin takes a card out of the game or marks it', async () => {
    const admin = await makeAdmin(site, 'vg_marks'), url = '/api/vergogna_carte.php', white = BANK.white[3][2], black = BANK.black[2][2];
    const mark = (body, o) => admin.post(url, body, o), has = (g, i) => [...g.deck.white, ...Object.values(g.hands).flat()].includes(i);
    const plain = await new Client(site).init();
    assert.equal((await plain.get(url + '?all=1')).status, 403); assert.equal((await plain.get('/pages/vergogna-carte.php')).status, 403);
    assert.equal((await plain.post(url, { kind: 'white', card: white, mark: 'off' })).status, 403);
    assert.equal((await mark({ kind: 'white', card: white, mark: 'off' }, { csrf: false })).status, 403);
    for (const bad of [{ kind: 'white', card: 'nothing', mark: 'off' }, { kind: 'red', card: white, mark: 'off' }, { kind: 'white', card: white, mark: 'x' }, { kind: 'white', card: [], mark: 'off' }]) assert.equal((await mark(bad)).status, 400);
    const before = (await (await room()).a.state()).cards.decks[BANK.white[3][0]][1];
    assert.equal((await mark({ kind: 'white', card: white, mark: 'off' })).status, 200);
    assert.equal((await mark({ kind: 'black', card: black, mark: 'look' })).status, 200);
    const r = await room();
    assert.ok(!has(r.game(), 3)); assert.ok(has(r.game(), 4)); assert.ok([...r.game().deck.black, r.game().black].includes(2), 'to review: still dealt');
    assert.equal((await r.a.state()).cards.decks[BANK.white[3][0]][1], before - 1);
    assert.deepEqual((await admin.get(url + '?all=1')).json.cards.filter((c) => c.mark).map((c) => [c.en, c.mark]), [[black, 'look'], [white, 'off']]);
    const marked = async () => (await admin.get(url + '?all=1')).json.cards.filter((c) => c.mark || c.note).map((c) => [c.en, c.mark, c.note]);
    assert.equal((await plain.post(url, { kind: 'white', card: white, note: 'x' })).status, 403);
    for (const note of ['x'.repeat(501), ['x']]) assert.equal((await mark({ kind: 'white', card: white, note })).status, 400);
    assert.equal((await mark({ kind: 'white', card: white, note: ' più corta ' })).status, 200);
    assert.deepEqual(await marked(), [[black, 'look', ''], [white, 'off', 'più corta']], 'a comment leaves the mark');
    await mark({ kind: 'white', card: white, mark: '' }); await mark({ kind: 'black', card: black, mark: '' });
    assert.deepEqual(await marked(), [[white, '', 'più corta']], 'and the mark leaves the comment');
    await mark({ kind: 'white', card: white, note: '' });
    assert.equal(site.db('SELECT COUNT(*) AS n FROM vergogna_marks')[0].n, 0);
    const place = async () => (await admin.get(url + '?all=1')).json.place;
    assert.equal(await place(), 0);
    assert.equal((await plain.post(url, { place: 7 })).status, 403); assert.equal((await mark({ place: -1 })).status, 400); assert.equal((await mark({ place: 'x' })).status, 400);
    assert.equal((await mark({ place: 212 })).status, 200); assert.equal(await place(), 212);
    assert.ok(has((await room()).game(), 3));
    assert.match((await admin.get('/pages/vergogna-carte.php?lang=it')).text, /Tutte le carte/);
});
