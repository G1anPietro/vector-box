// js/scacchiera/amico.js — the tab "Online" of the chess page: anybody who is looking for a match, or a friend by name or by link, with a clock or a week for each move
// (api/partite.php, the same matches as pages/partite.php). The server checks every move, keeps the clock and works out the Elo.
(function (root) {
    'use strict';
    const SC = root.SC, { h, T, button, choice, R } = SC, API = '../api/partite.php';
    const CLOCKS = [['3+0', '3′'], ['5+0', '5′'], ['10+0', '10′'], ['15+10', '15+10'], ['', null]];
    const ERRORS = {
        gone: () => T('This challenge is no longer there.', 'Questa sfida non c’è più.'), no_user: () => T('Nobody has this name.', 'Nessuno ha questo nome.'),
        yourself: () => T('That is you: write the name of a friend.', 'Sei tu: scrivi il nome di un amico.'), refused: () => T('You cannot challenge this person.', 'Non puoi sfidare questa persona.'),
        too_many: () => T('You have too many matches open: finish one first.', 'Hai troppe partite aperte: prima finiscine una.'), already: () => T('You already sent this challenge: it waits for an answer.', 'Hai già mandato questa sfida: aspetta la risposta.'),
        slow_down: () => T('Too fast: try again in a while.', 'Troppo veloce: riprova tra un po’.'), restricted: () => T('Your account cannot do this now.', 'Il tuo account ora non può farlo.'),
        not_your_turn: () => T('It is not your turn any more.', 'Non tocca più a te.'), bad_move: () => T('This move is not allowed.', 'Questa mossa non si può fare.'),
    };
    let list = null, net = true, logged = null, invited = null, clock = '10+0', to = '', names = [], timer = null, tick = null, asking = false, failed = '';
    let search = null;                               // looking for an opponent: { clock, id: my search on the server, since }
    let m = null, l = null, got = 0, sent = false;   // the match on the screen, its moves, when it arrived, a move on its way

    const clockText = (c) => (c ? (c.endsWith('+0') ? T(`${c.slice(0, -2)} minutes each`, `${c.slice(0, -2)} minuti a testa`) : T(`${c.split('+')[0]} minutes each, +${c.split('+')[1]} seconds a move`, `${c.split('+')[0]} minuti a testa, +${c.split('+')[1]} secondi a mossa`)) : T('a week for each move', 'una settimana per mossa'));
    const say = (text) => SC.say(text);
    async function call(body) {
        let r;
        try { r = await (await fetch(API, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })).json(); } catch (e) { r = { code: 'offline' }; }
        failed = r.success ? '' : r.code;
        if (!r.success) say(ERRORS[r.code] || (() => T('That did not work: check the network and try again.', 'Non ha funzionato: controlla la rete e riprova.')));
        return r.success ? r : null;
    }
    const mySeat = () => m.game.me[0];
    const mine = () => m.status === 'play' && m.my_turn && !sent;

    // ------------------------------ the match ------------------------------
    function take(next) {
        if (m && next.id === m.id && next.version < m.version) return;
        const live = !l || l.live(), before = l ? l.moves.length : 0, ended = m && m.id === next.id && m.status === 'play' && next.status === 'ended';
        if (!m || m.id !== next.id || !next.game.moves.slice(0, before).every((x, i) => x === l.moves[i]) || next.game.moves.length < before) l = SC.line(null, next.game.moves);
        else { const at = l.at; next.game.moves.slice(before).forEach(l.push); if (!live) l.go(at); if (l.moves.length > before) VBFx.play('click'); }
        m = next; got = Date.now();
        if (ended) { VBFx.play(m.won ? 'win' : m.won === null ? 'line' : 'lose'); SC.me.refresh(); }
        clearInterval(tick);
        if (m.game.clock && m.game.clock.running) tick = setInterval(() => { if (SC.now === 'friend' && m) { const c = left(m.game.turn); if (c <= 0) poll(); SC.draw(); } }, 500);
        document.title = (m.my_turn ? '● ' : '') + T('Chess with ', 'Scacchi con ') + m.opponent;
        SC.draw();
    }
    const left = (seat) => { const c = m.game.clock; return !c ? null : Math.max(0, c.left[seat] - (c.running && m.game.turn === seat ? Date.now() - got : 0)); };
    async function show(id) {
        m = l = null; say(null);
        history.replaceState(null, '', location.pathname + '#match-' + id);
        await poll(id); again();
    }
    function close() { m = l = null; clearInterval(tick); document.title = T('Chess', 'Scacchi') + ' — Talvera'; history.replaceState(null, '', location.pathname + '#friend'); load(); again(); }
    async function poll(id) {
        if (asking || document.hidden || sent) return;
        asking = true;
        const which = id || (m && m.id);
        try {
            const r = await (await fetch(`${API}?action=match&id=${which}${m ? '&v=' + m.version : ''}`, { cache: 'no-store' })).json();
            net = true;
            if (r.match && r.match.game && (!m || m.id === which)) take(r.match);
            else if (r.code === 'gone' || r.match) { close(); say(ERRORS.gone); }
            else if (r.success === false && !r.code) { logged = false; m = null; SC.draw(); }
        } catch (e) { net = false; SC.draw(); }
        asking = false;
    }
    async function act(action, move) {
        sent = true;
        const r = await call({ action, id: m.id, move });
        sent = false;
        if (r) take(r.match); else { const id = m.id; SC.field.forget(); m = l = null; await poll(id); }   // not accepted: the board of the server is the right one
    }

    // ------------------------------ the list ------------------------------
    async function load() {
        let r;
        if (SC.me.ready && !SC.me.logged) { logged = false; if (SC.now === 'friend') SC.draw(); return; }
        try { r = await (await fetch(API + '?action=list', { cache: 'no-store' })).json(); net = true; } catch (e) { net = false; SC.draw(); return; }
        logged = !!r.success; list = r.success ? r.matches.filter((x) => x.kind === 'scacchi') : null;
        if (SC.now === 'friend' && !m) SC.draw();
    }
    /** The next question to the server: quick while a match with the clock is on, slow otherwise. */
    function again() {
        clearTimeout(timer);
        if (SC.now !== 'friend') return;
        timer = setTimeout(async () => { if (!document.hidden && logged !== false) await (m ? (m.status === 'play' ? poll() : null) : load()); again(); }, m ? (m.clock && m.status === 'play' ? (SC.field.waiting() ? 300 : 1000) : 4000) : 5000);   // a prepared move costs the time of one question: ask often
    }
    async function share(code) {
        const url = location.origin + location.pathname + '?sfida=' + code;
        try {
            if (navigator.share) { await navigator.share({ title: 'Talvera', text: T('I challenge you to chess', 'Ti sfido a scacchi'), url }); return; }
            await navigator.clipboard.writeText(url);
            say(() => T('Link copied: send it to who you want to play with.', 'Link copiato: mandalo a chi vuoi sfidare.'));
        } catch (e) { if (e.name !== 'AbortError') say(() => url); }
    }
    async function challenge(name) {
        const r = await call({ action: 'new', kind: 'scacchi', to: name, clock });
        if (!r) return;
        if (r.match.status === 'play') { show(r.match.id); return; }
        if (name) { to = ''; say(() => T('Challenge sent to ', 'Sfida mandata a ') + r.match.opponent + '.'); }
        await load();
        if (!name) share(r.match.code);
    }
    /** Anybody who wants the same clock. With a clock the question is repeated: the server forgets who stops asking. */
    async function find() {
        const s = search;
        if (!s || SC.now !== 'friend') return;
        const r = document.hidden ? null : await call({ action: 'find', clock: s.clock, id: s.id });
        if (search !== s) { if (r && r.match && r.match.status === 'wait' && s.clock) call({ action: 'drop', id: r.match.id }); return; }   // cancelled in the meantime
        if (r && r.match && r.match.status === 'play') { search = null; VBFx.play('win'); show(r.match.id); return; }
        if (!s.clock) {
            search = null;
            if (r) { say(() => T('Your search stays open: we tell you when somebody takes it.', 'La tua ricerca resta aperta: ti avvisiamo quando qualcuno la accetta.')); load(); } else SC.draw();
            return;
        }
        if (!r && !document.hidden && failed !== 'offline') { search = null; SC.draw(); return; }
        if (r) s.id = r.match.id;
        SC.draw();
        setTimeout(find, 3000);
    }
    function seek(c) { invited = null; say(null); clock = c; search = { clock: c, id: 0, since: Date.now() }; SC.draw(); find(); }
    function giveUp() { const s = search; search = null; if (s && s.id) call({ action: 'drop', id: s.id }); }
    let typing;
    function suggest(q) {
        clearTimeout(typing);
        if (q.trim().length < 2) return;
        typing = setTimeout(async () => {
            try { names = ((await (await fetch('../api/dm.php?action=users&q=' + encodeURIComponent(q.trim()))).json()).users || []).map((u) => u.username); const d = SC.$('fr-names'); if (d) d.replaceChildren(...names.map((n) => h('option', { value: n }))); } catch (e) { /* no suggestions */ }
        }, 300);
    }
    function row(x) {
        const drop = async () => { if (await call({ action: 'drop', id: x.id })) load(); }, take = async () => { if (await call({ action: 'accept', id: x.id })) show(x.id); else load(); };
        const info = x.status === 'wait' ? (x.mine ? (x.seek ? T('looking for an opponent', 'cerco un avversario') : x.code ? T('open link', 'link aperto') : T('waiting for an answer', 'aspetta la risposta')) : T('challenges you', 'ti sfida')) + ', ' + clockText(x.clock)
            : x.status === 'play' ? (x.my_turn ? T('your turn', 'tocca a te') : T('their turn', 'tocca all’altro')) + ', ' + clockText(x.clock) : x.won === null ? T('a draw', 'patta') : x.won ? T('you won', 'hai vinto') : T('you lost', 'hai perso');
        const text = [h('span', { class: 'cs-face', 'aria-hidden': 'true' }, '♞'), h('span', null, h('b', { translate: x.opponent ? 'no' : null }, x.opponent || (x.seek ? T('Anybody', 'Chiunque') : T('Anybody with the link', 'Chiunque abbia il link'))), h('small', null, info))];
        if (x.status !== 'wait') return h('li', null, button(text, () => show(x.id), x.my_turn ? 'mine' : '', { id: 'fr-' + x.id }));
        return h('li', null, h('div', null, text), h('div', { class: 'cs-acts' }, x.mine ? [x.code ? button(T('Send the link', 'Manda il link'), () => share(x.code)) : null, button(T('Take back', 'Ritira'), drop)] : [button(T('Play', 'Gioca'), take, 'cs-main'), button(T('No, thanks', 'No, grazie'), drop)]));
    }
    const kept = (v) => { try { if (v !== undefined) { sessionStorage.setItem('vb_sfida_scacchi', v); return v; } const x = sessionStorage.getItem('vb_sfida_scacchi'); sessionStorage.removeItem('vb_sfida_scacchi'); return x; } catch (e) { return null; } };
    /** Somebody opened a link: who sent it, and to play what. */
    async function invite(code) {
        history.replaceState(null, '', location.pathname + '#friend');
        let r;
        try { r = await (await fetch(API + '?action=invite&code=' + encodeURIComponent(code))).json(); } catch (e) { r = {}; }
        if (r.success && !r.mine) invited = { ...r, code };
        else if (r.mine) say(() => T('This is your own link: send it to a friend.', 'Questo link è tuo: mandalo a un amico.'));
        else if (r.code) say(ERRORS.gone);
        else { kept(code); logged = false; }   // no account yet: the invitation waits in this tab
        SC.draw();
    }

    SC.tabs.friend = {
        async enter(id) {
            if (id) { await show(id); return; }
            const code = new URLSearchParams(location.search).get('sfida') || kept();
            if (code) await invite(code);
            if (!m) await load();
            again();
        },
        leave() { giveUp(); clearTimeout(timer); m = l = null; clearInterval(tick); document.title = T('Chess', 'Scacchi') + ' — Talvera'; },
        view() {
            if (!m) return { pos: SC.line(null).pos(), side: '', away: true };
            return { pos: l.pos(), side: mine() && l.live() ? 'wb'[mySeat()] : '', ahead: m.status === 'play' && l.live() ? 'wb'[mySeat()] : '', flip: mySeat() === 1, last: l.last() };
        },
        players() {
            if (!m) return [null, null];
            const who = (s) => ({ name: m.game.names[s], elo: m.game.elo && m.game.elo[s], face: s === mySeat() ? '🙂' : '♞', clock: left(s) });
            return SC.sides(l.pos(), mySeat() === 1, who(0), who(1));
        },
        panel() {
            const room = h('p', { class: 'cs-note' }, h('a', { href: 'tavolo.html?gioco=scacchi' }, T('With a friend and no account: a room with a code', 'Con un amico, senza account: una stanza con il codice')));
            if (logged === false) return [h('h2', null, T('Against people', 'Contro persone')), h('p', null, T('You need an account to play against people: a name and a password, no e-mail. Your Elo stays on it.', 'Per giocare contro le persone serve un account: un nome e una password, senza e-mail. Il tuo Elo resta lì.')),
                h('div', { class: 'cs-acts' }, h('a', { class: 'cs-main', href: 'login.php?mode=register&next=scacchiera.html' }, T('Create an account', 'Crea un account')), h('a', { href: 'login.php?next=scacchiera.html' }, T('Log in', 'Accedi'))), room];
            const off = net ? null : h('p', { class: 'cs-note down', role: 'status' }, T('No connection: I keep trying.', 'Nessuna connessione: continuo a provare.'));
            if (m) return match(off);
            if (!list) return [h('h2', null, T('Against people', 'Contro persone')), off || h('p', { class: 'cs-note' }, T('Loading…', 'Carico…'))];
            if (search) return [off, h('div', { class: 'cs-result draw', role: 'status' }, h('b', null, T('Looking for an opponent…', 'Cerco un avversario…')), h('span', null, clockText(search.clock))),
                Date.now() - search.since > 40000 ? h('p', { class: 'cs-note' }, T('Nobody for now. You can keep waiting, or leave a search with a week for each move: we tell you when somebody takes it.', 'Per ora nessuno. Puoi aspettare ancora, oppure lasciare una ricerca con una settimana a mossa: ti avvisiamo quando qualcuno la accetta.')) : null,
                h('div', { class: 'cs-acts' }, button(T('Stop', 'Fermati'), () => { giveUp(); SC.draw(); }, '', { id: 'fr-stop' }), Date.now() - search.since > 40000 ? button(T('A week a move', '7 giorni a mossa'), () => { giveUp(); seek(''); }) : null)];
            const group = (title, f) => { const x = list.filter(f); return x.length ? [h('h3', null, title), h('ul', { class: 'cs-list' }, x.map(row))] : []; };
            return [
                invited ? h('div', { class: 'cs-result won' }, h('b', null, h('span', { translate: 'no' }, invited.from), T(' challenges you to chess', ' ti sfida a scacchi')), h('span', null, clockText(invited.clock)),
                    button(T('Play', 'Gioca'), async () => { const r = await call({ action: 'accept', code: invited.code }); invited = null; if (r) show(r.match.id); else SC.draw(); }, 'cs-main')) : null, off,
                ...group(T('Your turn', 'Tocca a te'), (x) => x.my_turn), ...group(T('They challenge you', 'Ti hanno sfidato'), (x) => x.status === 'wait' && !x.mine),
                h('h2', null, T('New match', 'Nuova partita')),
                choice(T('Time', 'Tempo'), CLOCKS.map(([v, x]) => [v, x || T('A week a move', '7 giorni a mossa')]), clock, (v) => { clock = v; SC.draw(); }),
                h('p', { class: 'cs-note' }, clock ? T('With a clock you both have to be here. It starts after the first move of each.', 'Con l’orologio dovete esserci tutti e due. Parte dopo la prima mossa di ognuno.') : T('A move whenever you have time: we tell you when it is your turn.', 'Una mossa quando hai tempo: ti avvisiamo quando tocca a te.')),
                button(T('Find an opponent', 'Cerca un avversario'), () => seek(clock), 'cs-main', { id: 'fr-find' }),
                h('h3', null, T('Or a friend', 'Oppure un amico')),
                h('form', { class: 'cs-new', onsubmit: (e) => { e.preventDefault(); if (to.trim()) challenge(to.trim()); else { say(() => T('Write the name of your friend, or make a link.', 'Scrivi il nome del tuo amico, oppure crea un link.')); SC.$('fr-to').focus(); } } },
                    h('label', { for: 'fr-to' }, T('Your friend’s username', 'Nome utente dell’amico')), h('input', { id: 'fr-to', list: 'fr-names', maxlength: 50, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: to, oninput: (e) => { to = e.target.value; suggest(to); } }),
                    h('datalist', { id: 'fr-names' }, names.map((n) => h('option', { value: n }))),
                    h('div', { class: 'cs-acts' }, h('button', { type: 'submit' }, T('Challenge', 'Sfida')), button(T('Challenge with a link', 'Sfida con un link'), () => challenge(null)))), room,
                ...group(T('Going on', 'In corso'), (x) => (x.status === 'play' && !x.my_turn) || (x.status === 'wait' && x.mine)), ...group(T('Ended', 'Finite'), (x) => x.status === 'ended'),
            ];
        },
        move(x) { l.push(R.text(x)); sent = true; SC.draw(); act('move', R.text(x)); },
        ahead: again,
        step(n) { if (l) { l.go(l.at + n); SC.draw(); } },
    };
    function match(off) {
        const g = m.game, pick = (n) => { l.go(n); SC.draw(); }, me = mySeat(), end = m.status === 'ended', color = 'wb'[me];
        const result = end ? (g.result.winner === null ? '1/2-1/2' : g.result.winner === 0 ? '1-0' : '0-1') : null;
        const until = !end && m.lost_at && !m.clock ? new Date(m.lost_at * 1000).toLocaleString(VBLang.ui, { weekday: 'long', hour: '2-digit', minute: '2-digit' }) : null;
        return [off,
            end ? h('div', { class: 'cs-result ' + (m.won ? 'won' : m.won === null ? 'draw' : 'lost') }, h('b', null, SC.resultText(result, g.result.reason, color)), g.change ? h('span', null, `Elo ${g.elo[me] + g.change[me]} (${SC.changeText(g.change[me])})`) : h('span', null, T('Too short to count for the Elo', 'Troppo corta per l’Elo')))
                : h('p', { class: 'cs-say' + (mine() ? ' mine' : ''), role: 'status' }, mine() ? T('Your turn.', 'Tocca a te.') : T('Waiting for the other move.', 'Aspetti la mossa dell’altro.'), until ? T(` Until ${until}.`, ` Fino a ${until}.`) : null, m.clock && !g.clock.running ? T(' The clock starts after the first move of both.', ' L’orologio parte dopo la prima mossa di entrambi.') : null),
            !end && g.draw !== null && g.draw !== me ? h('div', { class: 'cs-result draw' }, h('b', null, T('They offer a draw. To refuse, just move.', 'Ti propone la patta. Per rifiutare basta muovere.')), button(T('Accept the draw', 'Accetta la patta'), () => act('draw'))) : null,
            SC.opening(l), SC.moveList(l, null, pick), SC.stepRow(l, pick),
            h('div', { class: 'cs-acts' }, end ? [button(T('Review the match', 'Rivedi la partita'), () => SC.open('analysis', { moves: g.moves, me: color, names: g.names, result, review: true }), 'cs-main'), button(T('Rematch', 'Rivincita'), () => { clock = m.clock; const who = m.opponent; challenge(who); })]
                : [button(g.draw === me ? T('Draw offered', 'Patta proposta') : T('Offer a draw', 'Proponi patta'), () => act('draw'), '', { disabled: g.draw === me || sent, id: 'fr-draw' }), button(T('Resign', 'Abbandona'), () => SC.ask(T('Give up this match?', 'Abbandoni questa partita?'), T('Resign', 'Abbandona'), () => act('resign')), '', { id: 'fr-resign' })],
            button(T('All the matches', 'Tutte le partite'), close, '', { id: 'fr-all' })),
            end ? null : h('p', { class: 'cs-note' }, T('While you wait you can prepare your next moves: they are played by themselves. A tap on an empty square cancels them.', 'Mentre aspetti puoi preparare le prossime mosse: partono da sole. Un tocco su una casella vuota le annulla.'))];
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && SC.now === 'friend') { if (m) poll(); else load(); } });
})(window);
