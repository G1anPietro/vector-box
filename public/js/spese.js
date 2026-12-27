// js/spese.js — Split the costs: a group, a link, everybody writes what they paid, the page says who gives how much to whom (api/spese.php).
// Money is whole cents everywhere; the sums are the four functions at the top, tried in tests/spese.test.js.
(function (root) {
    'use strict';
    const MAX = 100000000;   // a million, like the server

    /** What a person wrote, in cents: 12 · 12,5 · 12.50 · 1.234,50 · 1,234.50 · 1 234; null when it is not an amount. One mark with three digits after it is a thousand. */
    function cents(text) {
        const s = String(text).replace(/[\s'’€$£]/g, '').replace(/(\d)[.,]$/, '$1');
        const m = /^(\d{1,3}(?:([.,])\d{3})?(?:\2\d{3})*|\d+)?(?:([.,])(\d{1,2}))?$/.exec(s);
        if (!m || (m[2] && (m[2] === m[3] || s[0] === '0'))) return null;
        const c = Number((m[1] || '').replace(/[.,]/g, '')) * 100 + Number((m[4] || '').padEnd(2, '0'));
        return c >= 1 && c <= MAX ? c : null;
    }
    /** The part of each person: [[person, cents]…]. The parts always add up to the total; who gets the odd cents changes from one expense to the next. */
    function split(item) {
        const n = item.for.length, odd = item.cents % n, first = [...item.id].reduce((t, c) => t + c.charCodeAt(0), 0);
        return item.for.map((p, i) => [p, Math.floor(item.cents / n) + ((i + first) % n < odd ? 1 : 0)]);
    }
    /** What each person has to get back (plus) or to give (minus). */
    function balances(people, items) {
        const b = new Map(people.map(([id]) => [id, 0]));
        for (const x of items) {
            b.set(x.by, b.get(x.by) + x.cents);
            for (const [p, c] of split(x)) b.set(p, b.get(p) - c);
        }
        return b;
    }
    /** Few payments that settle everything: [[from, to, cents]…], never more than the people minus one. First who matches exactly, then the biggest debt with the biggest credit. */
    function settle(b) {
        const sorted = (sign) => [...b].filter(([, c]) => c * sign > 0).map(([p, c]) => [p, c * sign]).sort((x, y) => y[1] - x[1] || x[0] - y[0]);
        const owe = sorted(-1), get = sorted(1), out = [];
        for (const o of owe) {
            const g = get.find((x) => x[1] === o[1]);
            if (g) { out.push([o[0], g[0], o[1]]); o[1] = g[1] = 0; }
        }
        const top = (list) => list.reduce((a, x) => (x[1] > a[1] ? x : a), [0, 0]);
        for (;;) {
            const o = top(owe), g = top(get), c = Math.min(o[1], g[1]);
            if (!c) return out;
            out.push([o[0], g[0], c]); o[1] -= c; g[1] -= c;
        }
    }

    const api = { cents, split, balances, settle };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Spese = api;
    VBI18N.add('it', {
        title: 'Dividi le spese: chi deve quanto a chi — Talvera · vector-box', desc: 'Dividi le spese di una cena, un viaggio o una casa: ognuno scrive che cosa ha pagato e la pagina dice chi deve quanto a chi. Gratis, senza account.',
        back: '← Giochi', h1: 'Dividi le spese',
        lead: 'Fai un gruppo e manda il link. Ognuno scrive che cosa ha pagato, la pagina dice chi deve quanto a chi.',
        yours: 'I tuoi gruppi', new_group: 'Un gruppo nuovo', group: 'Nome del gruppo', group_eg: 'Weekend al mare', people: 'Chi c\'è', one_more: 'Un\'altra persona', person_n: 'Persona {n}', currency: 'Moneta', create: 'Crea il gruppo',
        owes: '{a} deve a {b}', paid: 'Pagato', even: 'Siete pari.', nothing: 'Ancora nessuna spesa.', total: 'Speso in tutto',
        paid_ok: 'Segnato. Se hai sbagliato, lo trovi tra le spese e lo togli.',
        add: 'Aggiungi una spesa', copy_sums: 'Copia i conti', link: 'Il link del gruppo', link_note: 'Chi ha il link vede tutto e può scrivere.',
        items: 'Le spese', by_all: 'Pagato da {a} per tutti', by_for: 'Pagato da {a} per {b}', gave: '{a} ha ridato i soldi a {b}',
        who: 'Persone e saldi', who_note: 'Più: deve ricevere. Meno: deve dare. Per correggere un nome, toccalo.', add_person: 'Aggiungi', new_person: 'Nome della persona nuova', name_of: 'Nome', take_off: 'Togli',
        until: 'Il gruppo si cancella da solo il {d}, se nessuno ci scrive più.', del: 'Cancella il gruppo', del_sure: 'Cancello il gruppo con tutte le spese, per tutti? Non si torna indietro.', other: 'Altri gruppi',
        no_save: 'Questo browser non salva niente: tieni da parte il link, altrimenti perdi il gruppo.',
        what: 'Che cosa', what_eg: 'Pizza', amount: 'Quanto', payer: 'Chi ha pagato', for_who: 'Per chi', all: 'Tutti', none: 'Nessuno', each: 'a testa', save: 'Salva', cancel: 'Annulla', remove: 'Cancella la spesa', remove_sure: 'Cancello questa spesa?',
        t_add: 'Una spesa nuova', t_edit: 'Correggi la spesa', t_pay: 'Soldi ridati',
        e_gone: 'Questo gruppo non c\'è più: è scaduto o chi l\'ha creato l\'ha cancellato.', e_changed: 'Qualcuno ha appena cambiato i conti. Guarda come sono adesso e riprova.', e_name_taken: 'Ci sono due persone con lo stesso nome: aggiungi un\'iniziale.',
        e_full: 'Il gruppo è pieno: al massimo 30 persone e 500 spese.', e_in_use: 'Questa persona è in qualche spesa: prima toglila da lì.', e_two: 'Scrivi almeno due persone.', e_bad_amount: 'Scrivi una cifra, per esempio 12,50. Al massimo un milione.', e_what: 'Scrivi che cosa avete comprato.', e_payer: 'Scegli chi ha pagato.', e_nobody: 'Scegli per chi è la spesa.', e_group: 'Dai un nome al gruppo.',
    });
    VBI18N.add('en', {
        lead: 'Make a group and send the link. Everybody writes what they paid, the page says who owes how much to whom.',
        person_n: 'Person {n}', owes: '{a} owes {b}', paid: 'Paid', even: 'You are all even.', nothing: 'No expenses yet.', total: 'Spent in all',
        paid_ok: 'Done. If it was a mistake, you find it among the expenses and can delete it.',
        by_all: 'Paid by {a} for everybody', by_for: 'Paid by {a} for {b}', gave: '{a} paid back {b}', name_of: 'Name', take_off: 'Remove',
        until: 'The group deletes itself on {d}, if nobody writes in it any more.', del_sure: 'Delete the group and all its expenses, for everybody? There is no way back.', remove_sure: 'Delete this expense?',
        all: 'Everybody', none: 'Nobody', each: 'each', t_add: 'A new expense', t_edit: 'Correct the expense', t_pay: 'Money paid back',
        e_gone: 'This group is gone: it has expired or whoever made it deleted it.', e_changed: 'Somebody has just changed the accounts. Look at them now and try again.', e_name_taken: 'Two people have the same name: add an initial.',
        e_full: 'The group is full: 30 people and 500 expenses at most.', e_in_use: 'This person is in some expenses: take them off those first.', e_two: 'Write at least two people.', e_bad_amount: 'Write an amount, for example 12.50. A million at most.', e_what: 'Write what you bought.', e_payer: 'Choose who paid.', e_nobody: 'Choose who the expense is for.', e_group: 'Give the group a name.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), API = '../api/spese.php', VIEWS = ['start', 'group', 'form'];
        const shelf = VBLink.shelf('vb_spese');
        let view = '', err = '', busy = false, G = null, form = null;   // G = the group as the server last sent it; form = the expense being written
        const call = (body, query) => VBLink.call(API + (query || ''), body, ['gone', 'changed', 'name_taken', 'full', 'in_use', 'bad_amount']);
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
        const own = (tag, text, cls) => { const e = el(tag, cls, text); e.translate = false; return e; };   // names and amounts: never translated
        const button = (text, cls, act) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
        const money = (c, plus) => new Intl.NumberFormat(VBLang.ui, { style: 'currency', currency: G.currency, signDisplay: plus ? 'exceptZero' : 'auto' }).format(c / 100);
        const nameOf = (p) => (G.people.find(([id]) => id === p) || [0, '?'])[1];
        /** A sentence with elements in it: {a} and {b} are put in their place. */
        const fill = (text, parts) => text.split(/(\{[ab]\})/).filter(Boolean).map((t) => (/^\{[ab]\}$/.test(t) ? parts[t[1]] : t));
        const hash = () => { const id = decodeURIComponent(location.hash.slice(1)); return VBLink.isId(id) ? id : ''; };
        const linkOf = () => location.href.split('#')[0].split('?')[0] + '#' + G.id;

        const sync = VBBack(() => view === 'form', () => { err = ''; show('group'); });
        function show(v, focus) {
            view = v; paint(); sync();
            const f = focus && $(focus);
            if (f) f.focus({ preventScroll: true });
            if (focus) $('cs-top').scrollIntoView({ block: 'nearest' });
        }
        function fail(code, focus) { err = code; paint(); if (focus) $(focus).focus(); }
        function paint() {
            for (const v of VIEWS) $('cs-' + v).hidden = v !== view;
            $('cs-err').textContent = err ? T('e_' + err) : '';
            if (view === 'start') paintStart(); else if (view === 'group') paintGroup(); else if (view === 'form') paintForm();
        }

        function paintStart() {
            $('cs-yours').hidden = !shelf.rows.length;
            $('cs-list').replaceChildren(...shelf.rows.map((g) => { const li = el('li'), a = own('a', g.name || '?'); a.href = '#' + g.id; li.append(a); return li; }));
            [...$('cs-people').children].forEach((i, n) => i.setAttribute('aria-label', T('person_n', { n: n + 1 })));
        }
        function personInput() {
            const i = document.createElement('input');
            Object.assign(i, { type: 'text', maxLength: 24, autocomplete: 'off', spellcheck: false, translate: false });
            i.setAttribute('autocapitalize', 'words');
            $('cs-people').append(i);
            $('cs-more').hidden = $('cs-people').children.length >= 30;
            return i;
        }

        function paintGroup() {
            const b = balances(G.people, G.items), debts = settle(b), spent = G.items.filter((x) => !x.pay).reduce((t, x) => t + x.cents, 0);
            $('cs-name').textContent = G.name;
            $('cs-owe').replaceChildren(...debts.map(([from, to, c], n) => {
                const li = el('li'), p = el('p'), done = button(T('paid'), '', () => pay(from, to, c));
                p.id = 'cs-owe-' + n; done.setAttribute('aria-describedby', p.id);
                p.append(...fill(T('owes'), { a: own('b', nameOf(from)), b: own('b', nameOf(to)) }));
                li.append(p, own('strong', money(c)), done);
                return li;
            }));
            $('cs-even').hidden = debts.length > 0;
            $('cs-even').textContent = T(G.items.length ? 'even' : 'nothing');
            $('cs-total').hidden = !spent;
            $('cs-total').replaceChildren(el('span', '', T('total')), own('b', money(spent)));
            $('cs-sums').hidden = !debts.length;
            $('cs-link').value = linkOf();
            $('cs-share').hidden = !navigator.share;
            $('cs-nosave').hidden = shelf.keeps;
            $('cs-items-h').hidden = !G.items.length;
            $('cs-items').replaceChildren(...G.items.map((x) => {
                const li = el('li'), row = button('', '', () => edit(x)), small = el('small'), text = el('span'), a = own('b', nameOf(x.by));
                if (!x.pay) text.append(own('strong', x.what));
                small.append(...(x.pay ? fill(T('gave'), { a, b: own('b', nameOf(x.for[0])) }) : x.for.length === G.people.length ? fill(T('by_all'), { a }) : fill(T('by_for'), { a, b: own('span', x.for.map(nameOf).join(', ')) })));
                text.append(small);
                row.append(text, own('b', money(x.cents), 'cs-sum'));
                li.append(row);
                return li;
            }));
            if (!$('cs-who').contains(document.activeElement)) {   // a name is being written: it stays as it is
                const used = new Set(G.items.flatMap((x) => [x.by, ...x.for]));
                $('cs-who').replaceChildren(...G.people.map(([id, name]) => {
                    const li = el('li'), i = document.createElement('input');
                    Object.assign(i, { type: 'text', maxLength: 24, value: name, autocomplete: 'off', spellcheck: false, translate: false });
                    i.setAttribute('aria-label', T('name_of'));
                    i.addEventListener('change', async () => {
                        const text = i.value.trim();
                        if (!text || text === nameOf(id) || !await change({ action: 'person', person: id, name: text })) i.value = nameOf(id);
                    });
                    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); });
                    li.append(i, own('b', money(b.get(id), true), 'cs-sum'));
                    if (!used.has(id) && G.people.length > 2) { const off = button(T('take_off'), '', () => change({ action: 'person_off', person: id })); li.append(off); }
                    return li;
                }));
            }
            $('cs-until').textContent = T('until', { d: new Date(G.expires_at * 1000).toLocaleDateString(VBLang.ui, { day: 'numeric', month: 'long', year: 'numeric' }) });
            $('cs-del').hidden = !(shelf.get(G.id) || {}).token;
        }

        function edit(x) {
            const last = (shelf.get(G.id) || {}).by;   // who paid the last time on this phone
            form = x ? { ...x, isNew: false } : { id: VBLink.code(), by: G.people.some(([id]) => id === last) ? last : 0, for: G.people.map(([id]) => id), what: '', cents: 0, isNew: true };
            err = ''; $('cs-said').textContent = '';
            $('cs-what').value = form.what;
            $('cs-amount').value = form.cents ? (form.cents / 100).toLocaleString(VBLang.ui, { minimumFractionDigits: 2, useGrouping: false }) : '';
            show('form', form.isNew ? 'cs-what' : 'cs-form-h');
        }
        function paintForm() {
            $('cs-form-h').textContent = T(form.pay ? 't_pay' : form.isNew ? 't_add' : 't_edit');
            for (const id of ['cs-what-box', 'cs-by-box', 'cs-for-box']) $(id).hidden = !!form.pay;
            $('cs-pay-line').replaceChildren(...(form.pay ? fill(T('gave'), { a: own('b', nameOf(form.by)), b: own('b', nameOf(form.for[0])) }) : []));
            const chips = (box, type, on, act) => box.replaceChildren(...G.people.map(([id, name]) => {
                const l = el('label'), i = document.createElement('input');
                Object.assign(i, { type, name: box.id, value: id, checked: on(id) });
                i.addEventListener('change', () => { act(id, i.checked); err = ''; $('cs-err').textContent = ''; hint(); });
                l.append(i, own('span', name));
                return l;
            }));
            chips($('cs-by'), 'radio', (id) => form.by === id, (id) => { form.by = id; });
            chips($('cs-for'), 'checkbox', (id) => form.for.includes(id), (id, on) => { form.for = on ? [...form.for, id] : form.for.filter((x) => x !== id); });
            $('cs-remove').hidden = form.isNew;
            hint();
        }
        /** What the page has understood, while the amount is being written. */
        function hint() {
            const c = cents($('cs-amount').value), all = form.for.length === G.people.length;
            $('cs-all').textContent = T(all ? 'none' : 'all');
            const parts = c && form.for.length > 1 ? [...new Set(split({ ...form, for: [...form.for].sort((a, b) => a - b), cents: c }).map((x) => x[1]))].sort((a, b) => a - b) : [];
            $('cs-hint').replaceChildren(...(c ? [own('b', money(c)), ...(parts.length ? [' · ', own('span', parts.map((x) => money(x)).join(' / ')), ' ' + T('each')] : [])] : []));
        }

        /** The new state from the server; an older answer that arrives late is thrown away. */
        function take(r) {
            if (r.same || !r.id || (G && G.id === r.id && r.rev < G.rev)) return;
            G = { id: r.id, name: r.name, currency: r.currency, people: r.people, items: r.items, rev: r.rev, expires_at: r.expires_at };
        }
        /** One change on the server; true if it is done. */
        async function change(body) {
            if (busy) return false;
            busy = true; err = ''; paint();
            const r = await call({ ...body, id: G.id });
            busy = false;
            if (r.code === 'changed') { take(await call(null, '?id=' + G.id)); show('group'); }
            if (r.code) { if (r.code === 'gone') lost(); else fail(r.code); return false; }
            take(r); paint();
            return r;
        }
        async function pay(from, to, c) {
            if (await change({ action: 'pay', rev: G.rev, item: { id: VBLink.code(), cents: c, by: from, for: [to] } })) { $('cs-said').textContent = T('paid_ok'); $('cs-name').focus({ preventScroll: true }); }
        }
        async function saveItem() {
            const c = cents($('cs-amount').value), what = $('cs-what').value.trim();
            if (!form.pay && !what) return fail('what', 'cs-what');
            if (!c) return fail('bad_amount', 'cs-amount');
            if (!form.by) { fail('payer'); return $('cs-by').querySelector('input').focus(); }
            if (!form.for.length) return fail('nobody', 'cs-all');
            const item = { id: form.id, v: form.v, what, cents: c, by: form.by, for: [...form.for].sort((a, b) => a - b) };
            let r = await change({ action: form.isNew ? 'add' : 'edit', item });
            if (!r) return;
            // sent before with an answer that never came, then corrected: the server has kept the first one
            const got = G.items.find((x) => x.id === item.id), key = (x) => JSON.stringify([x.what, x.cents, x.by, x.for]);
            if (form.isNew && got && got.v === 1 && [got.cents, got.by, ...got.for].join() !== [c, form.by, ...item.for].join()) r = await change({ action: 'edit', item: { ...item, v: got.v } });
            if (!r) return;
            if (!form.pay) shelf.put({ id: G.id, by: form.by });
            show('group', 'cs-name');
        }

        function lost() { if (G) shelf.drop(G.id); shelf.drop(hash()); G = null; err = 'gone'; if (location.hash) history.replaceState(null, '', location.pathname + location.search); show('start'); }
        async function open() {
            const id = hash();
            err = '';
            if (!id) { G = null; return show('start'); }
            if (G && G.id !== id) G = null;
            const r = await call(null, '?id=' + id);
            if (id !== hash()) return;   // another link meanwhile
            if (r.code === 'gone') return lost();
            if (r.code) { err = r.code; return show(G ? 'group' : 'start'); }
            take(r); shelf.put({ id, name: G.name });
            show('group');
        }
        async function refresh() {
            if (document.hidden || busy) return;
            if (view === 'start' && hash() && err) return open();
            if (view !== 'group') return;
            const { id, rev } = G, r = await call(null, `?id=${id}&rev=${rev}`);
            if (view !== 'group' || busy || !G || G.id !== id) return;
            if (r.code === 'gone') return lost();
            if (r.code) return;   // no signal for a moment: the next turn asks again
            if (!r.same) { take(r); paint(); }
        }

        for (let i = 0; i < 3; i++) personInput();
        $('cs-more').addEventListener('click', () => { const i = personInput(); paint(); i.focus(); });
        $('cs-start').addEventListener('submit', async (e) => {
            e.preventDefault();
            if (busy) return;
            const name = $('cs-group-name').value.trim(), people = [...$('cs-people').children].map((i) => i.value.trim()).filter(Boolean);
            if (!name) return fail('group', 'cs-group-name');
            if (people.length < 2) { fail('two'); return [...$('cs-people').children].find((i) => !i.value.trim()).focus(); }
            busy = true; err = ''; paint();
            const r = await call({ action: 'create', name, currency: $('cs-currency').value, people });
            busy = false;
            if (r.code) return fail(r.code);
            shelf.put({ id: r.id, name: r.name, token: r.token });
            take(r);
            e.target.reset();
            history.pushState(null, '', '#' + r.id);
            show('group', 'cs-name');
        });
        $('cs-new').addEventListener('click', () => edit(null));
        $('cs-form').addEventListener('submit', (e) => { e.preventDefault(); saveItem(); });
        $('cs-amount').addEventListener('input', hint);
        $('cs-all').addEventListener('click', () => { form.for = form.for.length === G.people.length ? [] : G.people.map(([id]) => id); paintForm(); });
        $('cs-cancel').addEventListener('click', () => { err = ''; show('group', 'cs-name'); });
        $('cs-remove').addEventListener('click', async () => { if (confirm(T('remove_sure')) && await change({ action: 'remove', item: { id: form.id, v: form.v } })) show('group', 'cs-name'); });
        $('cs-add-person').addEventListener('submit', async (e) => {
            e.preventDefault();
            const i = $('cs-new-person');
            if (!i.value.trim()) return fail('bad_name', 'cs-new-person');
            if (await change({ action: 'person', name: i.value })) { i.value = ''; i.focus(); }
        });
        /** The accounts as a message, in the language on the screen. */
        const sums = () => [G.name, ...[...$('cs-owe').children].map((li) => li.children[0].textContent + ': ' + li.children[1].textContent)].join('\n');
        $('cs-share').addEventListener('click', () => VBLink.share(sums(), linkOf()));
        $('cs-copy').addEventListener('click', async () => { const ok = await VBLink.copy(linkOf()); if (!ok) { $('cs-link').hidden = false; $('cs-link').select(); } $('cs-copied').textContent = T(ok ? 'copied' : 'no_copy'); });
        $('cs-sums').addEventListener('click', async () => { $('cs-said').textContent = T(await VBLink.copy(sums() + '\n' + linkOf()) ? 'copied' : 'no_copy'); });
        $('cs-del').addEventListener('click', async () => {
            if (!confirm(T('del_sure'))) return;
            const r = await call({ action: 'delete', id: G.id, token: shelf.get(G.id).token });
            if (r.code && r.code !== 'gone') return fail(r.code);
            shelf.drop(G.id); G = null; err = '';
            history.replaceState(null, '', location.pathname + location.search);
            show('start');
        });
        document.addEventListener('visibilitychange', refresh);
        setInterval(refresh, 15000);
        addEventListener('hashchange', open);
        addEventListener('vb-lang', () => { if (view) paint(); });
        open();
    });
})(typeof window !== 'undefined' ? window : globalThis);
