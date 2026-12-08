// tests/lefty.test.js — left-handed mode: the cookie copy of the choice lets the server print class="lefty" (no flash of the other layout)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { startSite } = require('./helpers');

test('class notes pages start mirrored when the vb_lefty cookie says so, and only then', async () => {
    const site = await startSite();
    try {
        const get = async (cookie) => (await (await fetch(`${site.base}/pages/appunti-guida.php`, { headers: cookie ? { Cookie: cookie } : {} })).text());
        assert.match(await get('vb_lefty=1'), /<html[^>]*class="lefty"/);
        assert.doesNotMatch(await get('vb_lefty=0'), /<html[^>]*class="lefty"/);
        assert.doesNotMatch(await get(''), /<html[^>]*class="lefty"/);
    } finally { await site.stop(); }
});
