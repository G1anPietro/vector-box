// js/blackjack.js — Blackjack against the dealer, with play chips (no real money). The rules (no DOM) are at the top and can be tested from Node.
// Rules: six decks, dealer stands on every 17, blackjack pays 3 to 2, double on any first two cards, split once (aces get one card each),
// no insurance, no surrender. The dealer looks for a blackjack at once, so the player never plays a hand that is already lost to it.
(function (root) {
    'use strict';
    const DECKS = 6;
    const SUITS = ['h', 'd', 'c', 's'];

    /** A fresh shuffled shoe: objects {r: 1..13, s}. rng must return [0, 1). */
    function newShoe(rng, decks) {
        const rand = rng || (() => { const a = new Uint32Array(1); (root.crypto || require('crypto').webcrypto).getRandomValues(a); return a[0] / 4294967296; });
        const shoe = [];
        for (let d = 0; d < (decks || DECKS); d++) for (const s of SUITS) for (let r = 1; r <= 13; r++) shoe.push({ r, s });
        for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; }
        return shoe;
    }
    const worth = (c) => (c.r === 1 ? 11 : Math.min(c.r, 10));

    /** {total, soft}: the best total not over 21; soft = an ace still counts as 11. */
    function value(cards) {
        let total = 0, aces = 0;
        for (const c of cards) { total += worth(c); if (c.r === 1) aces++; }
        while (total > 21 && aces > 0) { total -= 10; aces--; }
        return { total, soft: aces > 0 };
    }
    const isBlackjack = (hand) => hand.cards.length === 2 && !hand.fromSplit && value(hand.cards).total === 21;

    /** Starts a round: the player's hand and the dealer's (the second dealer card is the hidden one). */
    function start(shoe, bet) {
        const p = shoe.pop(), d1 = shoe.pop(), p2 = shoe.pop(), d2 = shoe.pop();
        const r = { shoe, dealer: [d1, d2], hands: [{ cards: [p, p2], bet, done: false, doubled: false, fromSplit: false }], active: 0, phase: 'player', results: null, hidden: true };
        if (isBlackjack(r.hands[0]) || value(r.dealer).total === 21) finish(r);
        return r;
    }

    const hand = (r) => r.hands[r.active];
    const canHit = (r) => r.phase === 'player' && !hand(r).done;
    const canDouble = (r, funds) => canHit(r) && hand(r).cards.length === 2 && funds >= hand(r).bet && !hand(r).fromSplitAce;
    const canSplit = (r, funds) => canHit(r) && r.hands.length === 1 && hand(r).cards.length === 2 && worth(hand(r).cards[0]) === worth(hand(r).cards[1]) && funds >= hand(r).bet;

    /** The next hand to play, or the dealer's turn and the settlement when there is none. */
    function advance(r) {
        while (r.active < r.hands.length && r.hands[r.active].done) r.active++;
        if (r.active >= r.hands.length) finish(r);
    }
    function hit(r) {
        if (!canHit(r)) return;
        const h = hand(r);
        h.cards.push(r.shoe.pop());
        const v = value(h.cards).total;
        if (v >= 21) h.done = true;
        advance(r);
    }
    function stand(r) { if (!canHit(r)) return; hand(r).done = true; advance(r); }
    function double(r, funds) {
        if (!canDouble(r, funds)) return false;
        const h = hand(r);
        h.bet *= 2; h.doubled = true;
        h.cards.push(r.shoe.pop());
        h.done = true;
        advance(r);
        return true;
    }
    function split(r, funds) {
        if (!canSplit(r, funds)) return false;
        const h = hand(r), [a, b] = h.cards, ace = a.r === 1;
        r.hands = [
            { cards: [a, r.shoe.pop()], bet: h.bet, done: false, doubled: false, fromSplit: true, fromSplitAce: ace },
            { cards: [b, r.shoe.pop()], bet: h.bet, done: false, doubled: false, fromSplit: true, fromSplitAce: ace },
        ];
        if (ace) r.hands.forEach((x) => { x.done = true; });   // split aces get one card each
        r.active = 0;
        advance(r);
        return true;
    }

    /** The dealer plays (if any hand is still alive) and every hand is settled: payout = what goes back to the player (stake included). */
    function finish(r) {
        r.phase = 'done'; r.hidden = false;
        const alive = r.hands.some((h) => value(h.cards).total <= 21 && !isBlackjack(h));
        while (alive && value(r.dealer).total < 17) r.dealer.push(r.shoe.pop());
        const dv = value(r.dealer).total, dealerBJ = r.dealer.length === 2 && dv === 21;
        r.results = r.hands.map((h) => {
            const pv = value(h.cards).total;
            let res;
            if (pv > 21) res = 'bust';
            else if (isBlackjack(h)) res = dealerBJ ? 'push' : 'blackjack';
            else if (dealerBJ) res = 'lose';
            else if (dv > 21 || pv > dv) res = 'win';
            else if (pv === dv) res = 'push';
            else res = 'lose';
            const payout = res === 'blackjack' ? h.bet * 2.5 : res === 'win' ? h.bet * 2 : res === 'push' ? h.bet : 0;
            return { res, payout, bet: h.bet };
        });
    }

    /** A round saved mid-play (localStorage, JSON) back as a playable round, or null when it is not one: the page restores it after a reload,
     *  so a phone that reloads the tab in the background does not lose the hand (its bet was already taken). */
    function resume(o) {
        const okCard = (c) => c && Number.isInteger(c.r) && c.r >= 1 && c.r <= 13 && SUITS.includes(c.s);
        const okCards = (a) => Array.isArray(a) && a.every(okCard);
        if (!o || o.phase !== 'player' || !okCards(o.shoe) || !okCards(o.dealer) || o.dealer.length !== 2 || !Array.isArray(o.hands)
            || o.hands.length < 1 || o.hands.length > 2 || !o.hands.every((h) => h && okCards(h.cards) && h.cards.length >= 2 && Number.isFinite(h.bet) && h.bet > 0)
            || !Number.isInteger(o.active) || !o.hands[o.active] || o.hands[o.active].done) return null;
        return { shoe: o.shoe, dealer: o.dealer, hands: o.hands, active: o.active, phase: 'player', results: null, hidden: true };
    }

    const api = { DECKS, newShoe, value, isBlackjack, start, hit, stand, double, split, canHit, canDouble, canSplit, finish, worth, resume };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    root.Blackjack = api;

    VBI18N.add('it', {
        title: 'Blackjack — Talvera · vector-box', desc: 'Blackjack gratis nel browser contro il banco, con fiches finte: carta, stai, raddoppia e dividi. Nessun account, nessun denaro vero.',
        back: '← Giochi', h1: 'Blackjack', table: 'Tavolo', moves: 'Mosse', new: 'Azzera fiches', chips: 'Fiches', best: 'Record', bet: 'Puntata',
        help: 'Arriva a 21 senza sballare e batti il banco. Blackjack paga 3 a 2; il banco sta su ogni 17. Puoi raddoppiare sulle prime due carte e dividere una coppia una volta. Le fiches sono finte: non c\'è denaro vero.',
        deal: 'Dai le carte', clear: 'Azzera puntata', hit: 'Carta', stand: 'Stai', double: 'Raddoppia', split: 'Dividi',
        dealer: 'Banco', you: 'Tu', hand_n: 'Mano {n}', total: 'Totale {n}', soft: '{n} morbido', hole: 'carta coperta', card: '{r} di {s}',
        suit_h: 'cuori', suit_d: 'quadri', suit_c: 'fiori', suit_s: 'picche',
        m_bet: 'Scegli la puntata e dai le carte.', m_play: 'Tocca a te.', m_dealer: 'Gioca il banco…',
        m_blackjack: 'Blackjack! Vinci {n}.', m_win: 'Hai vinto {n}.', m_push: 'Pari: riprendi la puntata.', m_lose: 'Hai perso {n}.', m_bust: 'Sballato: perdi {n}.', m_even: 'Pari: nessuna perdita.',
        m_dealer_bj: 'Il banco ha Blackjack. Perdi {n}.', m_broke: 'Fiches finite: azzera per ricominciare.',
    });
    VBI18N.add('en', {
        bet: 'Bet', dealer: 'Dealer', you: 'You', hand_n: 'Hand {n}', total: 'Total {n}', soft: '{n} soft', hole: 'hidden card', card: '{r} of {s}',
        deal: 'Deal', clear: 'Clear bet', hit: 'Hit', stand: 'Stand', double: 'Double', split: 'Split',
        suit_h: 'hearts', suit_d: 'diamonds', suit_c: 'clubs', suit_s: 'spades',
        m_bet: 'Pick your bet and deal.', m_play: 'Your move.', m_dealer: 'The dealer plays…',
        m_blackjack: 'Blackjack! You win {n}.', m_win: 'You win {n}.', m_push: 'Push: your bet comes back.', m_lose: 'You lose {n}.', m_bust: 'Bust: you lose {n}.', m_even: 'Even: no loss.',
        m_dealer_bj: 'The dealer has Blackjack. You lose {n}.', m_broke: 'Out of chips: reset to start again.',
    });

    document.addEventListener('DOMContentLoaded', () => {
        const $ = (id) => document.getElementById(id);
        if (!$('bj-player')) return;
        const KEY = 'vb_blackjack', START = 1000, BETS = [10, 20, 50, 100];
        const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
        let chips = Number.isFinite(saved.chips) ? saved.chips : START, best = Number.isFinite(saved.best) ? saved.best : START;
        let r = resume(saved.round), stake = Number.isFinite(saved.stake) ? saved.stake : 0, shoe = r ? r.shoe : newShoe(), last = null, dealtAt = 0;
        // the round in play is saved too: its bet is already off the chips, and a reload (phones do it to background tabs) used to drop it with the moves
        const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ chips, best, stake, round: r && r.phase === 'player' ? r : null })); } catch (e) { /* private mode */ } };
        const T = (k, v) => VBLang.t(k, v);
        const rankName = (n) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[n] || String(n));
        const SYM = { h: '♥', d: '♦', c: '♣', s: '♠' };
        const fmt = (n) => String(Math.round(n));

        function cardEl(c, hidden) {
            const e = document.createElement('div');
            if (hidden) { e.className = 'bj-card back'; e.setAttribute('role', 'img'); e.setAttribute('aria-label', T('hole')); return e; }
            e.className = 'bj-card ' + (c.s === 'h' || c.s === 'd' ? 'red' : 'blk');
            e.setAttribute('role', 'img'); e.setAttribute('aria-label', T('card', { r: rankName(c.r), s: T('suit_' + c.s) }));
            const a = document.createElement('span'); a.textContent = rankName(c.r); const b = document.createElement('span'); b.textContent = SYM[c.s]; b.setAttribute('aria-hidden', 'true');
            e.append(a, b);
            return e;
        }
        function totalText(cards) { const v = value(cards); return v.soft && v.total < 21 ? T('soft', { n: v.total }) : T('total', { n: v.total }); }

        function paint() {
            $('bj-chips').textContent = fmt(chips); $('bj-best').textContent = fmt(best); $('bj-stake').textContent = fmt(r && r.phase === 'player' ? r.hands.reduce((s, h) => s + h.bet, 0) : stake);
            const dl = $('bj-dealer'); dl.replaceChildren();
            if (r) {
                r.dealer.forEach((c, i) => dl.append(cardEl(c, r.hidden && i === 1)));
                const tt = document.createElement('div'); tt.className = 'bj-total'; tt.textContent = r.hidden ? T('total', { n: value([r.dealer[0]]).total }) : totalText(r.dealer); dl.append(tt);
            }
            const pl = $('bj-player'); pl.replaceChildren();
            if (r) r.hands.forEach((h, i) => {
                const box = document.createElement('div'); box.className = 'bj-hand' + (r.phase === 'player' && i === r.active ? ' on' : '') + (r.results ? ' ' + r.results[i].res : '');
                if (r.hands.length > 1) { const n = document.createElement('div'); n.className = 'bj-hn'; n.textContent = T('hand_n', { n: i + 1 }) + ' · ' + fmt(h.bet); box.append(n); }
                const row = document.createElement('div'); row.className = 'bj-row'; h.cards.forEach((c) => row.append(cardEl(c)));
                const tt = document.createElement('div'); tt.className = 'bj-total'; tt.textContent = totalText(h.cards);
                box.append(row, tt); pl.append(box);
            });
            // controls: betting chips before the deal, the four moves during it, "deal" again at the end
            const betting = !r || r.phase === 'done', had = document.activeElement;
            $('bj-bet').hidden = !betting; $('bj-moves').hidden = betting;
            document.querySelectorAll('[data-bet]').forEach((b) => { b.disabled = chips - stake < +b.dataset.bet; });
            $('bj-deal').disabled = stake <= 0 || stake > chips; $('bj-clear').disabled = stake <= 0;
            if (r && r.phase === 'player') {
                $('bj-hit').disabled = !canHit(r); $('bj-stand').disabled = !canHit(r);
                $('bj-double').disabled = !canDouble(r, chips); $('bj-split').disabled = !canSplit(r, chips);
            }
            if (had.closest('#bj-bet, #bj-moves') && (had.disabled || had.parentNode.hidden)) (betting ? document.querySelector('#bj-deal:enabled') || document.querySelector('[data-bet]:enabled') || $('bj-new') : $('bj-hit')).focus();   // the keyboard stays on the table
        }
        const msg = (k, v) => { last = [k, v]; $('bj-msg').textContent = T(k, v) + (r && r.phase === 'done' && chips < BETS[0] ? ' ' + T('m_broke') : ''); };

        function settle() {
            const paid = r.results.reduce((s, x) => s + x.payout, 0), bets = r.hands.reduce((s, h) => s + h.bet, 0), net = paid - bets;
            chips += paid; best = Math.max(best, chips); persist();
            const bust = r.results.every((x) => x.res === 'bust'), dealerBJ = r.dealer.length === 2 && value(r.dealer).total === 21;
            if (r.results.some((x) => x.res === 'blackjack')) msg('m_blackjack', { n: fmt(net) });
            else if (dealerBJ && net < 0) msg('m_dealer_bj', { n: fmt(-net) });
            else if (bust) msg('m_bust', { n: fmt(-net) });
            else if (net > 0) msg('m_win', { n: fmt(net) });
            else if (net < 0) msg('m_lose', { n: fmt(-net) });
            else msg(r.results.length > 1 ? 'm_even' : 'm_push');
            VBFx.play(net > 0 ? 'win' : net < 0 ? 'lose' : 'bad');
            stake = Math.min(stake, chips);
            if (chips < BETS[0]) { stake = 0; VBFx.end($('bj-new')); }
        }
        function after() { paint(); if (r.phase === 'done') settle(); else msg('m_play'); persist(); paint(); }

        function deal() {
            VBFx.endClear();
            if (stake <= 0 || stake > chips) return;
            if (shoe.length < 52 * DECKS * 0.25) shoe = newShoe();   // a fresh shoe when a quarter is left
            chips -= stake; persist();
            r = start(shoe, stake); dealtAt = Date.now();
            VBFx.play('click');
            after();
        }
        document.querySelectorAll('[data-bet]').forEach((b) => b.addEventListener('click', () => { if (chips - stake >= +b.dataset.bet) { stake += +b.dataset.bet; VBFx.play('click'); paint(); } }));
        $('bj-clear').addEventListener('click', () => { stake = 0; paint(); });
        $('bj-deal').addEventListener('click', deal);
        $('bj-hit').addEventListener('click', () => { hit(r); VBFx.play('click'); after(); });
        $('bj-stand').addEventListener('click', () => { stand(r); VBFx.play('click'); after(); });
        $('bj-double').addEventListener('click', () => { if (Date.now() - dealtAt < 400) return;   /* a double tap on Deal lands here */ const extra = hand(r).bet; if (double(r, chips)) { chips -= extra; persist(); VBFx.play('click'); after(); } });
        $('bj-split').addEventListener('click', () => { const extra = hand(r).bet; if (split(r, chips)) { chips -= extra; persist(); VBFx.play('click'); after(); } });
        $('bj-new').addEventListener('click', () => { VBFx.endClear(); chips = START; stake = 0; r = null; persist(); msg('m_bet'); paint(); });
        window.addEventListener('vb-lang', () => { paint(); if (last) msg(last[0], last[1]); });
        if (r) { msg('m_play'); paint(); return; }
        if (chips < BETS[0]) { chips = START; persist(); }
        msg('m_bet'); paint();
    });
})(typeof window !== 'undefined' ? window : globalThis);
