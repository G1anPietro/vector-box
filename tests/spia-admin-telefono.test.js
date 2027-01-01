// tests/spia-admin-telefono.test.js — the admin LIVE panel of the spy game when everybody shares one phone: the match is only in that phone.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, makeAdmin, Client } = require('./helpers');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* the browser part is skipped */ }

test('one phone: the panel shows the place, the spy and the roles, with and without the network; who is not admin has no panel', { skip: !chromium }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const admin = await makeAdmin(site);
        const open = async (cookies) => {
            const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' });
            if (cookies) await ctx.addCookies([...(cookies instanceof Map ? cookies : Object.entries(cookies))].map(([name, value]) => ({ name, value: String(value), url: site.base })));
            const p = await ctx.newPage(), asked = p.waitForResponse('**/api/check_session.php');
            await p.goto(site.base + '/pages/spia.html');
            await p.waitForFunction(() => window.SpiaApp); await asked;
            if (cookies) await p.waitForFunction(() => window.__spiaExt);
            await p.evaluate(() => { SpiaLocal.create({}, ['Anna', 'Bruno', 'Carla', 'Dario']); SpiaLocal.act('start'); localStorage.setItem('spia_mode', JSON.stringify('local')); });
            await p.reload(); await p.waitForFunction(() => window.SpiaApp?.state?.local);
            if (cookies) await p.waitForFunction(() => window.__spiaExt);
            return [ctx, p];
        };
        const hold = async (p) => { await p.locator('#spia-title').hover({ position: { x: 40, y: 10 } }); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up(); };
        const [ctx, p] = await open(admin.cookies);
        const truth = await p.evaluate(() => { const st = SpiaApp.state, name = (id) => st.players.find((x) => x.id === id).name, place = st.cards.find((c) => !c.spy).location_id;
            return { spy: name(st.cards.find((c) => c.spy).player_id), place: SpiaApp.locName(place, []), roles: st.cards.filter((c) => !c.spy).map((c) => [name(c.player_id), SpiaApp.roleName(place, c.role, [])]) }; });
        const check = async () => {
            const card = p.locator('section.panel', { hasText: '📱' }); await card.waitFor();
            const rows = await card.locator('li').allInnerTexts(), text = await card.innerText();
            assert.ok(text.includes(truth.place), text);
            assert.match(rows.find((r) => r.includes(truth.spy)), /SPIA/); assert.equal(rows.filter((r) => /SPIA/.test(r)).length, 1);
            for (const [n, role] of truth.roles) assert.ok(rows.find((r) => r.includes(n)).includes(role), n);
        };
        await hold(p); await check();
        await p.getByText('Chiudi', { exact: true }).click();
        await ctx.setOffline(true); await hold(p); await check();
        await p.getByText('Chiudi', { exact: true }).click();

        // the spy gets a role of the place that nobody has, the same after a reload; marked as "you", its card looks like the others
        await ctx.setOffline(false);
        const fake = async () => (await p.locator('section.panel li', { hasText: truth.spy }).filter({ hasText: 'SPIA' }).innerText()).match(/finto: ([^),]+)/)[1];
        await hold(p); await check(); const role = await fake();
        const roles = await p.evaluate(async () => { const st = SpiaApp.state, place = SpiaLocal.free().location_id, all = (await (await fetch('../assets/spia/locations.json')).json()).locations.find((l) => l.id === place).roles;
            const taken = st.cards.filter((c) => !c.spy).map((c) => c.role); return all.map((_, i) => i).filter((i) => !taken.includes(i)).map((i) => SpiaApp.roleName(place, i, [])); });
        assert.ok(roles.includes(role), role);
        const again = async () => { await p.reload(); await p.waitForFunction(() => window.__spiaExt && window.SpiaApp?.state?.local); };
        await again(); await hold(p); assert.equal(await fake(), role); await p.getByText('Chiudi', { exact: true }).click();
        const card = () => p.evaluate((n) => { const st = SpiaApp.state, c = st.cards.find((x) => x.player_id === st.players.find((y) => y.name === n).id); return { spy: c.spy, x: c.x, text: c.spy ? '' : SpiaApp.locName(c.location_id, []) + '|' + SpiaApp.roleName(c.location_id, c.role, []) }; }, truth.spy);
        assert.deepEqual(await card(), { spy: true, x: undefined, text: '' }, 'nobody is marked by itself: a friend who is the spy must know it');
        await p.evaluate((n) => localStorage.setItem('spia_ext', JSON.stringify({ ...JSON.parse(localStorage.getItem('spia_ext')), me: n })), truth.spy);
        await again(); await p.waitForFunction(() => SpiaApp.state.cards.some((c) => c.x));
        assert.deepEqual(await card(), { spy: false, x: 1, text: truth.place + '|' + role });
        await hold(p); await check(); await p.getByText('Chiudi', { exact: true }).click();

        // the mark is put by holding the name in the list of the players, before the round
        await p.evaluate(() => { localStorage.removeItem('spia_ext'); SpiaLocal.create({}, ['Anna', 'Bruno', 'Carla']); }); await again();
        const chip = await p.locator('#my-players .name-chip', { hasText: 'Bruno' }).locator('span').last().boundingBox();
        await p.mouse.move(chip.x + 5, chip.y + 5); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up();
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('spia_ext')).me), 'Bruno');
        const [, other] = await open(null);
        await hold(other); assert.equal(await other.evaluate(() => !!window.__spiaExt), false); assert.equal(await other.getByText('LIVE').count(), 0);
    } finally { await browser.close(); await site.stop(); }
});

test('one phone in other hands: the admin sees the match, closing it takes it away; rooms nobody uses are not in the list', { skip: !chromium }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const admin = await makeAdmin(site), rooms = async () => (await admin.get('/api/spia.php?action=live')).json.rooms;
        const until = async (f) => { for (let i = 0; i < 60; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 150)); } assert.fail('never happened'); };
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' }), p = await ctx.newPage(), errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(site.base + '/pages/spia.html'); await p.waitForFunction(() => window.SpiaApp && window.SESSION_STATE);
        await p.evaluate(() => { SpiaLocal.create({}, ['Anna', 'Bruno', 'Carla', 'Dario']); localStorage.setItem('spia_mode', JSON.stringify('local')); });
        await p.reload(); await p.waitForFunction(() => window.SpiaApp?.state?.local);
        assert.equal((await until(async () => (await rooms())[0])).round, null);
        await p.evaluate(() => { SpiaLocal.act('start'); SpiaApp.refresh(); });
        const live = await until(async () => (await rooms()).find((r) => r.round)), truth = await p.evaluate(() => ({ cards: SpiaApp.state.cards, place: SpiaLocal.free().location_id }));
        assert.equal(live.code, ''); assert.equal(live.round.location_id, truth.place); assert.equal(live.round.spy_count, 1);
        assert.deepEqual(live.players.map((x) => [x.name, x.spy, x.role]), ['Anna', 'Bruno', 'Carla', 'Dario'].map((n, i) => [n, truth.cards[i].spy, truth.cards[i].role ?? null]));

        // the panel, opened on the admin's own phone from the first page of the game
        const mine = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' });
        await mine.addCookies([...admin.cookies].map(([name, value]) => ({ name, value: String(value), url: site.base })));
        const a = await mine.newPage(); await a.goto(site.base + '/pages/spia.html'); await a.waitForFunction(() => window.__spiaExt);
        await a.locator('#spia-title').hover({ position: { x: 40, y: 10 } }); await a.mouse.down(); await a.waitForTimeout(1000); await a.mouse.up();
        const card = a.locator('section.panel', { hasText: '📱' }); await card.waitFor();
        assert.equal(await card.locator('li', { hasText: 'SPIA' }).count(), 1); assert.match(await card.innerText(), /Anna[\s\S]*Dario/);
        if (process.env.SHOT2) await a.screenshot({ path: process.env.SHOT2 });

        // closed on the phone: gone from the server too
        await p.getByLabel('Menu').click(); await p.getByText('Termina la partita', { exact: true }).click(); await p.screenshot({ path: process.env.SHOT || '/dev/null', type: 'png' });
        await p.locator('.btn.danger', { hasText: /^Esci$/ }).last().click();
        await until(async () => !(await rooms()).length);
        const id = await p.evaluate(() => localStorage.getItem('vb_phone_match')), guest = await new Client(site).init();
        const send = (body) => guest.post('/api/spia.php', { action: 'local_live', game: 'spia', id, ...body });

        // rubbish is refused or cleaned, and the copy goes away by itself
        assert.equal((await send({ id: 'x' })).status, 401); assert.equal((await send({ game: 'poker' })).status, 400); assert.equal((await new Client(site).post('/api/spia.php', { action: 'local_live', game: 'spia', id })).status, 403);
        assert.equal((await send({ players: [{ name: ['x'] }, 7, { name: '  Eva ', spy: 'yes', role: '1' }], round: { location_id: 'nowhere', custom_locations: 5 } })).status, 200);
        const [odd] = await rooms(); assert.deepEqual([odd.round, odd.players.length, odd.players[0].name, odd.players[0].spy, odd.players[0].role], [null, 1, 'Eva', null, null]);
        site.db('UPDATE spia_local SET updated_at = updated_at - 1801'); assert.equal((await rooms()).length, 0);

        // rooms: in the list while a phone is there, out of it when nobody has opened it for half an hour or nothing has moved for two
        const room = async (game) => (await guest.post('/api/spia.php', { action: 'create', game, players: ['Uno'] })).json.code;
        const shown = async (code) => (await rooms()).some((r) => r.code === code), age = (code, seen, moved) => {
            site.db('UPDATE spia_devices SET last_seen = ? WHERE room_id = (SELECT id FROM spia_rooms WHERE code = ?)', [Math.floor(Date.now() / 1000) - seen, code]);
            site.db('UPDATE spia_rooms SET updated_at = ? WHERE code = ?', [Math.floor(Date.now() / 1000) - moved, code]); };
        const spy = await room('spia'), missions = await room('missioni');
        assert.ok(await shown(spy)); assert.ok(await shown(missions));
        age(spy, 1700, 7000); assert.ok(await shown(spy));
        age(spy, 1900, 1900); assert.equal(await shown(spy), false);
        age(spy, 5, 7300); assert.equal(await shown(spy), false);
        age(missions, 20000, 80000); assert.ok(await shown(missions));
        age(missions, 22000, 22000); assert.equal(await shown(missions), false);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); await site.stop(); }
});

test('one phone, seen from another device: every round has its fake role for the spy, also when the phone is the admin\'s, with the card disguised', { skip: !chromium }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const admin = await makeAdmin(site);
        const until = async (f) => { for (let i = 0; i < 80; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 150)); } assert.fail('never happened'); };
        await Promise.all(['Visitor', 'Admin'].map(async (who) => {
            const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' });
            if (who === 'Admin') await ctx.addCookies([...admin.cookies].map(([name, value]) => ({ name, value: String(value), url: site.base })));
            const p = await ctx.newPage(), ready = () => p.waitForFunction((a) => window.SpiaApp?.state?.local && window.SESSION_STATE && (!a || window.__spiaExt), who === 'Admin');
            await p.goto(site.base + '/pages/spia.html'); await p.waitForFunction(() => window.SpiaApp && window.SESSION_STATE);
            await p.evaluate((w) => { SpiaLocal.create({ spies: 2 }, [w, 'Bruno', 'Carla', 'Dario', 'Elio']); SpiaLocal.act('start'); localStorage.setItem('spia_mode', JSON.stringify('local')); localStorage.setItem('spia_ext', JSON.stringify({ me: w })); }, who);
            await p.reload(); await ready();
            const room = async (n) => (await admin.get('/api/spia.php?action=live')).json.rooms.find((r) => r.players[0].name === who && r.round?.number === n);
            for (let n = 1; n <= 4; n++) {
                // the truth is in the saved match: the card of the admin who is the spy is disguised on the page
                const real = await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('spia_local')).round; return { place: r.location_id, assign: Object.values(r.assign), card: SpiaApp.state.cards[0] }; });
                const check = (r) => {
                    assert.equal(r.round.location_id, real.place); assert.equal(r.round.spy_count, 2);
                    assert.deepEqual(r.players.map((x) => [x.spy, x.role]), real.assign.map((x) => [x.spy, x.role]));
                    const all = r.players.map((x) => (x.spy ? x.fake_role : x.role));
                    assert.ok(all.every(Number.isInteger), JSON.stringify(r.players)); assert.equal(new Set(all).size, 5, 'a role nobody else has');
                    return r.players.map((x) => x.fake_role);
                };
                let fake = check(await until(() => room(n)));
                if (who === 'Admin') fake = await until(async () => { const f = check(await room(n)); return (!real.card.x || f[0] === real.card.role) && f; });
                await p.evaluate(() => { SpiaLocal.act('seen', { player_id: 2 }); SpiaLocal.act('end'); SpiaApp.refresh(); });
                assert.deepEqual(check(await until(async () => { const r = await room(n); return r.round.status === 'ended' && r; })), fake, 'the same for the whole round');
                await p.evaluate(() => { SpiaLocal.act('start'); SpiaApp.refresh(); });
            }
            if (who === 'Visitor') return;
            await p.locator('#spia-title').hover({ position: { x: 40, y: 10 } }); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up();
            await p.waitForResponse('**/api/spia.php?action=live'); await p.waitForTimeout(300);
            assert.equal(await p.locator('section.panel', { hasText: 'Admin' }).filter({ hasText: '📱' }).count(), 1, 'its own match once');
        }));
    } finally { await browser.close(); await site.stop(); }
});

test('Botola, Flags and Never have I ever on one phone: names, lives and points in the panel, never the sentences; alone is nobody\'s business', { skip: !chromium }, async () => {
    const site = await startSite(), browser = await chromium.launch();
    try {
        const admin = await makeAdmin(site), rooms = async () => (await admin.get('/api/spia.php?action=live')).json.rooms;
        const until = async (f) => { for (let i = 0; i < 80; i++) { const x = await f(); if (x) return x; await new Promise((r) => setTimeout(r, 150)); } assert.fail('never happened'); };
        const phone = async (page, before) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' }), p = await ctx.newPage(), sent = [];
            p.on('pageerror', (e) => assert.fail(e.message)); p.on('request', (r) => { if (r.method() === 'POST' && (r.postData() || '').includes('local_live')) sent.push(r.postData()); });
            if (before) await ctx.addInitScript(before); await p.goto(site.base + '/pages/' + page); return [p, sent]; };
        const mine = (game) => async () => (await rooms()).find((r) => r.game === game);
        const [[bo], [bd], [nh, nhSent], [alone, aloneSent]] = await Promise.all([phone('botola.html'), phone('bandiere.html'),
            phone('nonhomai.html', () => { if (localStorage.nh_players) return; localStorage.nh_settings = JSON.stringify({ lives: true, livesN: 3 }); localStorage.nh_players = JSON.stringify([{ name: 'Ada', lives: 3 }, { name: 'Ugo', lives: 3 }]); }), phone('botola.html')]);
        for (const p of [bo, bd]) { await p.getByRole('button', { name: 'Un telefono per tutti' }).click(); const names = p.locator('.bo-row input, .bd-row input'); await names.nth(0).fill('Ada'); await names.nth(1).fill('Ugo'); await p.locator('.btn.primary.big').click(); }
        await nh.locator('.btn.primary.big').first().click();
        await alone.getByRole('button', { name: 'Gioca da solo' }).click(); await alone.getByRole('button', { name: 'Via con il quiz' }).click(); await alone.locator('.bo-opts').waitFor();
        const [B, F, N] = await Promise.all(['botola', 'bandiere', 'nonhomai'].map((g) => until(mine(g))));
        for (const r of [B, F, N]) { assert.deepEqual(r.players.map((x) => x.name), ['Ada', 'Ugo']); assert.equal(r.round, null); assert.equal(r.local.round, 1); }
        assert.equal(B.players[0].lives, 1); assert.ok(B.local.question.length > 5); assert.equal(F.players[0].points, 0); assert.equal(N.players[1].lives, 3); assert.equal(N.local.question, '');
        assert.ok(!nhSent.join().includes('ai mai') && !nhSent.join().includes('history')); assert.deepEqual(aloneSent, []);

        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT' });
        await ctx.addCookies([...admin.cookies].map(([name, value]) => ({ name, value: String(value), url: site.base })));
        const a = await ctx.newPage(); await a.goto(site.base + '/pages/cucu.html'); await a.waitForFunction(() => window.__spiaExt);
        await a.locator('#spia-title').hover({ position: { x: 40, y: 10 } }); await a.mouse.down(); await a.waitForTimeout(1000); await a.mouse.up();
        await a.locator('section.panel', { hasText: 'Non ho mai' }).waitFor(); assert.equal(await a.locator('section.panel', { hasText: '📱' }).count(), 3);
        if (process.env.SHOT3) await a.screenshot({ path: process.env.SHOT3 });
        await bo.evaluate(() => history.back()); await nh.evaluate(() => history.back()); await nh.locator('.sheet .btn.primary').click();
        await until(async () => !(await mine('botola')()) && !(await mine('nonhomai')()));
    } finally { await browser.close(); await site.stop(); }
});
