// tests/strumenti-comandi.test.js — Linux commands by problem: data sanity, safety of the commands and search quality.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DATA, CATS, RISKY, normalize, search } = require('../public/js/strumenti/comandi.js');

test('data: enough entries, unique ids, valid categories, both languages', () => {
    assert.ok(DATA.length >= 120, 'entries: ' + DATA.length);
    assert.equal(new Set(DATA.map((e) => e.id)).size, DATA.length, 'duplicate ids');
    assert.equal(Object.keys(CATS).length, 16);
    for (const e of DATA) {
        assert.ok(CATS[e.cat], e.id + ': unknown category ' + e.cat);
        assert.ok(e.problem.it && e.problem.en, e.id + ': problem in both languages');
        assert.ok(e.keys.it.length && e.keys.en.length, e.id + ': keys in both languages');
        assert.ok(e.steps.length >= 1, e.id + ': steps');
        for (const s of e.steps) assert.ok(s.cmd && s.cmd.trim() && s.why.it && s.why.en, e.id + ': step needs cmd and why in both languages');
        const cmds = e.steps.map((s) => s.cmd);
        assert.equal(new Set(cmds).size, cmds.length, e.id + ': duplicate step');
        if (e.warn) assert.ok(e.warn.it && e.warn.en, e.id + ': warn in both languages');
    }
});

test('data: every risky command sits in an entry with a warning', () => {
    for (const e of DATA) for (const s of e.steps) if (RISKY.test(s.cmd)) assert.ok(e.warn, e.id + ': "' + s.cmd + '" needs warn');
});

test('data: forbidden patterns never appear', () => {
    const bad = [/rm\s+-\w*\s+\/(\s|\*|$)/, /rm\s+-rf/, /:\(\)\s*\{/, /\|\s*(sudo\s+)?(ba|z)?sh(\s|$)/, />\s*\/dev\/sd/, /chmod\s+(-R\s+)?777\s+\//];
    for (const e of DATA) for (const s of e.steps) {
        for (const re of bad) assert.ok(!re.test(s.cmd), e.id + ': forbidden ' + s.cmd);
        if (/mkfs/.test(s.cmd) || /dd if=/.test(s.cmd)) assert.ok(e.warn, e.id + ': mkfs/dd without warn');
    }
});

test('normalize: lowercase, accents and punctuation', () => {
    assert.equal(normalize('Il DISCO è pieno!!'), 'il disco e pieno');
    assert.equal(normalize(null), '');
});

const IT = [
    ['il disco è pieno', 'disco-pieno'], ['spazio esaurito', 'disco-pieno'], ['disco pieno', 'disco-pieno'],
    ['porta 80 occupata', 'porta-occupata'], ['la porta 8080 è già in uso', 'porta-occupata'],
    ['servizio non parte', 'servizio-non-parte'], ['nginx non parte', 'servizio-non-parte'],
    ['dimenticato di usare sudo', 'dimenticato-sudo'], ['troppa ram', 'troppa-ram'], ['la memoria è piena', 'troppa-ram'],
    ['chi usa la cpu', 'chi-usa-cpu'], ['cpu al 100%', 'chi-usa-cpu'], ['trovare un file', 'trovare-file'], ['non trovo il file', 'trovare-file'],
    ['cambiare permessi', 'cambiare-permessi'], ['il server è lento', 'server-lento'], ['non riesco a connettermi in ssh', 'ssh-non-connette'],
    ['ssh permission denied', 'ssh-permission-denied'], ['non ho internet', 'internet-non-funziona'], ['il dns non risolve', 'dns'],
    ['inode finiti', 'inode-esauriti'], ['file più grandi', 'file-grossi'], ['processo bloccato', 'uccidere-processo'],
    ['come vedere i log in tempo reale', 'log-tempo-reale'], ['quali porte sono aperte', 'porte-in-ascolto'], ['mio indirizzo ip', 'mio-ip'],
    ['permesso negato', 'permission-denied'], ['copiare file sul server', 'copiare-su-server'],
];
const EN = [
    ['disk is full', 'disk-pieno'.replace('disk-', 'disco-')], ['port already in use', 'porta-occupata'], ['service failed to start', 'servizio-non-parte'],
    ['forgot sudo', 'dimenticato-sudo'], ['too much ram', 'troppa-ram'], ['who is using the cpu', 'chi-usa-cpu'],
    ['find a file by name', 'trovare-file'], ['change file permissions', 'cambiare-permessi'], ['server is slow', 'server-lento'],
    ['cannot connect ssh', 'ssh-non-connette'], ['no internet connection', 'internet-non-funziona'], ['kill a frozen process', 'uccidere-processo'],
    ['watch logs live', 'log-tempo-reale'], ['what is my ip address', 'mio-ip'],
];
const first3 = (q) => search(q, 'it').slice(0, 3).map((e) => e.id);

test('search: Italian queries find the expected entry in the first 3', () => {
    for (const [q, id] of IT) assert.ok(first3(q).includes(id), `"${q}" -> ${first3(q).join(', ')} (wanted ${id})`);
});
test('search: English queries find the expected entry in the first 3', () => {
    for (const [q, id] of EN) assert.ok(first3(q).includes(id), `"${q}" -> ${first3(q).join(', ')} (wanted ${id})`);
});
test('search: the page language does not matter; accents, case and typos', () => {
    assert.ok(search('DISCO E PIENO', 'en').slice(0, 3).some((e) => e.id === 'disco-pieno'));
    assert.ok(search('disk is full', 'it').slice(0, 3).some((e) => e.id === 'disco-pieno'));
    assert.ok(search('porta occupat', 'it').slice(0, 3).some((e) => e.id === 'porta-occupata'));   // missing last letter
    assert.ok(search('processi zombi', 'it').slice(0, 3).some((e) => e.id === 'zombie'));
});
test('search: empty or only stop words returns nothing; nonsense returns nothing; category filter works', () => {
    assert.deepEqual(search('', 'it'), []);
    assert.deepEqual(search('il la di', 'it'), []);
    assert.deepEqual(search('qwxzkj', 'it'), []);
    assert.ok(search('disco', 'it', 'disco').every((e) => e.cat === 'disco'));
});
