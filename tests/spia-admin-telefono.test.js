// tests/spia-admin-telefono.test.js — the admin LIVE panel of the spy game when everybody shares one phone: the match is only in that phone.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite, makeAdmin } = require('./helpers');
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
        const hold = async (p) => { const b = await p.locator('#spia-title').boundingBox(); await p.mouse.move(b.x + 40, b.y + 10); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up(); };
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
