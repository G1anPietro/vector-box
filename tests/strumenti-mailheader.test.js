// tests/strumenti-mailheader.test.js — e-mail header analyser on real-looking Gmail, Outlook and mailing-list headers.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const m = require('../public/js/strumenti/mailheader.js');

const GMAIL = `Delivered-To: bob@example.org
Received: by 2002:a05:6a20:1234:b0:1d3:8a4e:c1f7 with SMTP id abc123csp1234567pzb;
        Tue, 3 Jun 2025 04:00:03 -0700 (PDT)
X-Google-Smtp-Source: AGHT+IHxyz
Received: by 2002:a17:90b:3a8f:b0:2ef:1234:5678 with SMTP id 98e67ed59e1d1-2ff5ed12345mr1234567a91.31.1748948403000;
        Tue, 03 Jun 2025 04:00:03 -0700 (PDT)
ARC-Seal: i=1; a=rsa-sha256; t=1748948403; cv=pass; d=google.com; s=arc-20240605; b=AbCd
ARC-Authentication-Results: i=1; mx.google.com;
       dkim=pass header.i=@gmail.com header.s=20230601 header.b=XyZ123;
       spf=pass (google.com: domain of alice@gmail.com designates 209.85.220.41 as permitted sender) smtp.mailfrom=alice@gmail.com;
       dmarc=pass (p=NONE sp=QUARANTINE dis=NONE) header.from=gmail.com
Return-Path: <alice@gmail.com>
Received: from mail-sor-f41.google.com (mail-sor-f41.google.com. [209.85.220.41])
        by mx.google.com with SMTPS id 41be03b00d2f7-b2c349abc12sor1234567a12.10.2025.06.03.04.00.02
        for <bob@example.org>
        (Google Transport Security);
        Tue, 03 Jun 2025 04:00:02 -0700 (PDT)
Received-SPF: pass (google.com: domain of alice@gmail.com designates 209.85.220.41 as permitted sender) client-ip=209.85.220.41;
Authentication-Results: mx.google.com;
       dkim=pass header.i=@gmail.com header.s=20230601 header.b=XyZ123;
       spf=pass (google.com: domain of alice@gmail.com designates 209.85.220.41 as permitted sender) smtp.mailfrom=alice@gmail.com;
       dmarc=pass (p=NONE sp=QUARANTINE dis=NONE) header.from=gmail.com
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed;
        d=gmail.com; s=20230601; t=1748948402; x=1749553202; darn=example.org;
        h=to:subject:message-id:date:from:mime-version:from:to:cc:subject
        :date:message-id:reply-to;
        bh=abc=; b=XyZ123
Received: by 2002:a05:6a10:7a9:b0:1234:5678:abcd with SMTP id j9csp1234pxr;
        Tue, 3 Jun 2025 04:00:01 -0700 (PDT)
MIME-Version: 1.0
From: Alice =?UTF-8?B?w4hyaWNh?= <alice@gmail.com>
Date: Tue, 3 Jun 2025 13:00:00 +0200
Message-ID: <CAL+abc123@mail.gmail.com>
Subject: =?UTF-8?Q?Caff=C3=A8_domani=3F?=
To: Bob <bob@example.org>
Content-Type: text/plain; charset="UTF-8"

body is ignored
From: ignored@example.com
`;

const OUTLOOK = `Received: from AM6PR01MB5678.eurprd01.prod.exchangelabs.com (2603:10a6:20b:12::a)
 by DB9PR01MB1234.eurprd01.prod.exchangelabs.com with HTTPS; Mon, 2 Jun 2025 09:00:05 +0000
Received: from DB9PR01MB1234.eurprd01.prod.exchangelabs.com (2603:10a6:10:2a::10) by
 AM6PR01MB5678.eurprd01.prod.exchangelabs.com (2603:10a6:20b:12::a) with Microsoft SMTP Server
 (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id 15.20.8769.31; Mon, 2 Jun 2025 09:00:04 +0000
Received: from DB1PEPF000509E1.eurprd03.prod.outlook.com (2603:10a6:10:2a:cafe::1) by DB9PR01MB1234.eurprd01.prod.exchangelabs.com
 (2603:10a6:10:2a::10) with Microsoft SMTP Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id 15.20.8769.31 via Frontend Transport; Mon, 2 Jun 2025 09:00:02 +0000
Received: from mail.contoso.com (203.0.113.25) by DB1PEPF000509E1.mail.protection.outlook.com (10.167.242.1) with Microsoft SMTP Server (version=TLS1_2, cipher=TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384) id 15.20.8769.31 via Frontend Transport; Mon, 2 Jun 2025 08:42:00 +0000
Received: from smtp.contoso.com (smtp.contoso.com [198.51.100.7]) by mail.contoso.com (Postfix) with ESMTPS id 4bC1xYz0 for <carol@fabrikam.example>; Mon, 2 Jun 2025 10:41:58 +0200 (CEST)
Authentication-Results: spf=pass (sender IP is 203.0.113.25) smtp.mailfrom=contoso.com; dkim=fail (body hash did not verify) header.d=contoso.com;dmarc=fail action=none header.from=contoso.com;compauth=fail reason=000
Received-SPF: Pass (protection.outlook.com: domain of contoso.com designates 203.0.113.25 as permitted sender) receiver=protection.outlook.com; client-ip=203.0.113.25; helo=mail.contoso.com;
X-MS-Exchange-Organization-SCL: 1
X-Microsoft-Antispam: BCL:0;
X-Forefront-Antispam-Report: CIP:203.0.113.25;CTRY:IT;LANG:en;SCL:1;SRV:;IPV:NLI;SFV:NSPM;H:mail.contoso.com;
X-Mailer: Microsoft Outlook 16.0
From: "Dave <dave@evil.example>" <dave@contoso.com>
To: carol@fabrikam.example
Subject: Invoice
Subject: Invoice again
Date: Mon, 2 Jun 2025 10:41:55 +0200
Reply-To: billing@other.example
Return-Path: <bounce@mailer.other.example>
Message-ID: <abc@contoso.com>
`;

const LIST = `Return-Path: <devel-bounces@lists.example.org>
Received: from lists.example.org (lists.example.org [192.0.2.10]) by mx.fabrikam.example (Postfix) with ESMTP id 1A2B3C for <carol@fabrikam.example>; Fri, 6 Jun 2025 12:20:10 +0000 (UTC)
Received: from localhost (localhost [127.0.0.1]) by lists.example.org (Postfix) with ESMTP id 9F8E7D; Fri, 6 Jun 2025 12:14:00 +0000 (UTC)
Received: from [2001:db8::25] (helo=mail.dev.example) by lists.example.org with esmtps (TLS1.3) tls TLS_AES_256_GCM_SHA384 (Exim 4.96) id 1uX8aB-000123-0P for devel@lists.example.org; Fri, 06 Jun 2025 12:13:58 +0000
Authentication-Results: mx.fabrikam.example; dkim=pass header.d=dev.example header.s=mail; spf=pass smtp.mailfrom=lists.example.org; dmarc=pass header.from=dev.example
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/simple; d=dev.example; s=mail; h=from:to:subject:date; bh=xx; b=yy
List-Id: Development list <devel.lists.example.org>
List-Unsubscribe: <mailto:devel-request@lists.example.org?subject=unsubscribe>, <https://lists.example.org/unsub/abc>
List-Unsubscribe-Post: List-Unsubscribe=One-Click
Precedence: list
X-Spam-Status: No, score=-1.9 required=5.0 tests=BAYES_00,DKIM_VALID autolearn=ham
X-Spam-Score: -1.9
X-Spam-Flag: NO
User-Agent: Mozilla Thunderbird
From: Dev <dev@dev.example>
To: devel@lists.example.org
Subject: [devel] release 2.0
Date: Fri, 6 Jun 2025 14:13:50 +0200
Message-ID: <1a2b@dev.example>
`;

test('parseHeaders unfolds, stops at the body and ignores junk', () => {
    const h = m.parseHeaders(GMAIL);
    assert.equal(h.filter((x) => x.name === 'Received').length, 4);
    assert.equal(h.find((x) => x.name === 'Subject').value, '=?UTF-8?Q?Caff=C3=A8_domani=3F?=');
    assert.ok(!h.some((x) => x.value.includes('ignored')));
    assert.match(h.find((x) => x.name === 'DKIM-Signature').value, /d=gmail\.com; s=20230601;.*bh=abc=; b=XyZ123$/);
    assert.deepEqual(m.parseHeaders('From x@y Mon Jan 1\r\nSubject: hi\r\n there\r\n\r\nbody'), [{ name: 'Subject', value: 'hi there' }]);
    assert.deepEqual(m.parseHeaders(''), []);
    assert.deepEqual(m.parseHeaders('just words'), []);
});
test('decodeWords: B, Q, charsets, adjacent words, plain text', () => {
    assert.equal(m.decodeWords('=?UTF-8?B?w4hyaWNh?='), 'Èrica');
    assert.equal(m.decodeWords('=?UTF-8?Q?Caff=C3=A8_domani=3F?='), 'Caffè domani?');
    assert.equal(m.decodeWords('=?ISO-8859-1?Q?Andr=E9?= <a@b>'), 'André <a@b>');
    assert.equal(m.decodeWords('=?utf-8?B?SGVsbG8g?= =?utf-8?B?V29ybGQ=?='), 'Hello World');
    assert.equal(m.decodeWords('=?UTF-8?B?8J+YgA==?='), '😀');
    assert.equal(m.decodeWords('Plain subject'), 'Plain subject');
    assert.equal(m.decodeWords('=?UTF-8?X?broken?='), '=?UTF-8?X?broken?=');
    assert.equal(m.decodeWords(null), '');
});
test('parseReceived: Gmail, Outlook, Postfix, Exim', () => {
    const g = m.parseReceived('Received: from mail-sor-f41.google.com (mail-sor-f41.google.com. [209.85.220.41]) by mx.google.com with SMTPS id 41be03b00d2f7-b2c349abc12sor1234567a12 for <bob@example.org> (Google Transport Security); Tue, 03 Jun 2025 04:00:02 -0700 (PDT)');
    assert.equal(g.from, 'mail-sor-f41.google.com'); assert.equal(g.ip, '209.85.220.41'); assert.equal(g.by, 'mx.google.com');
    assert.equal(g.protocol, 'SMTPS'); assert.equal(g.tls, true); assert.equal(g.for, 'bob@example.org');
    assert.equal(g.date.toISOString(), '2025-06-03T11:00:02.000Z');
    const o = m.parseReceived('from DB1PEPF000509E1.eurprd03.prod.outlook.com (2603:10a6:10:2a:cafe::1) by DB9PR01MB1234.eurprd01.prod.exchangelabs.com (2603:10a6:10:2a::10) with Microsoft SMTP Server (version=TLS1_3, cipher=TLS_AES_256_GCM_SHA384) id 15.20.8769.31 via Frontend Transport; Mon, 2 Jun 2025 09:00:02 +0000');
    assert.equal(o.ip, '2603:10a6:10:2a:cafe::1'); assert.equal(o.protocol, 'Microsoft'); assert.equal(o.tls, true); assert.equal(o.id, '15.20.8769.31'); assert.match(o.withFull, /Microsoft SMTP Server/);
    const p = m.parseReceived('from smtp.contoso.com (smtp.contoso.com [198.51.100.7]) by mail.contoso.com (Postfix) with ESMTP id 4bC1xYz0; Mon, 2 Jun 2025 10:41:58 +0200 (CEST)');
    assert.equal(p.ip, '198.51.100.7'); assert.equal(p.tls, false); assert.equal(p.date.toISOString(), '2025-06-02T08:41:58.000Z');
    const e = m.parseReceived('from [2001:db8::25] (helo=mail.dev.example) by lists.example.org with esmtps (TLS1.3) tls TLS_AES_256_GCM_SHA384 (Exim 4.96) id 1uX8aB-000123-0P; Fri, 06 Jun 2025 12:13:58 +0000');
    assert.equal(e.ip, '2001:db8::25'); assert.equal(e.tls, true);
    const x = m.parseReceived('by 2002:a05:6a20:1234 with SMTP id abc123csp1; Tue, 3 Jun 2025 04:00:03 -0700 (PDT)');
    assert.equal(x.from, ''); assert.equal(x.by, '2002:a05:6a20:1234'); assert.equal(x.ip, null);
    assert.equal(m.parseReceived('garbage').date, null);
});
test('parseDate handles zones, comments and two-digit years', () => {
    assert.equal(m.parseDate('Tue, 3 Jun 2025 13:00:00 +0200').toISOString(), '2025-06-03T11:00:00.000Z');
    assert.equal(m.parseDate('3 Jun 2025 04:00:03 -0700 (PDT)').toISOString(), '2025-06-03T11:00:03.000Z');
    assert.equal(m.parseDate('Mon, 02 Jun 25 09:00 GMT').toISOString(), '2025-06-02T09:00:00.000Z');
    assert.equal(m.parseDate('Mon, 2 Jun 2025 09:00:00 EST').toISOString(), '2025-06-02T14:00:00.000Z');
    assert.equal(m.parseDate('nonsense'), null);
});
test('parseAuthResults: Gmail style, Outlook style without authserv, ARC instance', () => {
    const g = m.parseAuthResults('mx.google.com; dkim=pass header.i=@gmail.com header.s=20230601 header.b=XyZ123; spf=pass (google.com: domain of alice@gmail.com designates 209.85.220.41 as permitted sender) smtp.mailfrom=alice@gmail.com; dmarc=pass (p=NONE sp=QUARANTINE dis=NONE) header.from=gmail.com');
    assert.equal(g.authserv, 'mx.google.com'); assert.equal(g.results.length, 3);
    assert.deepEqual(g.results.map((r) => [r.method, r.result, r.domain]), [['dkim', 'pass', 'gmail.com'], ['spf', 'pass', 'gmail.com'], ['dmarc', 'pass', 'gmail.com']]);
    assert.equal(g.results[0].selector, '20230601');
    assert.match(g.results[1].comment, /designates 209\.85\.220\.41/);
    const o = m.parseAuthResults('spf=pass (sender IP is 203.0.113.25) smtp.mailfrom=contoso.com; dkim=fail (body hash did not verify) header.d=contoso.com;dmarc=fail action=none header.from=contoso.com;compauth=fail reason=000');
    assert.equal(o.authserv, ''); assert.deepEqual(o.results.map((r) => r.method + '=' + r.result), ['spf=pass', 'dkim=fail', 'dmarc=fail', 'compauth=fail']);
    assert.equal(o.results[1].comment, 'body hash did not verify');
    const a = m.parseAuthResults('i=2; mx.example.net; arc=pass smtp.remote-ip=1.2.3.4; dkim=none');
    assert.equal(a.instance, 2); assert.equal(a.authserv, 'mx.example.net'); assert.equal(a.results[1].result, 'none');
    assert.deepEqual(m.parseAuthResults('').results, []);
});
test('Gmail message: summary, hops in order, decoded names, authentication', () => {
    const a = m.analyse(GMAIL, 'en');
    assert.equal(a.ok, true);
    assert.equal(a.summary.from, 'Alice Èrica <alice@gmail.com>');
    assert.equal(a.summary.subject, 'Caffè domani?');
    assert.equal(a.summary.messageId, '<CAL+abc123@mail.gmail.com>');
    assert.equal(a.hops.length, 4);
    assert.equal(a.hops[0].date, '2025-06-03T11:00:01.000Z'); // oldest first
    assert.equal(a.hops[3].date, '2025-06-03T11:00:03.000Z');
    assert.equal(a.hops[1].from, 'mail-sor-f41.google.com');
    assert.equal(a.hops[1].delay, 1);
    assert.equal(a.totalSec, 2);
    const ar = a.auth.find((x) => x.header === 'Authentication-Results');
    assert.deepEqual(ar.results.map((r) => r.result), ['pass', 'pass', 'pass']);
    assert.equal(a.auth.find((x) => x.header === 'ARC-Authentication-Results').instance, 1);
    assert.equal(a.receivedSpf[0].result, 'pass');
    assert.deepEqual(a.dkim[0], { d: 'gmail.com', s: '20230601', a: 'rsa-sha256', c: 'relaxed/relaxed', h: a.dkim[0].h, t: '1748948402', i: '' });
    assert.equal(a.alignment.spf.level, 'ok');
    assert.equal(a.alignment.dkimVs[0].level, 'ok');
    assert.deepEqual(a.oddities, []);
    assert.equal(a.mailer[0].name, 'X-Google-Smtp-Source');
});
test('Outlook message: skew, delay, failures, oddities', () => {
    const a = m.analyse(OUTLOOK, 'en');
    assert.equal(a.hops.length, 5);
    assert.equal(a.hops[0].ip, '198.51.100.7');
    assert.equal(a.hops[1].delay, 2);
    assert.equal(a.hops[2].delay, 1082);
    assert.equal(a.hops[2].warn, 'slow');
    assert.equal(a.hops[2].delayText, '18 min 2 s');
    assert.equal(a.hops[3].protocol, 'Microsoft');
    assert.equal(a.hops[3].tls, true);
    assert.equal(a.totalSec, 1087);
    const r = Object.fromEntries(a.auth[0].results.map((x) => [x.method, x.result]));
    assert.deepEqual(r, { spf: 'pass', dkim: 'fail', dmarc: 'fail', compauth: 'fail' });
    assert.equal(a.auth[0].results[1].text, 'Failed.');
    assert.equal(a.receivedSpf[0].result, 'pass');
    const odd = a.oddities.join('\n');
    assert.match(odd, /Subject header appears 2 times/);
    assert.match(odd, /Reply-To \(billing@other\.example\) differs from From \(dave@contoso\.com\)/);
    assert.match(odd, /Return-Path \(mailer\.other\.example\) is on a different domain than From \(contoso\.com\)/);
    assert.match(odd, /display name contains an address \(dave@evil\.example\)/);
    assert.match(odd, /Delay of 18 min 2 s/);
    assert.match(odd, /No DKIM-Signature/);
    assert.deepEqual(a.spam.map((x) => x.name), ['X-MS-Exchange-Organization-SCL', 'X-Microsoft-Antispam', 'X-Forefront-Antispam-Report']);
    assert.equal(a.mailer[0].value, 'Microsoft Outlook 16.0');
    const it = m.analyse(OUTLOOK, 'it').oddities.join('\n');
    assert.match(it, /compare 2 volte/);
    assert.match(it, /Ritardo di 18 min 2 s/);
});
test('mailing list message: relaxed alignment, list headers, spam table, IPv6', () => {
    const a = m.analyse(LIST, 'en');
    assert.equal(a.hops.length, 3);
    assert.equal(a.hops[0].ip, '2001:db8::25');
    assert.equal(a.hops[0].tls, true);
    assert.equal(a.hops[2].by, 'mx.fabrikam.example');
    assert.equal(a.hops[2].delay, 370);
    assert.equal(a.hops[2].warn, 'slow');
    assert.equal(a.alignment.spf.level, 'bad'); // lists.example.org vs dev.example
    assert.equal(a.alignment.dkimVs[0].level, 'ok');
    assert.deepEqual({ d: a.dkim[0].d, s: a.dkim[0].s, a: a.dkim[0].a, c: a.dkim[0].c }, { d: 'dev.example', s: 'mail', a: 'rsa-sha256', c: 'relaxed/simple' });
    assert.match(a.listUnsub.unsubscribe, /mailto:devel-request@lists\.example\.org/);
    assert.equal(a.listUnsub.post, 'List-Unsubscribe=One-Click');
    assert.equal(a.listUnsub.id, 'Development list <devel.lists.example.org>');
    assert.deepEqual(a.spam.map((x) => x.name), ['X-Spam-Status', 'X-Spam-Score', 'X-Spam-Flag']);
    assert.equal(a.mailer[0].value, 'Mozilla Thunderbird');
    assert.ok(a.oddities.some((x) => /Return-Path/.test(x)));
});
test('clock skew, missing headers and empty input', () => {
    const raw = `Received: from a.example (a.example [192.0.2.1]) by b.example with ESMTP; Mon, 2 Jun 2025 10:00:00 +0000
Received: from b.example (b.example [192.0.2.2]) by c.example with ESMTP; Mon, 2 Jun 2025 11:00:00 +0000
Subject: x
`;
    const a = m.analyse(raw, 'en');
    assert.equal(a.hops[1].warn, 'skew');
    assert.equal(a.hops[1].delay, -3600);
    const odd = a.oddities.join('\n');
    assert.match(odd, /From header is missing/); assert.match(odd, /Date header is missing/); assert.match(odd, /Message-ID header is missing/); assert.match(odd, /Clock skew/);
    assert.equal(m.analyse('', 'en').ok, false);
    assert.equal(m.analyse('hello world', 'en').ok, false);
    assert.match(m.analyse('Subject: hi', 'en').oddities.join('\n'), /No Received headers/);
});
test('orgDomain and parseAddress', () => {
    assert.equal(m.orgDomain('mail.example.co.uk'), 'example.co.uk');
    assert.equal(m.orgDomain('a.b.example.com'), 'example.com');
    assert.equal(m.orgDomain('example.org'), 'example.org');
    assert.deepEqual(m.parseAddress('"Doe, John" <John@Example.com>'), { name: 'Doe, John', addr: 'john@example.com' });
    assert.deepEqual(m.parseAddress('bob@example.org'), { name: '', addr: 'bob@example.org' });
});
test('toText gives a plain summary', () => {
    const t = m.toText(m.analyse(LIST, 'en'), 'en');
    assert.match(t, /^From: Dev <dev@dev\.example>/);
    assert.match(t, /1\. \[2001:db8::25\]|1\. \S+ \[2001:db8::25\]/);
    assert.match(t, /Authentication-Results dkim=pass dev\.example s=mail/);
});

test('parseReceived: the address in (...) wins over the [..] the client claimed in HELO', () => {
    const r = m.parseReceived('Received: from [10.0.0.5] (unknown [203.0.113.7]) by mx.example.org with SMTPSA id z9; Mon, 30 Nov 2026 09:59:58 -0800');
    assert.equal(r.ip, '203.0.113.7');
});

test('a very long From line without <...> does not block the page; plain addresses are still found', () => {
    const from = Date.now();
    m.analyse('From: ' + 'a.'.repeat(60000));
    assert.ok(Date.now() - from < 1000);
    assert.equal(m.parseAddress('  Ada, ada@example.org (home)').addr, 'ada@example.org');
    assert.equal(m.parseAddress('bob@example.org').addr, 'bob@example.org');
});
