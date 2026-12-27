<?php
// public/api/spese.php — "Split the costs" (pages/spese.html, js/spese.js). No account: whoever has the link reads and writes, only who made
// the group has the token that deletes it. Money is whole cents; who owes whom is worked out in the page (Spese.settle).
// Every expense is a row of its own with its version: two phones can add at the same moment, and nobody overwrites a change they have not seen.
//   GET  ?id=<id>[&rev=<n>]                                    the group, or {same: true} when nothing changed since that rev
//   POST {action:'create', name, currency, people:[name…]}     -> {id, token} + the group
//   POST {action:'add', id, item:{id, what, cents, by, for:[…]}}      the id is made by the page: sent twice, it counts once
//   POST {action:'pay', id, rev, item:{id, cents, by, for:[one]}}     a debt paid; refused if the group has changed since rev
//   POST {action:'edit', id, item:{…, v}} | {action:'remove', id, item:{id, v}}
//   POST {action:'person', id, name[, person]} (add or rename) | {action:'person_off', id, person} (only if no expense names them)
//   POST {action:'delete', id, token}
require_once __DIR__ . '/link_lib.php';

const SPESE_CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'RON'];   // all with two decimals
const SPESE_MAX_PEOPLE = 30;
const SPESE_MAX_ITEMS = 500;
const SPESE_MAX_CENTS = 100000000;   // a million

function speseGroup(PDO $db, $id): array {
    $g = linkRow($db, 'spese_groups', $id);
    $g['people'] = json_decode($g['people'], true);
    $g['expires_at'] = (int)$g['changed_at'] + retentionDays('SPESE') * 86400;
    if ($g['expires_at'] <= time()) throw linkGone();
    return $g;
}
function speseView(PDO $db, $id): array {
    $g = speseGroup($db, $id);
    $st = $db->prepare('SELECT id, what, cents, paid_by AS "by", paid_for AS "for", pay, v, created_at AS at FROM spese_items WHERE group_id = :g ORDER BY rowid DESC');
    $st->execute([':g' => $g['id']]);
    $items = array_map(fn($i) => ['for' => json_decode($i['for'], true), 'pay' => (bool)$i['pay']] + $i, $st->fetchAll());
    return ['id' => $g['id'], 'name' => $g['name'], 'currency' => $g['currency'], 'people' => $g['people'], 'items' => $items, 'rev' => (int)$g['rev'], 'expires_at' => $g['expires_at']];
}
function speseChanged(): LinkRefused { return new LinkRefused('changed', 'Somebody has just changed this', 409); }

/** The fields of an expense, checked against the people who are in the group now. */
function speseItem(array $g, array $i, bool $pay): array {
    $ids = array_column($g['people'], 0);
    $for = is_array($i['for'] ?? null) ? array_values(array_unique($i['for'], SORT_REGULAR)) : [];
    if (!is_int($i['cents'] ?? null) || $i['cents'] < 1 || $i['cents'] > SPESE_MAX_CENTS) throw new LinkRefused('bad_amount', 'Invalid amount');
    if (!$for || count($for) > SPESE_MAX_PEOPLE || array_filter([$i['by'] ?? null, ...$for], fn($p) => !is_int($p))) throw new LinkRefused('bad_input', 'Who paid, and for whom?');
    if (array_diff([$i['by'], ...$for], $ids)) throw speseChanged();   // somebody took that person off meanwhile
    if ($pay && (count($for) !== 1 || $for[0] === $i['by'])) throw new LinkRefused('bad_input', 'A payment goes from one person to another');
    sort($for);
    return [':w' => $pay ? '' : linkText($i['what'] ?? null, 60), ':c' => $i['cents'], ':b' => $i['by'], ':f' => json_encode($for)];
}

function spesePost(PDO $db, string $action, array $in): ?array {
    if ($action === 'create') {
        $name = linkText($in['name'] ?? null, 40);
        $people = [];
        foreach (is_array($in['people'] ?? null) ? array_slice($in['people'], 0, SPESE_MAX_PEOPLE + 1) : [] as $p) {
            $p = linkText($p);
            if (isset($people[spiaNameKey($p)])) throw new LinkRefused('name_taken', 'Two people have the same name', 409);
            $people[spiaNameKey($p)] = [count($people) + 1, $p];
        }
        if (count($people) < 2 || count($people) > SPESE_MAX_PEOPLE || !in_array($in['currency'] ?? null, SPESE_CURRENCIES, true)) throw new LinkRefused('bad_input', 'From 2 to 30 people');
        linkLimit('spese_create', 20, 3600);
        [$id, $token] = [linkCode(), linkCode()];
        $db->prepare('INSERT INTO spese_groups (id, token_hash, name, currency, people, changed_at) VALUES (:id, :t, :n, :c, :p, :at)')
           ->execute([':id' => $id, ':t' => hash('sha256', $token), ':n' => $name, ':c' => $in['currency'], ':p' => json_encode(array_values($people)), ':at' => time()]);
        return ['token' => $token] + speseView($db, $id);
    }
    if (!in_array($action, ['add', 'pay', 'edit', 'remove', 'person', 'person_off', 'delete'], true)) return null;

    linkLimit('spese_write', 300, 600);
    return linkWrite($db, function () use ($db, $action, $in) {
        $g = speseGroup($db, $in['id'] ?? null);
        $key = [':g' => $g['id']];
        if ($action === 'delete') {
            linkOwner($g['token_hash'], $in['token'] ?? null);
            $db->prepare('DELETE FROM spese_items WHERE group_id = :g')->execute($key);
            $db->prepare('DELETE FROM spese_groups WHERE id = :g')->execute($key);
            return [];
        }
        if ($action === 'person' || $action === 'person_off') {
            $people = array_column($g['people'], 1, 0);
            $who = $in['person'] ?? null;
            if ($who !== null && (!is_int($who) || !isset($people[$who]))) throw speseChanged();
            if ($action === 'person') {
                $name = linkText($in['name'] ?? null);
                foreach ($people as $n => $p) if ($n !== $who && spiaNameKey($p) === spiaNameKey($name)) throw new LinkRefused('name_taken', 'This name is already there', 409);
                if ($who === null && count($people) >= SPESE_MAX_PEOPLE) throw new LinkRefused('full', 'Too many people', 409);
                $people[$who ?? max(array_keys($people)) + 1] = $name;
            } else {
                $st = $db->prepare('SELECT COUNT(*) FROM spese_items WHERE group_id = :g AND (paid_by = :p OR EXISTS (SELECT 1 FROM json_each(paid_for) WHERE value = CAST(:p AS INTEGER)))');
                $st->execute($key + [':p' => $who]);
                $used = (int)$st->fetchColumn();
                $st->closeCursor();
                if ($who === null || $used) throw new LinkRefused('in_use', 'Some expenses are about this person', 409);
                if (count($people) <= 2) throw new LinkRefused('bad_input', 'At least two people');
                unset($people[$who]);
            }
            $db->prepare('UPDATE spese_groups SET people = :p WHERE id = :g')->execute($key + [':p' => json_encode(array_map(null, array_keys($people), array_values($people)))]);
        } else {
            $i = is_array($in['item'] ?? null) ? $in['item'] : [];
            if (!linkIsCode($i['id'] ?? null)) throw new LinkRefused('bad_input', 'Invalid expense');
            $one = $key + [':i' => $i['id']];
            $st = $db->prepare('SELECT v, pay FROM spese_items WHERE group_id = :g AND id = :i');
            $st->execute($one);
            $old = $st->fetch();
            $st->closeCursor();
            if ($action === 'add' || $action === 'pay') {
                if ($old) return speseView($db, $g['id']);   // the same request again: the answer had been lost on the way
                if ($action === 'pay' && ($in['rev'] ?? null) !== (int)$g['rev']) throw speseChanged();
                $st = $db->prepare('SELECT COUNT(*) FROM spese_items WHERE group_id = :g');
                $st->execute($key);
                $n = (int)$st->fetchColumn();
                $st->closeCursor();
                if ($n >= SPESE_MAX_ITEMS) throw new LinkRefused('full', 'Too many expenses in this group', 409);
                $db->prepare('INSERT INTO spese_items (group_id, id, what, cents, paid_by, paid_for, pay, created_at) VALUES (:g, :i, :w, :c, :b, :f, :p, :at)')
                   ->execute($one + speseItem($g, $i, $action === 'pay') + [':p' => (int)($action === 'pay'), ':at' => time()]);
            } else {
                if (!$old || ($i['v'] ?? null) !== (int)$old['v']) throw speseChanged();
                if ($action === 'remove') $db->prepare('DELETE FROM spese_items WHERE group_id = :g AND id = :i')->execute($one);
                else $db->prepare('UPDATE spese_items SET what = :w, cents = :c, paid_by = :b, paid_for = :f, v = v + 1 WHERE group_id = :g AND id = :i')->execute($one + speseItem($g, $i, (bool)$old['pay']));
            }
        }
        $db->prepare('UPDATE spese_groups SET rev = rev + 1, changed_at = :at WHERE id = :g')->execute($key + [':at' => time()]);
        return speseView($db, $g['id']);
    });
}

linkServe('SPESE', function (PDO $db) {
    linkLimit('spese_open', 300, 60, false);   // a whole group on the same Wi-Fi asks every few seconds
    $g = speseGroup($db, $_GET['id'] ?? null);
    return isset($_GET['rev']) && $_GET['rev'] === (string)$g['rev'] ? ['same' => true] : speseView($db, $g['id']);
}, 'spesePost');
