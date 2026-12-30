// js/strumenti/reti.js — IPv4 subnets: network, broadcast, hosts, mask, and a network cut into smaller ones.
(function () {
    'use strict';
    const ip = (s) => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s.trim()); return m && m.slice(1).every((x) => x < 256) ? m.slice(1).reduce((t, x) => t * 256 + +x, 0) : null; };
    const text = (n) => [24, 16, 8, 0].map((b) => Math.floor(n / 2 ** b) % 256).join('.');
    const mask = (bits) => 2 ** 32 - 2 ** (32 - bits);
    /** "192.168.1.10/24", "192.168.1.10 255.255.255.0" -> { ip, bits } or null */
    function read(s) {
        const m = /^\s*([\d.]+)\s*(?:[/\s]\s*([\d.]+))?\s*$/.exec(s), a = m && ip(m[1]);
        if (a === null || a === undefined) return null;
        if (!m[2]) return { ip: a, bits: 24 };
        if (/^\d{1,2}$/.test(m[2])) return +m[2] <= 32 ? { ip: a, bits: +m[2] } : null;
        const k = ip(m[2]);
        for (let bits = 0; bits <= 32; bits++) if (mask(bits) === k || 2 ** (32 - bits) - 1 === k) return { ip: a, bits };   // a mask, or the wildcard of a router
        return null;
    }
    const KIND = [['10.0.0.0', 8, 'private'], ['172.16.0.0', 12, 'private'], ['192.168.0.0', 16, 'private'], ['127.0.0.0', 8, 'loop'], ['169.254.0.0', 16, 'auto'], ['100.64.0.0', 10, 'cgnat'], ['224.0.0.0', 4, 'multi'], ['192.0.2.0', 24, 'doc'], ['198.51.100.0', 24, 'doc'], ['203.0.113.0', 24, 'doc'], ['0.0.0.0', 8, 'special'], ['240.0.0.0', 4, 'special']];
    const start = (a, bits) => a - a % 2 ** (32 - bits);
    function net({ ip: a, bits }) {
        const size = 2 ** (32 - bits), first = start(a, bits), last = first + size - 1, small = bits > 30;   // /31 has two hosts and no broadcast (RFC 3021), /32 is one host
        const kind = KIND.find(([n, b]) => start(a, b) === ip(n));
        return { network: text(first), broadcast: small ? '' : text(last), from: text(small ? first : first + 1), to: text(small ? last : last - 1), hosts: small ? size : size - 2, mask: text(mask(bits)), wildcard: text(size - 1), bits, kind: kind ? kind[2] : 'public' };
    }
    /** The network cut into parts of `bits`; at most `max` of them are listed. */
    function split(a, bits, into, max = 256) { const size = 2 ** (32 - into), from = start(a, bits); return { total: 2 ** (into - bits), list: Array.from({ length: Math.min(max, 2 ** (into - bits)) }, (_, i) => net({ ip: from + i * size, bits: into })) }; }
    const api = { read, net, split };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-reti');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { in: 'Indirizzo e rete', bad: 'Scrivi un indirizzo come 192.168.1.10/24 o 192.168.1.10 255.255.255.0.', network: 'Rete', broadcast: 'Broadcast', from: 'Primo host', to: 'Ultimo host', hosts: 'Host', mask: 'Maschera', wildcard: 'Wildcard', kind: 'Tipo', bin: 'In binario', cut: 'Dividi in reti più piccole', no: 'Non dividere', nets: 'reti da', each: 'host', more: 'Sono mostrate le prime 256.',
            k: { private: 'privata', loop: 'del computer stesso (loopback)', auto: 'automatica, senza DHCP', cgnat: 'condivisa dall\'operatore (CGNAT)', multi: 'multicast', doc: 'per gli esempi', special: 'riservata', public: 'pubblica' }, note: 'In grassetto i bit della rete, il resto è per gli host.' }
        : { in: 'Address and network', bad: 'Write an address like 192.168.1.10/24 or 192.168.1.10 255.255.255.0.', network: 'Network', broadcast: 'Broadcast', from: 'First host', to: 'Last host', hosts: 'Hosts', mask: 'Mask', wildcard: 'Wildcard', kind: 'Kind', bin: 'In binary', cut: 'Cut into smaller networks', no: 'Do not cut', nets: 'networks of', each: 'hosts', more: 'The first 256 are shown.',
            k: { private: 'private', loop: 'the computer itself (loopback)', auto: 'automatic, without DHCP', cgnat: 'shared by the provider (CGNAT)', multi: 'multicast', doc: 'for examples', special: 'reserved', public: 'public' }, note: 'In bold the bits of the network, the rest is for the hosts.' };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    const field = el('input', { className: 'input rt-in', type: 'text', spellcheck: false, autocomplete: 'off', value: '192.168.1.10/24' }), bad = el('p', { className: 'bad' }), out = el('div'), cut = el('select', { className: 'input' }), list = el('div');
    bad.setAttribute('role', 'alert');
    const n = (x) => x.toLocaleString(document.documentElement.lang || 'en');
    let now = null;
    function parts() {
        list.replaceChildren();
        if (!now || !+cut.value) return;
        const s = split(now.ip, now.bits, +cut.value);
        list.append(el('div', { className: 'rt-scroll' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['network', 'from', 'to', 'broadcast'].map((k) => el('th', { textContent: T[k], scope: 'col' })))]), el('tbody', {}, s.list.map((x) => el('tr', {}, [`${x.network}/${x.bits}`, x.from, x.to, x.broadcast || '—'].map((v) => el('td', { textContent: v })))))])]), ...(s.total > 256 ? [el('p', { className: 'hint', textContent: T.more })] : []));
    }
    function draw() {
        now = read(field.value);
        bad.textContent = now || !field.value.trim() ? '' : T.bad;
        if (!now) { out.replaceChildren(); cut.replaceChildren(); parts(); return; }
        const x = net(now), bits = now.ip.toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.'), at = now.bits + Math.floor(Math.min(now.bits, 31) / 8);
        out.replaceChildren(el('dl', { className: 'rt-facts' }, [['network', `${x.network}/${x.bits}`], ['mask', x.mask], ['from', x.from], ['to', x.to], ['broadcast', x.broadcast || '—'], ['hosts', n(x.hosts)], ['wildcard', x.wildcard], ['kind', T.k[x.kind]]].map(([k, v]) => el('div', {}, [el('dt', { textContent: T[k] }), el('dd', { textContent: v })]))),
            el('p', { className: 'rt-bin' }, [el('b', { textContent: bits.slice(0, at) }), bits.slice(at)]), el('p', { className: 'hint', textContent: T.note }));
        cut.replaceChildren(el('option', { value: 0, textContent: T.no }), ...Array.from({ length: Math.max(0, Math.min(30, now.bits + 12) - now.bits) }, (_, i) => now.bits + 1 + i).map((b) => el('option', { value: b, textContent: `/${b}: ${n(2 ** (b - now.bits))} ${T.nets} ${n(2 ** (32 - b) - 2)} ${T.each}` })));
        parts();
    }
    field.addEventListener('input', draw); cut.addEventListener('change', parts);
    root.append(el('label', { className: 'md-field' }, [el('span', { textContent: T.in }), field]), bad, out, el('label', { className: 'md-field' }, [el('span', { textContent: T.cut }), cut]), list);
    draw();
})();
