// js/integrali.js — integrals with their steps, exact. No library: a small algebra (sums, products, powers, functions with fractions), the derivative, and the
// rules as they are taught. Every result is derived and compared with the start before it is given: a wrong one is never shown (null instead).
//   parse('x^2*sin(3x)') -> tree    solve(tree) -> { k, f, v, F, p, rhs, kids } | null    definite(f, a, b) -> { value, about, F, kind }
//   check(answer, f) -> { ok, why }    math(tree) -> MathML element    str(tree) -> text
(function () {
    'use strict';
    /* ---------- the tree. Always built with N, add, mul, pow, fn: they keep one form for each value ---------- */
    const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
    const N = (n, d = 1) => { if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || !d) throw new Error('big'); const g = gcd(n, d) * (d < 0 ? -1 : 1); return { t: 'n', n: n / g || 0, d: d / g }; };
    const S = (v) => ({ t: 's', v }), ZERO = N(0), ONE = N(1), TWO = N(2), HALF = N(1, 2), MINUS = N(-1), E = S('e'), PI = S('π');
    const isN = (x, n, d = 1) => x.t === 'n' && (n === undefined || (x.n === n && x.d === d));
    const key = (x) => x.k || Object.defineProperty(x, 'k', { value: x.t === 'n' ? (x.d === 1 ? String(x.n) : `${x.n}/${x.d}`) : x.t === 's' ? x.v : x.t === '^' ? `(${key(x.b)}^${key(x.e)})` : x.t === 'f' ? `${x.f}(${key(x.x)})` : `(${x.a.map(key).join(x.t)})` }).k;
    const same = (a, b) => key(a) === key(b);
    const has = (x, v) => (x.t === 's' ? x.v === v : x.t === 'n' ? false : x.t === '^' ? has(x.b, v) || has(x.e, v) : x.t === 'f' ? has(x.x, v) : x.a.some((y) => has(y, v)));
    const free = (x) => (x.t === 's' ? x.v !== 'e' && x.v !== 'π' : x.t === 'n' ? false : x.t === '^' ? free(x.b) || free(x.e) : x.t === 'f' ? free(x.x) : x.a.some(free));   // holds a variable, whatever its name
    const plusN = (a, b) => N(a.n * b.d + b.n * a.d, a.d * b.d), timesN = (a, b) => { const g = gcd(a.n, b.d), h = gcd(b.n, a.d); return N((a.n / g) * (b.n / h), (a.d / h) * (b.d / g)); };
    /** 3x²y -> [3, x²y] */
    const split = (x) => (x.t === 'n' ? [x, ONE] : x.t === '*' && x.a[0].t === 'n' ? [x.a[0], x.a.length === 2 ? x.a[1] : { t: '*', a: x.a.slice(1) }] : [ONE, x]);
    const rank = (x) => (x.t === 'n' ? 0 : x.t === 's' ? (x.v === 'e' || x.v === 'π' ? 1 : 2) : x.t === '^' ? (x.b.t === 'n' ? 1 : x.b.t === 's' && x.b.v !== 'e' ? 2 : x.b.t === '+' ? 3 : x.b.v === 'e' ? 4 : 5) : x.t === 'f' ? 5 : 3);
    const degree = (x) => (x.t === 's' && x.v !== 'e' && x.v !== 'π' ? 1 : x.t === '^' && x.b.t === 's' && x.b.v !== 'e' && x.e.t === 'n' ? x.e.n / x.e.d : x.t === '*' ? x.a.reduce((t, y) => t + degree(y), 0) : 0);
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    function add(...list) {
        const m = new Map(); let c = ZERO;
        const put = (x) => { if (x.t === '+') return x.a.forEach(put); if (x.t === 'n') { c = plusN(c, x); return; } const [n, r] = split(x), k = key(r), o = m.get(k); m.set(k, [o ? plusN(o[0], n) : n, r]); };
        list.forEach(put);
        const out = [...m.values()].filter(([n]) => n.n).map(([n, r]) => scale(n, r)).sort((a, b) => degree(b) - degree(a) || cmp(key(split(a)[1]), key(split(b)[1])));
        if (c.n) out.push(c);
        return out.length === 0 ? ZERO : out.length === 1 ? out[0] : { t: '+', a: out };
    }
    const scale = (n, r) => (isN(n, 1) ? r : isN(n, 0) ? ZERO : r.t === 'n' ? timesN(n, r) : r.t === '+' ? add(...r.a.map((y) => mul(n, y))) : { t: '*', a: [n, ...(r.t === '*' ? r.a : [r])] });
    /** 4x+2 -> [2, 2x+1]: two sums that differ by a number become the same one */
    function content(x) {
        const cs = x.a.map((y) => split(y)[0]), g = cs.reduce((t, c) => gcd(t, c.n), 0), l = cs.reduce((t, c) => t * c.d / gcd(t, c.d), 1), n = N(cs[0].n < 0 ? -g : g, l);
        return isN(n, 1) ? [ONE, x] : [n, add(...x.a.map((y) => mul(N(n.d, n.n), y)))];
    }
    function mul(...list) {
        let c = ONE; const m = new Map();
        const put = (x, e = ONE) => {
            if (x.t === '*') { x.a.forEach((y) => put(y, e)); return; }
            if (x.t === 'n' && isN(e, 1)) { c = timesN(c, x); return; }
            if (x.t === '^') { const e2 = isN(e, 1) ? x.e : mul(x.e, e); put2(x.b, e2); return; }
            if (x.t === '+' && isN(e, 1)) { const [n, r] = content(x); c = timesN(c, n); put2(r, ONE); return; }
            put2(x, e);
        };
        const put2 = (b, e) => { const k = key(b), o = m.get(k); m.set(k, [b, o ? add(o[1], e) : e]); };
        list.forEach((x) => put(x));
        if (!c.n) return ZERO;
        const out = [], again = [];
        for (const [b, e] of m.values()) { const p = pow(b, e); if (p.t === 'n') c = timesN(c, p); else if (p.t === '*') again.push(p); else out.push(p); }
        if (again.length) return mul(c, ...out, ...again);
        if (out.length === 1) return scale(c, out[0]);
        if (!out.length) return c;
        out.sort((a, b) => rank(a) - rank(b) || cmp(key(a), key(b)));
        return { t: '*', a: isN(c, 1) ? out : [c, ...out] };
    }
    function pow(b, e) {
        if (isN(e, 0)) return ONE;
        if (isN(e, 1)) return b;
        if (isN(b, 1)) return ONE;
        if (isN(b, 0)) { if (e.t === 'n' && e.n > 0) return ZERO; if (e.t === 'n') throw new Error('zero'); }
        if (b.t === 'n' && e.t === 'n') {
            if (e.d === 1) { const k = Math.abs(e.n); const p = N(b.n ** k, b.d ** k); return e.n > 0 ? p : N(p.d, p.n); }
            if (b.n < 0 && e.d % 2 === 0) throw new Error('root');
            if (e.d === 2 && b.n > 0) {   // √12 = 2√3, 1/√2 = √2/2
                const k = Math.floor(e.n / 2); let q = b.n * b.d, o = 1;
                for (let i = 2; i * i <= q && i < 1000; i++) while (q % (i * i) === 0) { q /= i * i; o *= i; }
                const rest = q === 1 ? ONE : { t: '^', b: N(q), e: HALF }, num = timesN(N(o, b.d), k ? pow(b, N(k)) : ONE);
                return rest === ONE ? num : isN(num, 1) ? rest : { t: '*', a: [num, rest] };
            }
        }
        if (b.t === 's' && b.v === 'e') { if (e.t === 'f' && e.f === 'ln') return e.x; const [n, r] = split(e); if (r.t === 'f' && r.f === 'ln') return pow(r.x, n); }
        if (e.t === 'n' && (e.d === 1 || (b.t === '^' && b.b.t === 's' && b.b.v === 'e'))) {
            if (b.t === '^') return pow(b.b, mul(b.e, e));
            if (b.t === '*') return mul(...b.a.map((x) => pow(x, e)));
            if (b.t === '+') { const [n, r] = content(b); if (!isN(n, 1)) return mul(pow(n, e), pow(r, e)); }
        }
        if (e.t === 'n' && b.t === '*' && b.a[0].t === 'n' && b.a[0].n > 0) return mul(pow(b.a[0], e), pow(split(b)[1], e));
        return { t: '^', b, e };
    }
    const sqrt = (x) => pow(x, HALF), neg = (x) => mul(MINUS, x), sub = (a, b) => add(a, neg(b)), inv = (x) => pow(x, MINUS), div = (a, b) => mul(a, inv(b));
    const negative = (x) => split(x.t === '+' ? x.a[0] : x)[0].n < 0;
    const R2 = sqrt(TWO), R3 = sqrt(N(3));
    const SIN = { 0: ZERO, 2: HALF, 3: mul(HALF, R2), 4: mul(HALF, R3), 6: ONE };   // twelfths of π
    const sinOf = (k) => { k = ((k % 24) + 24) % 24; const s = k >= 12 ? -1 : 1; k %= 12; if (k > 6) k = 12 - k; return SIN[k] && mul(N(s), SIN[k]); };
    const angle = (x) => { if (isN(x, 0)) return 0; const [n, r] = split(x); return same(r, PI) && 12 % n.d === 0 ? n.n * 12 / n.d : null; };
    function fn(f, x) {
        if (f === 'sqrt') return sqrt(x);
        if (f === 'exp') return pow(E, x);
        if (f === 'sec') return inv(fn('cos', x));
        if (f === 'csc') return inv(fn('sin', x));
        if (f === 'cot') return div(fn('cos', x), fn('sin', x));
        if (f === 'sinh') return mul(HALF, sub(pow(E, x), pow(E, neg(x))));
        if (f === 'cosh') return mul(HALF, add(pow(E, x), pow(E, neg(x))));
        if (f === 'log') return div(fn('ln', x), fn('ln', N(10)));
        const k = f === 'sin' || f === 'cos' || f === 'tan' ? angle(x) : null;
        if (k !== null) {
            const s = sinOf(k), c = sinOf(k + 6);
            if (f === 'sin' && s) return s; if (f === 'cos' && c) return c;
            if (f === 'tan' && s && c) return div(s, c);
        }
        if (f === 'ln') { if (isN(x, 1)) return ZERO; if (same(x, E)) return ONE; if (x.t === '^' && same(x.b, E)) return x.e; if (x.t === 'n' && x.n <= 0) throw new Error('log'); if (x.t === 'n' && x.n === 1) return neg(fn('ln', N(x.d))); }
        if (f === 'abs') { if (x.t === 'n') return N(Math.abs(x.n), x.d); if (x.t === '^' && x.e.t === 'n' && x.e.n % 2 === 0 && x.e.d === 1) return x; if (same(x, E) || same(x, PI) || (x.t === '^' && same(x.b, E))) return x; if (!free(x)) { const v = num(x); if (Number.isFinite(v)) return v < 0 ? neg(x) : x; } if (above(x)) return x; if (negative(x)) x = neg(x); return { t: 'f', f, x }; }
        if (['sin', 'tan', 'arctan', 'arcsin'].includes(f) && negative(x)) return neg(fn(f, neg(x)));
        if (f === 'cos' && negative(x)) return fn(f, neg(x));
        if (f === 'arctan') { if (isN(x, 0)) return ZERO; if (isN(x, 1)) return mul(N(1, 4), PI); if (same(x, R3)) return mul(N(1, 3), PI); if (same(x, mul(N(1, 3), R3))) return mul(N(1, 6), PI); }
        if (f === 'arcsin') for (const q of [0, 2, 3, 4, 6]) if (same(x, SIN[q])) return mul(N(q, 12), PI);
        if (f === 'arccos') return sub(mul(HALF, PI), fn('arcsin', x));
        return { t: 'f', f, x };
    }
    /** Surely more than zero: x²+1, eˣ+3, a root… (|…| is not needed) */
    const above = (x) => (x.t === 'n' ? x.n > 0 : x.t === 's' ? x.v === 'e' || x.v === 'π' : x.t === '+' ? x.a.every((y) => above(y) || even2(y)) && x.a.some(above) : x.t === '*' ? x.a.every(above) : x.t === '^' ? above(x.b) : false);
    const even2 = (y) => { const [n, r] = split(y); return n.n > 0 && factors(r).every((z) => above(z) || (z.t === '^' && z.e.t === 'n' && z.e.d === 1 && z.e.n % 2 === 0)); };
    const num = (x, at = 0) => {
        switch (x.t) {
            case 'n': return x.n / x.d;
            case 's': return x.v === 'e' ? Math.E : x.v === 'π' ? Math.PI : at;
            case '+': return x.a.reduce((t, y) => t + num(y, at), 0);
            case '*': return x.a.reduce((t, y) => t * num(y, at), 1);
            case '^': { const b = num(x.b, at), e = num(x.e, at); return b < 0 && x.e.t === 'n' && x.e.d % 2 === 1 ? (x.e.n % 2 ? -1 : 1) * (-b) ** e : b ** e; }
            default: { const v = num(x.x, at); return { ln: Math.log, arctan: Math.atan, arcsin: Math.asin, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan }[x.f](v); }
        }
    };
    /** x with every piece equal to `what` changed into `by`; powers of it too */
    function swap(x, what, by) {
        if (same(x, what)) return by;
        if (x.t === '^' && x.e.t === 'n' && x.e.d === 1) {
            if (same(x.b, what)) return pow(by, x.e);
            if (what.t === '^' && same(x.b, what.b) && what.e.t === 'n') { const r = timesN(x.e, N(what.e.d, what.e.n)); if (r.d === 1) return pow(by, r); }
        }
        if (what.t === '^' && x.t === '^' && same(x.b, what.b) && !isN(what.e)) { const r = div(x.e, what.e); if (r.t === 'n' && r.d === 1) return pow(by, r); }
        return x.t === 'n' || x.t === 's' ? x : x.t === '+' ? add(...x.a.map((y) => swap(y, what, by))) : x.t === '*' ? mul(...x.a.map((y) => swap(y, what, by))) : x.t === '^' ? pow(swap(x.b, what, by), swap(x.e, what, by)) : fn(x.f, swap(x.x, what, by));
    }
    function diff(x, v) {
        if (!has(x, v)) return ZERO;
        switch (x.t) {
            case 's': return ONE;
            case '+': return add(...x.a.map((y) => diff(y, v)));
            case '*': return add(...x.a.map((y, i) => mul(diff(y, v), ...x.a.filter((_, j) => j !== i))));
            case '^': return !has(x.e, v) ? mul(x.e, pow(x.b, sub(x.e, ONE)), diff(x.b, v)) : !has(x.b, v) ? mul(x, fn('ln', x.b), diff(x.e, v)) : mul(x, add(mul(diff(x.e, v), fn('ln', x.b)), mul(x.e, diff(x.b, v), inv(x.b))));
            default: { const u = x.x, d = diff(u, v); return mul(d, { sin: () => fn('cos', u), cos: () => neg(fn('sin', u)), tan: () => pow(fn('cos', u), N(-2)), ln: () => inv(u), arctan: () => inv(add(ONE, pow(u, TWO))), arcsin: () => inv(sqrt(sub(ONE, pow(u, TWO)))), abs: () => div(u, fn('abs', u)) }[x.f]()); }
        }
    }
    function expand(x) {
        if (x.t === '+') return add(...x.a.map(expand));
        if (x.t === '^' && x.e.t === 'n' && x.e.d === 1 && x.e.n > 1 && x.e.n <= 8 && x.b.t === '+') { let p = expand(x.b); const b = p; for (let i = 1; i < x.e.n; i++) p = times(p, b); return p; }
        if (x.t === '*') return x.a.map(expand).reduce(times);
        return x;
    }
    const terms = (x) => (x.t === '+' ? x.a : [x]), factors = (x) => (x.t === '*' ? x.a : [x]);
    const times = (a, b) => add(...terms(a).flatMap((p) => terms(b).map((q) => mul(p, q))));
    /** The coefficients [c0, c1, …] as fractions, or null when it is not a polynomial in v */
    function poly(x, v) {
        const out = [];
        for (const t of terms(expand(x))) {
            const [c, r] = split(t); let d = 0;
            if (same(r, S(v))) d = 1; else if (r.t === '^' && same(r.b, S(v)) && r.e.t === 'n' && r.e.d === 1 && r.e.n > 0) d = r.e.n; else if (!isN(r, 1)) return null;
            if (d > 12) return null;
            out[d] = c;
        }
        return Array.from(out, (c) => c || ZERO);
    }
    const unpoly = (p, v) => add(...p.map((c, i) => mul(c, pow(S(v), N(i)))));
    const at = (p, r) => p.reduceRight((t, c) => plusN(timesN(t, r), c), ZERO);
    function longDiv(a, b) { a = [...a]; const q = []; while (a.length >= b.length) { const k = timesN(a.at(-1), N(b.at(-1).d, b.at(-1).n)), s = a.length - b.length; q[s] = k; b.forEach((c, i) => { a[i + s] = plusN(a[i + s], timesN(timesN(MINUS, k), c)); }); a.pop(); } while (a.length && !a.at(-1).n) a.pop(); return [Array.from(q, (c) => c || ZERO), a]; }
    /** Polynomial -> { lead, roots: [[r, times]], rest } with fraction roots */
    function rootsOf(p) {
        const l = p.reduce((t, c) => t * c.d / gcd(t, c.d), 1); let q = p; const roots = [];
        const divs = (n) => { n = Math.abs(n); const o = []; for (let i = 1; i <= n && i <= 400; i++) if (n % i === 0) o.push(i); return o; };
        search: while (q.length > 1) {
            const c0 = q[0].n * l * 1 / q[0].d, m = q.map((c) => c.d).reduce((t, d) => t * d / gcd(t, d), 1), a = Math.round(q[0].n * m / q[0].d), b = Math.round(q.at(-1).n * m / q.at(-1).d);
            for (const n of c0 ? divs(a) : [0]) for (const d of c0 ? divs(b) : [1]) for (const s of [1, -1]) {
                const r = N(s * n, d); if (at(q, r).n) continue;
                const o = roots.find(([x]) => same(x, r)); if (o) o[1]++; else roots.push([r, 1]);
                q = longDiv(q, [timesN(MINUS, r), ONE])[0]; continue search;
            }
            break;
        }
        return { roots, rest: q };
    }

    /* ---------- the integral ---------- */
    const I = (f, v) => ({ t: 'I', f, v });
    const linear = (x, v) => { const p = poly2(x, v); return p && p.length === 2 ? p : null; };
    /** [c0, c1, c2] with coefficients that may hold π, e, √2… */
    function poly2(x, v) {
        const out = [];
        for (const t of terms(expand(x))) { const inn = factors(t).filter((y) => has(y, v)), c = mul(...factors(t).filter((y) => !has(y, v))); if (inn.length > 1) return null; const y = inn[0], d = !y ? 0 : same(y, S(v)) ? 1 : y.t === '^' && same(y.b, S(v)) && isN(y.e, 2) ? 2 : -1; if (d < 0) return null; out[d] = out[d] ? add(out[d], c) : c; }
        return Array.from(out, (c) => c || ZERO);
    }
    function table(f, v) {
        const x = S(v);
        if (same(f, x)) return [mul(HALF, pow(x, TWO)), 'power'];
        if (f.t === '^') {
            if (same(f.b, x) && !has(f.e, v)) return isN(f.e, -1) ? [fn('ln', fn('abs', x)), 'log'] : [div(pow(x, add(f.e, ONE)), add(f.e, ONE)), 'power'];
            if (same(f.e, x) && !has(f.b, v)) return same(f.b, E) ? [f, 'exp'] : [div(f, fn('ln', f.b)), 'expa'];
            if (isN(f.e, -2) && f.b.t === 'f' && same(f.b.x, x)) { if (f.b.f === 'cos') return [fn('tan', x), 'sec2']; if (f.b.f === 'sin') return [neg(div(fn('cos', x), fn('sin', x))), 'csc2']; }
            if (isN(f.e, -1) && f.b.t === 'f' && same(f.b.x, x)) { if (f.b.f === 'cos') return [fn('ln', fn('abs', add(inv(fn('cos', x)), fn('tan', x)))), 'sec']; if (f.b.f === 'sin') return [fn('ln', fn('abs', fn('tan', mul(HALF, x)))), 'csc']; }
            if (isN(f.e, -1) && same(f.b, add(ONE, pow(x, TWO)))) return [fn('arctan', x), 'arctan'];
            if (isN(f.e, -1, 2) && same(f.b, sub(ONE, pow(x, TWO)))) return [fn('arcsin', x), 'arcsin'];
            const q = isN(f.e, 1, 2) || isN(f.e, -1, 2) ? poly2(f.b, v) : null;
            if (q && q.length === 3 && isN(q[1], 0) && num(q[2]) && num(q[0])) {   // √(c ± ax²) and 1/√(c ± ax²)
                const [c, , a] = q;
                if (num(a) < 0 && num(c) > 0) { const k = sqrt(neg(a)), s = div(fn('arcsin', div(mul(k, x), sqrt(c))), k); return isN(f.e, -1, 2) ? [s, 'rootm'] : [add(mul(HALF, x, f), mul(HALF, c, s)), 'rootm2']; }
                if (num(a) > 0) { const k = sqrt(a), s = div(fn('ln', fn('abs', add(mul(k, x), sqrt(f.b)))), k); return isN(f.e, -1, 2) ? [s, 'rootp'] : [add(mul(HALF, x, f), mul(HALF, c, s)), 'rootp2']; }
            }
        }
        if (f.t === 'f' && same(f.x, x)) return { sin: [neg(fn('cos', x)), 'sin'], cos: [fn('sin', x), 'cos'], tan: [neg(fn('ln', fn('abs', fn('cos', x)))), 'tan'] }[f.f] || null;
        return null;
    }
    const NAMES = ['t', 's', 'w', 'z', 'q', 'r'];
    let work = 0;
    /** One integral: { k: the rule, f, v, F, p: what the rule used, rhs: what it became (with I nodes), kids } or null */
    function integ(f, v, deep = 0, no = '') {
        if (deep > 9 || ++work > 1500) return null;
        const x = S(v), node = (k, F, more) => ({ k, f, v, F: F.t === '+' ? add(...F.a.filter(free)) : F, p: {}, kids: [], ...more });   // a number left over goes into + c
        if (!has(f, v)) return node('constant', mul(f, x));
        const c = factors(f).filter((y) => !has(y, v)), body = factors(f).filter((y) => has(y, v));
        if (c.length) { const r = mul(...body), kid = integ(r, v, deep + 1, no); return kid && node('factor', times2(mul(...c), kid.F), { kids: [kid], rhs: { t: '*I', c: mul(...c), i: I(r, v) }, p: { c: mul(...c) } }); }
        if (f.t === '+') {
            const kids = []; for (const t of f.a) { const k = integ(t, v, deep + 1, no); if (!k) break; kids.push(k); }
            if (kids.length === f.a.length) return node('sum', add(...kids.map((k) => k.F)), { kids, rhs: { t: '+I', a: f.a.map((t) => I(t, v)) } });
        }
        const t0 = table(f, v); if (t0) return node('table', t0[0], { p: { rule: t0[1] } });
        const rewrite = (k, g, p = {}) => { if (same(g, f)) return null; const kid = integ(g, v, deep + 1, no); return kid && node(k, kid.F, { kids: [kid], rhs: I(g, v), p }); };
        return simpleExpand(f, v, rewrite) || substitute(f, v, deep, node, no, true) || rational(f, v, deep, node) || trig(f, v, rewrite) || overRoot(f, v, rewrite) || cycle(f, v, node) || parts(f, v, deep, node, no) || square(f, v, deep, node)
            || substitute(f, v, deep, node, no, false) || (() => { const g = expand(f); return g.t === '+' ? rewrite('expand', g) : null; })();
    }
    const times2 = (c, F) => (F.t === '+' ? add(...F.a.map((y) => mul(c, y))) : mul(c, F));
    /** Brackets that are quicker to open, and sums over a power of x */
    function simpleExpand(f, v, rewrite) {
        const g = expand(f); if (g.t !== '+' || same(g, f)) return null;
        const p = poly(f, v);
        if (p) return p.length <= 7 && !factors(f).some((y) => y.t === '^' && y.b.t === '+' && y.e.n > 3) ? rewrite('expand', g) : null;
        return factors(f).every((y) => same(y, S(v)) || (y.t === '^' && same(y.b, S(v)) && isN(y.e)) || y.t === '+' || (y.t === '^' && y.b.t === '+' && y.e.t === 'n' && y.e.d === 1 && y.e.n > 0 && y.e.n < 4)) && terms(g).every((t) => table(split(t)[1], v) || !has(t, v)) ? rewrite('split', g) : null;
    }
    function inside(x, v, out = new Map()) {
        if (!has(x, v) || x.t === 's') return out;
        if (x.t === '^') { if (x.b.t !== 's' || !has(x.b, v)) { if (has(x.b, v)) out.set(key(x.b), x.b); if (has(x.e, v)) { out.set(key(x.e), x.e); if (!has(x.b, v)) out.set(key(x), x); } } else if (x.e.t === 'n' && x.e.d === 1 && x.e.n > 1) out.set(key(x), x); else if (x.e.t === 'n' && x.e.d === 2) { const r = sqrt(x.b); out.set(key(r), r); } inside(x.b, v, out); inside(x.e, v, out); }
        else if (x.t === 'f') { out.set(key(x), x); out.set(key(x.x), x.x); inside(x.x, v, out); }
        else x.a.forEach((y) => { if (y.t === '+' && x.t === '*') out.set(key(y), y); inside(y, v, out); });
        return out;
    }
    const size = (x) => key(x).length;
    const odd = (f, y) => factors(f).some((z) => z.t === '^' && same(z.b, y) && z.e.t === 'n' && z.e.d === 1 && z.e.n > 1 && z.e.n % 2 === 1);
    function substitute(f, v, deep, node, no, clean) {
        const list = [...inside(f, v).values()].filter((u) => !same(u, S(v)) && u.t !== 'n' && key(u) !== no && !same(u, f) );
        for (const x2 of [...list]) if (x2.t === '^' && x2.b.t === 's' && x2.e.n > 2) for (let k = 2; k < x2.e.n; k++) if (x2.e.n % k === 0 || (x2.e.n + 1) % k === 0) list.push(pow(x2.b, N(k)));
        for (const y of [...list]) if (y.t === 'f' && (y.f === 'sin' || y.f === 'cos') && odd(f, y)) list.push(fn(y.f === 'sin' ? 'cos' : 'sin', y.x));   // sin³x: t = cos x
        list.sort((a, b) => (linear(a, v) ? 1 : 0) - (linear(b, v) ? 1 : 0) || size(b) - size(a));
        const T = S(NAMES.find((n) => n !== v && !has(f, n)));
        for (const u of list) {
            try {
                const du = diff(u, v); if (isN(du, 0)) continue;
                let q = mul(f, inv(du));
                if (u.t === 'f' && (u.f === 'sin' || u.f === 'cos')) q = even(q, u.f === 'sin' ? 'cos' : 'sin', u);
                q = swap(q, u, T);
                const line = linear(u, v);
                if (has(q, v) && !clean && line) q = swap(q, S(v), div(sub(T, line[0]), line[1]));
                if (has(q, v) && !clean && u.t === '^' && isN(u.e, 1, 2) && same(u.b, S(v))) q = swap(swap(mul(f, inv(du)), u, T), S(v), pow(T, TWO));   // t = √x
                if (has(q, v) || size(q) > size(f) + 60) continue;
                if (clean && line && !['^', 'f', '*'].includes(f.t)) continue;
                const kid = integ(q, T.v, deep + 1); if (!kid) continue;
                return node('subst', swap(kid.F, T, u), { kids: [kid], rhs: I(q, T.v), p: { t: T, u, du, line: !!line } });
            } catch (e) { /* a zero or a root of a negative number on the way: the next one */ }
        }
        return null;
    }
    /** even powers of sin (or cos) written with the other one */
    const even = (x, f, u) => {
        const other = fn(f, u.x), one = sub(ONE, pow(u, TWO));
        const go = (y) => (y.t === '^' && same(y.b, other) && y.e.t === 'n' && y.e.d === 1 && y.e.n % 2 === 0 ? pow(one, N(y.e.n / 2)) : y.t === '*' ? mul(...y.a.map(go)) : y.t === '+' ? add(...y.a.map(go)) : y);
        return go(x);
    };
    function trig(f, v, rewrite) {
        const fs = factors(f), isF = (y, n) => y.t === 'f' && y.f === n, base = (y) => (y.t === '^' && y.e.t === 'n' && y.e.d === 1 ? [y.b, y.e.n] : [y, 1]);
        if (fs.length === 1) {
            const [b, n] = base(f);
            if (isF(b, 'tan') && n >= 2) return rewrite('tan2', sub(mul(pow(b, N(n - 2)), pow(fn('cos', b.x), N(-2))), pow(b, N(n - 2))));
        }
        const all = fs.map(base);
        if (!all.every(([b, n]) => (isF(b, 'sin') || isF(b, 'cos')) && n > 0)) return null;
        if (all.every(([, n]) => n % 2 === 0)) {
            const half = ([b, n]) => pow(mul(HALF, (b.f === 'sin' ? sub : add)(ONE, fn('cos', times2(TWO, b.x)))), N(n / 2));
            return rewrite('half', expand(mul(...all.map(half))));
        }
        if (all.length === 2 && all.every(([, n]) => n === 1)) {
            const [a, b] = all.map(([y]) => y), s = add(a.x, b.x), d = sub(a.x, b.x);
            const g = a.f === 'cos' && b.f === 'cos' ? add(fn('cos', d), fn('cos', s)) : a.f === 'sin' && b.f === 'sin' ? sub(fn('cos', d), fn('cos', s)) : a.f === 'sin' ? add(fn('sin', s), fn('sin', d)) : sub(fn('sin', s), fn('sin', d));
            return rewrite('werner', times2(HALF, g));
        }
        return null;
    }
    /** x²/√q with q = ax² + c: x² = (q − c)/a */
    function overRoot(f, v, rewrite) {
        const fs = factors(f), r = fs.find((y) => y.t === '^' && isN(y.e, -1, 2)), q = r && poly2(r.b, v);
        if (fs.length !== 2 || !q || q.length !== 3 || !isN(q[1], 0) || !fs.some((y) => same(y, pow(S(v), TWO)))) return null;
        return rewrite('split', sub(div(sqrt(r.b), q[2]), mul(div(q[0], q[2]), r)));
    }
    /** e^(ax)·sin(bx): twice by parts, and the first integral comes back */
    function cycle(f, v, node) {
        const fs = factors(f); if (fs.length !== 2) return null;
        const e = fs.find((y) => y.t === '^' && same(y.b, E)), s = fs.find((y) => y.t === 'f' && (y.f === 'sin' || y.f === 'cos')); if (!e || !s) return null;
        const a = linear(e.e, v), b = linear(s.x, v); if (!a || !b) return null;
        const S1 = fn('sin', s.x), C1 = fn('cos', s.x), top = s.f === 'sin' ? sub(mul(a[1], S1), mul(b[1], C1)) : add(mul(a[1], C1), mul(b[1], S1));
        const V = div(e, a[1]), one = sub(mul(V, s), mul(div(diff(s, v), mul(a[1], a[1])), e)), k = neg(div(mul(b[1], b[1]), mul(a[1], a[1])));
        return node('cycle', div(mul(e, top), add(mul(a[1], a[1]), mul(b[1], b[1]))), { p: { one, k, i: I(f, v) } });
    }
    function parts(f, v, deep, node, no) {
        const fs = factors(f), kind = (y) => { const b = y.t === '^' && y.e.t === 'n' && y.e.d === 1 && y.e.n > 0 ? y.b : y; return b.t === 'f' && ['ln', 'arctan', 'arcsin'].includes(b.f) ? 3 : poly(y, v) ? 2 : 0; };
        const top = Math.max(...fs.map(kind)); if (!top) return null;
        const u = mul(...fs.filter((y) => kind(y) === top)), dv = mul(...fs.filter((y) => kind(y) !== top));
        if (top === 2 && (isN(dv, 1) || !factors(dv).every((y) => (y.t === '^' && !has(y.b, v)) || y.t === 'f' || (y.t === '^' && y.b.t === 'f')))) return null;
        const V = integ(dv, v, deep + 1, no); if (!V || inside(V.F, v).size > 12) return null;
        const du = diff(u, v), rest = expand(mul(V.F, du)), kid = integ(rest.t === '+' && size(rest) > size(mul(V.F, du)) * 2 ? mul(V.F, du) : rest, v, deep + 1, no); if (!kid) return null;
        return node('parts', sub(mul(u, V.F), kid.F), { kids: [kid], rhs: { t: '-I', a: mul(u, V.F), i: I(kid.f, v) }, p: { u, dv, V: V.F, du, how: isN(dv, 1) ? null : V } });
    }
    /** x² + 4x + 7 = (x+2)² + 3 under a root */
    function square(f, v, deep, node) {
        const r = factors(f).find((y) => y.t === '^' && y.e.t === 'n' && y.e.d === 2 && poly2(y.b, v) && poly2(y.b, v).length === 3 && !isN(poly2(y.b, v)[1], 0)); if (!r) return null;
        const q = poly2(r.b, v), h = div(q[1], mul(TWO, q[2])), T = S(NAMES.find((n) => n !== v)), u = add(S(v), h);
        const g = mul(...factors(f).map((y) => (y === r ? pow(add(mul(q[2], pow(T, TWO)), sub(q[0], mul(q[2], h, h))), r.e) : swap(y, S(v), sub(T, h))))), kid = integ(g, T.v, deep + 1);
        return kid && node('subst', swap(kid.F, T, u), { kids: [kid], rhs: I(g, T.v), p: { t: T, u, du: ONE, line: true, square: true } });
    }
    function rational(f, v, deep, node) {
        const down = [], up = [];
        for (const y of factors(f)) if (y.t === '^' && y.e.t === 'n' && y.e.d === 1 && y.e.n < 0) down.push(pow(y.b, N(-y.e.n))); else up.push(y);
        if (!down.length) return null;
        const Q = poly(mul(...down), v), P = poly(mul(...up), v); if (!P || !Q || Q.length < 2) return null;
        if (P.length >= Q.length) {
            const [q, r] = longDiv(P, Q), rest = r.length ? mul(unpoly(r, v), ...down.map(inv)) : ZERO, g = add(unpoly(q, v), rest), kid = integ(g, v, deep + 1);
            return kid && node('longdiv', kid.F, { kids: [kid], rhs: I(g, v), p: { q: unpoly(q, v), r: unpoly(r, v), d: unpoly(Q, v) } });
        }
        const lead = Q.at(-1), { roots, rest } = rootsOf(Q.map((c) => timesN(c, N(lead.d, lead.n)))), x = S(v);
        if (rest.length > 3) return null;
        if (!roots.length || (roots.length === 0 && rest.length === 3)) {
            if (Q.length !== 3) return null;
            // no fraction roots: (Bx + C) / (ax² + bx + c)
            const [c, b, a] = Q, C = P[0] || ZERO, B = P[1] || ZERO, q = unpoly(Q, v), D = sub(mul(N(4), a, c), mul(b, b)), k = sub(C, div(mul(B, b), mul(TWO, a)));
            const log = B.n ? mul(div(B, mul(TWO, a)), fn('ln', num(D) > 0 ? q : fn('abs', q))) : ZERO, line = add(mul(TWO, a, x), b);
            const last = num(D) > 0 ? div(mul(TWO, k, fn('arctan', div(line, sqrt(D)))), sqrt(D)) : div(mul(k, fn('ln', fn('abs', div(sub(line, sqrt(neg(D))), add(line, sqrt(neg(D))))))), sqrt(neg(D)));
            const arc = k.n === 0 || isN(k, 0);
            return node(num(D) > 0 ? 'arctanq' : 'logq', add(log, arc ? ZERO : last), { p: { q, d: D, log: B.n ? log : null, last: arc ? null : last, sq: num(D) > 0 && b.n ? [a, div(b, mul(TWO, a)), div(D, mul(N(4), a))] : null } });
        }
        // partial fractions: the unknown numerators from a linear system
        const cols = [], pieces = [];
        for (const [r, n] of roots) for (let i = 1; i <= n; i++) { pieces.push([pow(sub(x, r), N(-i)), ONE]); cols.push(pieces.at(-1)); }
        if (rest.length === 3) { const q = inv(unpoly(rest, v)); cols.push([q, x], [q, ONE]); }
        const full = unpoly(Q, v), m = cols.map(([d, n]) => poly(mulPoly(full, d, n, v), v)), size2 = Q.length - 1;
        const sys = Array.from({ length: size2 }, (_, i) => [...m.map((c) => c[i] || ZERO), P[i] || ZERO]);
        for (let i = 0; i < size2; i++) {
            const j = sys.findIndex((r, k) => k >= i && r[i].n); if (j < 0) return null; [sys[i], sys[j]] = [sys[j], sys[i]];
            const k = N(sys[i][i].d, sys[i][i].n); sys[i] = sys[i].map((c) => timesN(c, k));
            for (let r = 0; r < size2; r++) if (r !== i && sys[r][i].n) { const w = timesN(MINUS, sys[r][i]); sys[r] = sys[r].map((c, q) => plusN(c, timesN(w, sys[i][q]))); }
        }
        const val = sys.map((r) => r[size2]); let sum = cols.slice(0, pieces.length).map(([d], i) => mul(val[i], d));
        if (rest.length === 3) sum.push(mul(add(mul(val.at(-2), x), val.at(-1)), cols.at(-1)[0]));
        sum = sum.filter((y) => !isN(y, 0));
        if (sum.length < 2) return pieces.length === 1 && roots[0][1] === 1 ? null : null;
        const kids = sum.map((y) => integ(y, v, deep + 1)); if (kids.some((k) => !k)) return null;
        return node('fractions', add(...kids.map((k) => k.F)), { kids, rhs: { t: '+I', a: sum.map((y) => I(y, v)) }, p: { d: mul(lead, ...roots.map(([r, n]) => pow(sub(x, r), N(n))), ...(rest.length === 3 ? [unpoly(rest, v)] : [])), sum: { t: '+', a: sum } } });
    }
    /** full / d-part × n, divided exactly */
    function mulPoly(full, d, n, v) { const q = longDiv(poly(full, v), poly(pow(d, MINUS), v))[0]; return mul(expand(mul(unpoly(q, v), n))); }

    const POINTS = [0.137, 0.391, 0.613, 0.871, 1.27, 1.9, 2.63, 3.7, 5.3, -0.283, -0.577, -0.91, -1.63, -2.9, -4.7];
    /** How many points agree and how many do not, between two trees */
    function compare(a, b) {
        let yes = 0, off = 0;
        for (const p of POINTS) { const x = num(a, p), y = num(b, p); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; if (Math.abs(x - y) <= 1e-7 * (1 + Math.abs(x) + Math.abs(y))) yes++; else off++; }
        return { yes, off };
    }
    function solve(f, v = 'x') {
        work = 0;
        try {
            const r = integ(f, v); if (!r) return null;
            const c = compare(diff(r.F, v), f);
            return c.yes >= 2 && !c.off ? r : null;
        } catch (e) { return null; }
    }
    /** The number of an integral, without a formula: Simpson with smaller and smaller steps where it is needed */
    function area(f, a, b) {
        const g = (x) => num(f, x), go = (l, r, fl, fm, fr, whole, tol, d) => { const m = (l + r) / 2, p = g((l + m) / 2), q = g((m + r) / 2), left = (m - l) / 6 * (fl + 4 * p + fm), right = (r - m) / 6 * (fm + 4 * q + fr), e = left + right - whole; if (!Number.isFinite(e)) return NaN; return d <= 0 || Math.abs(e) < 15 * tol ? left + right + e / 15 : go(l, m, fl, p, fm, left, tol / 2, d - 1) + go(m, r, fm, q, fr, right, tol / 2, d - 1); };
        let sum = 0; const n = 24, w = (b - a) / n;
        for (let i = 0; i < n; i++) { let l = a + i * w, r = l + w; const e = w * 1e-9; if (!Number.isFinite(g(l))) l += e; if (!Number.isFinite(g(r))) r -= e; const fl = g(l), fm = g((l + r) / 2), fr = g(r); sum += go(l, r, fl, fm, fr, (r - l) / 6 * (fl + 4 * fm + fr), 1e-11 * (1 + Math.abs(fl) + Math.abs(fr)), 22); }
        return sum;
    }
    /** { value: tree or null, about: number, F: tree or null, kind: 'ok' | 'number' | 'none' }. 'none' = the function is not defined, or grows without end, between a and b */
    function definite(f, a, b, solved) {
        const [p, q] = [num(a), num(b)], s = solved === undefined ? solve(f) : solved, about = area(f, p, q);
        let value = null;
        if (s) try { value = expand(sub(swap(s.F, S('x'), b), swap(s.F, S('x'), a))); if (!Number.isFinite(num(value))) value = null; } catch (e) { value = null; }
        if (value && Number.isFinite(about) && Math.abs(num(value) - about) < 1e-5 * (1 + Math.abs(about))) return { value, about: num(value), F: s.F, kind: 'ok' };
        // an end where the function grows without end, or something that jumps in the middle: inside the two ends the formula must agree with the drawing
        const e = (q - p) * 1e-4, small = area(f, p + e, q - e), F = s && ((x) => num(s.F, x)), good = F && Math.abs(F(q - e) - F(p + e) - small) < 1e-6 * (1 + Math.abs(small));
        if (value && good) return { value, about: num(value), F: s.F, kind: 'ok' };
        const lim = good ? F(q - e * 1e-9) - F(p + e * 1e-9) : NaN, lim2 = good ? F(q - e * 1e-6) - F(p + e * 1e-6) : NaN;
        if (good && Math.abs(lim - lim2) < 1e-5 * (1 + Math.abs(lim))) return { value: null, about: +lim.toFixed(9), F: s.F, kind: 'number' };
        return !s && Number.isFinite(about) && Math.abs(small - about) < 1e-2 * (1 + Math.abs(about)) ? { value: null, about, F: null, kind: 'number' } : { value: null, about: NaN, F: s && s.F, kind: 'none' };
    }
    /** An antiderivative written by somebody -> { ok } or { why: 'derived' | 'factor' | 'sign' | 'no', by } */
    function check(answer, f) {
        const d = diff(answer, 'x'), c = compare(d, f);
        if (c.yes >= 3 && !c.off) return { ok: true };
        if (compare(answer, diff(f, 'x')).off === 0) return { why: 'derived' };
        const r = POINTS.map((p) => num(d, p) / num(f, p)).filter((x) => Number.isFinite(x) && x), k = r[0];
        if (r.length > 2 && r.every((x) => Math.abs(x - k) < 1e-6 * (1 + Math.abs(k)))) return Math.abs(k + 1) < 1e-6 ? { why: 'sign' } : { why: 'factor', by: k };
        return { why: 'no' };
    }

    /* ---------- reading ---------- */
    const FN = { sen: 'sin', sin: 'sin', cos: 'cos', tan: 'tan', tg: 'tan', cot: 'cot', cotg: 'cot', cotan: 'cot', ctg: 'cot', sec: 'sec', csc: 'csc', cosec: 'csc', ln: 'ln', log: 'ln', exp: 'exp', sqrt: 'sqrt', radice: 'sqrt', arcsin: 'arcsin', arcsen: 'arcsin', asin: 'arcsin', arccos: 'arccos', acos: 'arccos', arctan: 'arctan', arctg: 'arctan', atan: 'arctan', sinh: 'sinh', senh: 'sinh', cosh: 'cosh', abs: 'abs' };
    const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', words = Object.keys(FN).sort((a, b) => b.length - a.length);
    /** Text -> tree. Throws { message: 'empty' | 'sign' | 'open' | 'letter', at }. Any single letter that is not e is the variable */
    function parse(text, v = 'x') {
        let s = String(text).toLowerCase().replace(/[−–]/g, '-').replace(/[·×⋅]/g, '*').replace(/[÷:]/g, '/').replace(/\[|\{/g, '(').replace(/\]|\}/g, ')').replace(/(\d),(\d)/g, '$1.$2').replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)/g, (m) => '^(' + [...m].map((c) => (c === '⁻' ? '-' : SUP.indexOf(c))).join('') + ')').replace(/pi\b|π/g, 'π').replace(/√/g, 'sqrt');
        let i = 0; if (s.length > 300) throw Object.assign(new Error('sign'), { at: 300 });
        const bad = (m) => { throw Object.assign(new Error(m), { at: i }); }, skip = () => { while (s[i] === ' ') i++; }, peek = () => { skip(); return s[i]; };
        const word = () => { skip(); const w = words.find((q) => s.startsWith(q, i)); return w; };
        function sum() { let x = null; for (;;) { const c = peek(); let sign = 1; if (c === '+' || c === '-') { i++; sign = c === '-' ? -1 : 1; } else if (x) return x; const t = product(); x = x ? add(x, sign < 0 ? neg(t) : t) : sign < 0 ? neg(t) : t; } }
        function product() {
            let x = signed();
            for (;;) { const c = peek(); if (c === '*') { i++; x = mul(x, signed()); } else if (c === '/') { i++; x = div(x, signed()); } else if (c !== undefined && /[\da-zπ(|]/.test(c) && !(c === '|' && open)) x = mul(x, power()); else return x; }
        }
        const signed = () => { if (peek() === '-') { i++; return neg(signed()); } if (peek() === '+') i++; return power(); };
        function power() { const b = atom(); if (peek() === '^') { i++; return pow(b, peek() === '-' ? (i++, neg(power())) : power()); } return b; }
        let open = 0;
        function atom() {
            const c = peek(); if (c === undefined) bad('empty');
            if (/[\d.]/.test(c)) { const m = /^(\d*)(?:\.(\d+))?/.exec(s.slice(i)); if (!m[0]) bad('sign'); i += m[0].length; if (m[0].length > 12) bad('sign'); return N(+(m[1] + (m[2] || '')), 10 ** (m[2] || '').length); }
            if (c === '(') { i++; const was = open; open = 0; const x = sum(); open = was; if (peek() !== ')') bad('open'); i++; return x; }
            if (c === '|' && !open) { i++; open = 1; const x = sum(); if (peek() !== '|') bad('open'); i++; open = 0; return fn('abs', x); }
            const w = word();
            if (w) {
                i += w.length; let e = null;
                if (peek() === '^') { i++; e = peek() === '-' ? (i++, neg(atom())) : atom(); }   // sin²x
                let x; if (peek() === '(') x = atom(); else { x = power(); while (/[\da-zπ]/.test(peek() || '') && !word()) x = mul(x, power()); }   // sin 2x
                const y = fn(FN[w], x); return e ? pow(y, e) : y;
            }
            i++;
            if (c === 'e') return E; if (c === 'π') return PI; if (c === v) return S('x');
            i--; return bad(/[a-z]/.test(c) ? 'letter' : 'sign');
        }
        if (!s.trim()) bad('empty');
        const x = sum(); if (peek() !== undefined) bad(s[i] === ')' ? 'open' : 'sign');
        return x;
    }
    /** "∫ x² dx", "∫_0^1 …", "int(…)" -> { f, a, b, v } as texts */
    function read(text) {
        let s = String(text).trim().replace(/\\left|\\right|\\,|\\;|\\!|\$/g, '').replace(/\\int|integral[ei]?|∫/gi, '∫').replace(/\\d?frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '(($1)/($2))').replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)').replace(/\\(cdot|times)/g, '*').replace(/\\pi/g, 'π').replace(/\\([a-z]+)/g, '$1');
        let a = '', b = '';
        const lim = /^∫\s*_\s*(\{[^}]*\}|\([^)]*\)|-?[\wπ.]+)\s*\^\s*(\{[^}]*\}|\([^)]*\)|-?[\wπ.]+)/.exec(s);
        const bare = (x) => x.replace(/^[{(]|[})]$/g, '');
        if (lim) { a = bare(lim[1]); b = bare(lim[2]); s = s.slice(lim[0].length); }
        s = s.replace(/^∫/, '').trim();
        const d = /\s*[*·]?\s*d\s*([a-z])\s*$/.exec(s), v = d ? d[1] : (/(?:^|[^a-z])([xtyzu])(?![a-z])/i.exec(s) || [, 'x'])[1].toLowerCase();
        if (d) s = s.slice(0, d.index); else s = s.replace(new RegExp(`(\\bd${v}\\b)`), '1');   // "dx/x" too
        return { f: s.trim(), a, b, v };
    }

    /* ---------- writing: text, and MathML ---------- */
    /** The terms as they are written: 1 − x², not −x² + 1 */
    const order = (x) => (split(x.a[0])[0].n < 0 && x.a.length === 2 && split(x.a[1])[0].n > 0 ? [x.a[1], x.a[0]] : x.a);
    /** The parts over and under the line of a product */
    function overUnder(x) { const up = [], down = []; let turned = false; for (const y of factors(x)) { if (y.t === 'n') { if (Math.abs(y.n) !== 1) up.push(N(Math.abs(y.n))); if (y.d !== 1) down.push(N(y.d)); } else if (y.t === '^' && y.e.t === 'n' && y.e.n < 0) down.push(pow1(y.b, N(-y.e.n, y.e.d))); else up.push(y); } if (split(x)[0].n < 0) { const i = up.findIndex((y) => y.t === '+' && y.a.length === 2 && split(y.a[1])[0].n < 0); if (i >= 0) { up[i] = neg(up[i]); turned = true; } } return { minus: split(x)[0].n < 0 && !turned, up, down }; }
    const pow1 = (b, e) => (isN(e, 1) ? b : { t: '^', b, e });
    function str(x) {
        const br = (y) => (y.t === '+' ? `(${str(y)})` : str(y));
        if (x.t === 'I') return `∫ ${br(x.f)} d${x.v}`;
        if (x.t === '*I') return `${br(x.c)}·${str(x.i)}`; if (x.t === '-I') return `${str(x.a)} − ${str(x.i)}`;
        if (x.t === '+I') return x.a.map(str).join(' + ');
        if (x.t === 's') return x.v;
        if (x.t === 'n' && x.d === 1) return String(x.n).replace('-', '−');
        if (x.t === '+') return order(x).map((y, i) => { const m = split(y)[0].n < 0; return (i ? (m ? ' − ' : ' + ') : m ? '−' : '') + str(m ? neg(y) : y); }).join('');
        if (x.t === 'f') return x.f === 'abs' ? `|${str(x.x)}|` : `${x.f}${x.x.t === 'f' && x.x.f === 'abs' ? str(x.x) : `(${str(x.x)})`}`;
        if (x.t === '^' && !(x.e.t === 'n' && x.e.n < 0)) return isN(x.e, 1, 2) ? `√${x.b.t === 'n' || x.b.t === 's' ? str(x.b) : `(${str(x.b)})`}` : `${x.b.t === 's' || (x.b.t === 'n' && x.b.d === 1 && x.b.n > 0) || x.b.t === 'f' ? str(x.b) : `(${str(x.b)})`}^${(x.e.t === 'n' && x.e.d === 1) || x.e.t === 's' ? str(x.e) : `(${str(x.e)})`}`;
        const { minus, up, down } = overUnder(x), line = (l) => (l.length ? l.map((y, i) => (l.length > 1 || down.length ? br(y) : str(y))).join('·') : '1');
        return (minus ? '−' : '') + line(up) + (down.length ? '/' + (down.length > 1 ? `(${line(down)})` : line(down)) : '');
    }
    const ML = 'http://www.w3.org/1998/Math/MathML';
    const m = (tag, ...kids) => { const n = document.createElementNS(ML, tag); n.append(...kids); return n; };
    function draw(x) {
        const row = (...k) => (k.length === 1 ? k[0] : m('mrow', ...k)), op = (c) => { const n = m('mo', c); if (c === '−' || c === '+') n.setAttribute('form', 'infix'); return n; }, paren = (n) => m('mrow', m('mo', '('), n, m('mo', ')')), br = (y) => (y.t === '+' ? paren(draw(y)) : draw(y));
        const dx = (v) => { const s = m('mspace'); s.setAttribute('width', '.25em'); return [s, m('mi', 'd' + v)]; };
        if (Array.isArray(x)) return row(...x.map((y) => (typeof y === 'string' ? m(/^[=→±+−(),;·]+$/.test(y) ? 'mo' : 'mi', y) : draw(y))));
        if (x.t === 'I') { const s = m('mo', '∫'); return row(x.a ? (() => { const u = m('msubsup', s, draw(x.a), draw(x.b)); return u; })() : s, br(x.f), ...dx(x.v)); }
        if (x.t === '*I') { const minus = isN(x.c, -1); return row(minus ? op('−') : br(x.c), ...(minus ? [] : [op('·')]), draw(x.i)); } if (x.t === '-I') return row(draw(x.a), op('−'), draw(x.i));
        if (x.t === '+I') return row(...x.a.flatMap((y, i) => (i ? [op('+'), draw(y)] : [draw(y)])));
        if (x.t === 's') return m('mi', x.v);
        if (x.t === '+') return row(...order(x).flatMap((y, i) => { const neg1 = split(y)[0].n < 0, n = draw(neg1 ? neg(y) : y); if (!i) return neg1 ? [prefix(), n] : [n]; return [op(neg1 ? '−' : '+'), n]; }));
        if (x.t === 'f') { if (x.f === 'abs') return m('mrow', m('mo', '|'), draw(x.x), m('mo', '|')); return m('mrow', m('mi', x.f), x.x.t === 'f' && x.x.f === 'abs' ? draw(x.x) : paren(draw(x.x))); }
        if (x.t === '^' && !(x.e.t === 'n' && x.e.n < 0)) {
            if (isN(x.e, 1, 2)) return m('msqrt', draw(x.b));
            if (x.b.t === 'f' && x.b.f !== 'abs' && x.e.t === 'n' && x.e.d === 1) return m('mrow', m('msup', m('mi', x.b.f), draw(x.e)), paren(draw(x.b.x)));
            if (x.e.t === 'n' && x.e.d > 1 && x.e.n === 1) return m('mroot', draw(x.b), draw(N(x.e.d)));
            return m('msup', x.b.t === 's' || (x.b.t === 'n' && x.b.d === 1) ? draw(x.b) : paren(draw(x.b)), draw(x.e));
        }
        if (x.t === 'n' && x.d === 1) return x.n < 0 ? row(prefix(), m('mn', String(-x.n))) : m('mn', String(x.n));
        let { minus, up, down } = overUnder(x); const line = (l, alone) => (!l.length ? m('mn', '1') : l.length === 1 && alone ? draw(l[0]) : row(...l.flatMap((y, i) => (i && (y.t === 'n' || (y.t === '^' && y.b.t === 'n') || l[i - 1].t === 'f') ? [op('·'), br(y)] : i && (y.t === 'f' || (y.t === '^' && y.b.t === 'f')) ? [thin(), br(y)] : [br(y)]))));
        // −(1/2)·cos(x): a number stays a fraction of its own when what follows is long
        const lead = down.length === 1 && down[0].t === 'n' && up.some((y) => y.t !== 'n' && (y.t === 'f' || y.t === '+' || up.length > 2)) ? [m('mfrac', up[0].t === 'n' ? draw(up.shift()) : m('mn', '1'), draw(down.pop()))] : [];
        const body = down.length ? m('mfrac', line(up, true), line(down, true)) : line(up);
        return row(...(minus ? [prefix()] : []), ...lead, ...(lead.length ? [thin()] : []), body);
    }
    const thin = () => { const n = m('mspace'); n.setAttribute('width', '.17em'); return n; };
    const prefix = () => { const n = m('mo', '−'); n.setAttribute('form', 'prefix'); return n; };
    const math = (x, block) => { const n = m('math', draw(x)); if (block) n.setAttribute('display', 'block'); return n; };

    const api = { parse, read, solve, definite, area, check, diff, num, str, math, compare, make: { N, S, add, mul, pow, fn, div, sub, neg, I, E, PI } };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.VBIntegrali = api;
})();
