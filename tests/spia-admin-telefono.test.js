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
        const [, other] = await open(null);
        await hold(other); assert.equal(await other.evaluate(() => !!window.__spiaExt), false); assert.equal(await other.getByText('LIVE').count(), 0);
    } finally { await browser.close(); await site.stop(); }
});
