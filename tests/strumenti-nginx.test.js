const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync, spawnSync } = require('child_process');
const { generate } = require('../public/js/strumenti/nginx.js');

const base = { domains: 'example.com', root: '/var/www/example.com/html' };
const gen = (o) => generate(Object.assign({}, base, o));
function structural(txt) {
    let depth = 0;
    for (const raw of txt.split('\n')) {
        const l = raw.trim(); if (!l || l.startsWith('#')) continue;
        assert.match(l, /[;{}]$/, 'bad line end: ' + l);
        depth += (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length;
        assert.ok(depth >= 0, 'negative depth at ' + l);
    }
    assert.strictEqual(depth, 0);
}
const all = [['static', {}], ['spa', {}], ['php', {}], ['php', { phpPass: '127.0.0.1:9000' }], ['proxy', { websocket: true, rate: true }], ['redirect', { redirectUrl: 'https://example.org/x' }]];

test('every type, https on and off, is structurally valid', () => {
    for (const [type, extra] of all) for (const https of [true, false]) for (const www of ['none', 'bare', 'www']) {
        const r = gen(Object.assign({ type, https, www, hsts: true, csp: true, rate: true }, extra));
        assert.ok(r.ok, JSON.stringify(r.errors)); structural(r.main); if (r.http) structural(r.http);
    }
});
test('static / spa / php / proxy / redirect content', () => {
    assert.match(gen({ type: 'static' }).main, /try_files \$uri \$uri\/ =404;/);
    assert.match(gen({ type: 'spa' }).main, /try_files \$uri \$uri\/ \/index\.html;/);
    assert.match(gen({ type: 'php' }).main, /fastcgi_pass unix:\/run\/php\/php8\.3-fpm\.sock;/);
    assert.match(gen({ type: 'php', phpPass: '127.0.0.1:9000' }).main, /fastcgi_pass 127\.0\.0\.1:9000;/);
    const p = gen({ type: 'proxy', upstream: '10.0.0.5:8080', websocket: true });
    assert.match(p.main, /proxy_pass http:\/\/10\.0\.0\.5:8080;/); assert.match(p.main, /X-Forwarded-Proto \$scheme/); assert.match(p.main, /\$connection_upgrade/);
    assert.match(p.http, /map \$http_upgrade \$connection_upgrade/);
    assert.match(gen({ type: 'redirect', redirectUrl: 'https://example.org' }).main, /return 301 https:\/\/example\.org\$request_uri;/);
});
test('https: port 80 redirect keeps acme, certs use first domain', () => {
    const r = gen({ domains: 'a.example.com b.example.com' });
    assert.match(r.main, /location \^~ \/\.well-known\/acme-challenge\//); assert.match(r.main, /return 301 https:\/\/\$host\$request_uri;/);
    assert.match(r.main, /\/etc\/letsencrypt\/live\/a\.example\.com\/fullchain\.pem/); assert.match(r.commands, /certbot certonly --nginx -d a\.example\.com -d b\.example\.com/);
    const n = gen({ https: false }); assert.doesNotMatch(n.main, /ssl|443|letsencrypt/); assert.doesNotMatch(n.commands, /certbot/);
});
test('www redirect both ways', () => {
    assert.match(gen({ www: 'bare' }).main, /server_name www\.example\.com;\s+ssl_certificate[\s\S]*return 301 https:\/\/example\.com\$request_uri;/);
    assert.match(gen({ www: 'www', https: false }).main, /return 301 http:\/\/www\.example\.com\$request_uri;/);
    assert.ok(!gen({ domains: 'www.example.com', www: 'bare' }).ok);
});
test('http2 version switch', () => {
    const n = gen({ nginxVer: 'new' }).main, o = gen({ nginxVer: 'old' }).main;
    assert.match(n, /http2 on;/); assert.doesNotMatch(n, /ssl http2;/);
    assert.match(o, /listen 443 ssl http2;/); assert.doesNotMatch(o, /http2 on;/);
    assert.doesNotMatch(gen({ http2: false }).main, /http2/);
});
test('optional blocks follow the options', () => {
    const r = gen({ hsts: true, csp: true, rate: true, ipv6: false, accessLog: '/var/log/nginx/a.log', errorLog: '/var/log/nginx/e.log' });
    assert.match(r.main, /Strict-Transport-Security/); assert.match(r.main, /Content-Security-Policy/); assert.match(r.main, /limit_req zone=rl_example_com/);
    assert.match(r.http, /limit_req_zone/); assert.doesNotMatch(r.main, /\[::\]/); assert.match(r.main, /access_log \/var\/log\/nginx\/a\.log;/);
    const q = gen({ hsts: false, csp: false, headers: false, gzip: false, cache: false, denyDot: false });
    assert.doesNotMatch(q.main, /add_header|gzip|expires|deny all/);
});
test('injection attempts never reach the output', () => {
    const evil = [
        { domains: 'example.com; } server { listen 1;' }, { domains: 'example.com\nserver_name evil.com' }, { domains: 'exa"mple.com' }, { domains: 'bücher.de' }, { domains: 'a.com{' },
        { root: '/var/www/x;\nroot /etc' }, { root: '/var/www/../etc' }, { root: '/var/www/$x' }, { root: '/var/www/a b' }, { root: "/var/www/a'b" }, { root: '/x\n}' },
        { type: 'proxy', upstream: '127.0.0.1:3000; }' }, { type: 'proxy', upstream: '127.0.0.1:99999' }, { type: 'proxy', upstream: 'a b:80' },
        { type: 'php', phpPass: '/run/x.sock;\nfoo' }, { type: 'redirect', redirectUrl: 'javascript:alert(1)' }, { type: 'redirect', redirectUrl: 'https://a.com/;}' }, { type: 'redirect', redirectUrl: 'https://a.com/\nx' },
        { maxBody: '10m; }' }, { accessLog: '/var/log/a.log;\nx' }, { errorLog: '/var/log/"a' }];
    for (const e of evil) {
        const r = gen(e); assert.ok(!r.ok, JSON.stringify(e)); assert.ok(r.errors.length > 0); assert.doesNotMatch(r.main, /server \{|listen 1|evil\.com/); assert.strictEqual(r.http, '');
    }
    const r = gen({ domains: 'example.com; } server { listen 1;' }); assert.ok(!r.main.includes('listen 1;'));
    assert.ok(gen({ domains: 'x.com', lang: 'it', root: '' }).errors[0].msg.includes('Obbligatorio'));
});
test('nginx -t on generated files when nginx is installed', (t) => {
    if (spawnSync('which', ['nginx']).status !== 0) return t.skip('nginx not installed');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ngx-'));
    const r = gen({ type: 'proxy', https: false, websocket: true, rate: true, accessLog: path.join(dir, 'a.log'), errorLog: path.join(dir, 'e.log') });
    const conf = `pid ${dir}/n.pid; error_log ${dir}/main.log; events {} http { access_log off; client_body_temp_path ${dir}; proxy_temp_path ${dir}; fastcgi_temp_path ${dir}; uwsgi_temp_path ${dir}; scgi_temp_path ${dir};\n${r.http}\n${r.main.replace(/(listen (?:\[::\]:)?)80\b/g, '$118080')}\n}`;   // a port that needs no root: nginx -t opens it
    fs.writeFileSync(dir + '/nginx.conf', conf);
    execFileSync('nginx', ['-t', '-c', dir + '/nginx.conf', '-p', dir]);
});
