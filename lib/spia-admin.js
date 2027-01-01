// lib/spia-admin.js
// Served by api/spia.php?action=ext to admin sessions only (never a public file).
//  - A long press on the game title (0.8s, no button on screen): the LIVE panel with every room, every role,
//    every location; in Cucù every player's card and lives (a tap on your own card: pick another one from the deck), in Botola the right answer and what everybody chose, in "Most likely to" who voted for whom, in "Would you rather" who picked A or B, in "The bomb" who holds it (never the fuse: nobody knows it but the server), in "Undercover" every role and both words. It works on any screen, also when you are not in a room and when the
//    players use other phones. In a Cucù room it opens as a half-height sheet, so the table stays in view.
//    A spy match on one phone alone: on this phone the panel reads it by itself (localRoom), the other phones send a copy (js/telefono-solo.js, code ''), and so do Botola, Flags and Never have I ever on one phone.
//  - Long-press one of your names on "this phone": marks that player as you (on one phone alone nobody is marked until you do it, and a second time takes the mark away).
//  - When you are the spy your card looks like a normal one (the place and a role nobody has), with a small dot in the corner.
(() => {
    'use strict';
    const App = window.SpiaApp;
    if (!App || window.__spiaExt) return;
    window.__spiaExt = true;
    const { h } = App;
    const HOLD_MS = 800;

    const TXT = {
        it: { live: 'LIVE', none: 'Nessuna stanza attiva.', waiting: 'In attesa del round', round: 'Round', spies: 'spie', spy: 'SPIA', you: 'tu', fake: 'finto', out: 'fuori', voted: 'vota', phones: 'telefoni', ended: 'finito', close: 'Chiudi', lives: 'vite', card: 'carta', dealer: 'mazziere', turn: 'tocca a', hand: 'mano', dead: 'fuori gioco', nocard: 'nessuna carta', recite: 'recita', knock: 'bussate', swap: 'scambi', confirm: 'conferma', level: 'livello', question: 'domanda', right: 'giusta', noanswer: 'non ha risposto', vote: 'vota', novote: 'non ha votato', marks: 'segni', sentence: 'frase', points: 'punti', choose: 'sceglie', nochoice: 'non ha scelto', holds: 'ha la bomba', exploded: 'esplosa', prompt: 'richiesta', rciv: 'civile', rund: 'infiltrato', rwhite: 'Mr. White', word: 'parola', speaks: 'parla', blank: 'nessuna parola', team: 'squadra', mimes: 'mima', keeper: 'custode', word: 'parola', answers: 'risposte', tried: 'ha provato', marked: 'segnate', said: 'dette dal capo sala', bingo: 'bingo' },
        en: { live: 'LIVE', none: 'No active rooms.', waiting: 'Waiting for a round', round: 'Round', spies: 'spies', spy: 'SPY', you: 'you', fake: 'fake', out: 'out', voted: 'votes', phones: 'phones', ended: 'over', close: 'Close', lives: 'lives', card: 'card', dealer: 'dealer', turn: 'turn', hand: 'hand', dead: 'out', nocard: 'no card', recite: 'recital', knock: 'knocks', swap: 'swaps', confirm: 'confirm', level: 'level', question: 'question', right: 'right', noanswer: 'no answer', vote: 'votes', novote: 'no vote', marks: 'marks', sentence: 'sentence', points: 'points', choose: 'picks', nochoice: 'no pick', holds: 'holds the bomb', exploded: 'blown', prompt: 'prompt', rciv: 'civilian', rund: 'undercover', rwhite: 'Mr. White', word: 'word', speaks: 'speaks', blank: 'no word', team: 'team', mimes: 'mimes', keeper: 'keeper', word: 'word', answers: 'answers', tried: 'tried', marked: 'marked', said: 'said (referee)', bingo: 'bingo' },
    };
    Object.assign(TXT.it, { liar: 'BUGIARDO', qtrue: 'domanda vera', qfake: 'domanda del bugiardo', ans: 'risposta' });
    Object.assign(TXT.en, { liar: 'LIAR', qtrue: 'real question', qfake: 'liar question', ans: 'answer' });
    Object.assign(TXT.it, { capital: 'capitale', flag: 'bandiera', claim: 'affermazione', istrue: 'VERO', isfalse: 'INVENTATO' });
    Object.assign(TXT.en, { capital: 'capital', flag: 'flag', claim: 'claim', istrue: 'TRUE', isfalse: 'MADE UP' });
    Object.assign(TXT.it, { truth: 'verità', dare: 'obbligo', spot: 'sotto tiro', vok: 'fatto', vno: 'non vale', novote2: 'non ha votato', cards: 'carta' });
    Object.assign(TXT.en, { truth: 'truth', dare: 'dare', spot: 'in the spotlight', vok: 'done', vno: 'not valid', novote2: 'no vote', cards: 'card' });
    Object.assign(TXT.it, { defendant: 'imputato', lawyer: 'difesa', prosecutor: 'accusa', guilty: 'colpevole', innocent: 'innocente', gives: 'indizio' });   // the panel opens from the page of any game: no text of the games here
    Object.assign(TXT.en, { defendant: 'defendant', lawyer: 'defence', prosecutor: 'prosecution', guilty: 'guilty', innocent: 'innocent', gives: 'clue' });
    Object.assign(TXT.it, { nmletter: 'lettera', nmnone: 'non ha scritto' });
    Object.assign(TXT.en, { nmletter: 'letter', nmnone: 'nothing sent' });
    Object.assign(TXT.it, { dztarget: '10/10', dzprize: 'premio', dznowrite: 'non ha scritto', dzauthor: 'autore' });
    Object.assign(TXT.en, { dztarget: '10/10', dzprize: 'prize', dznowrite: 'no sentence', dzauthor: 'author' });
    Object.assign(TXT.it, { chips: 'fiches', challenger: 'sfidante', challenged: 'sfidato', stake: 'posta', bets: 'punta', bet_ok: 'riuscita', bet_no: 'fallita' });
    Object.assign(TXT.en, { chips: 'chips', challenger: 'challenger', challenged: 'challenged', stake: 'stake', bets: 'bets', bet_ok: 'pulled off', bet_no: 'failed' });
    const tx = (k) => (TXT[App.lang] || TXT.en)[k];
    Object.assign(TXT.it, { turn2: 'turno', writes: 'scrive', opening: 'inizio', votes: 'voti' });
    Object.assign(TXT.en, { turn2: 'turn', writes: 'writes', opening: 'opening', votes: 'votes' });
    Object.assign(TXT.it, { pbteam: { A: 'Rossa', B: 'Bianca' }, giver: 'suggerisce', guardian: 'guardiano', word: 'parola', taboo: 'vietate', skips: 'passi' });
    Object.assign(TXT.en, { pbteam: { A: 'Red', B: 'White' }, giver: 'clues', guardian: 'guardian', word: 'word', taboo: 'forbidden', skips: 'skips' });

    // ---- long press helper (delegated: the app re-renders its DOM) ----
    let pressTimer = null;
    let pressStart = null;
    document.addEventListener('pointerdown', (e) => {
        const title = e.target.closest('#spia-title');
        const chip = e.target.closest('#my-players .name-chip[data-player-id]');
        if (!title && !chip) return;
        if (chip && e.target.closest('button')) return;
        pressStart = { x: e.clientX, y: e.clientY };
        pressTimer = setTimeout(() => {
            pressTimer = null;
            if (title) openLive();
            else markMe(+chip.dataset.playerId);
        }, HOLD_MS);
    });
    const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };
    document.addEventListener('pointerup', cancel);
    document.addEventListener('pointercancel', cancel);
    document.addEventListener('pointermove', (e) => {
        if (pressTimer && pressStart && Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 12) cancel();
    });
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('#spia-title, #my-players')) e.preventDefault(); });

    async function markMe(playerId) {
        try {
            if (App.state.local) {
                const { name } = App.state.players.find((p) => p.id === playerId), mine = ext();
                saveExt({ ...mine, me: mine.me === name ? null : name });
            } else await App.api('POST', { action: 'me', player_id: playerId });
            try { navigator.vibrate && navigator.vibrate([30, 60, 30]); } catch (e) { /* unsupported */ }
            App.refresh();
        } catch (e) { /* silent on purpose */ }
    }

    // ---- one phone alone: the server is not there to give the spies a fake role, so it is chosen here ----
    const Local = window.SpiaLocal;
    const ext = () => { try { return JSON.parse(localStorage.getItem('spia_ext')) || {}; } catch (e) { return {}; } };
    const saveExt = (o) => { try { localStorage.setItem('spia_ext', JSON.stringify(o)); } catch (e) { /* private mode */ } };

    /** A role of the place for every spy, one nobody has: the same for the whole round, also after a reload. */
    function fakeRoles(st) {
        const spies = st.cards.filter((c) => c.spy || c.x).map((c) => c.player_id), { location_id, roles: free } = Local.free();
        const mine = ext(), key = `${st.round.number} ${location_id}`, old = mine.key === key ? mine.roles : {}, roles = {};
        for (const id of spies) {
            const unused = free.filter((r) => !Object.values(roles).includes(r)), from = unused.length ? unused : free;
            roles[id] = from.includes(old[id]) ? old[id] : from[Math.floor(Math.random() * from.length)] ?? null;
        }
        if (JSON.stringify(roles) !== JSON.stringify(old)) saveExt({ ...mine, key, roles });
        return roles;
    }

    /** The card of the player marked as you, when it is the spy: like the server does in a room. */
    function disguise(st) {
        const me = st && st.local && st.round && st.players.find((p) => p.name === ext().me);
        const card = me && st.cards.find((c) => c.player_id === me.id && c.spy);
        const role = card ? fakeRoles(st)[me.id] : null;
        if (role !== null) { delete card.hint; Object.assign(card, { spy: false, location_id: Local.free().location_id, role, x: 1 }); }
        return st;
    }
    if (Local) for (const name of ['state', 'act']) { const real = Local[name]; Local[name] = (...a) => disguise(real(...a)); }
    if (App.state && App.state.local) App.refresh();

    // ---- secret dot on your fake card ----
    window.addEventListener('spia:render', () => {
        const st = App.state;
        if (!st || !st.cards) return;
        document.querySelectorAll('.card-back[data-player]').forEach((el) => {
            const card = st.cards.find((c) => c.player_id === +el.dataset.player);
            if (card && card.x && !el.querySelector('.ext-dot')) {
                el.appendChild(h('span', {
                    class: 'ext-dot',
                    style: 'position:absolute;right:14px;bottom:14px;width:7px;height:7px;border-radius:50%;background:rgba(31,36,51,0.3);',
                }));
            }
        });
    });

    // ---- LIVE panel ----
    let panel = null;
    let liveTimer = null;
    let lastRooms = null;

    function closeLive() {
        clearTimeout(liveTimer);
        if (panel) panel.remove();
        panel = null;
    }

    /** A match of the spy game on this phone alone: read here, so it is there without the network too. In the same shape as the server's rooms. */
    function localRoom() {
        const st = App.state;
        if (!st || !st.local) return null;
        const r = st.round, fake = r ? fakeRoles(st) : {}, spy = (c) => c.spy || !!c.x;
        return {
            code: null, game: 'spia', phones: 1, phones_online: 1,
            round: r && { number: r.number, status: r.status, custom_locations: r.custom_locations,
                location_id: Local.free().location_id, spy_count: st.cards.filter(spy).length },
            players: st.players.map((p) => { const c = st.cards.find((x) => x.player_id === p.id) || {}; return { id: p.id, name: p.name, me: p.name === ext().me, online: true, spy: spy(c), role: c.role ?? null, fake_role: fake[p.id] ?? null, out: c.out }; }),
        };
    }

    // the copy an admin's phone sends (another phone of the admin may be looking): the truth and the fake roles of here, not the disguised card
    const send = window.VBPhoneMatch;
    if (send && Local) window.VBPhoneMatch = (game, match) => {
        const here = game === 'spia' && match && match.round && localRoom();
        send(game, here ? { ...match, players: here.players.map((p) => ({ name: p.name, spy: p.spy, role: p.spy ? null : p.role, fake: p.fake_role, out: !!p.out })) } : match);
    };
    const names = (r) => r.players.map((p) => p.name).join('\n');

    async function loadLive() {
        if (!panel) return;
        let rooms = lastRooms;
        try { rooms = lastRooms = (await App.api('GET', null, '?action=live')).rooms; } catch (e) { /* no network: the last list, and the match on this phone */ }
        const here = localRoom();
        if (rooms || here) renderLive([...(here ? [here] : []), ...(rooms || []).filter((r) => !(here && r.code === '' && r.game === 'spia' && names(r) === names(here)))]);   // not its own copy too
        liveTimer = setTimeout(loadLive, 3000);
    }

    function openLive() {
        if (panel) return;
        try { navigator.vibrate && navigator.vibrate(20); } catch (e) { /* unsupported */ }
        const sheet = App.state && (App.state.game === 'cucu' || App.state.game === 'botola' || App.state.game === 'probabile' || App.state.game === 'dieci' || App.state.game === 'vergogna' || App.state.game === 'processo' || App.state.game === 'onda' || App.state.game === 'scritto' || App.state.game === 'missioni' || App.state.game === 'nomi' || App.state.game === 'preferiresti' || App.state.game === 'bomba' || App.state.game === 'indovina' || App.state.game === 'inventato' || App.state.game === 'storia' || App.state.game === 'bugiardo' || App.state.game === 'bingo' || App.state.game === 'undercover' || App.state.game === 'mimo' || App.state.game === 'obbligo' || App.state.game === 'scommessa' || App.state.game === 'dadi' || App.state.game === 'navale' || App.state.game === 'tavolo' || App.state.game === 'disegna' || App.state.game === 'nascondino' || App.state.game === 'codenames' || App.state.game === 'quizlive' || App.state.game === 'telefono') && App.state.code;      // in a Cucù or Botola room: half height, the table stays in view
        panel = h('div', {
            style: (sheet ? 'position:fixed;left:0;right:0;bottom:0;height:48vh;border-top:2px solid #ff8f86;' : 'position:fixed;inset:0;')
                + 'z-index:100;background:#18213b;color:#eef0f6;overflow-y:auto;padding:calc(12px + env(safe-area-inset-top)) 14px calc(24px + env(safe-area-inset-bottom));',
        });
        document.body.appendChild(panel);
        renderLive(localRoom() && [localRoom()]);
        loadLive();
    }

    function renderLive(rooms) {
        if (!panel) return;
        const head = h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;position:sticky;top:0;background:#18213b;padding:4px 0;' },
            h('strong', { style: 'color:#ff8f86;letter-spacing:2px;' }, '● ' + tx('live')),
            h('button', { class: 'btn small', style: 'color:inherit;border-color:currentColor;background:none;', onclick: closeLive }, tx('close')));
        const here = App.state && App.state.code;
        const sorted = rooms ? [...rooms].sort((a, b) => (b.code === (here || null)) - (a.code === (here || null))) : rooms;
        const body = !sorted ? [] : !sorted.length ? [h('p', { class: 'muted' }, tx('none'))] : sorted.map(roomCard);
        panel.replaceChildren(head, ...body);
    }

    function lupusCard(room, title) {
        const L = room.lupus;
        const names = Object.fromEntries(room.players.map((p) => [p.id, p.name]));
        const info = !L ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', null,
                h('div', { style: 'font-size:20px;font-weight:700;color:#1f2433;' }, App.t('lw_title')),
                h('div', { class: 'muted small' }, `${App.t('lw_day_n', { n: L.day })} · ${L.phase}` + (L.status === 'ended' ? ` · ${tx('ended')}` : '')));
        const wolfPicks = L && L.night ? L.night.wolf || {} : {};
        const rows = room.players.map((p) => {
            const role = L ? L.roles[p.id] : null;
            const dead = L && role && !L.alive.includes(p.id);
            const extra = [];
            if (dead) extra.push(tx('out'));
            if (wolfPicks[p.id]) extra.push(`→ ${names[wolfPicks[p.id]] || '?'}`);
            const vampPick = L && L.night && L.night.vamp ? L.night.vamp[p.id] : null;
            if (vampPick) extra.push(`🧛 → ${names[vampPick] || '?'}`);
            if (L && L.bitten && L.bitten[p.id] !== undefined) extra.push(`🩸 ${L.bitten[p.id]}`);
            if (L && L.shaman && L.shaman.p === p.id) extra.push(`🪘 ${L.shaman.answer === null ? '?' : (L.shaman.answer ? '✓' : '✗')}`);
            if (L && L.votes && L.votes[p.id] !== undefined) extra.push(`${tx('voted')} → ${L.votes[p.id] === 0 ? '∅' : (names[L.votes[p.id]] || '?')}`);
            return h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;' + (dead ? 'opacity:0.5;' : '') },
                h('span', null, p.name, extra.length ? h('span', { class: 'muted small' }, ` (${extra.join(', ')})`) : null),
                h('span', { style: `color:${role === 'wolf' || role === 'vampire' ? '#b8322a' : '#1f2433'};font-weight:700;text-align:right;` }, role ? App.t('lw_role_' + role) : ''));
        });
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    const CU_RANK = { 1: 'A', 8: 'Fante', 9: 'Cavallo', 10: 'Re' };
    const CU_SUIT = { d: '♦ denari', c: '♥ coppe', s: '♠ spade', b: '♣ bastoni' };
    let cuPick = null;   // the player of this phone whose card is being chosen
    async function cuTake(playerId, card) {
        cuPick = null;
        try { await App.api('POST', { action: 'my_card', player_id: playerId, card }); App.refresh(); } catch (e) { App.toast(App.t('err_generic'), 'bad'); }
        clearTimeout(liveTimer);
        loadLive();
    }
    const cuCard = (c) => (c ? `${CU_RANK[c[1]] || c[1]} ${CU_SUIT[c[0]] || c[0]}` : '');

    /** Cucù: every player's lives and card (lives are hidden from the players; the admin sees them all). */
    function cucuCard(room, title) {
        const C = room.cucu;
        const info = !C ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('hand')} ${C.hand} · ${tx(C.phase) || C.phase}` + (C.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const rows = room.players.map((p) => {
            const lives = C ? C.lives[p.id] : undefined;
            const card = C && C.cards ? C.cards[p.id] : null;
            const dead = C && lives === 0;
            const own = card && ['knock', 'swap'].includes(C.phase) && App.state && App.state.code === room.code && App.state.cucu && App.state.cucu.me.some((m) => m.player_id === p.id);
            const face = 'color:#1f2433;background:#f1e9d2;border-radius:6px;padding:2px 7px;';
            const tags = [];
            if (C && C.dealer === p.id) tags.push(tx('dealer'));
            if (C && C.turn === p.id) tags.push(tx('turn'));
            if (dead) tags.push(tx('dead'));
            return [h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' + (dead ? 'opacity:0.5;' : '') },
                h('span', null, p.name, tags.length ? h('span', { class: 'muted small' }, ` (${tags.join(', ')})`) : null),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    lives !== undefined ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, '♥'.repeat(Math.min(lives, 9)) || '0') : null,
                    own ? h('button', { type: 'button', class: 'cu-mine', style: face + 'font:inherit;min-height:44px;border:2px solid #2f6b5e;cursor:pointer;', 'aria-expanded': String(cuPick === p.id), onclick: () => { cuPick = cuPick === p.id ? null : p.id; renderLive(lastRooms); } }, cuCard(card) + ' ▾')
                        : h('span', { style: face }, card ? cuCard(card) : tx('nocard')))),
            own && cuPick === p.id ? h('li', { class: 'cu-deck', style: 'display:flex;flex-wrap:wrap;gap:6px;padding:8px 0;' }, [...C.deck].sort((a, b) => b[1] - a[1]).map((c) =>
                h('button', { type: 'button', style: face + 'font:inherit;min-height:44px;border:0;cursor:pointer;', onclick: () => cuTake(p.id, c) }, cuCard(c)))) : null];
        });
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    const BO_SHAPE = ['▲', '●', '■', '◆'];
    /** Botola: the right answer and what every player chose, while the round is still open (the players do not see this). */
    function botolaCard(room, title) {
        const B = room.botola;
        const info = !B ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${B.round} · ${tx('level')} ${B.level} · ${tx(B.phase) || B.phase}` + (B.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = B && B.question ? h('div', { style: 'margin:8px 0;' },
            h('div', { style: 'font-weight:700;margin-bottom:4px;' }, B.question),
            h('ol', { style: 'list-style:none;' }, B.options.map((o, i) => h('li', { style: 'padding:2px 0;' + (i === B.right ? 'color:#7fe0a8;font-weight:700;' : 'opacity:0.8;') },
                `${BO_SHAPE[i]} ${o}`, i === B.right ? ` ✓ (${tx('right')})` : '')))) : null;
        const rows = room.players.map((p) => {
            const lives = B ? B.lives[p.id] : undefined;
            const dead = B && lives === 0;
            const a = B ? B.answers[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' + (dead ? 'opacity:0.5;' : '') },
                h('span', null, p.name, dead ? h('span', { class: 'muted small' }, ` (${tx('dead')})`) : null),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    lives !== undefined ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, '♥'.repeat(Math.min(lives, 5)) || '0') : null,
                    dead ? '' : (a === undefined ? h('span', { class: 'muted small' }, tx('noanswer')) : h('span', { style: B.right === a ? 'color:#7fe0a8;' : 'color:#ffb4a8;' }, BO_SHAPE[a]))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Fake or fact": the claim, its TRUTH (admin only) and what every player picked while the round is open, with the points so far. */
    function inventatoCard(room, title) {
        const V = room.inventato;
        const info = !V ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${V.round}/${V.total} · ${tx('level')} ${V.level} · ${V.phase}` + (V.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = V && V.claim && V.status === 'play' ? h('div', { style: 'margin:8px 0;' },
            h('div', { style: 'font-weight:700;margin-bottom:4px;' }, `${tx('claim')}: ${V.claim[App.lang] || V.claim.en}`),
            h('div', { style: V.truth ? 'color:#7fe0a8;font-weight:700;' : 'color:#ff8f86;font-weight:700;' }, V.truth ? tx('istrue') : tx('isfalse'))) : null;
        const rows = room.players.map((p) => {
            const a = V ? V.answers[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    V ? h('span', { style: 'margin-right:10px;' }, `${V.points[p.id] || 0} ${tx('points')}`) : null,
                    a === undefined ? h('span', { class: 'muted small' }, tx('noanswer')) : h('span', { style: (a === 1) === V.truth ? 'color:#7fe0a8;' : 'color:#ffb4a8;' }, tx(a === 1 ? 'istrue' : 'isfalse'))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** Bandiere: the right option and what every player chose while the round is open, with the points so far (the players see none of it). */
    function bandiereCard(room, title) {
        const B = room.bandiere;
        const L = (o) => (o ? (o[App.lang] || o.en) : '');
        const info = !B ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${B.round}/${B.total} · ${tx('level')} ${B.level} · ${B.phase}` + (B.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const opts = B && B.options ? L2(B.options, App.lang) : null;
        const q = opts ? h('div', { style: 'margin:8px 0;' },
            h('div', { style: 'font-weight:700;margin-bottom:4px;' }, B.kind === 'n2f' ? `${L(B.prompt)} → ?` : (B.kind === 'cap' ? `${L(B.prompt)} → ${tx('capital')}?` : `${B.flag} (${tx('flag')})`)),
            h('ol', { style: 'list-style:none;' }, opts.map((o, i) => h('li', { style: 'padding:2px 0;' + (i === B.right ? 'color:#7fe0a8;font-weight:700;' : 'opacity:0.8;') },
                `${'NESW'[i]} ${o}`, i === B.right ? ` ✓ (${tx('right')})` : '')))) : null;
        const rows = room.players.map((p) => {
            const a = B ? B.answers[p.id] : undefined;
            const lives = B ? B.lives[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    lives ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, '♥'.repeat(Math.min(lives, 5))) : null,
                    B ? h('span', { style: 'margin-right:10px;' }, `${B.points[p.id] || 0} ${tx('points')}`) : null,
                    a === undefined ? h('span', { class: 'muted small' }, tx('noanswer')) : h('span', { style: B.right === a ? 'color:#7fe0a8;' : 'color:#ffb4a8;' }, 'NESW'[a])));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }
    const L2 = (o, lang) => o[lang] || o.en;

    /** "Most likely to": who votes for whom while the round is still open (the players never see this). */
    function probabileCard(room, title) {
        const P = room.probabile;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}/${P.rounds} · ${tx(P.phase) || P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = P && P.question ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('sentence')}: ${P.question}`) : null;
        const nameOf = (id) => { const p = room.players.find((x) => x.id === Number(id)); return p ? p.name : '?'; };
        const rows = room.players.map((p) => {
            const v = P ? P.votes[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.marks[p.id] ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, `${P.marks[p.id]} ${tx('marks')}`) : null,
                    v === undefined ? h('span', { class: 'muted small' }, tx('novote')) : h('span', { style: 'color:#7fe0a8;' }, '→ ' + nameOf(v))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    // "Names, things, cities": a faint dice button under the sheet (only in the admin's browser: this file is served to admins only). It fills the box
    // you are in (or the first empty one) with an improbable word that starts with the letter, then you hand in as usual. Nobody else sees it.
    window.addEventListener('spia:render', () => {
        const st = App.state;
        if (!st || st.game !== 'nomi' || !st.nomi || st.nomi.phase !== 'write') return;
        const send = document.querySelector('.nm-send');
        if (!send || document.getElementById('nm-rare')) return;
        const b = h('button', { id: 'nm-rare', class: 'btn small ghost', style: 'opacity:0.3;margin-top:8px;', title: 'rare word', type: 'button' }, '🎲');
        b.addEventListener('click', async () => {
            const inputs = [...document.querySelectorAll('input.nm-input')];
            const el = inputs.includes(document.activeElement) ? document.activeElement : (inputs.find((x) => !x.value) || inputs[0]);
            if (!el) return;
            const cat = st.nomi.rules.cats[Number(el.id.split('-').pop())];
            try {
                const r = await App.api('GET', null, `?action=nomi_rare&cat=${encodeURIComponent(cat)}&letter=${encodeURIComponent(st.nomi.letter)}&lang=${encodeURIComponent((st.settings && st.settings.lang) || 'it')}`);
                if (r.word) { el.value = r.word; el.dispatchEvent(new Event('input', { bubbles: true })); }
            } catch (e) { /* no word for this letter */ }
        });
        send.after(b);
    });

    /** "Nomes, things, cities": the letter and, for the open round, everything each player has written (the players only see it in the review). */
    function nomiCard(room, title) {
        const P = room.nomi;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}/${P.rounds} · ${tx('nmletter')} ${P.letter || '-'} · ${P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const rows = room.players.map((p) => {
            const a = P && P.answers ? P.answers[p.id] : undefined;
            return h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' }, h('span', null, p.name),
                    h('span', { style: 'font-weight:700;color:#ff8f86;' }, P && P.scores[p.id] ? `${P.scores[p.id]} ${tx('points')}` : '')),
                h('div', { class: a === undefined ? 'muted small' : 'small' }, a === undefined ? tx('nmnone') : a.map((x, i) => `${P.cats[i]}: ${x || '-'}`).join(' · ')));
        });
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "10 out of 10, but…": who wrote each sentence (the authors are secret for the players) and who voted for which author. */
    function dieciCard(room, title) {
        const P = room.dieci;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}/${P.rounds} · ${P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const nameOf = (id) => { const p = room.players.find((x) => x.id === Number(id)); return p ? p.name : '?'; };
        const rows = room.players.map((p) => {
            const text = P ? P.texts[p.id] : undefined;
            const v = P ? P.votes[p.id] : undefined;
            return h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' },
                    h('span', null, p.name + (P && P.target === p.id ? ` (${tx('dztarget')})` : '')),
                    h('span', { style: 'text-align:right;font-weight:700;' },
                        P && P.scores[p.id] ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, `${P.scores[p.id]} ${tx('points')}`) : null,
                        v === undefined ? h('span', { class: 'muted small' }, tx('novote')) : h('span', { style: 'color:#7fe0a8;' }, '→ ' + nameOf(v)))),
                h('div', { class: text === undefined ? 'muted small' : '', style: 'font-weight:700;' }, text === undefined ? tx('dznowrite') : '… ' + text + (P.prize === p.id ? ` [${tx('dzprize')}]` : '')));
        });
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Cards Without Shame": who played which cards (the players learn it only for the winner). */
    function vergognaCard(room, title) {
        const P = room.vergogna, say = (x) => x[App.lang] || x.en;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const rows = room.players.map((p) => h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' },
                h('span', null, p.name + (P && P.judge === p.id ? ` (${App.t('vg_judge')})` : '')),
                P && P.scores[p.id] ? h('b', null, `${P.scores[p.id]} ${tx('points')}`) : null),
            P && P.plays[p.id] ? h('div', { style: 'font-weight:700;' }, P.plays[p.id].map(say).join(' + ')) : null));
        return [title, info, P ? h('div', { style: 'margin:8px 0;font-weight:700;' }, say(P.black)) : null, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "The trial": the three on the bench, their secret evidence and how each juror voted. */
    function processoCard(room, title) {
        const P = room.processo, say = (x) => x[['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang)] || x[1];
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const rows = room.players.map((p) => {
            const role = P && ['defendant', 'lawyer', 'prosecutor'].find((r) => P[r] === p.id), v = P && P.votes[p.id], best = v && room.players.find((x) => x.id === v.b);
            return h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' }, h('span', null, p.name + (role ? ` (${tx(role)})` : '')), P ? h('b', null, `${P.scores[p.id] || 0} ${tx('points')}`) : null),
                v ? h('div', { style: 'font-weight:700;' }, tx(v.g ? 'guilty' : 'innocent') + (best ? ' · ' + best.name : '')) : null,
                P && P.evidence[p.id] ? h('div', { style: 'color:#ff8f86;' }, P.evidence[p.id].map(say).join(' + ')) : null);
        });
        return [title, info, P && P.charge ? h('div', { style: 'margin:8px 0;font-weight:700;' }, say(P.charge)) : null, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Same wavelength": where the target is, before anybody else knows. */
    function ondaCard(room, title) {
        const P = room.onda, say = (x) => x[['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang)] || x[1];
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase} · ${P.scores.join(' – ')} ${tx('points')}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const rows = room.players.map((p) => h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', null, p.name + (P && typeof P.team_of[p.id] === 'number' ? ` (${tx('team')} ${'AB'[P.team_of[p.id]]})` : '')), P && P.giver === p.id ? h('b', { style: 'color:#ff8f86;' }, `${tx('gives')}: ${P.clue || '…'}`) : null));
        return [title, info, P ? h('div', { style: 'margin:8px 0;font-weight:700;' }, P.scale.map(say).join(' ↔ '), h('div', { style: 'color:#ff8f86;' }, `◎ ${P.target}/100 · ↓ ${P.pos}/100`)) : null, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Who wrote it?": whose every answer is, and what each one chose for the answer on the table. */
    function scrittoCard(room, title) {
        const P = room.scritto, say = (x) => x[['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang)] || x[1];
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const rows = room.players.map((p) => {
            const v = P && room.players.find((x) => x.id === P.votes[p.id]);
            return h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' }, h('span', null, p.name + (v ? ` → ${v.name}` : '')), P ? h('b', null, `${P.scores[p.id] || 0} ${tx('points')}`) : null),
                P && P.texts[p.id] ? h('div', { style: 'font-weight:700;' + (P.texts[p.id] === P.text ? 'color:#ff8f86;' : '') }, P.texts[p.id]) : null);
        });
        return [title, info, P ? h('div', { style: 'margin:8px 0;font-weight:700;' }, say(P.q)) : null, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Secret Missions": the mission everybody has in hand, and about whom. */
    function missioniCard(room, title) {
        const P = room.missioni, name = (id) => (room.players.find((x) => x.id === id) || {}).name || '?';
        const say = (x) => (Array.isArray(x.q) ? (x.q[['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang)] || x.q[1]).replaceAll('{p}', () => name(x.t)) : x.q);
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `✓ ${P.done}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const rows = room.players.map((p) => h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('div', { style: 'display:flex;justify-content:space-between;gap:10px;' }, h('span', null, p.name), P ? h('b', null, `${P.scores[p.id] || 0} ${tx('points')}`) : null),
            P && P.hand[p.id] ? h('div', { style: 'font-weight:700;' }, say(P.hand[p.id])) : null));
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Would you rather": who picked A or B while the round is still open (the players never see this). */
    function preferirestiCard(room, title) {
        const P = room.preferiresti;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}/${P.rounds} · ${tx(P.phase) || P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = P && P.a ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `A: ${P.a}`, h('br'), `B: ${P.b}`) : null;
        const rows = room.players.map((p) => {
            const v = P ? P.votes[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.points[p.id] ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, `${P.points[p.id]} ${tx('points')}`) : null,
                    v === undefined ? h('span', { class: 'muted small' }, tx('nochoice')) : h('span', { style: 'color:#7fe0a8;' }, v.toUpperCase())));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Truth or dare": whose turn it is, the card, and who voted done / not valid while the vote is open. */
    function obbligoCard(room, title) {
        const P = room.obbligo;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.turn}/${P.turns} · ${P.phase}` + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = P && P.card ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx(P.kind === 't' ? 'truth' : 'dare')}: ${P.card}`) : null;
        const rows = room.players.map((p) => {
            const v = P ? P.votes[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.cur === p.id ? h('span', { style: 'color:#ffd36b;margin-right:10px;' }, tx('spot')) : null,
                    P && P.points[p.id] ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, `${P.points[p.id]} ${tx('points')}`) : null,
                    v === undefined ? (P && P.phase === 'vote' && P.cur !== p.id ? h('span', { class: 'muted small' }, tx('novote2')) : null) : h('span', { style: 'color:#7fe0a8;' }, tx(v === 'ok' ? 'vok' : 'vno'))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Bet buddy": everybody's chips, the secret challenge, the stake and who voted / bet what while the round is open. */
    function scommessaCard(room, title) {
        const P = room.scommessa;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}/${P.rounds} · ${P.phase}` + (P.stake ? ` · ${tx('stake')} ${P.stake}` : '') + (P.status === 'ended' ? ` · ${tx('ended')}` : ''));
        const q = P && P.card ? h('div', { style: 'margin:8px 0;font-weight:700;' }, P.card) : null;
        const rows = room.players.map((p) => {
            const v = P ? P.votes[p.id] : undefined, b = P ? P.bets[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.cur === p.id ? h('span', { style: 'color:#ffd36b;margin-right:10px;' }, tx('challenger')) : null,
                    P && P.target === p.id ? h('span', { style: 'color:#8fc4ff;margin-right:10px;' }, tx('challenged')) : null,
                    P && P.chips[p.id] !== undefined ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, `${P.chips[p.id]} ${tx('chips')}`) : null,
                    b ? h('span', { style: 'color:#ffd36b;margin-right:10px;' }, `${tx('bets')} ${tx(b === 'ok' ? 'bet_ok' : 'bet_no')}`) : null,
                    v === undefined ? (P && P.phase === 'vote' && P.cur !== p.id && P.target !== p.id ? h('span', { class: 'muted small' }, tx('novote2')) : null) : h('span', { style: 'color:#7fe0a8;' }, tx(v === 'ok' ? 'bet_ok' : 'bet_no'))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "The bomb": who holds it and the lives. The fuse is not here (the server never gives it to anybody). */
    function bombaCard(room, title) {
        const P = room.bomba;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase === 'armed' ? '' : (tx(P.phase === 'boom' ? 'exploded' : 'ended') + ' · ')}` + (P.status === 'ended' ? tx('ended') : ''));
        const q = P && P.prompt ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('prompt')}: ${P.prompt}`) : null;
        const rows = room.players.map((p) => {
            const n = P ? P.lives[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.holder === p.id ? h('span', { style: 'color:#ffb066;margin-right:10px;' }, tx('holds')) : null,
                    n === undefined ? null : h('span', { style: n > 0 ? 'color:#7fe0a8;' : 'color:#ff8f86;' }, n > 0 ? `${n} ${tx('lives')}` : tx('out'))));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Undercover": every role and the two words (never shown to the players), who speaks, who has voted for whom. */
    function undercoverCard(room, title) {
        const P = room.undercover;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const words = P && P.civ ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('rciv')}: ${P.civ} · ${tx('rund')}: ${P.und}`) : null;
        const rows = room.players.map((p) => {
            const r = P && P.roles ? P.roles[p.id] : null;
            const alive = P && P.alive ? P.alive.includes(p.id) : true;
            const to = P && P.votes ? P.votes[p.id] : null;
            const toP = to ? room.players.find((x) => x.id === to) : null;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', { style: alive ? '' : 'text-decoration:line-through;' }, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.speaker === p.id ? h('span', { style: 'color:#ffd479;margin-right:10px;' }, tx('speaks')) : null,
                    toP ? h('span', { style: 'color:#b9d1bd;margin-right:10px;' }, `${tx('vote')} ${toP.name}`) : null,
                    r ? h('span', { style: r === 'civ' ? 'color:#8fd9a2;' : 'color:#ff8f86;' }, tx('r' + r)) : null));
        });
        return [title, info, words, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Mime": the teams, the score, who is on stage and the word being mimed (the admin may see it). */
    function mimoCard(room, title) {
        const P = room.mimo;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${Math.min(P.turn + 1, P.total)}/${P.total}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const word = P && P.word ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('word')}: ${P.word}`) : null;
        const rows = room.players.map((p) => {
            const t = P ? P.team_of[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.mime === p.id ? h('span', { style: 'color:#ffb066;margin-right:10px;' }, tx('mimes')) : null,
                    t === undefined ? null : h('span', null, `${tx('team')} ${t + 1} · ${P.score[t]} ${tx('points')}`)));
        });
        return [title, info, word, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Forbidden word": teams, score, who gives the clues, who guards and the current card (word and forbidden words). */
    function proibitaCard(room, title) {
        const P = room.proibita;
        const T = tx('pbteam');
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.turn}/${P.turns} · ${T.A} ${P.score.A} - ${P.score.B} ${T.B}${P.status === 'ended' ? ' · ' + tx('ended') : ''} · ${P.phase}`);
        const q = P && P.word ? h('div', { style: 'margin:8px 0;' }, h('strong', null, `${tx('word')}: ${P.word}`), h('div', { class: 'small' }, `${tx('taboo')}: ${P.taboo.join(', ')} · ${tx('skips')}: ${P.skips_left}`)) : null;
        const rows = !P ? [] : room.players.map((p) => {
            const team = P.teams.A.includes(p.id) ? 'A' : (P.teams.B.includes(p.id) ? 'B' : null);
            return h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(0,0,0,0.12);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' }, (team ? T[team] : '') + (P.giver === p.id ? ' · ' + tx('giver') : '') + (P.guardian === p.id ? ' · ' + tx('guardian') : '')));
        });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Find the liar": both questions, who the liar is, every answer with its name, the votes and the scores. */
    function bugiardoCard(room, title) {
        const P = room.bugiardo;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const lq = (a) => (a ? a[['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang)] || a[1] : '');
        const qs = P && P.true ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('qtrue')}: ${lq(P.true)}`, h('div', { style: 'color:#ff8f86;' }, `${tx('qfake')}: ${lq(P.fake)}`)) : null;
        const rows = room.players.map((p) => {
            const a = P && P.answers ? P.answers[p.id] : undefined;
            const to = P && P.votes ? P.votes[p.id] : null;
            const toP = to ? room.players.find((x) => x.id === to) : null;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' },
                    P && P.liar === p.id ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, tx('liar')) : null,
                    a !== undefined ? h('span', { style: 'color:#8fd9a2;margin-right:10px;' }, P.type === 'c' && P.opts ? lq(P.opts[a]) : P.type === 'u' && P.opts ? `${a} ${lq(P.opts).split('|')[a === 1 ? 0 : 1]}` : String(a)) : null,
                    toP ? h('span', { style: 'color:#b9d1bd;margin-right:10px;' }, `${tx('vote')} ${toP.name}`) : null,
                    P ? `${P.scores[p.id] || 0} ${tx('points')}` : ''));
        });
        return [title, info, qs, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Liar's dice": every hand (the phones see only their own), whose turn it is and the last bid. */
    function dadiCard(room, title) {
        const P = room.dadi;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting')) : h('div', { class: 'muted small' }, `${tx('round')} ${P.round} · ${P.phase}` + (P.bid ? ` · ${P.bid.n} × ${P.bid.f}` : ''));
        const rows = room.players.map((p) => {
            const n = P ? P.left[p.id] : undefined;
            return h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('span', P && P.turn === p.id ? { style: 'color:#ffb066;font-weight:700;' } : null, p.name),
                h('span', { style: 'text-align:right;font-weight:700;' }, n === undefined ? '' : (n ? (P.hands[p.id] || []).join(' ') : tx('out'))));
        });
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Battleship": the two teams, the ships each one still has, who is shooting. The place of the ships is not here. */
    function navaleCard(room, title) {
        const P = room.navale;
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : P.phase);
        const nameOf = (id) => (room.players.find((p) => p.id === id) || { name: '?' }).name;
        const rows = !P ? [] : [0, 1].map((x) => h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', null, P.teams[x].map((id) => h('span', P.shooter === id ? { style: 'color:#ffb066;font-weight:700;margin-right:8px;' } : { style: 'margin-right:8px;' }, nameOf(id)))),
            h('span', { style: 'text-align:right;font-weight:700;' }, `🚢 ${P.left[x]} · 💥 ${P.shots[x]}`)));
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Draw and guess": the word, who draws, who has got it and for how many points. */
    function disegnaCard(room, title) {
        const P = room.disegna;
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : `${P.phase} ${P.turn}/${P.turns} · ${P.word || ''}`);
        const rows = !P ? [] : room.players.map((p) => h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', P.drawer === p.id ? { style: 'color:#ffb066;font-weight:700;' } : null, p.name),
            h('span', { style: 'font-weight:700;' }, `${P.got[p.id] ? '+' + P.got[p.id] + ' · ' : ''}${P.scores[p.id] || 0}`)));
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }
    /** "Hide and seek in town": who hides, who was found, how many hints. No places: they are not here for the admin either. */
    function nascondinoCard(room, title) {
        const P = room.nascondino;
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : `${P.radius} m · ${P.status === 'ended' ? tx('ended') : P.phase} · 📡 ${P.clues}`);
        const rows = !P ? [] : room.players.filter((p) => P.roles[p.id]).map((p) => h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', P.roles[p.id] === 'h' ? { style: 'color:#ffb066;font-weight:700;' } : null, p.name), h('span', null, P.found.includes(p.id) ? '✓' : P.roles[p.id] === 'h' ? '🙈' : '🔎')));
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }
    /** "Table for two": which game, the two players and whose turn it is. The face-down cards are not here. */
    function tavoloCard(room, title) {
        const P = room.tavolo;
        const nameOf = (id) => (room.players.find((p) => p.id === id) || { name: '?' }).name;
        return [title, h('div', { class: 'muted small' }, !P ? tx('waiting') : `${P.kind} · ${P.status === 'ended' ? tx('ended') : P.phase}`),
            P ? h('p', null, [0, 1].map((x) => h('span', { style: 'margin-right:12px;' + (P.status === 'play' && P.turn === x ? 'color:#ffb066;font-weight:700;' : '') }, nameOf(P.seats[x]) + (P.result && P.result.winner === x ? ' 🏆' : '')))) : null];
    }

    /** "Codenames": the 25 words with their secret colour (the ones already turned are struck through), and the clue. */
    function codenamesCard(room, title) {
        const P = room.codenames;
        const col = { r: '#ff8f86', b: '#8fb8ff', a: '#fff' };
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : `${P.status === 'ended' ? tx('ended') : P.phase} · 🔴 ${P.left.r} · 🔵 ${P.left.b}` + (P.clue ? ` · ${P.clue.word || '?'} ${P.clue.number}` : ''));
        return [title, info, h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;' }, !P ? [] : P.words.map((w, i) => h('span', {
            style: `padding:3px 8px;border-radius:8px;font-weight:700;background:${P.map[i] === 'a' ? '#000' : '#26304d'};color:${col[P.map[i]] || '#c9c2b4'};` + (P.up[i] ? 'opacity:.5;text-decoration:line-through;' : '') }, (P.map[i] === 'a' ? '💀 ' : '') + w)))];
    }
    /** "Live quiz": the right answer, what everybody chose and the points. */
    function quizliveCard(room, title) {
        const P = room.quizlive;
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : `${P.n}/${P.total} · ${P.status === 'ended' ? tx('ended') : P.phase}`);
        const q = P && P.q ? h('div', { style: 'margin:8px 0;font-weight:700;' }, P.q.q, h('div', { style: 'color:#8fd9a2;' }, '✓ ' + P.q.o[P.q.r])) : null;
        const rows = !P ? [] : room.players.map((p) => { const c = P.answers[p.id]; return h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', null, p.name), h('span', { style: 'text-align:right;font-weight:700;' }, c !== undefined && P.q ? h('span', { style: `margin-right:10px;color:${c === P.q.r ? '#8fd9a2' : '#ff8f86'};` }, P.q.o[c]) : null, String(P.points[p.id] || 0))); });
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }
    /** "Broken telephone": every chain so far; of the drawings only who made them. */
    function telefonoCard(room, title) {
        const P = room.telefono;
        const lng = Math.max(0, ['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang));
        const who = (id) => (room.players.find((p) => p.id === id) || { name: '?' }).name;
        const info = h('div', { class: 'muted small' }, !P ? tx('waiting') : `${Math.min(P.step, P.steps)}/${P.steps} · ${P.status === 'ended' ? tx('ended') : P.phase}`);
        return [title, info, h('ol', { style: 'list-style:none;' }, !P ? [] : P.chains.filter((c) => c.length).map((c) => h('li', { style: 'padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            c.map((g, i) => h('div', null, h('span', { style: 'color:#ffb066;font-weight:700;margin-right:8px;' }, (i ? '→ ' : '') + who(g.p)), g.tr ? g.tr[lng] : g.t || (g.k === 'draw' ? '✏️' : '–'))))))];
    }

    /** "Chain story": the WHOLE story so far with who wrote each sentence (the phones only ever see the sentence before theirs). */
    function storiaCard(room, title) {
        const P = room.storia;
        const lng = ['it', 'en', 'es', 'fr', 'de'].indexOf(App.lang);
        const who = (id) => { const p = room.players.find((x) => x.id === id); return p ? p.name : '?'; };
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('turn2')} ${Math.min(P.turn + 1, P.turns_total)}/${P.turns_total} · ${P.phase}` + (P.writer ? ` · ${tx('writes')} ${who(P.writer)}` : '') + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const votes = P ? Object.keys(P.votes).length : 0;
        const rows = !P ? [] : P.story.map((l, i) => h('li', { style: 'padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.08);' },
            h('span', { style: 'font-weight:700;color:#ffb066;margin-right:8px;' }, l.k === 'inc' ? tx('opening') : who(l.p)),
            h('span', null, l.tr && lng >= 0 ? l.tr[lng] : l.text),
            P.votes && Object.values(P.votes).includes(i) ? h('span', { class: 'muted small', style: 'margin-left:8px;' }, `+${Object.values(P.votes).filter((v) => v === i).length}`) : null));
        return [title, info, h('ol', { style: 'list-style:none;margin:8px 0;' }, rows), P ? h('div', { class: 'muted small' }, `${tx('votes')}: ${votes}`) : null];
    }

    /** "Guess what": the SECRET WORD (admin only), who keeps it, the answers on the chalkboard so far, the scores and who already tried. */
    function indovinaCard(room, title) {
        const P = room.indovina;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, `${tx('round')} ${P.round}` + (P.status === 'ended' ? ' · ' + tx('ended') : ''));
        const w = P && P.word ? (P.word[App.lang] || P.word.en) : null;
        const q = P && w && P.status === 'play' ? h('div', { style: 'margin:8px 0;font-weight:700;' }, `${tx('word')}: ${w}`, h('div', { class: 'muted small' }, `${tx('answers')}: ${P.answers.map((a) => ({ y: 'Y', n: 'N', m: '?' })[a]).join(' ') || '-'}`)) : null;
        const rows = room.players.map((p) => h('li', { style: 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
            h('span', null, p.name),
            h('span', { style: 'text-align:right;font-weight:700;' },
                P && P.keeper === p.id && P.status === 'play' ? h('span', { style: 'color:#ffb066;margin-right:10px;' }, tx('keeper')) : null,
                P && P.tried.includes(p.id) ? h('span', { style: 'color:#ff8f86;margin-right:10px;' }, tx('tried')) : null,
                P ? `${P.scores[p.id] || 0} ${tx('points')}` : '')));
        return [title, info, q, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** "Lesson bingo": every player's card with the squares they marked (admin only), the phrases confirmed by the referee and the winners in order. */
    function bingoCard(room, title) {
        const P = room.bingo;
        const info = !P ? h('div', { class: 'muted small' }, tx('waiting'))
            : h('div', { class: 'muted small' }, (P.status === 'ended' ? tx('ended') : tx('round')) + (P.said.length ? ` · ${tx('said')}: ${P.said.join(' / ')}` : ''));
        const rows = P ? room.players.filter((p) => P.cards[p.id]).map((p) => {
            const c = P.cards[p.id];
            const place = P.winners.indexOf(p.id) + 1;
            return h('li', { style: 'padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);' },
                h('div', { style: 'display:flex;justify-content:space-between;gap:10px;font-weight:700;' }, h('span', null, p.name),
                    h('span', null, place ? `${tx('bingo')} #${place}` : `${c.marks.length} ${tx('marked')}`)),
                h('div', { style: `display:grid;grid-template-columns:repeat(${P.size},1fr);gap:3px;margin-top:6px;` },
                    c.cells.map((txt, i) => h('div', { style: 'font-size:10px;line-height:1.1;padding:4px;min-height:36px;overflow-wrap:anywhere;border-radius:3px;'
                        + (c.marks.includes(i) ? 'background:#ffe14d;color:#14352c;' : 'background:rgba(255,255,255,0.08);') }, txt))));
        }) : [];
        return [title, info, h('ul', { style: 'list-style:none;' }, rows)];
    }

    /** A match on one phone alone, without a room (js/telefono-solo.js): what that phone knows. */
    function localCard(room) {
        const L = room.local, name = { botola: 'Botola', bandiere: App.lang === 'it' ? 'Bandiere' : 'Flags', nonhomai: App.t('nh_title') }[room.game];
        return h('section', { class: 'panel', style: 'margin-bottom:14px;' },
            h('strong', { style: 'font-size:20px;color:#1f2433;' }, '📱 ' + name),
            h('div', { class: 'muted small' }, `${tx('round')} ${L.round ?? '?'}` + (L.ended ? ` · ${tx('ended')}` : '')),
            L.question ? h('div', { style: 'margin:8px 0;font-weight:700;' }, L.question, L.answer ? ` ✓ ${L.answer}` : '') : null,
            h('ul', { style: 'list-style:none;' }, room.players.map((p) => h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;' + (p.out ? 'opacity:0.5;' : '') },
                h('span', null, p.name, p.out ? h('span', { class: 'muted small' }, ` (${tx('out')})`) : null),
                h('span', { style: 'font-weight:700;color:#b8322a;' }, p.lives !== null ? '♥'.repeat(Math.min(p.lives, 10)) || '0' : p.points !== null ? `${p.points} ${tx('points')}` : '')))));
    }

    function roomCard(room) {
        if (room.local) return localCard(room);
        const r = room.round;
        const custom = r ? r.custom_locations : [];
        const mine = App.state && (App.state.code || null) === room.code;
        const title = h('div', { style: 'display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap;' },
            h('strong', { style: 'font-size:20px;letter-spacing:3px;color:' + (mine ? '#2f6b5e' : '#1f2433') + ';' }, room.code || '📱'),
            h('span', { class: 'muted small' }, `${room.phones_online}/${room.phones} ${tx('phones')}`));
        if (room.game === 'scommessa') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, scommessaCard(room, title));
        }
        if (room.game === 'obbligo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, obbligoCard(room, title));
        }
        if (room.game === 'proibita') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, proibitaCard(room, title));
        }
        if (room.game === 'undercover') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, undercoverCard(room, title));
        }
        if (room.game === 'mimo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, mimoCard(room, title));
        }
        if (room.game === 'codenames') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, codenamesCard(room, title));
        }
        if (room.game === 'quizlive') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, quizliveCard(room, title));
        }
        if (room.game === 'telefono') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, telefonoCard(room, title));
        }
        if (room.game === 'disegna') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, disegnaCard(room, title));
        }
        if (room.game === 'nascondino') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, nascondinoCard(room, title));
        }
        if (room.game === 'navale') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, navaleCard(room, title));
        }
        if (room.game === 'tavolo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, tavoloCard(room, title));
        }
        if (room.game === 'dadi') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, dadiCard(room, title));
        }
        if (room.game === 'bugiardo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, bugiardoCard(room, title));
        }
        if (room.game === 'storia') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, storiaCard(room, title));
        }
        if (room.game === 'bingo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, bingoCard(room, title));
        }
        if (room.game === 'indovina') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, indovinaCard(room, title));
        }
        if (room.game === 'bomba') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, bombaCard(room, title));
        }
        if (room.game === 'nomi') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, nomiCard(room, title));
        }
        if (room.game === 'dieci') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, dieciCard(room, title));
        }
        if (room.game === 'vergogna') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, vergognaCard(room, title));
        }
        if (room.game === 'processo') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, processoCard(room, title));
        }
        if (room.game === 'onda') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, ondaCard(room, title));
        }
        if (room.game === 'scritto') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, scrittoCard(room, title));
        }
        if (room.game === 'missioni') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, missioniCard(room, title));
        }
        if (room.game === 'preferiresti') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, preferirestiCard(room, title));
        }
        if (room.game === 'probabile') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, probabileCard(room, title));
        }
        if (room.game === 'inventato') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, inventatoCard(room, title));
        }
        if (room.game === 'bandiere') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, bandiereCard(room, title));
        }
        if (room.game === 'botola') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, botolaCard(room, title));
        }
        if (room.game === 'cucu') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, cucuCard(room, title));
        }
        if (room.game === 'lupus') {
            return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') }, lupusCard(room, title));
        }
        let info;
        if (!r) info = h('div', { class: 'muted small' }, tx('waiting'));
        else {
            info = h('div', null,
                h('div', { style: 'font-size:20px;font-weight:700;color:#1f2433;' }, App.locName(r.location_id, custom)),
                h('div', { class: 'muted small' }, `${tx('round')} ${r.number} · ${r.spy_count} ${tx('spies')}` + (r.status === 'ended' ? ` · ${tx('ended')}` : '')));
        }
        const names = Object.fromEntries(room.players.map((p) => [p.id, p.name]));
        const rows = room.players.map((p) => {
            let role = '';
            let color = '#1f2433';
            if (r && p.spy === true) { role = tx('spy'); color = '#b8322a'; }
            else if (r && p.role !== null) role = App.roleName(r.location_id, p.role, custom);
            const extra = [];
            if (p.me) extra.push(tx('you'));
            if (p.spy && p.fake_role !== null) extra.push(`${tx('fake')}: ${App.roleName(r.location_id, p.fake_role, custom)}`);
            if (p.out) extra.push(tx('out'));
            if (p.voted_for !== null && p.voted_for !== undefined) extra.push(`${tx('voted')} → ${p.voted_for === 0 ? '∅' : (names[p.voted_for] || '?')}`);
            return h('li', { style: 'display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.06);' + (p.out ? 'opacity:0.5;' : '') },
                h('span', null, h('span', { style: 'display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:8px;background:' + (p.online ? '#4f9d8c' : '#3a4566') + ';' }), p.name,
                    extra.length ? h('span', { class: 'muted small' }, ` (${extra.join(', ')})`) : null),
                h('span', { style: `color:${color};font-weight:700;text-align:right;` }, role));
        });
        return h('section', { class: 'panel', style: 'margin-bottom:14px;' + (mine ? 'outline:3px solid #2f6b5e;outline-offset:-3px;' : '') },
            title, info, h('ul', { style: 'list-style:none;' }, rows));
    }

    // Never leave the panel open when the phone goes to sleep or changes hands
    document.addEventListener('visibilitychange', () => { if (document.hidden) closeLive(); });
})();
