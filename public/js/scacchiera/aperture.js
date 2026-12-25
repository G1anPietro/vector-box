// js/scacchiera/aperture.js — the openings the chess page knows by name: "English | Italian | moves". find() gives the longest one a game follows.
(function (root) {
    'use strict';
    const node = typeof module !== 'undefined' && module.exports, R = node ? require('../scacchi-regole.js') : root.Scacchi;
    const LIST = `
King's pawn | Apertura di re | e4
Open game | Partita aperta | e4 e5
King's knight opening | Apertura di cavallo di re | e4 e5 Nf3
Italian game | Partita italiana | e4 e5 Nf3 Nc6 Bc4
Giuoco Piano | Giuoco Piano | e4 e5 Nf3 Nc6 Bc4 Bc5
Giuoco Pianissimo | Giuoco Pianissimo | e4 e5 Nf3 Nc6 Bc4 Bc5 d3
Evans gambit | Gambetto Evans | e4 e5 Nf3 Nc6 Bc4 Bc5 b4
Two knights defence | Difesa dei due cavalli | e4 e5 Nf3 Nc6 Bc4 Nf6
Fried liver attack | Attacco Fegatello | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7
Spanish game | Partita spagnola | e4 e5 Nf3 Nc6 Bb5
Spanish, Morphy defence | Spagnola, difesa Morphy | e4 e5 Nf3 Nc6 Bb5 a6
Spanish, exchange | Spagnola, variante di cambio | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6
Spanish, Berlin defence | Spagnola, difesa berlinese | e4 e5 Nf3 Nc6 Bb5 Nf6
Scotch game | Partita scozzese | e4 e5 Nf3 Nc6 d4
Four knights game | Partita dei quattro cavalli | e4 e5 Nf3 Nc6 Nc3 Nf6
Petrov's defence | Difesa Petrov | e4 e5 Nf3 Nf6
Philidor defence | Difesa Philidor | e4 e5 Nf3 d6
Damiano defence | Difesa Damiano | e4 e5 Nf3 f6
Vienna game | Partita viennese | e4 e5 Nc3
King's gambit | Gambetto di re | e4 e5 f4
King's gambit accepted | Gambetto di re accettato | e4 e5 f4 exf4
Bishop's opening | Apertura di alfiere | e4 e5 Bc4
Centre game | Partita del centro | e4 e5 d4
Scholar's mate attempt | Tentativo del barbiere | e4 e5 Qh5
Sicilian defence | Difesa siciliana | e4 c5
Sicilian, open | Siciliana aperta | e4 c5 Nf3 d6 d4 cxd4 Nxd4
Sicilian, Najdorf | Siciliana, variante Najdorf | e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
Sicilian, Dragon | Siciliana, variante del Dragone | e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
Sicilian, Alapin | Siciliana, variante Alapin | e4 c5 c3
Sicilian, closed | Siciliana chiusa | e4 c5 Nc3
French defence | Difesa francese | e4 e6
French, advance | Francese, variante di spinta | e4 e6 d4 d5 e5
French, exchange | Francese, variante di cambio | e4 e6 d4 d5 exd5
French, Winawer | Francese, variante Winawer | e4 e6 d4 d5 Nc3 Bb4
Caro-Kann defence | Difesa Caro-Kann | e4 c6
Caro-Kann, advance | Caro-Kann, variante di spinta | e4 c6 d4 d5 e5
Scandinavian defence | Difesa scandinava | e4 d5
Alekhine's defence | Difesa Alekhine | e4 Nf6
Pirc defence | Difesa Pirc | e4 d6 d4 Nf6 Nc3 g6
Modern defence | Difesa moderna | e4 g6
Queen's pawn | Apertura di donna | d4
Closed game | Partita chiusa | d4 d5
Queen's gambit | Gambetto di donna | d4 d5 c4
Queen's gambit accepted | Gambetto di donna accettato | d4 d5 c4 dxc4
Queen's gambit declined | Gambetto di donna rifiutato | d4 d5 c4 e6
Slav defence | Difesa slava | d4 d5 c4 c6
Albin countergambit | Controgambetto Albin | d4 d5 c4 e5
London system | Sistema Londra | d4 d5 Bf4
London system | Sistema Londra | d4 d5 Nf3 Nf6 Bf4
London system | Sistema Londra | d4 Nf6 Bf4
Indian defence | Difesa indiana | d4 Nf6
King's Indian defence | Difesa est-indiana | d4 Nf6 c4 g6 Nc3 Bg7
Grünfeld defence | Difesa Grünfeld | d4 Nf6 c4 g6 Nc3 d5
Nimzo-Indian defence | Difesa nimzo-indiana | d4 Nf6 c4 e6 Nc3 Bb4
Queen's Indian defence | Difesa ovest-indiana | d4 Nf6 c4 e6 Nf3 b6
Benoni defence | Difesa Benoni | d4 Nf6 c4 c5
Budapest gambit | Gambetto di Budapest | d4 Nf6 c4 e5
Dutch defence | Difesa olandese | d4 f5
Englund gambit | Gambetto Englund | d4 e5
English opening | Apertura inglese | c4
Réti opening | Apertura Réti | Nf3
King's fianchetto | Fianchetto di re | g3
Bird's opening | Apertura Bird | f4
Nimzo-Larsen attack | Attacco Nimzo-Larsen | b3
Grob's attack | Attacco Grob | g4
Polish opening | Apertura polacca | b4
Fool's mate | Matto dell'imbecille | f3 e5 g4 Qh4`;
    let known = null;
    function load() {   // read once, at the first game: the moves are written as players write them
        known = LIST.trim().split('\n').map((row) => {
            const [en, it, moves] = row.split(' | ');
            let p = R.fromFen(R.START);
            return { en, it, moves: moves.split(' ').map((t) => { const m = R.fromSan(p, t); p = R.play(p, m); return R.text(m); }) };
        });
        return known;
    }
    /** { en, it, moves } of the opening the moves follow for longest, or null. */
    function find(moves) {
        let best = null;
        for (const o of known || load()) if (o.moves.length <= moves.length && (!best || o.moves.length > best.moves.length) && o.moves.every((m, i) => m === moves[i])) best = o;
        return best;
    }
    const api = { find, all: () => known || load() };
    if (node) { module.exports = api; return; }
    root.ScacchieraAperture = api;
})(typeof window !== 'undefined' ? window : globalThis);
