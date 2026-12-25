// js/strumenti/permessi.js — chmod calculator: boxes, octal and rwx are three views of the same number. Pure functions in `api`.
(function () {
    'use strict';
    /** "755", "0644", "4755" or "rwxr-xr-x" (also with the type letter of ls -l) -> number, or null. */
    function parse(s) {
        s = s.trim();
        if (/^[0-7]{3,5}$/.test(s)) { const n = parseInt(s, 8); return n <= 0o7777 ? n : null; }
        const m = /^[-dlbcps]?([r-])([w-])([xsS-])([r-])([w-])([xsS-])([r-])([w-])([xtT-])[.+@]?$/.exec(s);
        if (!m) return null;
        let n = 0;
        m.slice(1).forEach((c, i) => { if (/[rwxst]/.test(c)) n |= 1 << (8 - i); if (/[sStT]/.test(c)) n |= { 2: 0o4000, 5: 0o2000, 8: 0o1000 }[i]; });
        return n;
    }
    const octal = (n) => n.toString(8).padStart(3, '0');
    const letters = (n) => [...'rwxrwxrwx'].map((c, i) => {
        const on = n >> (8 - i) & 1, extra = { 2: 0o4000, 5: 0o2000, 8: 0o1000 }[i];
        if (extra && n & extra) return i === 8 ? (on ? 't' : 'T') : on ? 's' : 'S';
        return on ? c : '-';
    }).join('');
    const risky = (n) => (n & 0o002 && !(n & 0o1000) ? 'world' : n & 0o4000 ? 'suid' : '');
    const api = { parse, octal, letters, risky };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

    const root = document.getElementById('tool-permessi');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const T = it ? { who: ['Proprietario', 'Gruppo', 'Tutti gli altri'], what: ['Leggere', 'Scrivere', 'Eseguire'], extra: ['setuid', 'setgid', 'sticky'], num: 'Numero o lettere', bad: 'Scrivi un numero come 644 o lettere come rwxr-xr-x.', cmd: 'Comando', copy: 'Copia', copied: 'Copiato', ready: 'Pronti', world: 'Attenzione: chiunque sul computer può modificare questo file.', suid: 'Attenzione: il programma gira con i diritti del suo proprietario.', dir: 'Su una cartella «eseguire» vuol dire poterci entrare.',
            set: [['644', 'file normale'], ['600', 'file privato, come una chiave SSH'], ['755', 'programma o cartella'], ['700', 'cartella solo tua'], ['775', 'cartella del gruppo'], ['1777', 'cartella di tutti, come /tmp']] }
        : { who: ['Owner', 'Group', 'Everybody else'], what: ['Read', 'Write', 'Execute'], extra: ['setuid', 'setgid', 'sticky'], num: 'Number or letters', bad: 'Write a number like 644 or letters like rwxr-xr-x.', cmd: 'Command', copy: 'Copy', copied: 'Copied', ready: 'Ready made', world: 'Careful: anybody on the computer can change this file.', suid: 'Careful: the program runs with the rights of its owner.', dir: 'On a folder, "execute" means being able to go in.',
            set: [['644', 'normal file'], ['600', 'private file, like an SSH key'], ['755', 'program or folder'], ['700', 'folder of your own'], ['775', 'folder of the group'], ['1777', 'folder for all, like /tmp']] };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...(kids || [])); return n; };
    let mode = 0o644;
    const boxes = [];
    const box = (bit, label) => { const b = el('input', { type: 'checkbox', ariaLabel: label, onchange: () => { mode = b.checked ? mode | bit : mode & ~bit; draw(); } }); boxes.push([b, bit]); return b; };
    const field = el('input', { className: 'input pm-num', type: 'text', spellcheck: false, autocomplete: 'off', autocapitalize: 'none' });
    const cmd = el('code'), warn = el('p', { className: 'pm-warn' }), bad = el('p', { className: 'pm-warn', textContent: T.bad, hidden: true });
    warn.setAttribute('role', 'status'); bad.setAttribute('role', 'alert');
    const copy = el('button', { type: 'button', className: 'btn small', textContent: T.copy, onclick: async () => { try { await navigator.clipboard.writeText(cmd.textContent); copy.textContent = T.copied; setTimeout(() => { copy.textContent = T.copy; }, 1500); } catch (e) { /* the command can be selected by hand */ } } });
    function draw(typed) {
        for (const [b, bit] of boxes) b.checked = !!(mode & bit);
        if (!typed) field.value = octal(mode);
        letterBox.textContent = letters(mode);
        cmd.textContent = 'chmod ' + octal(mode) + ' file';
        warn.textContent = T[risky(mode)] || '';
        bad.hidden = true;
    }
    field.addEventListener('input', () => { const n = parse(field.value); if (n === null) { bad.hidden = field.value.trim().length < 3; return; } mode = n; draw(true); });
    const letterBox = el('code', { className: 'pm-letters' });
    const table = el('table', { className: 'pm-table' }, [
        el('thead', {}, [el('tr', {}, [el('td'), ...T.what.map((w) => el('th', { textContent: w, scope: 'col' }))])]),
        el('tbody', {}, T.who.map((who, r) => el('tr', {}, [el('th', { textContent: who, scope: 'row' }), ...T.what.map((w, c) => el('td', {}, [el('label', {}, [box(1 << (8 - r * 3 - c), who + ': ' + w)])]))])))]);
    root.append(table, el('div', { className: 'pm-extra' }, T.extra.map((x, i) => el('label', {}, [box(0o4000 >> i, x), ' ', el('span', { textContent: x })]))),
        el('div', { className: 'md-row' }, [el('label', { className: 'md-field' }, [el('span', { textContent: T.num }), field]), letterBox]), bad, warn,
        el('div', { className: 'pm-cmd' }, [cmd, copy]), el('h3', { textContent: T.ready }),
        el('div', { className: 'pm-ready' }, T.set.map(([n, text]) => el('button', { type: 'button', className: 'btn small ghost', onclick: () => { mode = parse(n); draw(); } }, [el('b', { textContent: n }), ' ', el('span', { textContent: text })]))),
        el('p', { className: 'hint', textContent: T.dir }));
    draw();
})();
