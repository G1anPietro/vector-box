// public/js/spia/app.js
// "Who's the Spy" mobile UI. Talks to api/spia.php (rooms, several phones) or to
// SpiaLocal (offline, one phone); both return the same state shape.
// All user text is inserted with textContent (via h()).
(() => {
    'use strict';
    const API = '../api/spia.php';
    // The same app runs both games: <html data-game="lupus"> on pages/lupus.html
    const GAME = ['lupus', 'cucu', 'botola', 'probabile', 'preferiresti', 'bomba', 'undercover', 'mimo', 'obbligo', 'proibita', 'indovina', 'bugiardo', 'bandiere', 'bingo', 'storia', 'scommessa', 'inventato', 'dieci', 'nomi', 'quizlive', 'codenames', 'dadi', 'navale', 'tavolo', 'disegna', 'nascondino', 'vergogna', 'processo', 'onda', 'scritto', 'missioni', 'telefono'].includes(document.documentElement.dataset.game) ? document.documentElement.dataset.game : 'spia';
    // Games other than the spy game are "modules" (js/lupus/game.js, js/cucu/game.js, js/botola/game.js, js/probabile/game.js, js/preferiresti/game.js, js/bomba/game.js) with the same interface:
    // playView(), resultCard(), summary(), settings(). META holds their texts; M is null for the spy game.
    const META = {
        lupus: { key: 'lupus', title: 'lw_title', tagline: 'lw_tagline', note: 'lw_one_phone_note', need: 'lw_need_four',
            start: 'lw_start', again: 'lw_new_match', intro: 'intro_lw_', nextMatch: 'lw_settings_next_match',
            topics: ['lw_basics', 'lw_roles', 'lw_monsters', 'lw_night', 'lw_day', 'lw_win', 'phones', 'shared', 'lw_settings'] },
        cucu: { key: 'cucu', title: 'cu_title', tagline: 'cu_tagline', note: 'cu_one_phone_note', need: 'cu_need_two',
            start: 'cu_start', again: 'cu_new_match', intro: 'intro_cu_', nextMatch: 'cu_settings_next_match',
            topics: ['cu_basics', 'cu_hand', 'cu_lives', 'cu_dead', 'cu_host', 'phones', 'cu_settings'] },
        botola: { key: 'botola', title: 'bo_title', tagline: 'bo_tagline', note: 'bo_one_phone_note', need: 'bo_need_two',
            start: 'bo_start', again: 'bo_new_match', intro: 'intro_bo_', nextMatch: 'bo_settings_next_match',
            topics: ['bo_basics', 'bo_rounds', 'bo_lives', 'bo_host', 'phones', 'bo_settings'] },
        probabile: { key: 'probabile', title: 'pr_title', tagline: 'pr_tagline', note: 'pr_one_phone_note', need: 'pr_need_three',
            start: 'pr_start', again: 'pr_new_match', intro: 'intro_pr_', nextMatch: 'pr_settings_next_match',
            topics: ['pr_basics', 'pr_rounds', 'pr_titles', 'pr_host', 'phones', 'pr_settings'] },
        storia: { key: 'storia', title: 'st_title', tagline: 'st_tagline', note: 'st_one_phone_note', need: 'st_need_three',
            start: 'st_start', again: 'st_new_match', intro: 'intro_st_', nextMatch: 'st_settings_next_match',
            topics: ['st_basics', 'st_rounds', 'st_vote', 'st_host', 'phones', 'st_settings'] },
        bingo: { key: 'bingo', title: 'bg_title', tagline: 'bg_tagline', note: 'bg_one_phone_note', need: 'bg_need_two',
            start: 'bg_start', again: 'bg_new_match', intro: 'intro_bg_', nextMatch: 'bg_settings_next_match',
            topics: ['bg_basics', 'bg_phrases', 'bg_bingo', 'bg_host', 'phones', 'bg_settings'] },
        indovina: { key: 'indovina', title: 'iv_title', tagline: 'iv_tagline', note: 'iv_one_phone_note', need: 'iv_need_three',
            start: 'iv_start', again: 'iv_new_match', intro: 'intro_iv_', nextMatch: 'iv_settings_next_match',
            topics: ['iv_basics', 'iv_rounds', 'iv_scoring', 'iv_host', 'phones', 'iv_settings'] },
        bugiardo: { key: 'bugiardo', title: 'lb_title', tagline: 'lb_tagline', note: 'lb_one_phone_note', need: 'lb_need_three',
            start: 'lb_start', again: 'lb_new_match', intro: 'intro_lb_', nextMatch: 'lb_settings_next_match',
            topics: ['lb_basics', 'lb_rounds', 'lb_scoring', 'lb_host', 'phones', 'lb_settings'] },
        bomba: { key: 'bomba', title: 'bm_title', tagline: 'bm_tagline', note: 'bm_one_phone_note', need: 'bm_need_three',
            start: 'bm_start', again: 'bm_new_match', intro: 'intro_bm_', nextMatch: 'bm_settings_next_match',
            topics: ['bm_basics', 'bm_rounds', 'bm_lives', 'bm_host', 'phones', 'bm_settings'] },
        obbligo: { key: 'obbligo', title: 'ob_title', tagline: 'ob_tagline', note: 'ob_one_phone_note', need: 'ob_need_three',
            start: 'ob_start', again: 'ob_new_match', intro: 'intro_ob_', nextMatch: 'ob_settings_next_match',
            topics: ['ob_basics', 'ob_turn', 'ob_vote', 'ob_host', 'phones', 'ob_settings'] },
        proibita: { key: 'proibita', title: 'pb_title', tagline: 'pb_tagline', note: 'pb_one_phone_note', need: 'pb_need_four',
            start: 'pb_start', again: 'pb_new_match', intro: 'intro_pb_', nextMatch: 'pb_settings_next_match',
            topics: ['pb_basics', 'pb_turn', 'pb_buzz', 'pb_host', 'phones', 'pb_settings'] },
        undercover: { key: 'undercover', title: 'uc_title', tagline: 'uc_tagline', note: 'uc_one_phone_note', need: 'uc_need_three',
            start: 'uc_start', again: 'uc_new_match', intro: 'intro_uc_', nextMatch: 'uc_settings_next_match',
            topics: ['uc_basics', 'uc_turns', 'uc_white', 'uc_host', 'phones', 'uc_settings'] },
        preferiresti: { key: 'preferiresti', title: 'pf_title', tagline: 'pf_tagline', note: 'pf_one_phone_note', need: 'pf_need_three',
            start: 'pf_start', again: 'pf_new_match', intro: 'intro_pf_', nextMatch: 'pf_settings_next_match',
            topics: ['pf_basics', 'pf_rounds', 'pf_titles', 'pf_host', 'phones', 'pf_settings'] },
    };
    META.bandiere = { key: 'bandiere', title: 'bd_title', tagline: 'bd_tagline', note: 'bd_one_phone_note', need: 'bd_need_two',
        start: 'bd_start', again: 'bd_new_match', intro: 'intro_bd_', nextMatch: 'bd_settings_next_match',
        topics: ['bd_basics', 'bd_rounds', 'bd_scoring', 'bd_host', 'phones', 'bd_settings'] };
    META.inventato = { key: 'inventato', title: 'vi_title', tagline: 'vi_tagline', note: 'vi_one_phone_note', need: 'vi_need_two',
        start: 'vi_start', again: 'vi_new_match', intro: 'intro_vi_', nextMatch: 'vi_settings_next_match',
        topics: ['vi_basics', 'vi_rounds', 'vi_scoring', 'vi_host', 'phones', 'vi_settings'] };
    META.nomi = { key: 'nomi', title: 'nm_title', tagline: 'nm_tagline', note: 'nm_one_phone_note', need: 'nm_need_two',
        start: 'nm_start', again: 'nm_new_match', intro: 'intro_nm_', nextMatch: 'nm_settings_next_match',
        topics: ['nm_basics', 'nm_write', 'nm_score', 'nm_host', 'phones', 'nm_settings'] };
    META.mimo = { key: 'mimo', title: 'mm_title', tagline: 'mm_tagline', note: 'mm_one_phone_note', need: 'mm_need_players',
        start: 'mm_start', again: 'mm_new_match', intro: 'intro_mm_', nextMatch: 'mm_settings_next_match',
        topics: ['mm_basics', 'mm_turns', 'mm_teams', 'mm_host', 'phones', 'mm_settings'] };
    META.scommessa = { key: 'scommessa', title: 'sc_title', tagline: 'sc_tagline', note: 'sc_one_phone_note', need: 'sc_need_three',
        start: 'sc_start', again: 'sc_new_match', intro: 'intro_sc_', nextMatch: 'sc_settings_next_match',
        topics: ['sc_basics', 'sc_round', 'sc_jury', 'sc_host', 'phones', 'sc_settings'] };
    META.dieci = { key: 'dieci', title: 'dz_title', tagline: 'dz_tagline', note: 'dz_one_phone_note', need: 'dz_need_three',
        start: 'dz_start', again: 'dz_new_match', intro: 'intro_dz_', nextMatch: 'dz_settings_next_match',
        topics: ['dz_basics', 'dz_write', 'dz_vote', 'dz_host', 'phones', 'dz_settings'] };
    META.vergogna = { key: 'vergogna', title: 'vg_title', tagline: 'vg_tagline', note: 'vg_one_phone_note', need: 'vg_need_three',
        start: 'vg_start', again: 'vg_new_match', intro: 'intro_vg_', nextMatch: 'vg_settings_next_match',
        topics: ['vg_basics', 'vg_play', 'vg_judge', 'vg_host', 'phones', 'vg_settings'] };
    META.processo = { key: 'processo', title: 'pc_title', tagline: 'pc_tagline', note: 'pc_one_phone_note', need: 'pc_need_four',
        start: 'pc_start', again: 'pc_new_match', intro: 'intro_pc_', nextMatch: 'pc_settings_next_match',
        topics: ['pc_basics', 'pc_speak', 'pc_jury', 'pc_host', 'phones', 'pc_settings'] };
    META.onda = { key: 'onda', title: 'wv_title', tagline: 'wv_tagline', note: 'wv_one_phone_note', need: 'wv_need_two',
        start: 'wv_start', again: 'wv_new_match', intro: 'intro_wv_', nextMatch: 'wv_settings_next_match',
        topics: ['wv_basics', 'wv_clue', 'wv_dial', 'wv_teams', 'wv_host', 'phones', 'wv_settings'] };
    META.scritto = { key: 'scritto', title: 'sw_title', tagline: 'sw_tagline', note: 'sw_one_phone_note', need: 'sw_need_three',
        start: 'sw_start', again: 'sw_new_match', intro: 'intro_sw_', nextMatch: 'sw_settings_next_match',
        topics: ['sw_basics', 'sw_write', 'sw_guess', 'sw_host', 'phones', 'sw_settings'] };
    META.missioni = { key: 'missioni', title: 'mi_title', tagline: 'mi_tagline', note: 'mi_one_phone_note', need: 'mi_need_three', who: 'mi_your_name',
        start: 'mi_start', again: 'mi_new_match', intro: 'intro_mi_', nextMatch: 'mi_settings_next_match',
        topics: ['mi_basics', 'mi_buttons', 'mi_accuse', 'mi_contest', 'mi_pocket', 'mi_fair', 'mi_host', 'mi_settings'] };
    META.quizlive = { key: 'quizlive', title: 'ql_title', tagline: 'ql_tagline', note: 'ql_one_phone_note', need: 'ql_need_one',
        start: 'ql_start', again: 'ql_new_match', intro: 'intro_ql_', nextMatch: 'ql_settings_next_match',
        topics: ['ql_basics', 'ql_screen', 'ql_scoring', 'ql_host', 'phones', 'ql_settings'] };
    META.codenames = { key: 'codenames', title: 'cn_title', tagline: 'cn_tagline', note: 'cn_one_phone_note', need: 'cn_need_four',
        start: 'cn_start', again: 'cn_new_match', intro: 'intro_cn_', nextMatch: 'cn_settings_next_match',
        topics: ['cn_basics', 'cn_clue', 'cn_guess', 'cn_host', 'phones', 'cn_settings'] };
    META.dadi = { key: 'dadi', title: 'db_title', tagline: 'db_tagline', note: 'db_one_phone_note', need: 'db_need_two',
        start: 'db_start', again: 'db_new_match', intro: 'intro_db_', nextMatch: 'db_settings_next_match',
        topics: ['db_basics', 'db_bids', 'db_doubt', 'db_host', 'phones', 'db_settings'] };
    META.navale = { key: 'navale', title: 'bn_title', tagline: 'bn_tagline', note: 'bn_one_phone_note', need: 'bn_need_two',
        start: 'bn_start', again: 'bn_new_match', intro: 'intro_bn_', nextMatch: 'bn_settings_next_match',
        topics: ['bn_basics', 'bn_place', 'bn_fire', 'bn_host', 'phones', 'bn_settings'] };
    META.disegna = { key: 'disegna', title: 'di_title', tagline: 'di_tagline', note: 'di_one_phone_note', need: 'di_need_three',
        start: 'di_start', again: 'di_new_match', intro: 'intro_di_', nextMatch: 'di_settings_next_match',
        topics: ['di_basics', 'di_draw', 'di_guess', 'di_host', 'phones', 'di_settings'] };
    META.telefono = { key: 'telefono', title: 'tf_title', tagline: 'tf_tagline', note: 'tf_one_phone_note', need: 'tf_need_three',
        start: 'tf_start', again: 'tf_new_match', intro: 'intro_tf_', nextMatch: 'tf_settings_next_match',
        topics: ['tf_basics', 'tf_time', 'tf_read', 'tf_host', 'phones', 'tf_settings'] };
    META.nascondino = { key: 'nascondino', title: 'hs_title', tagline: 'hs_tagline', note: 'hs_one_phone_note', need: 'hs_need_two',
        start: 'hs_start', again: 'hs_new_match', intro: 'intro_hs_', nextMatch: 'hs_settings_next_match',
        topics: ['hs_basics', 'hs_hints', 'hs_rules', 'hs_safety', 'hs_privacy', 'phones', 'hs_settings'] };
    META.tavolo = { key: 'tavolo', title: 'tv_title', tagline: 'tv_tagline', note: 'tv_one_phone_note', need: 'tv_need_two',
        start: 'tv_start', again: 'tv_new_match', intro: 'intro_tv_', nextMatch: 'tv_settings_next_match',
        topics: ['tv_basics', 'tv_lines', 'tv_memory', 'tv_dama', 'tv_chess', 'tv_host', 'phones'] };
    const M = META[GAME] || null;
    const K = (k) => `${GAME}_${k}`; // per-game storage keys (spia_token, lupus_token, ...)
    const PAGES = { spia: 'spia.html', lupus: 'lupus.html', cucu: 'cucu.html', botola: 'botola.html', probabile: 'probabile.html', preferiresti: 'preferiresti.html', bomba: 'bomba.html', undercover: 'undercover.html', mimo: 'mimo.html', obbligo: 'obbligo.html', proibita: 'proibita.html', indovina: 'indovina.html', dieci: 'dieci.html', vergogna: 'vergogna.html', processo: 'processo.html', onda: 'onda.html', scritto: 'scritto.html', missioni: 'missioni.html', bugiardo: 'bugiardo.html', bandiere: 'bandiere.html', inventato: 'inventato.html', bingo: 'bingo.html', storia: 'storia.html', scommessa: 'scommessa.html', nomi: 'nomi.html', quizlive: 'quizlive.html', codenames: 'codenames.html', dadi: 'dadi.html', navale: 'navale.html', tavolo: 'tavolo.html', disegna: 'disegna.html', telefono: 'telefono.html', nascondino: 'nascondino.php', catena: 'catena.html' };
    const MIN_PLAYERS = { lupus: 4, cucu: 2, botola: 2, probabile: 3, preferiresti: 3, bomba: 3, undercover: 3, mimo: 2 , obbligo: 3, proibita: 2, indovina: 3, bugiardo: 3, bandiere: 2, bingo: 2, storia: 3, scommessa: 3, inventato: 2, dieci: 3, nomi: 1, quizlive: 1, codenames: 4, dadi: 2, navale: 2, tavolo: 2, disegna: 3, telefono: 3, nascondino: 2, vergogna: 3, processo: 4, onda: 2, scritto: 3, missioni: 3 }[GAME] || 3;
    let LG = null; // the module's screens (js/lupus/game.js or js/cucu/game.js), set up in boot()
    const POLL_MS = 2000;
    const POLL_HIDDEN_MS = 8000;
    const POLL_POCKET_MS = 300000;   // a game that goes on with the phone in a pocket (LG.pocket): the page asks again as soon as it is looked at
    const LANGS = { it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch' };

    const GAMES_PAGE = 'giochi.php?g=friends';

    const store = {
        get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    };

    const I18N = window.SpiaI18n;
    const Local = window.SpiaLocal;
    let lang = I18N.initial(() => store.get('spia_lang'), Object.keys(LANGS), (code) => { lang = code; lastSig = ''; scheduleRender(); });
    const t = (k, vars) => I18N.t(lang, k, vars);

    let LOC = { categories: [], locations: [] };
    const locById = {};
    let mode = store.get(K('mode'));              // 'online' | 'local' | null (lobby)
    let token = store.get(K('token'));
    let state = mode === 'online' ? store.get(K('state')) : null;
    let pending = store.get(K('pending'), []);    // 'seen' actions made while offline
    let netOk = true;
    let serverOffset = 0;
    let pollTimer = null;
    let renderDeferred = false;
    let lastSig = '';
    let lastScreen = null;
    let lastLayer = '';          // what lies on top of the page: '', a sheet or the question
    let opener = null;           // where the keyboard was when it opened
    let loggedIn = false;
    let wakeLock = null;
    const allOpen = new Set();   // categories left open in the "all locations and roles" sheet (kept outside ui: opening one must not redraw the page)

    // Per-screen UI state (plain data, part of the render signature)
    const ui = {
        sheet: null,        // settings | help | lang | menu | locations | intro
        flow: null,         // { kind: 'review'|'guess', pid, phase, loc }
        passed: null,       // player id that confirmed "it's me" on a shared phone
        heldOnce: null,     // player id whose card was held at least once
        votePick: null,     // selected vote target
        confirm: null,      // { text, ok, danger, action }
        toast: null,
        holding: false,
        draft: null,        // settings being edited (host)
        introStep: 0,
        rules: false,       // "how to play" open in the room
        helpOpen: 0,
    };
    let confirmFn = null;

    const app = document.getElementById('app');

    // ---------- tiny DOM helper (text only, never HTML) ----------
    function h(tag, attrs, ...kids) {
        const el = document.createElement(tag);
        if (attrs) {
            for (const [k, v] of Object.entries(attrs)) {
                if (v === null || v === undefined || v === false) continue;
                if (k === 'class') el.className = v;
                else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
                else if (k === 'dataset') Object.assign(el.dataset, v);
                else if (k === 'value') el.value = v;
                else if (v === true) el.setAttribute(k, '');
                else el.setAttribute(k, String(v));
            }
        }
        for (const c of kids.flat(Infinity)) {
            if (c === null || c === undefined || c === false) continue;
            el.append(c instanceof Node ? c : document.createTextNode(String(c)));
        }
        return el;
    }
    /** Build a small inline SVG icon from static path data (no HTML parsing). */
    function svg(icon) {
        const NS = 'http://www.w3.org/2000/svg';
        const el = document.createElementNS(NS, 'svg');
        el.setAttribute('viewBox', '0 0 24 24');
        el.setAttribute('class', icon.cls);
        el.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', icon.d);
        if (icon.stroke) {
            path.setAttribute('fill', 'none');
            path.setAttribute('stroke', 'currentColor');
            path.setAttribute('stroke-width', '1.6');
            path.setAttribute('stroke-linecap', 'round');
        } else {
            path.setAttribute('fill', 'currentColor');
        }
        el.appendChild(path);
        return el;
    }
    const ICON_FP = { cls: 'fp', stroke: true, d: 'M12 4.5a7.5 7.5 0 0 1 7.5 7.5v1.5M4.5 13.5V12A7.5 7.5 0 0 1 8 5.6M12 8a4 4 0 0 1 4 4v2.5a8 8 0 0 1-1.2 4.2M8 12a4 4 0 0 1 1.2-2.9M8 12v2.5a11 11 0 0 1-1.5 5.5M12 12v2.5a12 12 0 0 1-2 6.5' };
    const ICON_CROWN = { cls: 'ico', stroke: false, d: 'M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5z' };

    // ---------- the postcard (spy game only): a scene per kind of place, a stamp per player ----------
    // `custom` (a signpost that says nothing) is also the picture of the spy's card.
    // Each scene is two flat silhouettes on a 320x160 picture: [far, near]. The sun is the same everywhere, so two cards look alike from across the table.
    const SCENES = {
        travel: ['M0 118Q40 96 84 112T170 104T260 110T320 98V160H0Z', 'M0 134q10-7 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0V160H0ZM258 136q6-36 0-62l6-1q9 30 6 63ZM262 76q-22-18-38 0q18-6 38 0q-14-26-34-20q20 2 34 20q2-26 24-26q-16 8-24 26q22-14 38 4q-18-6-38-4q14 10 14 28q-8-16-14-28ZM34 58l44-10l-22-26h9l34 22l26-6q12-1 12 5q0 4-10 6l-64 16l-14 0l-12-12h7l8 6Z'],
        adventure: ['M0 124L58 58L84 88L128 34L190 110L226 72L320 134V160H0Z', 'M0 140Q90 122 180 136T320 130V160H0ZM196 136l28-46l28 46h-22l-6-22l-6 22ZM40 136v-8H22l14-18h-8l14-18h-7l13-20l13 20h-7l14 18h-8l14 18H52v8ZM88 138v-6H74l11-14h-6l14-20l14 20h-6l11 14H98v6Z'],
        show: ['M0 122H320V160H0ZM236 52a40 40 0 1 0 .1 0ZM236 60a32 32 0 1 1-.1 0ZM233 56h6v72h-6ZM200 89h72v6h-72ZM209 63l4-4l52 52l-4 4ZM261 59l4 4l-52 52l-4-4ZM236 92l22 40h-7l-15-28l-15 28h-7Z', 'M0 136H320V160H0ZM28 136V100L98 54V40l20 6l-16 7v1l70 46v36h-54q0-24-20-28q-20 4-20 28Z'],
        city: ['M0 160V92H26V70H54V100H72V52H98V88H122V64H150V96H176V44H200V84H224V66H250V98H278V74H304V90H320V160Z', 'M0 160V122H20V104H52V160ZM60 160V84H64V74H88V84H92V160ZM100 160V112H140V160ZM148 160V70H158V54H166V70H176V160ZM184 160V106H222V160ZM230 160V90L250 78V160ZM258 160V118H290V102H320V160ZM70 94h6v8h-6ZM78 94h6v8h-6ZM70 110h6v8h-6ZM78 126h6v8h-6ZM156 84h5v8h-5ZM164 100h5v8h-5ZM156 116h5v8h-5ZM110 122h8v8h-8ZM124 136h8v8h-8ZM194 116h8v8h-8ZM206 132h8v8h-8ZM296 112h7v8h-7ZM308 128h6v8h-6Z'],
        monsters: ['M0 116Q60 78 120 108T230 96T320 114V160H0Z', 'M0 142Q80 118 160 122T320 142V160H0ZM116 130V74l-6 0L122 44L134 74h-4V88h8v-8h8v8h8V60h-6L162 22L176 60h-6V88h8v-8h8v8h8V70h-5L200 46L211 70h-5V130ZM158 66h8v12h-8ZM156 128v-14q6-10 12 0v14ZM36 60q8-10 14-2q2-5 4 0q6-8 14 2q-9-2-11 5q-5-5-10 0q-2-7-11-5ZM250 40q7-9 12-2q2-4 4 0q5-7 12 2q-8-2-10 4q-4-4-8 0q-2-6-10-4ZM56 138l4-30l-16-14l2-2l14 10l2-22h4l1 26l14-12l2 3l-15 16l2 25Z'],
        adult: ['M0 160V108H30V86H62V112H92V74H118V104H206V80H236V108H262V90H292V112H320V160Z', 'M0 140H320V160H0ZM112 44H208L164 96V134H188V140H132V134H156V96ZM126 51L139 66H181L194 51ZM196 24l5 3l-34 40h-7ZM166 58a8 8 0 1 0 .1 0ZM40 140V104q0-8 6-12V72h14v20q6 4 6 12v36ZM246 140v-30h38v30ZM252 116v18h26v-18Z'],
        custom: ['M0 120Q70 84 150 112T320 100V160H0Z', 'M0 140Q90 124 180 138T320 134V160H0ZM154 138V34h10v10h60l16 13l-16 13h-60v10h-52l-16 13l16 13h42v32Z'],
    };
    function shape(d, cls) { const el = document.createElementNS('http://www.w3.org/2000/svg', 'path'); el.setAttribute('d', d); el.setAttribute('class', cls); el.setAttribute('fill-rule', 'evenodd'); return el; }
    /** The picture side of a postcard: "Greetings from" + the place (null = blacked out, the spy's card). */
    function postcardPicture(cat, place, ...more) {
        const pic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        pic.setAttribute('viewBox', '0 0 320 160');
        pic.setAttribute('preserveAspectRatio', 'xMidYMax slice');
        pic.setAttribute('class', 'pc-scene');
        pic.setAttribute('aria-hidden', 'true');
        const [far, near] = SCENES[cat] || SCENES.custom;
        const loc = place === null ? h('span', { class: 'pc-censored', role: 'img', 'aria-label': '?' }) : h('strong', { class: 'card-loc' + (place.length > 18 ? ' long' : '') }, place);
        if (place) loc.style.setProperty('--len', Math.max(...place.split(/[\s-]+/).map((w) => w.length)));   // the letters get smaller for "Hochsicherheitsgefängnis"
        pic.append(shape('M160 30a52 52 0 1 0 .1 0Z', 'sun'), shape(far, 'far'), shape(near, 'near'));
        return h('div', { class: 'pc-picture' }, pic,
            h('div', { class: 'pc-title' },
                h('span', { class: 'pc-from' }, t('greetings_from')),
                loc,
                more));
    }
    const locCat = (id) => (/^c\d+$/.test(id || '') ? 'custom' : (locById[id] || {}).cat);
    /** A player as a postage stamp: initial + a colour that stays the same for the whole game. */
    const stampOf = (pid, cls = '') => h('span', { class: `pstamp c${pid % 8} ${cls}`, 'aria-hidden': 'true' }, [...pname(pid)][0].toUpperCase());

    // ---------- names ----------
    const lname = (obj) => (obj && (obj[lang] || obj.it || obj.en)) || '?';
    function customLocs() { return (state && state.round && state.round.custom_locations) || (state && state.settings.custom_locations) || []; }
    function locName(id, custom = customLocs()) {
        if (/^c\d+$/.test(id || '')) return (custom[+id.slice(1)] || {}).name || '?';
        return locById[id] ? lname(locById[id].name) : '?';
    }
    function roleName(locId, idx, custom = customLocs()) {
        if (/^c\d+$/.test(locId || '')) return ((custom[+locId.slice(1)] || {}).roles || [])[idx] || '?';
        return locById[locId] ? lname((locById[locId].roles || [])[idx]) : '?';
    }
    function catName(id) {
        if (id === 'custom') return t('cat_custom');
        const c = LOC.categories.find((x) => x.id === id);
        return c ? lname(c.name) : id;
    }
    const playerById = (id) => (state ? state.players.find((p) => p.id === id) : null);
    const known = new Map();   // the names seen in this visit: "X left" can still say who
    const pname = (id) => { const p = playerById(id); if (p) known.set(id, p.name); return known.get(id) || t('someone'); };
    const myPlayers = () => (state ? state.players.filter((p) => p.device_id === state.device_id) : []);
    const isPending = (pid) => pending.some((x) => x.player_id === pid);
    function alive() {
        const r = state.round;
        return r.in_round.filter((id) => !r.out.includes(id) && playerById(id));
    }

    // ---------- network ----------
    function setNet(ok) {
        if (netOk !== ok) { netOk = ok; scheduleRender(); }
    }

    // The web server takes a few requests a second from one address, and a whole party may be behind one Wi-Fi: when it says "too many" (429 with no
    // JSON: the request never reached the game, so it is safe to send it again) every phone asks less often for a while.
    let pace = 1;
    async function api(method, body, query = '', retried = false, tries = 0) {
        const opts = { method, credentials: 'same-origin', cache: 'no-store', headers: {} };
        if (token) opts.headers['X-Spia-Device'] = token;
        if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
        let res;
        try {
            res = await fetch(API + query, opts);
        } catch (e) {
            setNet(false);
            const err = new Error('offline');
            err.code = 'offline';
            throw err;
        }
        setNet(true);
        let data = null;
        try { data = await res.json(); } catch (e) { /* not JSON */ }
        if (res.status === 403 && data && /CSRF/.test(String(data.error)) && !retried) {
            await loadSession();
            return api(method, body, query, true);
        }
        const crowded = res.status === 429 && !data;
        pace = crowded ? Math.min(2.5, pace * 1.3) : Math.max(1, pace * 0.99);
        if (crowded && method === 'POST' && tries < 4) {
            await new Promise((r) => setTimeout(r, 400 + Math.random() * 600));
            return api(method, body, query, retried, tries + 1);
        }
        if (!res.ok || !data || data.success === false) {
            const err = new Error((data && data.error) || 'error');
            err.code = (data && data.error) || (crowded ? 'slow_down' : 'error');
            err.status = res.status;
            throw err;
        }
        return data;
    }

    async function loadSession() {
        try {
            const r = await fetch('../api/check_session.php', { credentials: 'same-origin', cache: 'no-store' });
            const s = await r.json();
            loggedIn = !!s.logged_in;
            window.SESSION_STATE = { csrfToken: s.csrf_token, isAdmin: !!s.is_admin };
            return s;
        } catch (e) {
            return null;
        }
    }

    async function act(action, data = {}) {
        if (mode === 'local') {
            const s = Local.act(action, data);
            if (s && s.left) { exitRoom(); return s; }
            if (s && s.not_spy !== undefined) return s;
            applyState(s);
            return s;
        }
        const phase = action === 'next' && state && state[state.game] ? { phase: state[state.game].phase } : {};   // a second press of the same button does nothing
        const r = await api('POST', { action, ...phase, ...data });
        if (r.left) { exitRoom(); return r; }
        if (r.not_spy !== undefined) return r;
        if (r.token) return r;
        applyState(r);
        return r;
    }

    /** Run an action from a button: errors become a toast. */
    const running = new Set();
    async function run(action, data = {}, okToast = null) {
        const same = JSON.stringify([action, data]);
        if (running.has(same)) return null;   // a double tap: the first one is still on its way
        running.add(same);
        try {
            const r = await act(action, data);
            if (okToast) toast(okToast);
            return r;
        } catch (e) {
            toast(errText(e.code), 'bad');
            return null;
        } finally {
            running.delete(same);
        }
    }

    function errText(code) {
        const key = 'err_' + code;
        const s = t(key);
        return s === key ? t('err_generic') : s;
    }

    function applyState(s) {
        if (!s) return;
        if (typeof s.now === 'number') serverOffset = s.now * 1000 - Date.now();
        // Cards marked seen while offline stay seen until the server confirms
        if (pending.length && s.cards) s.cards.forEach((c) => { if (isPending(c.player_id)) c.seen = true; });
        const over = (x) => { const m = x && (M ? x[M.key] : x.round); return !!m && m.status === 'ended'; };
        if (loggedIn && mode === 'online' && state && !over(state) && over(s)) import('/js/traguardi.js').then((m) => m.check()).catch(() => {});
        state = s;
        if (mode === 'online') store.set(K('state'), s);
        const names = myPlayers().map((p) => p.name);
        if (names.length) store.set('party_names', names);   // offered again in the next game
        if (ui.draft && JSON.stringify(ui.draft) === JSON.stringify(s.settings)) ui.draft = null;
        scheduleRender();
    }

    async function flushPending() {
        while (pending.length && mode === 'online') {
            const p = pending[0];
            try { await api('POST', { action: 'seen', player_id: p.player_id }); } catch (e) { if (e.code === 'offline') return; }
            pending.shift();
            store.set(K('pending'), pending);
        }
    }

    /** One phone alone: a copy of the match for the admin LIVE panel (said in privacy.php). Nobody waits for it, and no error is shown. */
    let shared = '', shareAt = 0;
    async function shareLocal(closed = false) {
        if (!navigator.onLine || (!closed && Date.now() < shareAt)) return;
        shareAt = Date.now() + 3000;
        if (!window.SESSION_STATE && !await loadSession()) return;
        if (window.SESSION_STATE.isAdmin) return;   // the panel reads this phone by itself
        let id = store.get('spia_live_id');
        if (closed && !id) return;
        if (!id) store.set('spia_live_id', id = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join(''));
        const r = !closed && state && state.round;
        const body = JSON.stringify({ action: 'local_live', id,
            players: closed || !state ? [] : state.players.map((p) => { const c = state.cards.find((x) => x.player_id === p.id) || {}; return { name: p.name, spy: c.spy, role: c.role, out: !!c.out }; }),
            round: r ? { number: r.number, status: r.status, location_id: Local.free().location_id, custom_locations: r.custom_locations } : null });
        if (body === shared) return;
        shared = body;
        try { if (!(await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).ok) throw 0; } catch (e) { shared = ''; shareAt = Date.now() + 30000; }
    }

    async function poll() {
        clearTimeout(pollTimer);
        if (mode === 'online' && token) {
            try {
                const s = await api('GET', null, '?action=state');
                applyState(s);
                if (pending.length) flushPending();
            } catch (e) {
                if (e.code === 'gone' || e.code === 'no_device') { exitRoom(); toast(t('removed'), 'bad'); }
            }
        } else if (mode === 'local') {
            applyState(Local.state());
            shareLocal();
        }
        const delay = document.hidden ? (LG && LG.pocket ? POLL_POCKET_MS : POLL_HIDDEN_MS) : (mode === 'local' ? 1000 : (LG && LG.pollMs && LG.pollMs()) || POLL_MS);
        if (mode) pollTimer = setTimeout(poll, delay * pace);
        keepAwake();
    }

    // ---------- entering / leaving ----------
    function enterOnline(tok) {
        token = tok;
        mode = 'online';
        store.set(K('token'), tok);
        store.set(K('mode'), 'online');
        pending = [];
        store.set(K('pending'), pending);
        resetFlow();
        poll();
    }

    function enterLocal(names = [], settings = null) {
        mode = 'local';
        store.set(K('mode'), 'local');
        state = Local.create(settings || {}, names);
        resetFlow();
        poll();
    }

    function exitRoom() {
        if (mode === 'local') shareLocal(true);
        mode = null;
        token = null;
        state = null;
        pending = [];
        ['mode', 'token', 'state', 'pending'].forEach((k) => store.set(K(k), null));
        resetFlow();
        ui.sheet = null;
        clearTimeout(pollTimer);
        scheduleRender(true);
    }

    function resetFlow() {
        ui.flow = null; ui.passed = null; ui.heldOnce = null; ui.votePick = null; ui.confirm = null; ui.draft = null;
    }

    async function createRoom() {
        try {
            const r = await api('POST', { action: 'create', game: GAME, players: [], settings: LG && LG.lobbySettings ? LG.lobbySettings() : undefined });
            enterOnline(r.token);
        } catch (e) {
            if (e.code === 'offline' && GAME === 'spia') askConfirm(t('offline_create'), t('play_offline'), () => enterLocal());
            else toast(errText(e.code), 'bad');
        }
    }

    async function joinRoom(code) {
        code = String(code || '').toUpperCase().replace(/[^A-Z]/g, '');
        if (code.length !== 4) { toast(t('err_room_not_found'), 'bad'); return; }
        try {
            const r = await api('POST', { action: 'join', code });
            if (r.game && r.game !== GAME && PAGES[r.game]) {
                store.set(`${r.game}_token`, r.token);
                store.set(`${r.game}_mode`, 'online');
                store.set(`${r.game}_state`, null);   // the copy of an older room
                location.href = PAGES[r.game];
                return;
            }
            enterOnline(r.token);
        } catch (e) {
            toast(errText(e.code), 'bad');
        }
    }

    const inviteUrl = () => `${location.origin}${location.pathname}?room=${state.code}`;
    /** The invitation link as a QR code (vendor/qrcode.js, nothing leaves the page). Null when the library is not loaded. */
    function inviteQr() {
        if (typeof window.qrcode !== 'function') return null;
        let q;
        try { q = window.qrcode(0, 'M'); q.addData(inviteUrl()); q.make(); } catch (e) { return null; }
        const n = q.getModuleCount(), pad = 2, NS = 'http://www.w3.org/2000/svg';
        let d = '';
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${n + 2 * pad} ${n + 2 * pad}`);
        svg.setAttribute('class', 'qr');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', t('scan_qr'));
        svg.setAttribute('shape-rendering', 'crispEdges');
        const bg = document.createElementNS(NS, 'rect');
        bg.setAttribute('width', n + 2 * pad); bg.setAttribute('height', n + 2 * pad); bg.setAttribute('fill', '#ffffff');
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('d', d); path.setAttribute('fill', '#000000');
        svg.append(bg, path);
        return svg;
    }

    async function shareRoom() {
        if (!state || !state.code) return;
        const url = inviteUrl();
        try {
            if (navigator.share) { await navigator.share({ title: gameTitle(), text: t('share_text', { code: state.code }), url }); return; }
            await navigator.clipboard.writeText(url);
            toast(t('link_copied'));
        } catch (e) { /* user cancelled */ }
    }

    // ---------- feedback ----------
    let toastTimer = null;
    function toast(text, kind = 'ok') {
        ui.toast = { text, kind };
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { ui.toast = null; scheduleRender(); }, 2600);
        scheduleRender();
    }
    function askConfirm(text, ok, fn, danger = false) {
        ui.confirm = { text, ok, danger };
        confirmFn = fn;
        scheduleRender();
    }
    const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* unsupported */ } };

    async function keepAwake() {
        const playing = (state && state.round && state.round.status === 'play') || !!(M && state && state[M.key] && state[M.key].status === 'play');
        const want = !!(mode && playing && !document.hidden && !(LG && LG.pocket));
        try {
            if (want && !wakeLock && navigator.wakeLock) {
                wakeLock = await navigator.wakeLock.request('screen');
                wakeLock.addEventListener('release', () => { wakeLock = null; });
            } else if (!want && wakeLock) {
                await wakeLock.release();
                wakeLock = null;
            }
        } catch (e) { wakeLock = null; }
    }

    // ---------- render loop ----------
    function signature() {
        const s = state ? { ...state, now: 0 } : null;
        // the seconds left change at every state and run down by themselves on the screen: no redraw for them (a game that patches its screen reads them there)
        const still = LG && LG.patch ? null : (k, v) => ((k === 'left' || k === 'read_left') && typeof v === 'number' ? 0 : v);
        return JSON.stringify([s, ui, lang, netOk, mode, pending.length], still);
    }

    function scheduleRender(force = false) {
        if (ui.holding) { renderDeferred = true; return; }
        const sig = signature();
        if (!force && sig === lastSig) return;
        lastSig = sig;
        // a game may bring its screen up to date in place (Draw and guess: the sheet and the keyboard stay), if nothing lies on top of it
        if (!force && LG && LG.patch && !ui.sheet && !ui.confirm && !ui.toast && !app.querySelector('.sheet-backdrop, .modal-backdrop, .toast') && LG.patch()) return;
        if (pressed) { renderDeferred = true; return; }
        render();
    }

    // A button redrawn between the finger down and the finger up gets no click: the redraw waits for the end of the tap
    let pressed = false;
    app.addEventListener('pointerdown', () => { pressed = true; });
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, () => {
        if (pressed) setTimeout(() => { pressed = false; if (renderDeferred && !ui.holding) { renderDeferred = false; render(); } }, 60);
    });

    // An element without an id is found again by its words (and by which one it is, if several have the same)
    const words = (el) => el.tagName + (el.getAttribute('aria-label') || (el.closest('label') || el).textContent);
    const alike = (layer, name) => [...layer.querySelectorAll('button, a, input, summary')].filter((x) => words(x) === name);
    function focusSpot() {
        const el = document.activeElement;
        if (!el || !app.contains(el)) return null;
        if (el.id) return { id: el.id };
        const layer = el.closest('.modal, .sheet, main, header');
        return layer && layer !== el ? { layer: layer.tagName + layer.className, name: words(el), n: alike(layer, words(el)).indexOf(el) } : {};
    }
    function focusBack(spot) {
        if (!spot) return;
        let el = spot.id && document.getElementById(spot.id);
        if (spot.name) {
            const layer = [...app.querySelectorAll('.modal, .sheet, main, header')].find((x) => x.tagName + x.className === spot.layer);
            const same = layer ? alike(layer, spot.name) : [];
            el = same[spot.n] || same[0];
        }
        if (!el || el.disabled) el = app.querySelector('.modal') || app.querySelector('.sheet') || app.querySelector('main');   // it is gone: Tab goes on from the start of the new screen
        el.focus({ preventScroll: true });
    }

    function render() {
        // Keep typed text and focus across re-renders
        const spot = focusSpot();
        const values = {};
        app.querySelectorAll('input[id], textarea[id], select[id]').forEach((el) => { if (el.type !== 'checkbox') values[el.id] = el.value; });
        const scroll = (app.querySelector('.sheet-body') || {}).scrollTop;
        const folds = new Map([...app.querySelectorAll('main details')].map((d) => [d.firstChild.textContent, d.open]));

        const view = h('main', { class: 'view', tabindex: '-1' }, mainView());
        app.replaceChildren(topBar(), view, ...overlays());
        const layers = [...app.children].filter((el) => !el.classList.contains('toast'));
        layers.forEach((el, i) => { el.inert = !!(ui.sheet || ui.confirm) && i < layers.length - 1; });   // Tab stays in what is on top
        document.body.classList.toggle('in-play', !!mode);   // the guide under the game is for the start screen
        // A new screen starts from its top (the page may have been scrolled on the previous one)
        const now = M && state && state[M.key], pass = view.querySelector('.pass-name');
        const screen = [(view.firstElementChild || {}).className, now && now.phase, pass && pass.textContent].join();
        if (screen !== lastScreen) { lastScreen = screen; window.scrollTo(0, 0); }

        for (const [id, v] of Object.entries(values)) { const el = document.getElementById(id); if (el) el.value = v; }
        app.querySelectorAll('main details').forEach((d) => { d.open = folds.get(d.firstChild.textContent) ?? d.open; });
        filterLocs();
        const layer = ui.confirm ? 'confirm' : ui.sheet || '';
        if (layer === lastLayer) focusBack(spot);
        else {
            if (!lastLayer) opener = spot;
            focusBack(layer ? {} : opener);
            lastLayer = layer;
        }
        const sb = app.querySelector('.sheet-body');
        if (sb && scroll) sb.scrollTop = scroll;
        updateTimers();
        syncBack();
        window.dispatchEvent(new CustomEvent('spia:render'));
    }

    function updateTimers() {
        document.querySelectorAll('[data-ends]').forEach((el) => {
            const left = Math.max(0, Math.round((+el.dataset.ends * 1000 - (Date.now() + serverOffset)) / 1000));
            el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
            el.classList.toggle('urgent', left <= 30);
        });
    }

    // ---------- top bar ----------
    function topBar() {
        const chips = [];
        if (mode === 'online' && state && state.code) {
            chips.push(h('button', { class: 'chip code', onclick: () => openSheet('invite'), 'aria-label': t('invite') }, state.code));
        } else if (mode === 'local') {
            chips.push(h('span', { class: 'chip one-phone' }, t('one_phone')));
        }
        if (mode === 'online' && !netOk) chips.push(h('span', { class: 'chip warn' }, t('offline')));
        document.title = gameTitle();   // the tab title follows the chosen language too
        const inside = !!(state && state.code) || mode === 'local' || soloOn();   // out of a room the page's own h1 is the big title
        return h('header', { class: 'topbar' + (state && state.code ? ' in-room' : '') },
            mode || soloOn()
                ? h('button', { class: 'icon-btn back-btn', onclick: goBack, 'aria-label': t('back') }, '←')
                : h('a', { class: 'icon-btn back-btn', href: GAMES_PAGE, 'aria-label': t('back_to_games'), title: t('back_to_games') }, '←'),
            h('div', { class: 'brand', id: 'spia-title' },
                h('img', { src: `../assets/${GAME}/icon.svg?v=4`, alt: '', class: 'brand-icon', draggable: 'false' }),
                h('span', inside ? { role: 'heading', 'aria-level': '1' } : null, gameTitle())),
            h('div', { class: 'top-chips' }, chips),
            mode ? null : h('button', { class: 'icon-btn', onclick: () => openSheet('lang'), 'aria-label': lang.toUpperCase() + ' – ' + t('language') }, lang.toUpperCase()),
            h('button', { class: 'icon-btn', onclick: () => openSheet('help'), 'aria-label': t('help') }, '?'),
            mode ? h('button', { class: 'icon-btn', onclick: () => openSheet('menu'), 'aria-label': t('menu') }, '⋯') : null);
    }

    const soloOn = () => !!(!mode && LG && LG.soloActive && LG.soloActive());
    /** The arrow goes back one step: out of a side screen, out of the room (after asking), then to the list of games. */
    function goBack() {
        if (ui.flow) { ui.flow = null; scheduleRender(); return; }
        if (soloOn()) { LG.leaveSolo(); return; }
        askConfirm(mode === 'local' ? t('leave_local_q') : t('leave_q'), t('leave'), () => run('leave'), true);
    }

    // The phone's own Back button does the same, and first closes what is open on top
    const syncBack = window.VBBack(() => !!(ui.confirm || ui.sheet || ui.flow || mode || soloOn()), () => {
        if (ui.confirm) { ui.confirm = null; confirmFn = null; scheduleRender(); } else if (ui.sheet) closeSheet(); else goBack();
    });

    function openSheet(name) {
        ui.sheet = name;
        if (name === 'settings') ui.draft = null;
        scheduleRender();
    }
    function closeSheet() { ui.sheet = null; scheduleRender(); }

    // ---------- main views ----------
    function gameTitle() { return M ? t(M.title) : t('title'); }

    /** A phone that came in while these games were being played: nobody on it is in the match (the other games say it themselves). */
    const LATE_NOTE = ['undercover', 'mimo', 'obbligo', 'proibita', 'indovina', 'bugiardo', 'bandiere', 'bingo', 'storia', 'scommessa'];
    const lateJoiner = () => LATE_NOTE.includes(GAME) && !state.is_host && !state[M.key].me.length;

    function mainView() {
        if (soloOn()) return LG.soloView();   // Botola: alone / one phone, no room
        if (!mode) return [h('p', { class: 'idea-tab' }, h('a', { href: 'idee.php?g=' + GAME }, t('idea_btn'))), lobbyView()];
        if (!state) return h('div', { class: 'center muted' }, t('loading'));
        if (M) return !state[M.key] || state[M.key].status !== 'play' ? roomView() : lateJoiner() ? h('div', { class: 'stack' }, h('div', { class: 'banner', role: 'status' }, t('lw_spectator')), LG.playView()) : LG.playView();
        const r = state.round;
        if (r && r.status === 'play') {
            const next = nextReveal();
            if (next) return revealView(next);
            if (ui.flow && ui.flow.kind === 'review') return reviewView();
            if (ui.flow && ui.flow.kind === 'guess') return guessView();
            const voter = nextVoter();
            if (voter) return voteView(voter);
            return gameView();
        }
        return roomView();
    }

    const JOKE = { spia: 'joke_note', vergogna: 'vg_joke' }[GAME];   // games with dark humour: it is a joke, nobody here approves of these things
    function lobbyView() {
        return h('div', { class: 'lobby' },
            h('div', { class: 'hero' },
                h('h1', { class: 'stencil' }, gameTitle()),
                h('p', null, M ? t(M.tagline) : t('tagline'))),
            h('div', { class: 'lobby-actions' },
                LG && LG.lobbyTop ? LG.lobbyTop() : null,
                h('button', { class: 'btn primary big', onclick: createRoom }, t('create_room')),
                GAME === 'spia' ? [
                    h('button', { class: 'btn big', onclick: () => enterLocal() }, t('play_offline')),
                    h('p', { class: 'muted small center' }, t('offline_note')),
                ] : [h('p', { class: 'muted small center' }, t(M.note)), LG && LG.lobbyExtra ? LG.lobbyExtra() : null],
                h('form', {
                    class: 'join', onsubmit: (e) => { e.preventDefault(); joinRoom(document.getElementById('join-code').value); },
                },
                h('label', { for: 'join-code' }, t('have_code')),
                h('input', {
                    id: 'join-code', class: 'code-input', maxlength: '4', autocomplete: 'off', autocapitalize: 'characters',
                    spellcheck: 'false', placeholder: 'ABCD',
                    oninput: (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); },
                }),
                h('button', { class: 'btn', type: 'submit' }, t('join')),
                h('a', { class: 'btn ghost scan-btn', href: 'scansiona.php' }, t('scan_btn')))),
            JOKE ? h('p', { class: 'muted small center' }, t(JOKE)) : null,
            h('section', { class: 'how' }, h('h2', null, t('how_to_play')), howSteps(),
                GAME === 'spia' ? h('button', { class: 'link', onclick: () => openSheet('allloc') }, t('all_locations')) : null));
    }

    /** The game in three steps (the same texts as the "how to play" sheet). */
    function howSteps() {
        const pre = M ? M.intro : 'intro_';
        return h('ol', { class: 'steps' }, [1, 2, 3].map((i) => h('li', null, h('strong', null, t(`${pre}${i}_t`)), h('span', null, t(pre + i)))));
    }

    /** Only the host takes over a sleeping phone, or anyone when the host's own phone sleeps (same rule as api/spia.php). */
    const canTake = () => !(LG && LG.pocket) && (state.is_host || !state.devices.some((d) => d.host && d.online));

    // ----- room (between rounds) -----
    function roomView() {
        const s = state;
        const host = s.is_host;
        const r = s.round;
        const parts = [];

        if (mode === 'online' && !netOk) parts.push(offlineBanner());
        if (GAME === 'spia' && r && r.status === 'ended' && r.result) parts.push(resultCard(r));
        if (M && s[M.key] && s[M.key].status === 'ended') parts.push(LG.resultCard());
        if (M && LG.roomTop && !(s[M.key] && s[M.key].status === 'ended')) parts.push(LG.roomTop());   // Quiz live: the code and the QR to show on the screen

        const again = M ? !!s[M.key] : !!(r && r.status === 'ended');
        if (mode === 'online' && !again && !(M && LG.roomTop)) parts.push(invitePanel());

        if (LG && LG.roomNote) parts.push(...LG.roomNote());   // Hide and seek: the area and the position, ready before the start
        parts.push(section(t('on_this_phone'), myPlayersEditor()));

        if (mode === 'online' && s.devices.length > 1) parts.push(section(t('players_count', { n: s.players.length }), phonesList()));
        if (s.settings.scores && s.players.length) parts.push(section(t('scores'), scoreList()));
        parts.push(plainSection(t('settings'), M ? LG.summary() : settingsSummary(),
            h('button', { class: 'btn ghost', onclick: () => openSheet('settings') }, host ? t('edit_settings') : t('view_settings'))));

        if (LG && LG.roomEnd) parts.push(...LG.roomEnd());   // Cards Without Shame: the cards of the room

        // whoever came in with a link has not seen the start screen
        if (!again) parts.push(h('details', { class: 'how', open: !!ui.rules, ontoggle: (e) => { ui.rules = e.target.open; } }, h('summary', null, t('how_to_play')), howSteps()));

        const enough = s.players.length >= MIN_PLAYERS;
        const bottom = host
            ? h('button', { class: 'btn primary big', disabled: !enough, onclick: () => { resetFlow(); run('start'); } },
                M ? (again ? t(M.again) : t(M.start)) : (again ? t('new_round') : t('start_round')))
            : h('div', { class: 'waiting' }, t('waiting_host'));
        return [h('div', { class: 'stack room' }, parts),
            h('div', { class: 'bottom-bar' }, !enough ? h('div', { class: 'muted small center' }, M ? t(M.need) : t('need_three')) : null, bottom,
                again ? h('a', { class: 'link', href: GAMES_PAGE }, t('change_game')) : null)];
    }

    /** The code, big enough to read across the table, until the first round starts. */
    function invitePanel() {
        return h('section', { class: 'panel invite' },
            h('h2', null, t('room_code')),
            h('div', { class: 'invite-code', role: 'img', 'aria-label': state.code.split('').join(' ') }, state.code.split('').map((c) => h('span', null, c))),
            inviteBody());
    }

    const inviteBody = () => h('div', { class: 'invite-ways' }, inviteQr(),
        h('div', null, h('p', null, t('scan_qr')), h('button', { class: 'btn', onclick: shareRoom }, t('send_link')),
            h('a', { class: 'btn ghost', href: '../tv.html?room=' + state.code, target: '_blank', rel: 'noopener' }, t('screen_show')), h('p', { class: 'muted small' }, t('screen_how', { url: location.host + '/tv.html' }))));

    function section(title, ...body) {
        return h('section', { class: 'panel' }, title ? h('h2', null, title) : null, body);
    }
    function plainSection(title, ...body) {
        return h('section', { class: 'plain' }, h('h2', null, title), body);
    }

    function offlineBanner() {
        if (M) return h('div', { class: 'banner warn' }, h('div', null, t('connection_lost')));
        return h('div', { class: 'banner warn' },
            h('div', null, t('connection_lost')),
            h('button', {
                class: 'btn small',
                onclick: () => askConfirm(t('continue_offline_q'), t('play_offline'), () => {
                    const names = state.players.map((p) => p.name);
                    const settings = state.settings;
                    exitRoom();
                    enterLocal(names, settings);
                }),
            }, t('play_offline')));
    }

    function myPlayersEditor() {
        const mine = myPlayers(), one = !!(LG && LG.pocket);   // one player for each phone
        const add = async () => {
            const input = document.getElementById('add-player');
            const name = input.value.trim();
            if (!name) return;
            input.value = '';
            const r = await run('player_add', { name });
            const fresh = document.getElementById('add-player'); // the list re-rendered meanwhile
            if (!r && fresh) fresh.value = name;                 // keep the text if it failed
            if (fresh) fresh.focus();
        };
        const last = mine.length ? [] : store.get('party_names', []).slice(0, one ? 1 : undefined);   // the names of the last party game played on this phone
        return [
            mine.length ? h('ul', { class: 'names', id: 'my-players' }, mine.map((p) => h('li', { class: 'name-chip', dataset: { playerId: p.id } },
                GAME === 'spia' ? stampOf(p.id, 'xs') : null,
                h('span', null, p.name),
                h('button', { class: 'x', 'aria-label': t('remove'), onclick: () => run('player_remove', { player_id: p.id }) }, '×'))))
                : h('p', { class: 'muted small' }, mode === 'local' ? t('add_everyone') : t((M && M.who) || 'add_who_uses')),
            one && mine.length ? null : h('form', { class: 'add-row', onsubmit: (e) => { e.preventDefault(); add(); } },
                h('input', { id: 'add-player', maxlength: '24', autocomplete: 'off', enterkeyhint: 'done', placeholder: t('player_name'), 'aria-label': t('player_name') }),
                h('button', { class: 'btn', type: 'submit', 'aria-label': t('add') }, '+')),
            last.length ? h('button', { class: 'btn small ghost', onclick: async () => { for (const name of last) if (!await run('player_add', { name })) break; } }, t('same_players', { names: last.join(', ') })) : null,
        ];
    }

    function phonesList() {
        const s = state;
        return h('ul', { class: 'phones' }, s.devices.map((d, i) => {
            const mine = d.id === s.device_id;
            const names = d.players.map((id) => pname(id));
            const actions = [];
            if (!mine && !d.online && canTake()) {
                actions.push(h('button', { class: 'btn small', onclick: () => run('take', { device_id: d.id }, t('took_players')) }, t('take_players')));
            }
            if (s.is_host && !mine) {
                actions.push(h('button', { class: 'btn small ghost', onclick: () => run('host', { device_id: d.id }) }, t('make_host')));
                actions.push(h('button', {
                    class: 'btn small danger',
                    onclick: () => askConfirm(t('kick_q'), t('remove'), () => run('kick', { device_id: d.id }), true),
                }, t('remove')));
            }
            return h('li', { class: 'phone' + (mine ? ' mine' : '') },
                h('div', { class: 'phone-head' },
                    h('span', { class: 'dot ' + (d.online ? 'on' : 'off'), role: 'img', 'aria-label': d.online ? t('online') : t('offline') }),
                    h('strong', null, mine ? t('this_phone') : t('phone_n', { n: i + 1 })),
                    d.host ? h('span', { class: 'host-tag' }, svg(ICON_CROWN), t('host')) : null,
                    !d.online ? h('span', { class: 'muted small' }, t('offline')) : null),
                h('div', { class: 'phone-names' }, names.length ? names.join(', ') : t('no_players_yet')),
                actions.length ? h('div', { class: 'phone-actions' }, actions) : null);
        }));
    }

    function scoreList() {
        const sorted = state.players.slice().sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
        return [h('ol', { class: 'scores' }, sorted.map((p) => h('li', null, h('span', null, p.name), h('strong', null, String(p.score))))),
            state.is_host ? h('button', {
                class: 'link small', onclick: () => askConfirm(t('reset_scores_q'), t('reset'), () => run('reset_scores'), true),
            }, t('reset_scores')) : null];
    }

    function settingsSummary() {
        const s = state.settings;
        const chips = [];
        chips.push(s.spy_mode === 'range' ? t('sum_spies_range', { min: s.spy_min, max: s.spy_max }) : t('sum_spies', { n: s.spies }));
        if (s.vote) chips.push(t('set_vote'));
        if (s.guess) chips.push(t('set_guess'));
        if (s.timer) chips.push(t('sum_timer', { n: s.timer_min }));
        if (s.scores) chips.push(t('set_scores'));
        if (s.spy_hint) chips.push(t('set_hint'));
        if (s.family) chips.push(t('set_family'));
        if (s.custom && s.custom_locations.length) chips.push(t('sum_custom', { n: s.custom_locations.length }));
        return h('div', { class: 'chips' }, chips.map((c) => h('span', { class: 'chip soft' }, c)));
    }

    function resultCard(r) {
        const res = r.result;
        const custom = r.custom_locations;
        const win = { spies: t('win_spies'), civilians: t('win_civilians'), none: t('win_none'), host: t('win_host') }[res.winner] || '';
        const rows = Object.keys(res.roles).map(Number).filter((id) => playerById(id)).sort((a, b) => res.spies.includes(b) - res.spies.includes(a)).map((id) => {
            const spy = res.spies.includes(id);
            return h('li', { class: spy ? 'is-spy' : '' },
                h('span', { class: 'who' }, stampOf(id, 'xs'), pname(id)),
                h('span', { class: 'role' }, spy ? t('spy') : roleName(res.location_id, res.roles[id], custom)));
        });
        return h('section', { class: 'panel result ' + res.winner },
            h('h2', { class: 'result-win' }, win),
            h('p', { class: 'muted' }, t('reason_' + res.reason, {
                name: res.out ? pname(res.out) : (res.guesser ? pname(res.guesser) : ''),
            })),
            postcardPicture(locCat(res.location_id), locName(res.location_id, custom)),
            h('ul', { class: 'result-list' }, rows));
    }

    // ----- reveal (hold the card) -----
    function nextReveal() {
        const mine = myPlayers().map((p) => p.id);
        return (state.cards || []).find((c) => mine.includes(c.player_id) && !c.seen && !c.out && !isPending(c.player_id)) || null;
    }

    function passView(pid, title, onReady) {
        return h('div', { class: 'pass' },
            h('div', { class: 'muted' }, title),
            GAME === 'spia' ? stampOf(pid, 'xl') : null,
            h('div', { class: 'pass-name', style: `--len:${Math.max(...pname(pid).split(/[\s-]+/).map((w) => w.length))}` }, pname(pid)),   // smaller letters for "Müßiggänger"
            h('p', { class: 'muted small center' }, t('nobody_looking')),
            h('div', { class: 'bottom-bar' }, h('button', { class: 'btn primary big', onclick: onReady }, t('i_am', { name: pname(pid) }))));
    }

    function revealView(card) {
        const pid = card.player_id;
        const shared = myPlayers().length > 1;
        if (shared && ui.passed !== pid) {
            return passView(pid, t('pass_phone_to'), () => { ui.passed = pid; ui.heldOnce = null; scheduleRender(); });
        }
        const done = async () => {
            ui.passed = null;
            ui.heldOnce = null;
            if (mode === 'online' && !netOk) {
                pending.push({ player_id: pid });
                store.set(K('pending'), pending);
                card.seen = true;
                scheduleRender(true);
                return;
            }
            try {
                await act('seen', { player_id: pid });
            } catch (e) {
                if (e.code === 'offline') { pending.push({ player_id: pid }); store.set(K('pending'), pending); card.seen = true; }
                scheduleRender(true);
            }
        };
        const btn = h('button', { class: 'btn primary big', disabled: ui.heldOnce !== pid, onclick: done }, t('got_it'));
        return h('div', { class: 'reveal' },
            h('div', { class: 'muted center' }, t('round_n', { n: state.round.number })),
            holdCard(card, () => { ui.heldOnce = pid; btn.disabled = false; }),
            h('p', { class: 'muted small center' }, t('hold_note')),
            h('div', { class: 'bottom-bar' }, btn));
    }

    /** The folder you hold to read what's inside. `back` replaces the spy-game sheet (used by Lupus). */
    function holdCard(card, onReleased, back = null) {
        const el = h('div', { class: 'card', tabindex: '0', role: 'button', 'aria-label': t('hold_to_reveal') },
            h('div', { class: 'card-inner' },
                cardBack(card),
                h('div', { class: 'card-face card-front' },
                    GAME === 'spia' ? stampOf(card.player_id, 'lg') : null,
                    h('div', { class: 'card-name' }, pname(card.player_id)),
                    svg(ICON_FP),
                    h('div', { class: 'card-hint' }, t('hold_to_reveal')))));
        if (back) el.querySelector('.card-inner').replaceChild(back, el.querySelector('.card-back'));
        const show = (e) => {
            if (e.cancelable) e.preventDefault();
            if (el.classList.contains('revealed')) return;
            ui.holding = true;
            el.classList.add('revealed');
            vibrate(25);
            if (e.pointerId !== undefined && el.setPointerCapture) { try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
        };
        const hide = () => {
            if (!el.classList.contains('revealed')) return;
            el.classList.remove('revealed');
            ui.holding = false;
            if (onReleased) onReleased();
            if (renderDeferred) { renderDeferred = false; setTimeout(() => scheduleRender(), 300); }
        };
        el.addEventListener('pointerdown', show);
        el.addEventListener('pointerup', hide);
        el.addEventListener('pointercancel', hide);
        el.addEventListener('lostpointercapture', hide);
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') show(e); });
        el.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') hide(); });
        return el;
    }

    function cardBack(card) {
        // Both cards have the same layout and colours: a glance from the side must not tell who the spy is.
        const place = card.spy ? null : locName(card.location_id);
        return h('div', { class: 'card-face card-back', dataset: { player: card.player_id } },
            postcardPicture(card.spy ? card.hint || 'custom' : locCat(card.location_id), place,
                card.hint ? h('span', { class: 'pc-hint' }, t('hint_is', { cat: catName(card.hint) })) : null),
            h('div', { class: 'pc-caption' },
                h('div', { class: 'card-sub' }, t('your_role')),
                h('div', { class: 'card-role' }, card.spy ? t('you_are_spy') : roleName(card.location_id, card.role)),
                card.spy ? h('p', { class: 'card-text' }, t('spy_goal')) : null));
    }

    function reviewView() {
        const f = ui.flow;
        const mine = myPlayers();
        const cancel = () => { ui.flow = null; scheduleRender(); };
        if (!f.pid) {
            if (mine.length === 1) { f.pid = mine[0].id; } else {
                return h('div', { class: 'stack' },
                    h('h2', { class: 'center ask' }, t('who_are_you')),
                    h('div', { class: 'pick-list people' }, mine.map((p) => h('button', { class: 'btn big', onclick: () => { f.pid = p.id; scheduleRender(true); } }, stampOf(p.id, 'xs'), p.name))),
                    h('div', { class: 'bottom-bar' }, h('button', { class: 'btn ghost big', onclick: cancel }, t('cancel'))));
            }
        }
        const card = (state.cards || []).find((c) => c.player_id === f.pid);
        if (!card) { ui.flow = null; return gameView(); }
        return h('div', { class: 'reveal' },
            holdCard(card, null),
            h('p', { class: 'muted small center' }, t('hold_note')),
            h('div', { class: 'bottom-bar' }, h('button', { class: 'btn big', onclick: cancel }, t('close'))));
    }

    // ----- round in progress -----
    /** Another phone dropped out: the host can take over its players and keep playing. */
    function sleepingPhones() {
        if (mode !== 'online' || !netOk) return [];
        return state.devices.filter((d) => !d.online && d.id !== state.device_id && d.players.length).map((d) => h('div', { class: 'banner warn' },
            h('div', null, t('phone_offline', { names: d.players.map((id) => pname(id)).join(', ') })),
            canTake() ? h('button', { class: 'btn small', onclick: () => run('take', { device_id: d.id }, t('took_players')) }, t('take_players')) : null));
    }

    function gameView() {
        const r = state.round;
        const al = alive();
        const parts = [];
        if (mode === 'online' && !netOk) parts.push(offlineBanner());
        parts.push(...sleepingPhones());

        const head = h('section', { class: 'round-head' },
            h('div', { class: 'round-line' },
                h('strong', null, t('round_n', { n: r.number })),
                h('span', { class: 'chip soft' }, t('spies_n', { n: r.spy_count === null ? '?' : r.spy_count }))),
            h('div', { class: 'round-now' },
                r.all_seen
                    ? (r.starter ? h('div', { class: 'starter' }, stampOf(r.starter, 'lg'), h('div', null, h('span', { class: 'muted' }, t('first_asks')), h('strong', null, pname(r.starter)))) : null)
                    : h('div', { class: 'muted' }, t('waiting_reveal', { n: r.seen.filter((id) => playerById(id)).length, total: al.length })),
                r.rules.timer && r.timer_ends ? h('div', { class: 'timer', role: 'timer', dataset: { ends: r.timer_ends } }, '') : null));
        parts.push(head);

        if (r.vote.open) {
            const voted = r.vote.voted.filter((id) => al.includes(id)).length;
            parts.push(h('section', { class: 'vote-status' },
                h('strong', null, r.vote.forced ? t('final_vote') : t('vote_running')),
                h('div', { class: 'muted' }, t('voted_n', { n: voted, total: al.length })),
                state.is_host ? h('button', {
                    class: 'btn small ghost', onclick: () => askConfirm(t('close_vote_q'), t('close_vote'), () => run('vote_close')),
                }, t('close_vote')) : null));
        }

        parts.push(h('section', { class: 'people-row' }, h('h2', { class: 'sr-only' }, t('players')), h('ul', { class: 'roster' }, r.in_round.filter((id) => playerById(id)).map((id) => {
            const out = r.out.includes(id);
            const ev = r.log.find((e) => e.t === 'out' && e.p === id) || r.log.find((e) => e.t === 'guess' && e.p === id && !e.ok);
            const tag = out ? (ev && (ev.spy || ev.t === 'guess') ? t('was_spy') : t('was_innocent')) : (r.vote.open && r.vote.voted.includes(id) ? '✓' : '');
            return h('li', { class: out ? 'out' : (tag ? 'voted' : '') }, stampOf(id), h('span', null, pname(id)), tag ? h('span', { class: 'tag' }, tag) : null);
        }))));

        const events = r.log.slice().reverse().map(logLine).filter(Boolean).slice(0, 6);
        if (events.length) parts.push(plainSection(t('what_happened'), h('ul', { class: 'log' }, events.map((e) => h('li', null, e)))));

        // What you do during a round stays under the thumb, however long the list of players is. The main button is the vote;
        // with the vote switched off only the host can close the round, so that takes its place (otherwise it is in the menu).
        const side = (key, onclick) => h('button', { class: 'btn', onclick }, t(key));
        const second = [side('see_role_again', () => { ui.flow = { kind: 'review', pid: null }; scheduleRender(); })];
        if (r.rules.spy_list) second.push(side('possible_locations', () => openSheet('locations')));
        if (r.rules.guess) second.push(side('guess_location', () => { ui.flow = { kind: 'guess', pid: null, phase: 'who', loc: null }; scheduleRender(); }));
        const main = r.rules.vote
            ? (r.vote.open ? null : h('button', { class: 'btn primary big', onclick: () => askConfirm(t('call_vote_q'), t('call_vote'), () => run('vote_call')) }, t('call_vote')))
            : (state.is_host ? h('button', { class: 'btn primary big', onclick: askEndRound }, t('end_round')) : null);
        return [h('div', { class: 'stack game' }, parts),
            h('div', { class: 'bottom-bar' }, main, h('div', { class: 'row' + second.length }, second))];
    }
    const askEndRound = () => askConfirm(t('end_round_q'), t('end_round'), () => run('end'), true);

    function logLine(e) {
        const custom = state.round.custom_locations;
        switch (e.t) {
            case 'vote': return t('log_vote');
            case 'tie': return t('log_tie') + tallyText(e.counts);
            case 'no_spies': return t('log_no_spies') + tallyText(e.counts);
            case 'out': return (e.spy ? t('log_out_spy', { name: pname(e.p) }) : t('log_out_innocent', { name: pname(e.p) })) + tallyText(e.counts);
            case 'guess': return e.ok ? t('log_guess_right', { name: pname(e.p), loc: locName(e.loc, custom) }) : t('log_guess_wrong', { name: pname(e.p), loc: locName(e.loc, custom) });
            case 'join': return t('log_join', { name: pname(e.p) });
            case 'timer': return t('log_timer');
            case 'time_up': return t('log_time_up');
            default: return null;
        }
    }
    function tallyText(counts) {
        if (!counts) return '';
        const parts = Object.entries(counts).sort((a, b) => b[1] - a[1])
            .map(([id, n]) => `${+id === 0 ? t('no_spies') : pname(+id)} ${n}`);
        return parts.length ? ` (${parts.join(', ')})` : '';
    }

    // ----- voting -----
    function nextVoter() {
        const r = state.round;
        if (!r.vote.open) return null;
        const al = alive();
        return myPlayers().map((p) => p.id).find((id) => al.includes(id) && !r.vote.voted.includes(id)) || null;
    }

    function voteView(pid) {
        const r = state.round;
        const shared = myPlayers().length > 1;
        if (shared && ui.passed !== pid) {
            return passView(pid, r.vote.forced ? t('final_vote_pass') : t('vote_pass'), () => { ui.passed = pid; ui.votePick = null; scheduleRender(); });
        }
        const options = alive().filter((id) => id !== pid);
        const pick = (v) => { ui.votePick = v; scheduleRender(); };
        const send = async () => {
            if (ui.votePick === null) return;
            const res = await run('vote', { player_id: pid, target: ui.votePick });
            if (res) { ui.passed = null; ui.votePick = null; vibrate(15); scheduleRender(true); }
        };
        return h('div', { class: 'stack' },
            h('div', { class: 'center' },
                h('div', { class: 'muted small' }, t('voting_as', { name: pname(pid) })),
                h('h2', { class: 'ask' }, t('who_is_spy')),
                r.vote.forced ? h('div', { class: 'chip warn' }, t('final_vote')) : null),
            h('div', { class: 'pick-list people' },
                options.map((id) => h('button', { class: 'btn big pick' + (ui.votePick === id ? ' selected' : ''), 'aria-pressed': ui.votePick === id ? 'true' : 'false', onclick: () => pick(id) }, stampOf(id, 'xs'), h('span', null, pname(id)))),
                h('button', { class: 'btn big pick nospy' + (ui.votePick === 0 ? ' selected' : ''), 'aria-pressed': ui.votePick === 0 ? 'true' : 'false', onclick: () => pick(0) }, t('no_spies_left'))),
            h('div', { class: 'bottom-bar' }, h('button', { class: 'btn primary big', disabled: ui.votePick === null, onclick: send }, t('confirm_vote'))));
    }

    // ----- spy guess -----
    function poolSorted() {
        const r = state.round;
        return r.pool.map((id) => ({ id, name: locName(id, r.custom_locations) })).sort((a, b) => a.name.localeCompare(b.name, lang));
    }

    const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    /** Hide the places whose name does not contain what is typed (accents and case do not matter). */
    function filterLocs() {
        const input = document.getElementById('loc-find');
        if (!input) return;
        const q = plain(input.value.trim());
        let shown = 0;
        input.closest('.loc-finder').querySelectorAll('.loc, .loc-list li').forEach((el) => { el.hidden = !plain(el.textContent).includes(q); if (!el.hidden) shown++; });
        input.closest('.loc-finder').querySelector('.loc-none').hidden = shown > 0;
    }
    function locFinder(list) {
        return h('div', { class: 'loc-finder' },
            h('input', { id: 'loc-find', type: 'search', class: 'loc-find', autocomplete: 'off', enterkeyhint: 'search', placeholder: t('find_location'), 'aria-label': t('find_location'), oninput: filterLocs }),
            list, h('p', { class: 'muted loc-none', role: 'status', hidden: true }, t('find_location_none')));
    }

    function guessView() {
        const f = ui.flow;
        const r = state.round;
        const al = alive();
        const mine = myPlayers().filter((p) => al.includes(p.id));
        const cancel = () => { ui.flow = null; scheduleRender(); };
        if (!mine.length) { ui.flow = null; return gameView(); }
        if (!f.pid && mine.length === 1) f.pid = mine[0].id;
        if (!f.pid) {
            return h('div', { class: 'stack' },
                h('h2', { class: 'center ask' }, t('who_guesses')),
                h('div', { class: 'pick-list people' }, mine.map((p) => h('button', { class: 'btn big', onclick: () => { f.pid = p.id; scheduleRender(true); } }, stampOf(p.id, 'xs'), p.name))),
                h('div', { class: 'bottom-bar' }, h('button', { class: 'btn ghost big', onclick: cancel }, t('cancel'))));
        }
        if (f.phase === 'not_spy') {
            return h('div', { class: 'pass' },
                h('div', { class: 'pass-name small-name' }, t('not_spy')),
                h('p', { class: 'muted center' }, t('not_spy_note')),
                h('div', { class: 'bottom-bar' }, h('button', { class: 'btn primary big', onclick: cancel }, t('ok'))));
        }
        const send = async () => {
            const res = await run('guess', { player_id: f.pid, location_id: f.loc });
            if (res && res.not_spy) { f.phase = 'not_spy'; scheduleRender(true); return; }
            if (res) { ui.flow = null; scheduleRender(true); }
        };
        return h('div', { class: 'stack' },
            h('div', { class: 'center' },
                h('div', { class: 'muted small' }, t('guessing_as', { name: pname(f.pid) })),
                h('h2', { class: 'ask' }, t('where_are_we')),
                h('p', { class: 'muted small' }, t('guess_warning'))),
            locFinder(h('div', { class: 'loc-grid' }, poolSorted().map((l) => h('button', {
                class: 'loc' + (f.loc === l.id ? ' selected' : ''), 'aria-pressed': f.loc === l.id ? 'true' : 'false', onclick: () => { f.loc = l.id; scheduleRender(true); },
            }, l.name)))),
            h('div', { class: 'bottom-bar row2' },
                h('button', { class: 'btn ghost big', onclick: cancel }, t('cancel')),
                h('button', { class: 'btn primary big', disabled: !f.loc, onclick: send }, t('confirm_guess'))));
    }

    // ---------- overlays ----------
    function overlays() {
        const out = [];
        if (ui.sheet) out.push(sheet());
        if (ui.confirm) {
            out.push(h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === e.currentTarget) { ui.confirm = null; scheduleRender(); } } },
                h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': ui.confirm.text, tabindex: '-1' },
                    h('p', null, ui.confirm.text),
                    h('div', { class: 'row2' },
                        h('button', { class: 'btn ghost', onclick: () => { ui.confirm = null; scheduleRender(); } }, t('cancel')),
                        h('button', {
                            class: 'btn ' + (ui.confirm.danger ? 'danger' : 'primary'),
                            onclick: () => { const fn = confirmFn; ui.confirm = null; confirmFn = null; scheduleRender(); if (fn) fn(); },
                        }, ui.confirm.ok)))));
        }
        if (ui.toast) out.push(h('div', { class: 'toast ' + ui.toast.kind, role: 'status' }, ui.toast.text));
        return out;
    }

    function sheet() {
        const titles = {
            settings: t('settings'), help: t('help'), lang: t('language'), menu: t('menu'),
            locations: t('possible_locations'), intro: t('how_to_play'), invite: t('room_code'), allloc: t('all_locations'),
        };
        const body = {
            settings: settingsSheet, help: helpSheet, lang: langSheet, menu: menuSheet,
            locations: locationsSheet, intro: introSheet, invite: inviteSheet, allloc: allLocationsSheet,
        }[ui.sheet];
        if (!body) return null;
        return h('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === e.currentTarget) closeSheet(); } },
            h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': titles[ui.sheet], tabindex: '-1' },
                h('div', { class: 'sheet-head' },
                    h('h2', null, titles[ui.sheet]),
                    h('button', { class: 'icon-btn', onclick: closeSheet, 'aria-label': t('close') }, '✕')),
                h('div', { class: 'sheet-body' }, body())));
    }

    function inviteSheet() {
        if (!state || !state.code) return null;
        return [h('div', { class: 'invite-code', role: 'img', 'aria-label': state.code.split('').join(' ') }, state.code.split('').map((c) => h('span', null, c))), inviteBody()];
    }

    function langSheet() {
        return h('div', { class: 'pick-list' }, Object.entries(LANGS).map(([code, label]) => h('button', {
            class: 'btn big pick' + (code === lang ? ' selected' : ''),
            onclick: () => { lang = code; store.set('spia_lang', code); document.documentElement.lang = code; closeSheet(); },
        }, label)));
    }

    function menuSheet() {
        const items = [];
        if (mode === 'online' && state && state.code) items.push(h('button', { class: 'btn big', onclick: () => openSheet('invite') }, t('invite_code', { code: state.code })));
        items.push(h('button', { class: 'btn big', onclick: () => openSheet('settings') }, t('settings')));
        items.push(h('button', { class: 'btn big', onclick: () => { ui.introStep = 0; openSheet('intro'); } }, t('how_to_play')));
        items.push(h('button', { class: 'btn big', onclick: () => openSheet('lang') }, `${t('language')}: ${LANGS[lang]}`));
        if (GAME === 'spia' && state && state.is_host && state.round && state.round.status === 'play') {
            items.push(h('button', { class: 'btn big danger', onclick: () => { closeSheet(); askEndRound(); } }, t('end_round')));
        }
        if (GAME === 'lupus' && state && state.is_host && state.lupus && state.lupus.status === 'play') {   // at night too, when the page has no button for it
            items.push(h('button', { class: 'btn big danger', onclick: () => { closeSheet(); askConfirm(t('lw_end_q'), t('lw_end'), () => run('end'), true); } }, t('lw_end')));
        }
        items.push(h('button', {
            class: 'btn big danger',
            onclick: () => { closeSheet(); askConfirm(mode === 'local' ? t('leave_local_q') : t('leave_q'), t('leave'), () => run('leave'), true); },
        }, mode === 'local' ? t('end_local') : t('leave_room')));
        items.push(h('a', { class: 'btn big ghost', href: GAMES_PAGE }, t('back_to_games')));
        return h('div', { class: 'pick-list' }, items);
    }

    function locationsSheet() {
        if (!state || !state.round) return null;
        return locFinder(h('ul', { class: 'loc-list' }, poolSorted().map((l) => h('li', null, l.name))));
    }

    /** Every location with its roles, by category (the start screen of "Who's the spy?"; the categories start closed). */
    function allLocationsSheet() {
        return h('div', { class: 'allloc' },
            h('p', { class: 'muted small' }, t('all_locations_note')),
            LOC.categories.map((c) => {
                const locs = LOC.locations.filter((l) => l.cat === c.id);
                if (!locs.length) return null;
                return h('details', { class: 'allloc-cat', open: allOpen.has(c.id), ontoggle: (e) => { if (e.target.open) allOpen.add(c.id); else allOpen.delete(c.id); } },
                    h('summary', null, `${lname(c.name)} (${locs.length})`),
                    locs.map((l) => h('div', { class: 'allloc-loc' }, h('strong', null, lname(l.name)),
                        h('ul', null, (l.roles || []).map((r) => h('li', null, lname(r)))))));
            }));
    }

    function helpSheet() {
        const topics = M ? M.topics
            : ['basics', 'spies', 'vote', 'guess', 'phones', 'shared', 'offline', 'scores', 'settings'];
        return [
            h('div', { class: 'accordion' }, topics.map((k, i) => {
                const open = ui.helpOpen === i;
                return h('div', { class: 'acc' + (open ? ' open' : '') },
                    h('button', { class: 'acc-head', 'aria-expanded': open ? 'true' : 'false', onclick: () => { ui.helpOpen = open ? -1 : i; scheduleRender(); } },
                        h('span', null, t('help_' + k + '_t')), h('span', { class: 'acc-arrow' }, open ? '−' : '+')),
                    open ? h('div', { class: 'acc-body' }, t('help_' + k).split('\n').map((p) => h('p', null, p))) : null);
            })),
            h('button', { class: 'btn ghost', onclick: () => { ui.introStep = 0; openSheet('intro'); } }, t('show_intro')),
        ];
    }

    function introSheet() {
        const steps = [1, 2, 3];
        const i = Math.min(ui.introStep, steps.length - 1);
        const last = i === steps.length - 1;
        const finish = closeSheet;
        const pre = M ? M.intro : 'intro_';
        return h('div', { class: 'intro' },
            h('div', { class: 'intro-num' }, `${i + 1} / ${steps.length}`),
            h('h3', null, t(`${pre}${steps[i]}_t`)),
            h('p', null, t(`${pre}${steps[i]}`)),
            h('div', { class: 'dots' }, steps.map((_, k) => h('span', { class: 'dot ' + (k === i ? 'on' : 'off') }))),
            h('div', { class: 'row2' },
                h('button', { class: 'btn ghost', onclick: finish }, t('skip')),
                h('button', { class: 'btn primary', onclick: () => { if (last) finish(); else { ui.introStep = i + 1; scheduleRender(); } } }, last ? t('lets_play') : t('next'))));
    }

    // ----- settings editor -----
    let settingsTimer = null;
    function settingsSheet() {
        const host = state && state.is_host;
        const s = ui.draft || (state ? state.settings : Local.defaults());
        const set = (patch) => {
            if (!host) return;
            ui.draft = { ...(ui.draft || state.settings), ...patch };
            scheduleRender();
            clearTimeout(settingsTimer);
            const draft = ui.draft;
            settingsTimer = setTimeout(async () => {
                const r = await run('settings', { settings: draft });
                if (!r) ui.draft = null;
                scheduleRender();
            }, 350);
        };
        const toggle = (key, title, desc, extra = null) => h('div', { class: 'set-row' },
            h('label', { class: 'set-main' },
                h('span', { class: 'set-text' }, h('span', { class: 'set-title' }, title), h('span', { class: 'set-desc' }, desc)),
                h('input', { type: 'checkbox', role: 'switch', class: 'switch', checked: !!s[key], disabled: !host, onchange: (e) => set({ [key]: e.target.checked }) })),
            s[key] && extra ? h('div', { class: 'set-extra' }, extra) : null);
        const stepper = (key, label, min, max) => h('div', { class: 'stepper' },
            h('span', { class: 'step-label' }, label),
            h('button', { class: 'step', disabled: !host || s[key] <= min, onclick: () => set({ [key]: Math.max(min, s[key] - 1) }), 'aria-label': '−' }, '−'),
            h('span', { class: 'step-val' }, String(s[key])),
            h('button', { class: 'step', disabled: !host || s[key] >= max, onclick: () => set({ [key]: Math.min(max, s[key] + 1) }), 'aria-label': '+' }, '+'));

        if (M) {
            return [
                !host ? h('p', { class: 'banner' }, t('only_host_settings')) : null,
                ...LG.settings(s, { set, toggle, stepper, host }),
                state && state[M.key] && state[M.key].status === 'play' ? h('p', { class: 'muted small' }, t(M.nextMatch)) : null,
            ];
        }

        const spyBlock = h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('set_spies')), h('span', { class: 'set-desc' }, t('set_spies_d'))),
            h('div', { class: 'segmented' },
                h('button', { class: s.spy_mode === 'fixed' ? 'on' : '', disabled: !host, onclick: () => set({ spy_mode: 'fixed' }) }, t('spies_fixed')),
                h('button', { class: s.spy_mode === 'range' ? 'on' : '', disabled: !host, onclick: () => set({ spy_mode: 'range' }) }, t('spies_random'))),
            s.spy_mode === 'fixed'
                ? stepper('spies', t('how_many'), 0, 20)
                : [stepper('spy_min', t('minimum'), 0, 20),
                    h('div', { class: 'stepper' },
                        h('span', { class: 'step-label' }, t('maximum')),
                        h('button', { class: 'step', disabled: !host || s.spy_max <= s.spy_min, onclick: () => set({ spy_max: Math.max(s.spy_min, s.spy_max - 1) }) }, '−'),
                        h('span', { class: 'step-val' }, String(s.spy_max)),
                        h('button', { class: 'step', disabled: !host || s.spy_max >= 20, onclick: () => set({ spy_max: Math.min(20, s.spy_max + 1) }) }, '+')),
                    h('p', { class: 'set-desc' }, t('range_note')),
                    h('label', { class: 'set-main sub' },
                        h('span', { class: 'set-text' }, h('span', { class: 'set-title' }, t('set_show_count')), h('span', { class: 'set-desc' }, t('set_show_count_d'))),
                        h('input', { type: 'checkbox', role: 'switch', class: 'switch', checked: !!s.show_count, disabled: !host, onchange: (e) => set({ show_count: e.target.checked }) }))]);

        const packs = h('div', { class: 'set-row' },
            h('div', { class: 'set-text' }, h('span', { class: 'set-title' }, t('set_packs')), h('span', { class: 'set-desc' }, t('set_packs_d'))),
            h('div', { class: 'chips' }, LOC.categories.map((c) => {
                const blocked = s.family && c.id === 'adult';
                const on = s.packs.includes(c.id) && !blocked;
                const count = LOC.locations.filter((l) => l.cat === c.id).length;
                return h('button', {
                    class: 'chip toggle' + (on ? ' on' : ''), disabled: !host || blocked, 'aria-pressed': on ? 'true' : 'false',
                    onclick: () => set({ packs: on ? s.packs.filter((x) => x !== c.id) : [...s.packs, c.id] }),
                }, `${lname(c.name)} (${count})`);
            })));

        const customEditor = [
            h('ul', { class: 'custom-list' }, s.custom_locations.map((l, i) => h('li', null,
                h('div', null, h('strong', null, l.name), h('div', { class: 'muted small' }, l.roles.join(', '))),
                host ? h('button', { class: 'x', 'aria-label': t('remove'), onclick: () => set({ custom_locations: s.custom_locations.filter((_, k) => k !== i) }) }, '×') : null))),
            host ? h('div', { class: 'custom-add' },
                h('input', { id: 'cl-name', maxlength: '40', placeholder: t('custom_name'), autocomplete: 'off' }),
                h('textarea', { id: 'cl-roles', rows: '3', placeholder: t('custom_roles') }),
                h('button', {
                    class: 'btn small', onclick: () => {
                        const name = document.getElementById('cl-name').value.trim();
                        const roles = document.getElementById('cl-roles').value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
                        if (!name || roles.length < 1) { toast(t('custom_need'), 'bad'); return; }
                        document.getElementById('cl-name').value = '';
                        document.getElementById('cl-roles').value = '';
                        set({ custom_locations: [...s.custom_locations, { name, roles }].slice(0, 30) });
                    },
                }, t('add_location'))) : null,
        ];

        return [
            !host ? h('p', { class: 'banner' }, t('only_host_settings')) : null,
            spyBlock,
            toggle('vote', t('set_vote'), t('set_vote_d')),
            toggle('guess', t('set_guess'), t('set_guess_d')),
            toggle('timer', t('set_timer'), t('set_timer_d'), stepper('timer_min', t('minutes'), 1, 30)),
            toggle('scores', t('set_scores'), t('set_scores_d')),
            toggle('spy_list', t('set_list'), t('set_list_d')),
            toggle('spy_hint', t('set_hint'), t('set_hint_d')),
            toggle('no_repeat', t('set_norepeat'), t('set_norepeat_d'), stepper('no_repeat_n', t('rounds'), 1, 15)),
            toggle('family', t('set_family'), t('set_family_d')),
            packs,
            toggle('custom', t('set_custom'), t('set_custom_d'), customEditor),
            state && state.round && state.round.status === 'play' ? h('p', { class: 'muted small' }, t('settings_next_round')) : null,
        ];
    }

    // ---------- boot ----------
    async function boot() {
        document.documentElement.lang = lang;
        if (GAME === 'spia') {   // the other games have no places: 90 KB they would wait for
            try {
                LOC = await (await fetch('../assets/spia/locations.json', { cache: 'no-cache' })).json();
                store.set('spia_loc_cache', LOC);
            } catch (e) {
                LOC = store.get('spia_loc_cache', LOC);
            }
        }
        LOC.locations.forEach((l) => { locById[l.id] = l; });
        Local.setData(LOC);

        if (mode === 'local' && (GAME !== 'spia' || !Local.active())) mode = null;
        if (mode === 'online' && !token) mode = null;
        if (GAME === 'lupus') LG = window.LupusGame.init(core());
        if (GAME === 'cucu') LG = window.CucuGame.init(core());
        if (GAME === 'botola') LG = window.BotolaGame.init(core());
        if (GAME === 'quizlive') LG = window.QuizliveGame.init(core());
        if (GAME === 'inventato') LG = window.InventatoGame.init(core());
        if (GAME === 'nomi') LG = window.NomiGame.init(core());
        if (GAME === 'bandiere') LG = window.BandiereGame.init(core());
        if (GAME === 'probabile') LG = window.ProbabileGame.init(core());
        if (GAME === 'obbligo') LG = window.ObbligoGame.init(core());
        if (GAME === 'scommessa') LG = window.ScommessaGame.init(core());
        if (GAME === 'bingo') LG = window.BingoGame.init(core());
        if (GAME === 'indovina') LG = window.IndovinaGame.init(core());
        if (GAME === 'bugiardo') LG = window.BugiardoGame.init(core());
        if (GAME === 'storia') LG = window.StoriaGame.init(core());
        if (GAME === 'bomba') LG = window.BombaGame.init(core());
        if (GAME === 'undercover') LG = window.UndercoverGame.init(core());
        if (GAME === 'proibita') LG = window.ProibitaGame.init(core());
        if (GAME === 'mimo') LG = window.MimoGame.init(core());
        if (GAME === 'preferiresti') LG = window.PreferirestiGame.init(core());
        if (GAME === 'vergogna') LG = window.VergognaGame.init(core());
        if (GAME === 'processo') LG = window.ProcessoGame.init(core());
        if (GAME === 'onda') LG = window.OndaGame.init(core());
        if (GAME === 'scritto') LG = window.ScrittoGame.init(core());
        if (GAME === 'missioni') LG = window.MissioniGame.init(core());
        if (GAME === 'dieci') LG = window.DieciGame.init(core());
        if (GAME === 'codenames') LG = window.CodenamesGame.init(core());
        if (GAME === 'dadi') LG = window.DadiGame.init(core());
        if (GAME === 'navale') LG = window.NavaleGame.init(core());
        if (GAME === 'disegna') LG = window.DisegnaGame.init(core());
        if (GAME === 'telefono') LG = window.TelefonoGame.init(core());
        if (GAME === 'nascondino') LG = window.NascondinoGame.init(core());
        if (GAME === 'tavolo') LG = window.TavoloGame.init(core());

        const invited = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
        if (invited) history.replaceState(history.state, '', location.pathname);   // the code leaves the address: a reload must not join again
        scheduleRender(true);
        const session = await loadSession();
        if (mode) poll();
        if (invited) {   // an invitation goes straight in
            if (!mode) joinRoom(invited);
            else if (!state || state.code !== invited) askConfirm(t('leave_q'), t('join'), async () => { if (await run('leave')) joinRoom(invited); });
        }

        if (session && session.is_admin) {
            const s = document.createElement('script');
            s.src = API + '?action=ext';
            document.body.appendChild(s);
        }
    }

    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !(ui.confirm || ui.sheet)) return;
        if (ui.confirm) { ui.confirm = null; confirmFn = null; scheduleRender(); } else closeSheet();
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && mode) poll(); keepAwake(); });
    window.addEventListener('online', () => { if (mode) poll(); });
    setInterval(updateTimers, 1000);

    /** Shared building blocks for the Lupus screens (js/lupus/game.js). */
    function core() {
        return {
            h, t, ui, run, act, toast, askConfirm, vibrate, svg,
            scheduleRender, passView, holdCard, inviteQr, sleepingPhones, section, plainSection, pname, playerById, myPlayers, openSheet,
            get state() { return state; },
            get netOk() { return netOk; },
            get mode() { return mode; },
            get token() { return token; },
        };
    }

    // Small read-only surface for optional extensions
    window.SpiaApp = {
        get state() { return state; },
        get lang() { return lang; },
        t, h, locName, roleName, catName, toast,
        refresh: () => poll(),
        pace: () => pace,
        rerender: () => scheduleRender(true),
        api: (method, body, query) => api(method, body, query),
    };

    boot();
})();
