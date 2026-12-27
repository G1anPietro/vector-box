// js/strumenti/unita.js — unit converter: one input, results for every unit of the category, a smart box ("5 km in mi"). Factors are exact decimals/rationals through a base unit. Everything runs in the browser.
(function () {
    'use strict';
    // factor = exact decimal or "a/b" of decimals: how many BASE units one unit is. to/from = non-linear conversions to/from the base.
    const PI = Math.PI;
    const CATS = [
        { id: 'length', base: 'm', units: [
            ['nm', 'nanometre', 'nanometro', '1e-9', ['nm']], ['um', 'micrometre', 'micrometro', '1e-6', ['um', 'µm', 'micron']], ['mm', 'millimetre', 'millimetro', '0.001', ['mm']], ['cm', 'centimetre', 'centimetro', '0.01', ['cm']],
            ['m', 'metre', 'metro', '1', ['m', 'meter', 'metre', 'metri']], ['km', 'kilometre', 'chilometro', '1000', ['km', 'kilometer', 'chilometri']],
            ['in', 'inch', 'pollice', '0.0254', ['in', 'inch', 'inches', 'pollice', 'pollici', '"']], ['ft', 'foot', 'piede', '0.3048', ['ft', 'foot', 'feet', 'piede', 'piedi', "'"]],
            ['yd', 'yard', 'iarda', '0.9144', ['yd', 'yard', 'yards', 'iarda', 'iarde']], ['mi', 'mile', 'miglio', '1609.344', ['mi', 'mile', 'miles', 'miglio', 'miglia']], ['nmi', 'nautical mile', 'miglio nautico', '1852', ['nmi', 'nm.', 'nautical mile']]] },
        { id: 'mass', base: 'kg', units: [
            ['mg', 'milligram', 'milligrammo', '1e-6', ['mg']], ['g', 'gram', 'grammo', '0.001', ['g', 'gram', 'grams', 'grammi', 'gr']], ['kg', 'kilogram', 'chilogrammo', '1', ['kg', 'kilo', 'kilos', 'kilogram', 'chili', 'chilogrammi']],
            ['t', 'tonne (metric)', 'tonnellata', '1000', ['t', 'tonne', 'tonnellata', 'tonnellate']], ['oz', 'ounce', 'oncia', '0.028349523125', ['oz', 'ounce', 'ounces', 'oncia', 'once']],
            ['lb', 'pound', 'libbra', '0.45359237', ['lb', 'lbs', 'pound', 'pounds', 'libbra', 'libbre']], ['st', 'stone', 'stone', '6.35029318', ['st', 'stone']],
            ['ton-us', 'short ton (US)', 'tonnellata corta (USA)', '907.18474', ['short ton', 'ton us']], ['ton-uk', 'long ton (UK)', 'tonnellata lunga (UK)', '1016.0469088', ['long ton', 'ton uk']]] },
        { id: 'temperature', base: 'K', units: [
            ['C', 'degree Celsius', 'grado Celsius', null, ['c', '°c', 'celsius', 'centigrade'], (v) => v + 273.15, (k) => k - 273.15],
            ['F', 'degree Fahrenheit', 'grado Fahrenheit', null, ['f', '°f', 'fahrenheit'], (v) => (v + 459.67) * 5 / 9, (k) => k * 9 / 5 - 459.67],
            ['K', 'kelvin', 'kelvin', null, ['k', 'kelvin'], (v) => v, (k) => k],
            ['R', 'degree Rankine', 'grado Rankine', null, ['r', '°r', 'ra', 'rankine'], (v) => v * 5 / 9, (k) => k * 9 / 5]] },
        { id: 'area', base: 'm²', units: [
            ['mm2', 'mm²', 'mm²', '1e-6', ['mm2', 'mm²']], ['cm2', 'cm²', 'cm²', '1e-4', ['cm2', 'cm²']], ['m2', 'm²', 'm²', '1', ['m2', 'm²', 'sqm']], ['ha', 'hectare', 'ettaro', '10000', ['ha', 'hectare', 'ettaro', 'ettari']],
            ['km2', 'km²', 'km²', '1e6', ['km2', 'km²']], ['in2', 'in²', 'in²', '0.00064516', ['in2', 'in²', 'sq in']], ['ft2', 'ft²', 'ft²', '0.09290304', ['ft2', 'ft²', 'sq ft']],
            ['yd2', 'yd²', 'yd²', '0.83612736', ['yd2', 'yd²', 'sq yd']], ['acre', 'acre', 'acro', '4046.8564224', ['acre', 'acres', 'acro', 'acri']], ['mi2', 'mi²', 'mi²', '2589988.110336', ['mi2', 'mi²', 'sq mi']]] },
        { id: 'volume', base: 'L', units: [
            ['ml', 'millilitre', 'millilitro', '0.001', ['ml', 'millilitre', 'millilitro']], ['cl', 'centilitre', 'centilitro', '0.01', ['cl']], ['l', 'litre', 'litro', '1', ['l', 'litre', 'liter', 'litro', 'litri']], ['m3', 'm³', 'm³', '1000', ['m3', 'm³']],
            ['tsp-us', 'teaspoon (US)', 'cucchiaino (USA)', '0.00492892159375', ['tsp us']], ['tbsp-us', 'tablespoon (US)', 'cucchiaio (USA)', '0.01478676478125', ['tbsp us']],
            ['floz-us', 'fluid ounce (US)', 'oncia fluida (USA)', '0.0295735295625', ['fl oz', 'floz', 'fl oz us']], ['cup-us', 'cup (US)', 'tazza (USA)', '0.2365882365', ['cup us']],
            ['pt-us', 'pint (US)', 'pinta (USA)', '0.473176473', ['pt', 'pint', 'pints', 'pt us']], ['qt-us', 'quart (US)', 'quarto (USA)', '0.946352946', ['qt', 'quart', 'quarts']],
            ['gal-us', 'gallon (US, 3.785 L)', 'gallone (USA, 3,785 L)', '3.785411784', ['gal', 'gallon', 'gallons', 'gal us', 'gallone']],
            ['floz-uk', 'fluid ounce (UK)', 'oncia fluida (UK)', '0.0284130625', ['fl oz uk']], ['pt-uk', 'pint (UK)', 'pinta (UK)', '0.56826125', ['pt uk', 'pint uk']], ['gal-uk', 'gallon (UK, 4.546 L)', 'gallone (UK, 4,546 L)', '4.54609', ['gal uk', 'imperial gallon']],
            ['in3', 'in³', 'in³', '0.016387064', ['in3', 'in³']], ['ft3', 'ft³', 'ft³', '28.316846592', ['ft3', 'ft³']]] },
        { id: 'speed', base: 'm/s', units: [
            ['mps', 'm/s', 'm/s', '1', ['m/s', 'mps']], ['kmh', 'km/h', 'km/h', '5/18', ['km/h', 'kmh', 'kph', 'kmph']], ['mph', 'mph', 'mph', '0.44704', ['mph', 'mi/h']],
            ['kn', 'knot', 'nodo', '463/900', ['kn', 'kt', 'knot', 'knots', 'nodo', 'nodi']], ['fts', 'ft/s', 'ft/s', '0.3048', ['ft/s', 'fps']], ['lightc', 'speed of light', 'velocità della luce', '299792458', ['light speed']]] },
        { id: 'time', base: 's', units: [
            ['ms', 'millisecond', 'millisecondo', '0.001', ['msec', 'millisecond', 'milliseconds']], ['s', 'second', 'secondo', '1', ['s', 'sec', 'secs', 'second', 'seconds', 'secondo', 'secondi']], ['min', 'minute', 'minuto', '60', ['min', 'mins', 'minute', 'minutes', 'minuto', 'minuti']],
            ['h', 'hour', 'ora', '3600', ['h', 'hr', 'hrs', 'hour', 'hours', 'ora', 'ore']], ['d', 'day', 'giorno', '86400', ['d', 'day', 'days', 'giorno', 'giorni']], ['wk', 'week', 'settimana', '604800', ['wk', 'week', 'weeks', 'settimana', 'settimane']],
            ['mo', 'month (30.4375 d)', 'mese (30,4375 g)', '2629800', ['month', 'months', 'mese', 'mesi']], ['yr', 'year (365.25 d)', 'anno (365,25 g)', '31557600', ['y', 'yr', 'yrs', 'year', 'years', 'anno', 'anni']]] },
        { id: 'pressure', base: 'Pa', units: [
            ['Pa', 'pascal', 'pascal', '1', ['pa', 'pascal']], ['hPa', 'hectopascal', 'ettopascal', '100', ['hpa', 'mbar']], ['kPa', 'kilopascal', 'kilopascal', '1000', ['kpa']], ['MPa', 'megapascal', 'megapascal', '1e6', ['mpa']],
            ['bar', 'bar', 'bar', '1e5', ['bar']], ['atm', 'atmosphere', 'atmosfera', '101325', ['atm', 'atmosfera']], ['mmHg', 'mmHg', 'mmHg', '133.322387415', ['mmhg']], ['Torr', 'torr', 'torr', '101325/760', ['torr']],
            ['inHg', 'inHg', 'inHg', '3386.389', ['inhg']], ['psi', 'psi', 'psi', '6894.757293168', ['psi']]] },
        { id: 'energy', base: 'J', units: [
            ['J', 'joule', 'joule', '1', ['j', 'joule']], ['kJ', 'kilojoule', 'kilojoule', '1000', ['kj']], ['cal', 'calorie (thermochemical)', 'caloria (termochimica)', '4.184', ['cal']], ['kcal', 'kilocalorie', 'kilocaloria', '4184', ['kcal', 'cal.']],
            ['Wh', 'watt-hour', 'wattora', '3600', ['wh']], ['kWh', 'kilowatt-hour', 'kilowattora', '3.6e6', ['kwh']], ['eV', 'electronvolt', 'elettronvolt', '1.602176634e-19', ['ev']],
            ['BTU', 'BTU (IT)', 'BTU (IT)', '1055.05585262', ['btu']], ['ftlbf', 'foot-pound force', 'piede-libbra forza', '1.3558179483314004', ['ft lbf', 'ftlbf', 'ft-lb']]] },
        { id: 'power', base: 'W', units: [
            ['W', 'watt', 'watt', '1', ['w', 'watt']], ['kW', 'kilowatt', 'kilowatt', '1000', ['kw']], ['MW', 'megawatt', 'megawatt', '1e6', ['mw']], ['mW', 'milliwatt', 'milliwatt', '0.001', ['milliwatt']], ['hp', 'horsepower (mechanical)', 'cavallo vapore (mecc.)', '745.69987158227022', ['hp']],
            ['PS', 'horsepower (metric)', 'cavallo vapore (CV)', '735.49875', ['ps', 'cv']], ['BTUh', 'BTU/h', 'BTU/h', '1055.05585262/3600', ['btu/h', 'btuh']]] },
        { id: 'angle', base: 'deg', units: [
            ['deg', 'degree', 'grado', '1', ['deg', '°', 'degree', 'degrees', 'grado', 'gradi']], ['rad', 'radian', 'radiante', '57.29577951308232', ['rad', 'radian', 'radians', 'radiante', 'radianti']], ['grad', 'gradian', 'gon', '0.9', ['grad', 'gon', 'gradian']],
            ['turn', 'turn', 'giro', '360', ['turn', 'turns', 'rev', 'giro', 'giri']], ['arcmin', 'arcminute', 'primo', '1/60', ['arcmin', 'arcminute', "′"]], ['arcsec', 'arcsecond', 'secondo d\'arco', '1/3600', ['arcsec', 'arcsecond', '″']]] },
        { id: 'data', base: 'B', units: [
            ['bit', 'bit', 'bit', '1/8', ['bit', 'bits']], ['B', 'byte', 'byte', '1', ['b', 'byte', 'bytes']],
            ['kbit', 'kilobit', 'kilobit', '125', ['kilobit']], ['Mbit', 'megabit', 'megabit', '125000', ['megabit']], ['Gbit', 'gigabit', 'gigabit', '1.25e8', ['gigabit']], ['Tbit', 'terabit', 'terabit', '1.25e11', ['terabit']],
            ['kB', 'kilobyte (1000 B)', 'kilobyte (1000 B)', '1e3', ['kb', 'kilobyte'], 'dec'], ['MB', 'megabyte (10^6 B)', 'megabyte (10^6 B)', '1e6', ['mb', 'megabyte'], 'dec'], ['GB', 'gigabyte (10^9 B)', 'gigabyte (10^9 B)', '1e9', ['gb', 'gigabyte'], 'dec'],
            ['TB', 'terabyte (10^12 B)', 'terabyte (10^12 B)', '1e12', ['tb', 'terabyte'], 'dec'], ['PB', 'petabyte (10^15 B)', 'petabyte (10^15 B)', '1e15', ['pb', 'petabyte'], 'dec'],
            ['KiB', 'kibibyte (1024 B)', 'kibibyte (1024 B)', '1024', ['kib', 'kibibyte'], 'bin'], ['MiB', 'mebibyte (1024² B)', 'mebibyte (1024² B)', '1048576', ['mib', 'mebibyte'], 'bin'], ['GiB', 'gibibyte (1024³ B)', 'gibibyte (1024³ B)', '1073741824', ['gib', 'gibibyte'], 'bin'],
            ['TiB', 'tebibyte (1024⁴ B)', 'tebibyte (1024⁴ B)', '1099511627776', ['tib', 'tebibyte'], 'bin'], ['PiB', 'pebibyte (1024⁵ B)', 'pebibyte (1024⁵ B)', '1125899906842624', ['pib', 'pebibyte'], 'bin']] },
        { id: 'fuel', base: 'l/100km', units: [
            ['l100', 'l/100 km', 'l/100 km', null, ['l/100km', 'l/100 km', 'lp100km'], (v) => v, (b) => b],
            ['kml', 'km/l', 'km/l', null, ['km/l', 'kpl'], (v) => 100 / v, (b) => 100 / b],
            ['mpg-us', 'mpg (US)', 'mpg (USA)', null, ['mpg', 'mpg us'], (v) => 100 * 3.785411784 / 1.609344 / v, (b) => 100 * 3.785411784 / 1.609344 / b],
            ['mpg-uk', 'mpg (UK)', 'mpg (UK)', null, ['mpg uk'], (v) => 100 * 4.54609 / 1.609344 / v, (b) => 100 * 4.54609 / 1.609344 / b]] },
        { id: 'cooking', base: 'ml', approx: true, units: [
            ['ml', 'millilitre', 'millilitro', '1', ['cooking ml']], ['l', 'litre', 'litro', '1000', ['cooking l']], ['tsp', 'teaspoon (metric, 5 ml)', 'cucchiaino (5 ml)', '5', ['tsp', 'teaspoon', 'cucchiaino', 'cucchiaini']],
            ['tbsp', 'tablespoon (metric, 15 ml)', 'cucchiaio (15 ml)', '15', ['tbsp', 'tablespoon', 'cucchiaio', 'cucchiai']], ['cup', 'cup (metric, 250 ml)', 'tazza (250 ml)', '250', ['cup', 'cups', 'tazza', 'tazze']],
            ['tsp-us', 'teaspoon (US)', 'cucchiaino (USA)', '4.92892159375', []], ['tbsp-us', 'tablespoon (US)', 'cucchiaio (USA)', '14.78676478125', []], ['cup-us', 'cup (US)', 'tazza (USA)', '236.5882365', []]] }
    ];

    // ---- exact factors ----
    function dec(s) { // decimal string (maybe with exponent) -> {n, d} BigInt
        const m = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(s.trim());
        let n = BigInt((m[2] || '0') + (m[3] || '')), d = 10n ** BigInt((m[3] || '').length);
        const e = m[4] ? parseInt(m[4], 10) : 0;
        if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
        return { n: m[1] === '-' ? -n : n, d };
    }
    function rat(s) { const p = s.split('/'), a = dec(p[0]); if (p[1]) { const b = dec(p[1]); return { n: a.n * b.d, d: a.d * b.n }; } return a; }
    const UNITS = {}; // cat -> id -> unit object
    CATS.forEach((c) => {
        UNITS[c.id] = {};
        c.units = c.units.map((u) => {
            const o = { id: u[0], en: u[1], it: u[2], f: u[3] ? rat(u[3]) : null, aliases: u[4].concat([u[0].toLowerCase()]), to: u[5] && typeof u[5] === 'function' ? u[5] : null, from: u[6] && typeof u[6] === 'function' ? u[6] : null, group: typeof u[5] === 'string' ? u[5] : null };
            UNITS[c.id][o.id] = o; return o;
        });
    });
    // display symbols for the ids that are not what people write
    const SYM = { um: 'µm', mm2: 'mm²', cm2: 'cm²', m2: 'm²', km2: 'km²', in2: 'in²', ft2: 'ft²', yd2: 'yd²', mi2: 'mi²', m3: 'm³', in3: 'in³', ft3: 'ft³', mps: 'm/s', kmh: 'km/h', fts: 'ft/s', lightc: 'c', l100: 'l/100 km', kml: 'km/l', 'mpg-us': 'mpg (US)', 'mpg-uk': 'mpg (UK)', 'tsp-us': 'tsp (US)', 'tbsp-us': 'tbsp (US)', 'floz-us': 'fl oz (US)', 'cup-us': 'cup (US)', 'pt-us': 'pt (US)', 'qt-us': 'qt (US)', 'gal-us': 'gal (US)', 'floz-uk': 'fl oz (UK)', 'pt-uk': 'pt (UK)', 'gal-uk': 'gal (UK)', 'ton-us': 'ton (US)', 'ton-uk': 'ton (UK)', ftlbf: 'ft·lbf', BTUh: 'BTU/h' };
    const sym = (id) => SYM[id] || id;
    const catOf = (id) => CATS.find((c) => c.id === id);

    // value in `from` -> value in `to` (same category)
    function convert(v, catId, fromId, toId) {
        const f = UNITS[catId][fromId], t = UNITS[catId][toId];
        if (!f || !t) return NaN;
        if (f.f && t.f) return ratioMul(v, f.f.n * t.f.d, f.f.d * t.f.n);
        const base = f.to ? f.to(v) : v * Number(f.f.n) / Number(f.f.d);
        return t.from ? t.from(base) : base * Number(t.f.d) / Number(t.f.n);
    }
    function ratioMul(v, n, d) { // the ratio is exact in BigInt; it is turned into a float with a single rounding (20+ digits kept)
        if (n === d) return v;
        const k = Math.max(0, 20 + String(d).length - String(n).length);
        return v * (Number((n * 10n ** BigInt(k)) / d) / Number('1e' + k));
    }
    function convertAll(v, catId, fromId, opts) {
        const mode = (opts && opts.binary) ? 'bin' : 'dec', c = catOf(catId);
        return c.units.filter((u) => !u.group || u.group === mode || u.id === fromId).map((u) => ({ id: u.id, unit: u, value: convert(v, catId, fromId, u.id) }));
    }

    // ---- number formatting ----
    function format(x, sig, lang) {
        if (!Number.isFinite(x)) return '—';
        if (x === 0) return '0';
        sig = sig || 7;
        const a = Math.abs(x);
        let s;
        if (a >= 1e15 || a < 1e-4) s = x.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, 'e').replace('e+', 'e');
        else {
            s = String(parseFloat(x.toPrecision(sig)));
            if (/e/.test(s)) s = x.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, 'e').replace('e+', 'e');
        }
        if (/e/.test(s)) s = s.replace('e', ' × 10^').replace('^-', '^−');
        return lang === 'it' ? s.replace('.', ',') : s;
    }

    // ---- smart box ----
    const ALIAS = {};
    CATS.forEach((c) => c.units.forEach((u) => u.aliases.forEach((a) => { const k = a.toLowerCase(); if (!ALIAS[k]) ALIAS[k] = []; if (!ALIAS[k].some((e) => e.cat === c.id && e.id === u.id)) ALIAS[k].push({ cat: c.id, id: u.id }); })));
    // spellings where capital letters change the meaning (null = a unit this tool does not have)
    const CASED = { mW: { cat: 'power', id: 'mW' }, Mb: { cat: 'data', id: 'Mbit' }, Gb: { cat: 'data', id: 'Gbit' }, Kb: { cat: 'data', id: 'kbit' }, Tb: { cat: 'data', id: 'Tbit' }, mPa: null };
    function unitLookup(s, prefCat) {
        if (Object.hasOwn(CASED, s.trim())) return CASED[s.trim()];
        const k = s.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^°(?=[a-z])/, '°');
        const h = ALIAS[k] || ALIAS[k.replace(/\.$/, '')];
        if (!h) return null;
        return (prefCat && h.find((e) => e.cat === prefCat)) || h[0];
    }
    // "1,609": a thousand and more in English, one and something in Italian (it is also how this page writes 1.609)
    const IT = typeof document !== 'undefined' && document.documentElement.lang === 'it';
    function parseNumber(s, it = IT) {
        s = s.replace(/\s/g, '');
        if (!s) return NaN;
        if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
        else if (s.includes(',')) s = (it ? /^[+-]?\d{1,3}(,\d{3}){2,}$/ : /^[+-]?\d{1,3}(,\d{3})+$/).test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
        return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
    }
    function parseQuery(q) {
        const m = /^\s*([+-]?\s*[\d.,]+(?:e[+-]?\d+)?)\s*(.*?)\s*$/i.exec(String(q || ''));
        if (!m) return null;
        const value = parseNumber(m[1]);
        if (Number.isNaN(value) || !m[2]) return null;
        let fromS = m[2], toS = null;
        const sp = /^(.+?)\s+(?:in|to|into|a|as|->|=>|=)\s+(.+)$/i.exec(m[2]) || /^(.+?)\s*(?:->|=>|=)\s*(.+)$/.exec(m[2]);
        if (sp) { fromS = sp[1]; toS = sp[2]; }
        const f = unitLookup(fromS);
        if (!f) return null;
        let to = null;
        if (toS) { const t = unitLookup(toS, f.cat); if (!t || t.cat !== f.cat) return null; to = t.id; }
        return { value, cat: f.cat, from: f.id, to };
    }

    const api = { CATS, convert, convertAll, format, parseQuery, parseNumber, unitLookup, sym };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; } else window.VBUnits = api;   // the `convert` command of the terminal
    if (typeof document === 'undefined') return;

    // ---- UI ----
    const root = document.getElementById('tool-unita');
    if (!root) return;
    const it = document.documentElement.lang === 'it';
    const L = it ? 'it' : 'en';
    const T = it ? {
        smart: 'Scrivi una conversione', smartPh: 'es. 5 km in mi, 20 c in f, 2 gb in mib', cat: 'Categoria', value: 'Valore', from: 'Da', to: 'A', swap: 'Inverti', digits: 'Cifre significative', copy: 'Copia', copied: 'Copiato',
        binary: 'Dati: usa le unità binarie (KiB, MiB…)', all: 'Tutte le unità', unknown: 'Non capisco: scrivi per esempio «5 km in mi».', bad: 'Scrivi un numero.',
        hint: 'Le valute non sono incluse (servono tassi in tempo reale). Tutto è calcolato nel tuo browser.',
        notes: { cooking: 'Le misure da cucina sono approssimate: tazze e cucchiai cambiano da Paese a Paese.', volume: 'Il gallone USA vale 3,785 L, quello UK (imperiale) 4,546 L: non sono la stessa unità.', data: 'Decimale: 1 kB = 1000 B. Binario: 1 KiB = 1024 B.', time: 'Mese e anno sono medie (30,4375 e 365,25 giorni).', fuel: 'Consumo: più l/100 km significa più consumo; più mpg o km/l significa meno consumo.', temperature: 'Celsius, Fahrenheit e Rankine hanno uno zero diverso: non è una semplice moltiplicazione.' },
        cats: { length: 'Lunghezza', mass: 'Massa', temperature: 'Temperatura', area: 'Area', volume: 'Volume', speed: 'Velocità', time: 'Tempo', pressure: 'Pressione', energy: 'Energia', power: 'Potenza', angle: 'Angolo', data: 'Dimensione dati', fuel: 'Consumo carburante', cooking: 'Cucina' }
    } : {
        smart: 'Type a conversion', smartPh: 'e.g. 5 km in mi, 20 c in f, 2 gb in mib', cat: 'Category', value: 'Value', from: 'From', to: 'To', swap: 'Swap', digits: 'Significant digits', copy: 'Copy', copied: 'Copied',
        binary: 'Data: use binary units (KiB, MiB…)', all: 'All units', unknown: 'I do not understand: try "5 km in mi".', bad: 'Type a number.',
        hint: 'Currencies are not included (they need live rates). Everything is computed in your browser.',
        notes: { cooking: 'Cooking measures are approximate: cups and spoons differ from country to country.', volume: 'The US gallon is 3.785 L, the UK (imperial) gallon is 4.546 L: they are not the same unit.', data: 'Decimal: 1 kB = 1000 B. Binary: 1 KiB = 1024 B.', time: 'Month and year are averages (30.4375 and 365.25 days).', fuel: 'Fuel use: a higher l/100 km means more consumption; a higher mpg or km/l means less.', temperature: 'Celsius, Fahrenheit and Rankine have different zeros: it is not a simple multiplication.' },
        cats: { length: 'Length', mass: 'Mass', temperature: 'Temperature', area: 'Area', volume: 'Volume', speed: 'Speed', time: 'Time', pressure: 'Pressure', energy: 'Energy', power: 'Power', angle: 'Angle', data: 'Data size', fuel: 'Fuel economy', cooking: 'Cooking' }
    };
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    let uid = 0;
    const field = (label, ctl) => { const id = 'unita-' + (++uid); ctl.id = id; const w = el('div', 'unita-field'), lb = el('label', 'unita-label', label); lb.htmlFor = id; w.append(lb, ctl); return w; };
    async function copy(text, btn) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) { const t = el('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* value stays visible */ } t.remove(); }
        const old = btn.dataset.t || btn.textContent; btn.dataset.t = old; btn.textContent = T.copied; setTimeout(() => { btn.textContent = old; }, 1200);
    }
    const uname = (u) => u[L];
    const smart = el('input', 'input'); smart.type = 'text'; smart.placeholder = T.smartPh; smart.spellcheck = false; smart.autocomplete = 'off';
    const catSel = el('select', 'input'), valIn = el('input', 'input'), fromSel = el('select', 'input'), toSel = el('select', 'input'), sigSel = el('select', 'input');
    valIn.type = 'text'; valIn.value = '1'; valIn.inputMode = 'decimal'; valIn.autocomplete = 'off';
    CATS.forEach((c) => { const o = el('option', '', T.cats[c.id]); o.value = c.id; catSel.appendChild(o); });
    [4, 6, 7, 10, 12, 15].forEach((n) => { const o = el('option', '', String(n)); o.value = String(n); sigSel.appendChild(o); }); sigSel.value = '7';
    const swap = el('button', 'btn', T.swap); swap.type = 'button';
    const binBox = el('input'); binBox.type = 'checkbox'; binBox.id = 'unita-bin'; const binLab = el('label', 'unita-bin', T.binary); binLab.htmlFor = 'unita-bin'; binLab.prepend(binBox);
    const msg = el('p', 'unita-error'); msg.setAttribute('role', 'alert');
    const main = el('div', 'unita-main'), mainTxt = el('span', 'unita-mainv'), mainBtn = el('button', 'btn small', T.copy); mainBtn.type = 'button'; main.append(mainTxt, mainBtn);
    const note = el('p', 'hint'), list = el('div', 'unita-list');
    const r1 = el('div', 'unita-row'); r1.append(field(T.value, valIn), field(T.from, fromSel), swap, field(T.to, toSel));
    const r2 = el('div', 'unita-row'); r2.append(field(T.cat, catSel), field(T.digits, sigSel), binLab);
    root.append(field(T.smart, smart), msg, r1, r2, main, note, el('h3', 'unita-h', T.all), list, el('p', 'hint', T.hint));

    function fillUnits(sel, c, keep) {
        const mode = binBox.checked ? 'bin' : 'dec';
        sel.textContent = '';
        c.units.filter((u) => !u.group || u.group === mode || u.id === keep).forEach((u) => { const o = el('option', '', uname(u) + ' (' + sym(u.id) + ')'); o.value = u.id; sel.appendChild(o); });
        if (keep && UNITS[c.id][keep]) sel.value = keep;
    }
    function changeCat(id, from, to) {
        const c = catOf(id); catSel.value = id;
        fillUnits(fromSel, c, from || c.units[0].id);
        const dflt = c.units.find((u) => u.id !== fromSel.value && (!u.group || u.group === (binBox.checked ? 'bin' : 'dec')));
        fillUnits(toSel, c, to || (dflt && dflt.id));
        if (!fromSel.value) fromSel.selectedIndex = 0;
    }
    function render() {
        const c = catOf(catSel.value), v = parseNumber(valIn.value);
        note.textContent = (T.notes[c.id] || ''); note.hidden = !note.textContent;
        binLab.hidden = c.id !== 'data'; list.textContent = '';
        const bad = Number.isNaN(v); msg.textContent = bad ? T.bad : ''; valIn.setAttribute('aria-invalid', bad ? 'true' : 'false');
        main.hidden = bad; if (bad) return;
        const sig = Number(sigSel.value), fmt = (x) => format(x, sig, L);
        const mv = convert(v, c.id, fromSel.value, toSel.value), fu = UNITS[c.id][fromSel.value], tu = UNITS[c.id][toSel.value];
        mainTxt.textContent = fmt(v) + ' ' + sym(fu.id) + ' = ' + fmt(mv) + ' ' + sym(tu.id);
        mainBtn.onclick = () => copy(fmt(mv), mainBtn);
        convertAll(v, c.id, fromSel.value, { binary: binBox.checked }).forEach((r) => {
            const row = el('div', 'unita-item'), b = el('button', 'btn small', T.copy); b.type = 'button';
            const s = fmt(r.value); b.addEventListener('click', () => copy(s, b));
            row.append(el('span', 'unita-name', uname(r.unit)), el('code', 'unita-val', s + ' ' + sym(r.id)), b);
            list.appendChild(row);
        });
    }
    catSel.addEventListener('change', () => { changeCat(catSel.value); render(); });
    [valIn, fromSel, toSel, sigSel].forEach((x) => x.addEventListener('input', render));
    binBox.addEventListener('change', () => { changeCat(catSel.value, fromSel.value, toSel.value); render(); });
    swap.addEventListener('click', () => {
        const c = catOf(catSel.value), v = parseNumber(valIn.value), f = fromSel.value, t = toSel.value;
        if (!Number.isNaN(v)) valIn.value = String(parseFloat(convert(v, c.id, f, t).toPrecision(12)));
        changeCat(c.id, t, f); render();
    });
    smart.addEventListener('input', () => {
        const q = smart.value.trim(); if (!q) { msg.textContent = ''; return; }
        const p = parseQuery(q);
        if (!p) { msg.textContent = T.unknown; return; }
        valIn.value = String(p.value);
        if (p.cat === 'data' && /ib$/i.test(smart.value.trim()) ) binBox.checked = true;
        changeCat(p.cat, p.from, p.to); render();
    });
    changeCat('length', 'km', 'mi'); valIn.value = '5'; render();
})();
