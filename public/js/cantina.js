// js/cantina.js — Basement Server: an idle game. From an old laptop in a cellar to a data center, with two brakes: the heat and the electricity meter.
// The rules (no DOM) are at the top and can be tested from Node; `node tools/cantina-prova.js` plays them and prints how long everything takes.
// Nothing runs while the page is hidden: the state has the time `t` it was true at, and advance() works out the rest.
(function (root) {
    'use strict';
    /* ---- numbers of the game ---- */
    // cost of the first one, requests a second (one request pays one euro), watts, how much of the heat stays in the cellar, share of the income that goes into the bill
    const MACHINES = [
        { id: 'laptop', cost: 15, make: 0.4, watt: 45, heat: 1, bill: 0.1 },
        { id: 'rasp', cost: 100, make: 1.7, watt: 6, heat: 1, bill: 0.02 },
        { id: 'pc', cost: 800, make: 6, watt: 450, heat: 1, bill: 0.35 },
        { id: 'server', cost: 6000, make: 22, watt: 300, heat: 1, bill: 0.25 },
        { id: 'rack', cost: 45e3, make: 90, watt: 1200, heat: 1, bill: 0.25 },
        { id: 'neighbour', cost: 350e3, make: 400, watt: 5e3, heat: 0.4, bill: 0.2 },
        { id: 'shed', cost: 3e6, make: 1900, watt: 30e3, heat: 0.6, bill: 0.2 },
        { id: 'center', cost: 28e6, make: 10e3, watt: 200e3, heat: 0.5, bill: 0.15 },
    ];
    const GROW = 1.15, NTH = MACHINES.map((m) => m.id);
    const MARKS = [10, 25, 50, 100, 200, 300, 400, 500];   // so many of the same kind: that kind makes twice as much
    // the two ladders: [watts, price]; after the last step they go on by themselves (step())
    const POWER = [[3e3, 0], [4.5e3, 1200], [6e3, 4000], [10e3, 15e3], [15e3, 50e3], [30e3, 160e3], [60e3, 600e3], [120e3, 2e6], [250e3, 7e6], [600e3, 25e6], [1.5e6, 90e6], [4e6, 350e6], [10e6, 1.4e9]];
    const COOL = [[1.2e3, 0], [2.5e3, 400], [4e3, 2500], [7e3, 9000], [12e3, 32e3], [22e3, 110e3], [45e3, 400e3], [90e3, 1.4e6], [180e3, 5e6], [400e3, 18e6], [1e6, 65e6], [2.5e6, 250e6], [6e6, 1e9]];
    // what an upgrade needs: so many of a machine, or an income of the whole life in this cellar. keep: it stays after a move
    const UPS = [
        { id: 'mouse', cost: 120, tap: 2, run: 60 },
        { id: 'ssd', cost: 500, of: 'laptop', x: 2, own: 5 },
        { id: 'script', cost: 2500, share: 0.05, run: 1500 },
        { id: 'sd', cost: 2500, of: 'rasp', x: 2, own: 5 },
        { id: 'paste', cost: 6000, heat: 0.8, own: 3, by: 'pc' },
        { id: 'ups', cost: 12e3, hours: 12, keep: true, run: 15e3 },
        { id: 'lights', cost: 15e3, of: 'pc', x: 2, own: 5 },
        { id: 'cache', cost: 40e3, all: 1.5, run: 40e3 },
        { id: 'virtual', cost: 80e3, of: 'server', x: 2, own: 5 },
        { id: 'volt', cost: 150e3, watt: 0.8, own: 8, by: 'server' },
        { id: 'labels', cost: 450e3, of: 'rack', x: 2, own: 5 },
        { id: 'alerts', cost: 1e6, hours: 24, keep: true, run: 1.5e6 },
        { id: 'solar', cost: 1.5e6, bill: 0.5, run: 2e6 },
        { id: 'wine', cost: 3.5e6, of: 'neighbour', x: 2, own: 5 },
        { id: 'containers', cost: 8e6, all: 1.5, run: 8e6 },
        { id: 'aisles', cost: 30e6, of: 'shed', x: 2, own: 5 },
        { id: 'ipv6', cost: 100e6, all: 1.5, run: 120e6 },
        { id: 'double', cost: 300e6, of: 'center', x: 2, own: 5 },
    ];
    // the cellars, in order, each with something of its own; after the last one the moves go on from bunker to bunker
    const PLACES = [{ id: 'nonna' }, { id: 'condo', bill: 0.5 }, { id: 'winery', cool: 2 }, { id: 'bank', power: 2 }, { id: 'bunker', bill: 0.5, cool: 2, power: 2 }];
    const MOVE_FROM = 100e6, MOVE_GROW = 16, XP_FIRST = 10, XP_POW = 0.3, XP_EACH = 0.1, END_COST = 2.5e11;   // a move: so many requests served in the first cellar, then so many times more in the next
    const HOURS = 8, MAX = 1e300;
    // the notes on the wall: two choices each. k + secs: everything goes k times as fast for a while; cash: seconds of income, at once; luck: chance of `win`, else `lose`
    const NOTES = [
        { id: 'cat', by: 'server', a: { k: 0.8, secs: 90, cash: 150 }, b: { k: 1.3, secs: 60 } },
        { id: 'vacuum', a: { k: 0.5, secs: 60, cash: 150 }, b: { cash: -20, k: 1.2, secs: 90 } },
        { id: 'viral', a: { luck: 0.65, win: { k: 3, secs: 60 }, lose: { k: 0.6, secs: 45 } }, b: { k: 1.7, secs: 120 } },
        { id: 'admin', a: { cash: 75 }, b: { luck: 0.5, win: { cash: 180 }, lose: { k: 0.7, secs: 45 } } },
        { id: 'reboot', a: { k: 1.3, secs: 180 }, b: { cash: 15 } },
        { id: 'backup', a: { luck: 0.6, win: { cash: 200 }, lose: { cash: 0 } }, b: { cash: 90 } },
        { id: 'storm', a: { k: 0.2, secs: 60, cash: 180 }, b: { luck: 0.7, win: { k: 1.5, secs: 90 }, lose: { cash: -45 } } },
        { id: 'buzz', a: { cash: 90 }, b: { k: 0.85, secs: 90, cash: 150 } },
        { id: 'cable', a: { luck: 0.5, win: { k: 1.4, secs: 120 }, lose: { k: 0.6, secs: 45 } }, b: { cash: 60 } },
        { id: 'tick', by: 'server', a: { cash: -30, k: 1.4, secs: 120 }, b: { luck: 0.5, win: { cash: 60 }, lose: { k: 0.7, secs: 60 } } },
        { id: 'cousin', by: 'pc', a: { k: 0.8, secs: 90, cash: 180 }, b: { k: 1.2, secs: 120 } },
        { id: 'dust', a: { k: 1.4, secs: 90 }, b: { luck: 0.5, win: { k: 1.5, secs: 90 }, lose: { cash: -30 } } },
    ];
    const NOTE_FIRST = 150, NOTE_EVERY = [260, 420];   // seconds of a page that is open

    /* ---- the state ---- */
    const fresh = (now) => ({ v: 1, t: now, money: 0, run: 0, all: 0, own: MACHINES.map(() => 0), cool: 0, power: 0, ups: [], xp: 0, moves: 0, note: null, seen: [], wait: NOTE_FIRST, boost: null, end: false });
    /** Whatever is in the storage -> a state that works, or null when there is nothing good in it. */
    function clean(raw, now) {
        let o = raw;
        if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch (e) { return null; } }
        if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.own)) return null;
        const num = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(v, max || MAX) : 0), int = (v, max) => Math.floor(num(v, max)), list = (l, all) => all.filter((id) => Array.isArray(l) && l.includes(id));
        const b = o.boost && typeof o.boost === 'object' ? o.boost : {};
        return {
            v: 1, t: num(o.t) || now, money: num(o.money), run: num(o.run), all: Math.max(num(o.all), num(o.run)), own: MACHINES.map((m, i) => int(o.own[i], 5000)),
            cool: int(o.cool, 200), power: int(o.power, 200), ups: list(o.ups, UPS.map((u) => u.id)), xp: int(o.xp), moves: int(o.moves, 1e6),
            note: NOTES.some((n) => n.id === o.note) ? o.note : null, seen: Array.isArray(o.seen) ? o.seen.filter((id) => NOTES.some((n) => n.id === id)).slice(-6) : [],
            wait: num(o.wait, NOTE_EVERY[1]), boost: num(b.k) && num(b.left) ? { k: num(b.k, 3), left: num(b.left, 300) } : null, end: o.end === true,
        };
    }

    /* ---- sums ---- */
    const place = (s) => PLACES[Math.min(s.moves, PLACES.length - 1)];
    const bought = (s) => UPS.filter((u) => s.ups.includes(u.id));
    const times = (list, key) => list.reduce((x, u) => x * (u[key] || 1), 1);
    /** The step n of a ladder: { watt, cost }. */
    function step(ladder, n) {
        const last = ladder.length - 1, over = Math.max(0, n - last), [w, c] = ladder[Math.min(n, last)];
        return { watt: w * 2.5 ** over, cost: c * 4 ** over };
    }
    const marks = (n) => MARKS.filter((m) => n >= m).length;
    const skill = (s) => 1 + s.xp * XP_EACH;
    /** Everything the page shows and advance() needs, for the machines of this moment. */
    function sums(s) {
        const ups = bought(s), p = place(s), all = times(ups, 'all') * skill(s), thin = times(ups, 'watt'), less = times(ups, 'bill') * (p.bill || 1) * thin;
        const each = MACHINES.map(() => 0), tax = MACHINES.map((m) => m.bill * less);
        let gross = 0, bill = 0, watt = 0, heat = 0;
        MACHINES.forEach((m, i) => {
            each[i] = m.make * 2 ** marks(s.own[i]) * times(ups.filter((u) => u.of === m.id), 'x') * all;
            const g = each[i] * s.own[i];
            gross += g; bill += g * tax[i]; watt += m.watt * thin * s.own[i]; heat += m.watt * thin * m.heat * s.own[i];
        });
        heat *= times(ups, 'heat');
        const limit = step(POWER, s.power).watt * (p.power || 1), cool = step(COOL, s.cool).watt * (p.cool || 1);
        const on = watt > limit ? limit / watt : 1;            // over the contract the meter trips and the rest stays off
        const hot = heat * on / cool, slow = hot > 1 ? Math.max(0.3, 1 / hot) : 1;   // too hot: the machines slow down so as not to cook
        const k = on * slow;
        const tapUps = times(ups, 'tap') * skill(s), share = ups.reduce((x, u) => x + (u.share || 0), 0);
        return {
            each, tax, thin, watt, limit, heat: heat * on, cool, on, slow, temp: hot > 1 ? 70 + 25 * (1 - 1 / hot) : 18 + 52 * hot,
            gross: gross * k, bill: bill * k, net: (gross - bill) * k, tap: tapUps + share * (gross - bill) * k,
            hours: Math.max(HOURS, ...ups.map((u) => u.hours || 0)),
        };
    }
    const cap = (v) => (Number.isFinite(v) ? Math.min(Math.max(0, v), MAX) : MAX);
    const earn = (s, money, served) => { s.money = cap(s.money + money); s.run = cap(s.run + served); s.all = cap(s.all + served); };
    /** Brings the state to `now`. A clock moved back gives nothing and takes nothing. { secs, paid (after the limit of hours), money } */
    function advance(s, now) {
        const secs = (now - s.t) / 1000;
        s.t = now;
        if (!(secs > 0)) return { secs: 0, paid: 0, money: 0 };
        const r = sums(s), paid = Math.min(secs, r.hours * 3600), before = s.money;
        let units = paid;
        if (s.boost) { const b = Math.min(paid, s.boost.left); units += b * (s.boost.k - 1); s.boost.left -= secs; if (s.boost.left <= 0) s.boost = null; }
        earn(s, r.net * units, r.gross * units);
        return { secs, paid, money: s.money - before };
    }
    function tap(s) { const v = sums(s).tap; earn(s, v, v); return v; }

    /* ---- shopping: every function gives false when it cannot be done ---- */
    /** The price of n more of machine i. */
    const price = (s, i, n) => cap(MACHINES[i].cost * GROW ** s.own[i] * (GROW ** n - 1) / (GROW - 1));
    /** How many of machine i the money buys. */
    const most = (s, i) => Math.min(5000 - s.own[i], Math.max(0, Math.floor(Math.log(s.money * (GROW - 1) / (MACHINES[i].cost * GROW ** s.own[i]) + 1) / Math.log(GROW) + 1e-9)));
    const pay = (s, cost) => { if (!(cost <= s.money)) return false; s.money -= cost; return true; };
    /** A machine is on the list from when the one before it is there. */
    const known = (s, i) => i < 2 || s.own[i] > 0 || s.own[i - 1] > 0;
    function buy(s, i, n) { if (!MACHINES[i] || !(n > 0) || s.own[i] + n > 5000 || !known(s, i) || !pay(s, price(s, i, n))) return false; s.own[i] += n; return true; }
    /** The next step of 'power' or 'cool'. */
    function climb(s, what) { if (!pay(s, step(what === 'power' ? POWER : COOL, s[what] + 1).cost)) return false; s[what]++; return true; }
    const ready = (s, u) => !s.ups.includes(u.id) && (u.run ? s.run >= u.run : s.own[NTH.indexOf(u.by || u.of)] >= u.own);
    const offers = (s) => UPS.filter((u) => ready(s, u));
    function upgrade(s, id) { const u = UPS.find((x) => x.id === id); if (!u || !ready(s, u) || !pay(s, u.cost)) return false; s.ups.push(id); return true; }

    /* ---- moving house ---- */
    /** What this cellar has to serve before a move. */
    const goal = (s) => MOVE_FROM * MOVE_GROW ** Math.min(s.moves, PLACES.length - 1);
    /** Experience that a move gives now: staying longer gives more, but slower and slower. */
    const gain = (s) => (s.run >= goal(s) ? Math.floor(XP_FIRST * (s.run / MOVE_FROM) ** XP_POW) : 0);
    function move(s) {
        const xp = gain(s);
        if (!xp) return false;
        const keep = s.ups.filter((id) => UPS.find((u) => u.id === id).keep);
        Object.assign(s, fresh(s.t), { all: s.all, xp: s.xp + xp, moves: s.moves + 1, ups: keep, seen: s.seen, end: s.end });
        return xp;
    }
    /** The last thing to do: in the bunker, with a data center. */
    const canEnd = (s) => !s.end && s.moves >= PLACES.length - 1 && s.own[NTH.indexOf('center')] > 0;
    function finish(s) { if (!canEnd(s) || !pay(s, END_COST)) return false; s.end = true; return true; }

    /* ---- the notes ---- */
    /** Time with the page open: from time to time a note appears, and it stays until somebody answers. */
    function watch(s, secs, rand) {
        if (s.note) return false;
        s.wait -= secs;
        if (s.wait > 0) return false;
        const free = NOTES.filter((n) => !s.seen.includes(n.id) && (!n.by || s.own[NTH.indexOf(n.by)] > 0));
        const n = free[Math.floor(rand() * free.length)];
        s.wait = NOTE_EVERY[0] + rand() * (NOTE_EVERY[1] - NOTE_EVERY[0]);
        s.note = n.id; s.seen = [...s.seen, n.id].slice(-6);
        return true;
    }
    /** Answers the note with 'a' or 'b': { say: 'a' | 'b' | 'a_win'…, money } */
    function answer(s, which, rand) {
        const n = NOTES.find((x) => x.id === s.note);
        if (!n || !n[which]) return null;
        let e = n[which], say = which;
        if (e.luck) { const ok = rand() < e.luck; say += ok ? '_win' : '_lose'; e = ok ? e.win : e.lose; }
        const secs = e.cash || 0, net = sums(s).net;
        const money = secs > 0 ? Math.max(10, secs * net) : -Math.min(s.money * 0.1, -secs * net);   // a loss never takes more than a tenth of the money
        if (money > 0) earn(s, money, 0); else s.money += money;
        if (e.k) s.boost = { k: e.k, left: e.secs };
        s.note = null;
        return { id: n.id, say, money };
    }

    const api = { MACHINES, MARKS, POWER, COOL, UPS, PLACES, NOTES, HOURS, XP_EACH, END_COST, fresh, clean, sums, advance, tap, price, most, known, buy, step, climb, offers, upgrade, gain, goal, move, canEnd, finish, watch, answer, place, marks, skill };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Cantina = api;

    VBI18N.add('it', {
        title: 'Il server in cantina — Talvera · vector-box', desc: 'Parti da un portatile rotto in cantina e arrivi a un data center, tra bollette, caldo e un gatto che dorme sul server. Gioco gratis, senza account, va avanti anche quando chiudi.',
        back: '← Giochi', h1: 'Il server in cantina', tap: 'Servi una richiesta', hint: 'Tocca il portatile: ogni tocco serve una richiesta, e una richiesta paga un euro.', per: 'al secondo', each_tap: 'A ogni tocco:', hold: 'Puoi anche tenere premuto.',
        temp: 'Temperatura', power: 'Contatore', temp_ok: 'Finché c\'è fresco le macchine vanno a piena velocità.', temp_hot: 'Troppo caldo: per non cuocersi le macchine rallentano al {p}%.', power_ok: 'Bolletta: {n} € al secondo, già tolti dal guadagno.', power_off: 'È saltato il contatore: resta acceso solo il {p}% delle macchine.',
        contract: 'Contratto da {w}', cool_n: 'Porta via {w} di calore', improve: 'Migliorie', rack: 'Macchine', amount: 'Quante per volta', max: 'Max', buy: 'Compra', twice: 'a {n} il doppio',
        move: 'Trasloco', move_far: 'Quando qui avrai servito {n} richieste potrai cambiare cantina. Le macchine restano, l\'esperienza viene con te.', move_now: 'Se traslochi adesso, l\'esperienza vale il {p}% in più su tutto, per sempre. Se resti cresce ancora, ma sempre più piano.', move_next: 'Prossima cantina:', move_do: 'Trasloca', move_sure: 'Le macchine e i soldi restano qui. Traslochi?', move_yes: 'Sì, porta gli scatoloni', move_no: 'Resto', moved: 'Scatoloni aperti. L\'esperienza adesso vale il {p}% in più su tutto.', skill: 'Esperienza: {p}% in più su tutto. Richieste servite in tutto: {n}.',
        off_do: 'Spegni', off_name: 'Spegni il portatile vecchio', off_line: 'Quello da cui è partito tutto. Nessuno si ricorda più cosa ci gira sopra.',
        end_h: 'Era il DNS', end_1: 'Spegni il portatile. Dopo tre secondi si ferma tutto: il data center, il capannone, la cantina del vicino.', end_2: 'Sul portatile girava il DNS, quello che traduce i nomi dei siti in indirizzi. È sempre il DNS.', end_3: 'Lo riaccendi. Ci mette quattro minuti, come il primo giorno. Poi torna su tutto, e tu ci attacchi un\'etichetta: NON SPEGNERE.', end_go: 'Avanti così', end_n: 'Hai finito il gioco, dopo {n} richieste e {m} traslochi. I server però restano accesi: se vuoi, si continua.',
        away: 'Mentre non c\'eri ({t}) sono entrati {n} €.', away_cap: 'Dopo {t} si è fermato tutto: qualcuno deve pur passare a vedere.', broken: 'Il salvataggio era rovinato. Si riparte dall\'ultima copia buona.', broken_all: 'Il salvataggio era rovinato e non c\'era una copia. Si riparte dal portatile.', trip: 'Clac. È saltato il contatore: serve un contratto più grande.', hot: 'Comincia a fare caldo: le macchine rallentano. Serve più fresco.', mark: '{n} dello stesso tipo: da adesso rendono il doppio.', boost: 'Tutto va al {p}% ancora per {t} s',
        fx: 'Per {t} secondi tutto va al {p}%.', got: 'Entrano {n} €.', lost: 'Se ne vanno {n} €.',
        saves: 'Salvataggio', saves_line: 'La partita sta solo in questo browser. Per portarla su un altro dispositivo copia questo testo e incollalo lì.', saves_text: 'Testo del salvataggio', copy: 'Copia', copied: 'Copiato.', copy_no: 'Il testo è selezionato: copialo tu.', load: 'Carica il testo', loaded: 'Partita caricata.', load_bad: 'Questo testo non è un salvataggio. Non è cambiato niente.', reset: 'Ricomincia da zero', reset_sure: 'Cancello tutto, anche l\'esperienza?', reset_yes: 'Sì, cancella', reset_no: 'No',
        n_laptop: 'Portatile vecchio', d_laptop: 'Lo schermo è rotto. Meglio, consuma meno.', n_rasp: 'Raspberry', d_rasp: 'Sta in una mano e consuma come una lampadina.', n_pc: 'PC del cugino', d_pc: 'Una centrale elettrica per giocare a briscola.', n_server: 'Server usato', d_server: 'Quando si accende sembra un asciugacapelli. Anche dopo.',
        n_rack: 'Armadio rack', d_rack: 'È alto due metri. La porta della cantina uno e novanta.', n_neighbour: 'Cantina del vicino', d_neighbour: 'Un buco nel muro, un cavo e una bottiglia per scusarsi.', n_shed: 'Capannone', d_shed: 'Il cartello dice «Affittasi». Diceva.', n_center: 'Data center', d_center: 'Si entra solo col badge. Il badge è rimasto dentro.',
        u_mouse: 'Mouse col filo', l_mouse: 'Ogni tocco serve il doppio.', u_ssd: 'SSD nei portatili', l_ssd: 'Al posto del disco che gratta. I portatili rendono il doppio.', u_script: 'Uno script', l_script: 'Fa lui quello che facevi a mano. Ogni tocco vale anche il 5% di quello che le macchine fanno in un secondo.',
        u_sd: 'Schede di memoria buone', l_sd: 'Quelle da due euro muoiono in sei mesi. I Raspberry rendono il doppio.', u_paste: 'Pasta termica nuova', l_paste: 'Porta il calore dal processore al dissipatore. Tutto scalda il 20% in meno.', u_ups: 'UPS', l_ups: 'Una batteria che regge quando va via la corrente. Senza di te si va avanti 12 ore, non 8. Resta anche dopo il trasloco.',
        u_lights: 'Via le lucine', l_lights: 'I PC smettono di fare l\'arcobaleno e rendono il doppio.', u_cache: 'Cache', l_cache: 'Tiene pronte le pagine più chieste invece di rifarle ogni volta. Tutto rende il 50% in più.', u_virtual: 'Macchine virtuali', l_virtual: 'Un server fa finta di essere dieci. I server usati rendono il doppio.',
        u_volt: 'Meno tensione ai processori', l_volt: 'Stesso lavoro, meno watt. Tutto consuma e scalda il 20% in meno.', u_labels: 'Etichette sui cavi', l_labels: 'Adesso sai cosa stacchi. Gli armadi rendono il doppio.', u_alerts: 'Avvisi sul telefono', l_alerts: 'Se qualcosa si ferma lo sai subito. Senza di te si va avanti 24 ore. Resta anche dopo il trasloco.',
        u_solar: 'Pannelli sul tetto', l_solar: 'La bolletta si dimezza.', u_wine: 'Una cassa di vino al vicino', l_wine: 'Non chiede più cos\'è quel ronzio. Le cantine del vicino rendono il doppio.', u_containers: 'Container', l_containers: 'Ogni programma nella sua scatola: se cade, si rialza da solo. Tutto rende il 50% in più.',
        u_aisles: 'Corridoio freddo e corridoio caldo', l_aisles: 'L\'aria fredda entra davanti, quella calda esce dietro, e non si incontrano. I capannoni rendono il doppio.', u_ipv6: 'IPv6', l_ipv6: 'Finalmente un indirizzo per tutti. Tutto rende il 50% in più.', u_double: 'Due di tutto', l_double: 'Due linee, due router, due generatori. Di te ce n\'è sempre uno. I data center rendono il doppio.',
        cool_1: 'Finestra aperta', cool_2: 'Ventilatore della nonna', cool_3: 'Ventole come si deve', cool_4: 'Tubo che butta fuori il caldo', cool_5: 'Condizionatore usato', cool_6: 'Condizionatore nuovo', cool_7: 'Altri due condizionatori', cool_8: 'Raffreddamento ad acqua', cool_9: 'Torre di raffreddamento', cool_10: 'Acqua del fiume', cool_11: 'Acqua del lago', cool_12: 'Un fiordo in Norvegia', cool_13: 'Un altro fiordo',
        p_nonna: 'Cantina della nonna', k_nonna: '', p_condo: 'Cantina del condominio', k_condo: 'La luce è quella delle scale: bolletta a metà.', p_winery: 'Vecchia cantina di vini', k_winery: 'Quattordici gradi da due secoli: il fresco vale il doppio.', p_bank: 'Caveau di una banca fallita', k_bank: 'Gli allarmi non ci sono più, i cavi sì: il contatore regge il doppio.', p_bunker: 'Bunker', k_bunker: 'Bolletta a metà, il doppio del fresco e il doppio della corrente. E non bussa nessuno.',
        e_cat: 'Il gatto dorme sul server. È il posto più caldo della casa.', cat_a: 'Lascialo dormire', cat_b: 'Spostalo', r_cat_a: 'Il server suda un po\'. In cambio il gatto ha preso il topo che rosicchiava il cavo.', r_cat_b: 'Le ventole respirano. Il gatto ti guarda e prende nota.',
        e_vacuum: 'La nonna ha staccato una spina per l\'aspirapolvere. La tua.', vacuum_a: 'Aspetta che finisca', vacuum_b: 'Portale una prolunga', r_vacuum_a: 'Dopo riattacca tutto. Per scusarsi ti allunga dei soldi e una lasagna.', r_vacuum_b: 'Adesso l\'aspirapolvere ha la sua presa. Sopra c\'è scritto NONNA.',
        e_viral: 'Un sito che ospiti è finito dappertutto. Stanno arrivando tutti insieme.', viral_a: 'Falli entrare', viral_b: 'Servi una copia già pronta', r_viral_a_win: 'Ha retto. Non sai perché, ma ha retto.', r_viral_a_lose: 'Per un po\' vedono tutti «Riprova più tardi».', r_viral_b: 'La stessa pagina per tutti, fatta una volta sola. Si chiama cache.',
        e_admin: 'Da un\'ora qualcuno prova le password: admin, admin1, admin12.', admin_a: 'Bloccalo dopo cinque tentativi', admin_b: 'Guarda fin dove arriva', r_admin_a: 'Sparito. Tanto quelle visite non pagavano.', r_admin_b_win: 'Si è arreso ad admin99. La tua è lunga, e non è admin.', r_admin_b_lose: 'Ci è andato vicino. La cambi di corsa e riavvii tutto.',
        e_reboot: 'C\'è un aggiornamento. Chiede di riavviare.', reboot_a: 'Adesso', reboot_b: 'Ricordamelo domani', r_reboot_a: 'Un minuto di silenzio in cantina. Poi va più veloce di prima.', r_reboot_b: 'Te lo ricorderà. E domani dirai domani.',
        e_backup: 'Un\'amica ha perso le foto delle vacanze. «Tu hai un backup, vero?»', backup_a: 'Certo', backup_b: 'Prima provo ad aprirlo', r_backup_a_win: 'C\'era, e funzionava pure. Ti paga da bere.', r_backup_a_lose: 'C\'era. Del 2019.', r_backup_b: 'Un backup mai aperto è una speranza. Questo adesso è un backup.',
        e_storm: 'Temporale. La lampadina della cantina trema.', storm_a: 'Stacca quasi tutto per un minuto', storm_b: 'Tira dritto', r_storm_a: 'Il modem del vicino è bruciato, il tuo no. Adesso usa il tuo, e paga.', r_storm_b_win: 'Solo rumore. E con la pioggia stanno tutti in casa su internet.', r_storm_b_lose: 'Un fulmine si è preso una ciabatta. Ne compri un\'altra.',
        e_buzz: 'Il vicino sente un ronzio. Chiede se tieni le api.', buzz_a: 'Digli di sì', buzz_b: 'Abbassa le ventole', r_buzz_a: 'Adesso vuole il miele. Ha pagato in anticipo.', r_buzz_b: 'Più piano, ma in silenzio. Il vicino dorme e ti ringrazia.',
        e_cable: 'C\'è un cavo blu che non sai dove va.', cable_a: 'Staccalo', cable_b: 'Mettici un\'etichetta', r_cable_a_win: 'Non andava da nessuna parte. Adesso passa più aria.', r_cable_a_lose: 'Andava da qualche parte.', r_cable_b: 'Ci hai scritto NON TOCCARE. È la documentazione migliore che hai.',
        e_tick: 'Un disco fa tic. Tic. Tic.', tick_a: 'Cambialo subito', tick_b: 'Magari smette', r_tick_a: 'Copiato tutto in tempo. Quello nuovo è anche più veloce.', r_tick_b_win: 'Ha smesso. Era l\'orologio.', r_tick_b_lose: 'Ha smesso. Per sempre.',
        e_cousin: 'Il cugino rivuole il PC per il fine settimana.', cousin_a: 'Prestaglielo', cousin_b: 'Digli che si sta aggiornando', r_cousin_a: 'Ti ha pagato l\'affitto del suo computer.', r_cousin_b: 'Si aggiorna da marzo. Intanto lavora.',
        e_dust: 'Hai aperto una macchina. Dentro c\'è un maglione di polvere.', dust_a: 'Aria compressa, in cortile', dust_b: 'Aspirapolvere', r_dust_a: 'Adesso l\'aria passa. In compenso sei grigio tu.', r_dust_b_win: 'È andata bene. L\'aspirapolvere fa elettricità statica, e una scintilla basta per una scheda.', r_dust_b_lose: 'Una scintilla, e una scheda in meno. L\'aspirapolvere fa elettricità statica.',
    });
    VBI18N.add('en', {
        h1: 'Basement Server', hint: 'Tap the laptop: every tap serves a request, and a request pays one euro.', per: 'a second', each_tap: 'Each tap:', hold: 'You can also hold it down.',
        temp_ok: 'As long as it is cool, the machines run at full speed.', temp_hot: 'Too hot: the machines slow down to {p}% so they do not cook.', power_ok: 'Bill: {n} € a second, already taken off what you earn.', power_off: 'The breaker has tripped: only {p}% of the machines are on.',
        contract: '{w} contract', cool_n: 'Takes away {w} of heat', max: 'Max', buy: 'Buy', twice: 'double at {n}',
        move_far: 'Once you have served {n} requests here you can change cellar. The machines stay, the experience comes with you.', move_now: 'If you move now, your experience is worth {p}% more on everything, for good. If you stay it keeps growing, but slower and slower.', move_next: 'Next cellar:', move_do: 'Change cellar', move_sure: 'The machines and the money stay here. Move?', move_yes: 'Yes, get the boxes', move_no: 'Stay', moved: 'Boxes unpacked. Your experience is now worth {p}% more on everything.', skill: 'Experience: {p}% more on everything. Requests served in all: {n}.',
        off_do: 'Switch it off', off_name: 'Turn off the old laptop', off_line: 'The one it all started from. Nobody remembers what runs on it.',
        end_h: 'It was DNS', end_1: 'You turn the laptop off. Three seconds later everything stops: the data center, the warehouse, the neighbour\'s cellar.', end_2: 'The laptop was running DNS, the thing that turns the names of sites into addresses. It is always DNS.', end_3: 'You turn it back on. It takes four minutes, like on day one. Then everything comes back, and you stick a label on it: DO NOT TURN OFF.', end_go: 'Carry on', end_n: 'You finished the game, after {n} requests and {m} moves. The servers stay on, though: you can keep going if you like.',
        away: 'While you were away ({t}) you earned {n} €.', away_cap: 'After {t} everything stopped: somebody has to come and look now and then.', broken: 'The saved game was damaged. Back to the last good copy.', broken_all: 'The saved game was damaged and there was no copy. Back to the laptop.', trip: 'Click. The breaker has tripped: you need a bigger contract.', hot: 'It is getting hot: the machines are slowing down. You need more cooling.', mark: '{n} of the same kind: from now on they make twice as much.', boost: 'Everything at {p}% for {t} s more',
        fx: 'Everything runs at {p}% for {t} seconds.', got: 'That brings in {n} €.', lost: 'That costs you {n} €.',
        copied: 'Copied.', copy_no: 'The text is selected: copy it yourself.', loaded: 'Game loaded.', load_bad: 'This text is not a saved game. Nothing has changed.',
        n_laptop: 'Old laptop', d_laptop: 'The screen is broken. Good, it uses less power.', n_rasp: 'Raspberry', d_rasp: 'Fits in your hand and uses as much power as a light bulb.', n_pc: 'Cousin\'s gaming PC', d_pc: 'A power station for playing solitaire.', n_server: 'Used server', d_server: 'Sounds like a hair dryer when it starts. And afterwards.',
        n_rack: 'Rack cabinet', d_rack: 'It is two metres tall. The cellar door is one ninety.', n_neighbour: 'Neighbour\'s cellar', d_neighbour: 'A hole in the wall, a cable and a bottle to say sorry.', n_shed: 'Warehouse', d_shed: 'The sign says “To let”. It used to.', n_center: 'Data center', d_center: 'You need a badge to get in. The badge is inside.',
        u_mouse: 'Mouse with a cable', l_mouse: 'Every tap serves twice as much.', u_ssd: 'SSDs in the laptops', l_ssd: 'Instead of the disk that scratches. Laptops make twice as much.', u_script: 'A script', l_script: 'It does what you did by hand. Every tap is also worth 5% of what the machines do in a second.',
        u_sd: 'Decent memory cards', l_sd: 'The two euro ones die in six months. Raspberries make twice as much.', u_paste: 'New thermal paste', l_paste: 'It carries the heat from the processor to the heat sink. Everything gives off 20% less heat.', u_ups: 'UPS', l_ups: 'A battery that takes over when the power goes. Without you things go on for 12 hours, not 8. It stays with you when you move.',
        u_lights: 'No more fairy lights', l_lights: 'The PCs stop being a rainbow and make twice as much.', u_cache: 'Cache', l_cache: 'Keeps the most wanted pages ready instead of making them again every time. Everything makes 50% more.', u_virtual: 'Virtual machines', l_virtual: 'One server pretends to be ten. Used servers make twice as much.',
        u_volt: 'Less voltage for the processors', l_volt: 'Same work, fewer watts. Everything uses 20% less power and gives off less heat.', u_labels: 'Labels on the cables', l_labels: 'Now you know what you are unplugging. Rack cabinets make twice as much.', u_alerts: 'Alerts on your phone', l_alerts: 'If something stops you know at once. Without you things go on for 24 hours. It stays with you when you move.',
        u_solar: 'Panels on the roof', l_solar: 'The bill is cut in half.', u_wine: 'A case of wine for the neighbour', l_wine: 'He stops asking what that hum is. The neighbour\'s cellars make twice as much.', u_containers: 'Containers', l_containers: 'Every program in its own box: if it falls, it gets up by itself. Everything makes 50% more.',
        u_aisles: 'Cold aisle, hot aisle', l_aisles: 'Cold air goes in at the front, hot air comes out at the back, and they never meet. Warehouses make twice as much.', u_ipv6: 'IPv6', l_ipv6: 'An address for everybody at last. Everything makes 50% more.', u_double: 'Two of everything', l_double: 'Two lines, two routers, two generators. There is still only one of you. Data centers make twice as much.',
        cool_1: 'Open window', cool_2: 'Grandma\'s fan', cool_3: 'Proper fans', cool_4: 'Pipe that blows the heat out', cool_5: 'Used air conditioner', cool_6: 'New air conditioner', cool_7: 'Two more air conditioners', cool_8: 'Water cooling', cool_9: 'Cooling tower', cool_10: 'Water from the river', cool_11: 'Water from the lake', cool_12: 'A fjord in Norway', cool_13: 'Another fjord',
        p_nonna: 'Grandma\'s cellar', k_nonna: '', p_condo: 'Cellar of a block of flats', k_condo: 'You are on the same line as the stair lights: half the bill.', p_winery: 'Old wine cellar', k_winery: 'Fourteen degrees for two centuries: cooling counts double.', p_bank: 'Vault of a failed bank', k_bank: 'The alarms are gone, the cables are not: the meter takes twice as much.', p_bunker: 'Bunker', k_bunker: 'Half the bill, twice the cooling and twice the power. And nobody knocks.',
        e_cat: 'The cat is asleep on the server. It is the warmest spot in the house.', cat_a: 'Let him sleep', cat_b: 'Move him', r_cat_a: 'The server sweats a little. In return the cat caught the mouse that was chewing the cable.', r_cat_b: 'The fans can breathe. The cat looks at you and makes a note of it.',
        e_vacuum: 'Grandma has pulled out a plug for the vacuum cleaner. Yours.', vacuum_a: 'Wait until she is done', vacuum_b: 'Bring her an extension lead', r_vacuum_a: 'Then she plugs it all back in. To say sorry she hands you some money and a lasagne.', r_vacuum_b: 'Now the vacuum cleaner has its own socket. It says GRANDMA on it.',
        e_viral: 'A site you host is suddenly everywhere. Everybody is coming at once.', viral_a: 'Let them in', viral_b: 'Serve a copy made earlier', r_viral_a_win: 'It held. You do not know why, but it held.', r_viral_a_lose: 'For a while everybody sees “Try again later”.', r_viral_b: 'The same page for everybody, made only once. That is a cache.',
        e_admin: 'Somebody has been trying passwords for an hour: admin, admin1, admin12.', admin_a: 'Block him after five tries', admin_b: 'See how far he gets', r_admin_a: 'Gone. Those visits did not pay anyway.', r_admin_b_win: 'He gave up at admin99. Yours is long, and it is not admin.', r_admin_b_lose: 'He got close. You change it in a hurry and restart everything.',
        e_reboot: 'There is an update. It wants to restart.', reboot_a: 'Now', reboot_b: 'Remind me tomorrow', r_reboot_a: 'A minute of silence in the cellar. Then it runs faster than before.', r_reboot_b: 'It will. And tomorrow you will say tomorrow.',
        e_backup: 'A friend has lost her holiday photos. “You have a backup, right?”', backup_a: 'Of course', backup_b: 'Let me try to open it first', r_backup_a_win: 'It was there, and it even worked. She buys you a drink.', r_backup_a_lose: 'It was there. From 2019.', r_backup_b: 'A backup nobody has opened is a hope. This one is now a backup.',
        e_storm: 'Thunderstorm. The bulb in the cellar flickers.', storm_a: 'Unplug nearly everything for a minute', storm_b: 'Keep going', r_storm_a: 'The neighbour\'s modem is burnt, yours is not. Now he uses yours, and pays.', r_storm_b_win: 'Just noise. And when it rains everybody stays in, on the internet.', r_storm_b_lose: 'Lightning took a power strip. You buy another one.',
        e_buzz: 'The neighbour hears a hum. He asks if you keep bees.', buzz_a: 'Say yes', buzz_b: 'Turn the fans down', r_buzz_a: 'Now he wants the honey. He paid in advance.', r_buzz_b: 'Slower, but quiet. The neighbour sleeps, and thanks you.',
        e_cable: 'There is a blue cable and you do not know where it goes.', cable_a: 'Unplug it', cable_b: 'Put a label on it', r_cable_a_win: 'It went nowhere. Now there is more room for the air.', r_cable_a_lose: 'It went somewhere.', r_cable_b: 'You wrote DO NOT TOUCH. It is the best documentation you have.',
        e_tick: 'A disk goes tick. Tick. Tick.', tick_a: 'Replace it now', tick_b: 'Maybe it will stop', r_tick_a: 'Everything copied just in time. The new one is faster too.', r_tick_b_win: 'It stopped. It was the clock.', r_tick_b_lose: 'It stopped. For good.',
        e_cousin: 'Your cousin wants his PC back for the weekend.', cousin_a: 'Lend it to him', cousin_b: 'Tell him it is updating', r_cousin_a: 'He paid you rent for his own computer.', r_cousin_b: 'It has been updating since March. Meanwhile it works.',
        e_dust: 'You opened a machine. There is a jumper in there, made of dust.', dust_a: 'Compressed air, outside', dust_b: 'Vacuum cleaner', r_dust_a: 'Now the air gets through. You, on the other hand, are grey.', r_dust_b_win: 'It went well. A vacuum cleaner makes static electricity, and one spark is enough for a circuit board.', r_dust_b_lose: 'One spark, and one circuit board less. A vacuum cleaner makes static electricity.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id), T = (k, v) => VBLang.t(k, v), KEY = 'vb_cantina', COPY = KEY + '_copia', box = $('cn');
        const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
        const calm = matchMedia('(prefers-reduced-motion: reduce)');
        let s, last = null, many = '1', timer = 0, saved = 0, asked = '';   // last: the text in the storage that `s` comes from; asked: which question is open ('move', 'reset')

        /* ---- numbers ---- */
        const WORDS = {   // from a million up, one word every three zeros; higher than that nobody has a word anyway
            it: ['milioni', 'miliardi', 'mila miliardi', 'milioni di miliardi', 'miliardi di miliardi'], en: ['million', 'billion', 'trillion', 'quadrillion', 'quintillion'], es: ['millones', 'mil millones', 'billones', 'mil billones', 'trillones'],
            fr: ['millions', 'milliards', 'billions', 'billiards', 'trillions'], de: ['Millionen', 'Milliarden', 'Billionen', 'Billiarden', 'Trillionen'],
        };
        const plain = (v, digits) => new Intl.NumberFormat(VBLang.ui, { maximumFractionDigits: digits, useGrouping: 'always' }).format(v);
        function num(v, digits) {
            if (v < 1e6) return plain(digits || v < 1e3 ? v : Math.floor(v), v < 100 ? digits || 0 : 0);
            const n = Math.min(Math.floor(Math.log10(v) / 3 + 1e-12) - 2, 4), x = v / 1e6 / 1000 ** n;
            if (x >= 1e6) return v.toExponential(2).replace('e+', 'e');
            return new Intl.NumberFormat(VBLang.ui, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 }).format(Math.floor(x * 100) / 100) + ' ' + WORDS[VBLang.ui][n];
        }
        /** A number before a noun: "3 milioni di richieste", "3 millones de peticiones", but "3 million requests". */
        const of = (v, digits) => num(v, digits) + (v >= 1e6 ? { it: ' di', es: ' de', fr: ' de' }[VBLang.ui] || '' : '');
        const euro = (v, digits) => of(v, digits) + ' €';
        const watt = (v) => (v < 1000 ? plain(v, 0) + ' W' : v < 1e6 ? plain(v / 1e3, 1) + ' kW' : v < 1e9 ? plain(v / 1e6, 1) + ' MW' : num(v / 1e9, 1) + ' GW');
        const span = (secs) => { const m = Math.round(secs / 60), h = Math.floor(m / 60); return h ? h + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min'; };

        /* ---- saving. The state is a moment and what was there: whoever acts reads first what another tab may have written, so two tabs play the same game ---- */
        const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
        const write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private window or no room: it lasts as long as the page */ } };
        function sync() {
            const raw = read(KEY);
            if (raw !== null && raw !== last) { const o = clean(raw, Date.now()); if (o) { s = o; last = raw; } }
            return advance(s, Date.now());
        }
        function save() { last = JSON.stringify(s); write(KEY, last); saved = Date.now(); }
        function act(fn) { back(sync()); const r = fn(); save(); paint(); return r; }

        /** What happened: a line that screen readers hear. Never used for what only counts up. */
        function say(...texts) { $('cn-say').replaceChildren(...texts.filter(Boolean).flatMap((t) => [el('span', '', t), ' '])); }
        /** After a long time away: how much came in. */
        function back(r) {
            if (r.secs < 120 || !(r.money > 0)) return false;
            say(T('away', { t: span(r.secs), n: of(r.money) }), r.paid < r.secs ? T('away_cap', { t: span(r.paid) }) : '');
            return true;
        }

        /* ---- drawing ---- */
        const put = (e, text) => { if (e.was !== text) { e.was = text; e.textContent = text; } };   // es, fr, de: js/lingue.js changes the text after us, so the last one is kept aside
        const attr = (e, name, v) => { if (e.getAttribute(name) !== String(v)) e.setAttribute(name, v); };
        const show = (e, yes) => { if (e.hidden === !!yes) e.hidden = !yes; };
        const use = (id) => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#cn-f-' + id); g.setAttribute('viewBox', '0 0 96 40'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', 'cn-front'); g.append(u); return g; };
        /** A button with a price. aria-disabled and not disabled: the focus stays there after the last money is gone. */
        function shop(id, label, onBuy) {
            const b = el('button', 'cn-buy'), t = el('span'), p = el('b'); b.type = 'button'; b.id = id; t.id = id + '-t'; p.id = id + '-p'; p.translate = false;
            b.append(t, ' ', p); if (label) b.setAttribute('aria-labelledby', `${t.id} ${p.id} ${label}`);
            b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') !== 'true') onBuy(); });
            return b;
        }
        const priced = (b, text, cost) => { put(b.firstChild, text); put(b.lastChild, euro(cost)); attr(b, 'aria-disabled', cost > s.money); };

        const units = MACHINES.map((m, i) => {
            const li = el('li', 'cn-unit'), text = el('div', 'cn-text'), name = el('h3', 'cn-tape'), n = el('span', 'cn-count'), line = el('p'), facts = el('p', 'cn-facts'), does = el('span'), twice = el('span');
            li.dataset.id = m.id; name.id = 'cn-n-' + m.id; n.translate = false; does.translate = false; facts.append(does, ' ', twice);
            const head = el('div', 'cn-name'); head.append(name, n); text.append(head, line, facts);
            const b = shop('cn-b-' + m.id, name.id, () => {
                const was = sums(s), k = s.own[i];
                if (!act(() => buy(s, i, count(i)))) return;
                bang(b); after(was, marks(s.own[i]) > marks(k) ? T('mark', { n: MARKS[marks(s.own[i]) - 1] }) : '');
            });
            li.append(use(m.id), text, b); $('cn-rack').append(li);
            return { li, name, n, line, does, twice, b };
        });
        const count = (i) => (many === 'max' ? Math.max(1, most(s, i)) : +many);
        /** After a purchase: did one of the brakes bite just now? */
        function after(was, text) {
            const r = sums(s), trip = r.on < 1 && was.on === 1, hot = r.slow < 1 && was.slow === 1;
            VBFx.play(trip || hot ? 'bad' : text ? 'good' : 'click');
            say(text, trip ? T('trip') : '', hot && !trip ? T('hot') : '');
        }
        const bang = (e) => { if (!calm.matches && e.animate) e.closest('li, .cn-gauge').animate([{ filter: 'brightness(1.5)' }, { filter: 'none' }], { duration: 260 }); };
        for (const w of ['cool', 'power']) $('cn-' + w).append(shop('cn-b-' + w, 'cn-t-' + w, () => { const was = sums(s); if (act(() => climb(s, w))) { bang($('cn-b-' + w)); after(was, ''); } }));

        /** The improvements on sale, and at the very end the laptop to turn off. The list is made again only when it changes. */
        function improvements() {
            const list = offers(s).sort((a, b) => a.cost - b.cost).slice(0, 4).map((u) => ({ id: u.id, cost: u.cost, name: 'u_' + u.id, line: 'l_' + u.id }));
            if (canEnd(s)) list.unshift({ id: 'off', cost: END_COST, name: 'off_name', line: 'off_line' });
            const ul = $('cn-ups'), key = list.map((u) => u.id).join() + VBLang.ui;
            show($('cn-improve'), list.length > 0);
            if (ul.dataset.key !== key) {
                const at = [...ul.children].findIndex((li) => li.contains(document.activeElement));
                ul.dataset.key = key;
                ul.replaceChildren(...list.map((u) => {
                    const li = el('li', u.id === 'off' ? 'cn-off' : ''), d = el('div', 'cn-text'), h = el('h3', '', T(u.name)); h.id = 'cn-u-' + u.id; d.append(h, el('p', '', T(u.line)));
                    li.append(d, shop('cn-b-' + u.id, h.id, () => {
                        if (u.id === 'off') { if (act(() => finish(s))) { VBFx.play('win'); $('cn-end').hidden = false; paint(); $('cn-end-h').focus(); $('cn-end').scrollIntoView({ block: 'center' }); } return; }
                        const was = sums(s); if (act(() => upgrade(s, u.id))) after(was, T(u.name) + '.');
                    }));
                    return li;
                }));
                if (at >= 0) (ul.children[Math.min(at, ul.children.length - 1)] || $('cn-rack')).querySelector('button').focus({ preventScroll: true });
            }
            list.forEach((u) => priced($('cn-b-' + u.id), T(u.id === 'off' ? 'off_do' : 'buy'), u.cost));
        }
        function drawNote() {
            const n = s.note;
            show($('cn-note'), n);
            if (!n) return;
            put($('cn-note-t'), T('e_' + n)); put($('cn-note-a'), T(n + '_a')); put($('cn-note-b'), T(n + '_b'));
        }
        const percent = (k) => plain(Math.floor(k * 100), 0);
        function paint() {
            const r = sums(s), p = place(s), k = s.boost ? s.boost.k : 1;
            attr(box, 'data-place', p.id); attr(box, 'data-dark', r.on < 1);
            for (const m of ['rasp', 'pc', 'server', 'neighbour']) attr(box, 'data-' + m, s.own[NTH.indexOf(m)] > 0);
            put($('cn-money'), euro(s.money)); put($('cn-rate'), '+' + num(r.net * k, 1));
            put($('cn-place'), T('p_' + p.id)); put($('cn-tap-n'), '+' + euro(r.tap, 1));
            show($('cn-hint'), s.all < 40 && !s.moves); show($('cn-tapline'), s.all >= 40 || s.moves);
            show($('cn-boost'), s.boost); if (s.boost) put($('cn-boost'), T('boost', { p: percent(k), t: Math.ceil(s.boost.left) }));
            put($('cn-temp'), Math.round(r.temp) + ' °C'); $('cn-temp-bar').style.width = Math.min(100, r.heat / r.cool * 100) + '%'; attr($('cn-cool'), 'data-bad', r.slow < 1);
            put($('cn-temp-t'), r.slow < 1 ? T('temp_hot', { p: percent(r.slow) }) : T('temp_ok'));
            put($('cn-watt'), watt(r.watt) + ' / ' + watt(r.limit)); $('cn-watt-bar').style.width = Math.min(100, r.watt / r.limit * 100) + '%'; attr($('cn-power'), 'data-bad', r.on < 1);
            put($('cn-watt-t'), r.on < 1 ? T('power_off', { p: percent(r.on) }) : T('power_ok', { n: of(r.bill, 1) }));
            priced($('cn-b-cool'), T('cool_' + Math.min(s.cool + 1, 13)), step(COOL, s.cool + 1).cost);
            priced($('cn-b-power'), T('contract', { w: watt(step(POWER, s.power + 1).watt * (p.power || 1)) }), step(POWER, s.power + 1).cost);
            units.forEach((u, i) => {
                const m = MACHINES[i], on = known(s, i), n = count(i), next = MARKS.find((x) => x > s.own[i]);
                attr(u.li, 'data-empty', !on); attr(u.li, 'aria-hidden', !on); attr(u.li, 'data-own', s.own[i] > 0);
                for (const e of [u.b, u.line.parentElement]) show(e, on);
                if (!on) return;
                put(u.name, T('n_' + m.id)); put(u.n, '× ' + plain(s.own[i], 0)); show(u.n, s.own[i]);
                put(u.line, T('d_' + m.id)); show(u.line, !s.own[i]);
                put(u.does, `+${num(r.each[i] * (1 - r.tax[i]), 1)}/s · ${watt(m.watt * r.thin)}`); put(u.twice, s.own[i] && next ? T('twice', { n: next }) : '');
                priced(u.b, T('buy') + (n > 1 ? ' ' + plain(n, 0) : ''), price(s, i, n));
            });
            improvements(); drawNote();
            const xp = gain(s), far = goal(s), nextPlace = PLACES[Math.min(s.moves + 1, PLACES.length - 1)].id;
            show($('cn-move'), s.moves || s.run >= far / 50);
            put($('cn-move-t'), xp ? T('move_now', { p: percent((skill(s) + xp * XP_EACH) / skill(s) - 1) }) : T('move_far', { n: of(far) }));
            attr($('cn-move-bar'), 'value', Math.min(1, s.run / far).toFixed(3)); show($('cn-move-bar'), !xp);
            show($('cn-move-next'), xp); put($('cn-move-p'), T('p_' + nextPlace)); put($('cn-move-k'), T('k_' + nextPlace));
            show($('cn-move-do'), xp && asked !== 'move'); show($('cn-move-ask'), xp && asked === 'move');
            show($('cn-skill'), s.moves); put($('cn-skill'), T('skill', { p: percent(skill(s) - 1), n: num(s.all) }));
            show($('cn-reset'), asked !== 'reset'); show($('cn-reset-ask'), asked === 'reset');
            if (!$('cn-end').hidden) put($('cn-end-n'), T('end_n', { n: of(s.all), m: s.moves }));
        }

        /* ---- time: only while somebody can see the page ---- */
        function tick() {
            const r = advance(s, Date.now()), came = back(r);
            if (watch(s, Math.min(r.secs, 5), Math.random)) { sync(); save(); if (!came) say(T('e_' + s.note)); }
            if (Date.now() - saved > 60000) { if (last !== null) write(COPY, last); sync(); save(); }
            paint();
        }
        function wake() {
            clearInterval(timer);
            if (document.hidden) { sync(); save(); return; }
            back(sync()); paint(); timer = setInterval(tick, 250);
        }

        /* ---- taps: one, or hold it down ---- */
        let pressed = 0, lastTap = 0, lastDown = -1e9;
        const room = $('cn-tap');
        function serve() {
            const now = performance.now();
            if (now - lastTap < 70) return;   // a key held down repeats much faster than a hand
            lastTap = now;
            const v = act(() => tap(s)); VBFx.play('click');
            if (calm.matches || !room.animate) return;
            const f = el('span', 'cn-plus', '+' + num(v, 1)); f.translate = false; f.style.left = 40 + Math.random() * 20 + '%'; room.append(f);
            f.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-46px)', opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => f.remove();
        }
        const release = () => { clearInterval(pressed); pressed = 0; };
        room.addEventListener('pointerdown', (e) => { if (e.button) return; lastDown = performance.now(); serve(); release(); pressed = setInterval(() => { lastDown = performance.now(); serve(); }, 170); });
        for (const t of ['pointerup', 'pointercancel', 'pointerleave']) room.addEventListener(t, release);
        addEventListener('blur', release);
        room.addEventListener('click', () => { if (performance.now() - lastDown > 800) serve(); });   // the keyboard and screen readers send only this
        room.addEventListener('contextmenu', (e) => e.preventDefault());   // holding a finger down on a phone

        /* ---- the other buttons ---- */
        for (const w of ['a', 'b']) $('cn-note-' + w).addEventListener('click', () => {
            let boost = null;
            const r = act(() => { const x = answer(s, w, Math.random); boost = s.boost; return x; });
            if (!r) return;
            const e = NOTES.find((n) => n.id === r.id)[w], k = (e.luck ? e[r.say.slice(2)] : e).k;
            say(T('r_' + r.id + '_' + r.say), Math.abs(r.money) >= 1 ? T(r.money > 0 ? 'got' : 'lost', { n: of(Math.abs(r.money)) }) : '', k ? T('fx', { p: percent(k), t: Math.round(boost.left) }) : '');
            VBFx.play(/lose/.test(r.say) ? 'bad' : 'good'); room.focus({ preventScroll: true });
        });
        for (const b of $('cn-many').children) b.addEventListener('click', () => { many = b.value; for (const x of $('cn-many').children) x.setAttribute('aria-pressed', String(x === b)); paint(); });
        const ask = (what, focus) => { asked = what; paint(); $(focus).focus({ preventScroll: true }); };
        $('cn-move-do').addEventListener('click', () => ask('move', 'cn-move-yes')); $('cn-move-no').addEventListener('click', () => ask('', 'cn-move-do'));
        $('cn-move-yes').addEventListener('click', () => {
            asked = '';
            if (!act(() => move(s))) return;
            VBFx.play('win'); say(T('p_' + place(s).id) + '.', T('k_' + place(s).id), T('moved', { p: percent(skill(s) - 1) }));
            room.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' });
        });
        $('cn-end-go').addEventListener('click', () => { $('cn-end').hidden = true; room.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); });
        const text = $('cn-save'), told = (k) => put($('cn-save-say'), T(k));
        const pack = () => { sync(); text.value = btoa(JSON.stringify(s)); };
        $('cn-saves').addEventListener('toggle', () => { if ($('cn-saves').open) { pack(); told_clear(); } });
        const told_clear = () => put($('cn-save-say'), '');
        $('cn-copy').addEventListener('click', async () => { pack(); try { await navigator.clipboard.writeText(text.value); told('copied'); } catch (e) { text.select(); told('copy_no'); } });
        $('cn-load').addEventListener('click', () => {
            let o = null;
            try { o = clean(atob(text.value.trim()), Date.now()); } catch (e) { /* not even base64 */ }
            if (!o) { told('load_bad'); return; }
            o.t = Date.now();   // the hours since the copy are not worth anything: the same text could be loaded again and again
            s = o; save(); paint(); told('loaded');
        });
        $('cn-reset').addEventListener('click', () => ask('reset', 'cn-reset-no')); $('cn-reset-no').addEventListener('click', () => ask('', 'cn-reset'));
        $('cn-reset-yes').addEventListener('click', () => { asked = ''; s = fresh(Date.now()); save(); write(COPY, last); pack(); say(); told_clear(); paint(); room.focus(); });

        /* ---- start ---- */
        const raw = read(KEY), now = Date.now(), copy = read(COPY);
        s = clean(raw, now);
        if (s) last = raw;
        else { s = clean(copy, now) || fresh(now); if (raw !== null) { say(T(clean(copy, now) ? 'broken' : 'broken_all')); save(); } }
        saved = now;
        document.addEventListener('visibilitychange', wake); addEventListener('pagehide', () => { sync(); save(); });
        addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { sync(); paint(); } });
        addEventListener('vb-lang', paint);
        wake();
    });
})(typeof window !== 'undefined' ? window : globalThis);
