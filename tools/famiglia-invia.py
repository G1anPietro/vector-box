#!/usr/bin/env python3
"""Sends the state of this machine to pages/famiglia.php of the site, at least every 10 minutes (a timer); it needs no root. Not sent = exit code 1.

~/.config/famiglia/config:   url=https://.../api/famiglia.php    name=t14    token=<FAMILY_TOKEN of the server>   (chmod 600)
~/.config/famiglia/jobs:     optional program; each line it prints is one job: kind<TAB>name<TAB>percent<TAB>note   (kind: download or print, percent may be empty)
"""
import json, os, pathlib, subprocess, sys, urllib.request

HOME = pathlib.Path.home() / '.config/famiglia'
POWER = pathlib.Path(os.environ.get('FAMILY_POWER', '/sys/class/power_supply'))


def battery():
    """(percent, plugged in), or (None, False) on a machine without a battery."""
    kinds = {p: (p / 'type').read_text().strip() for p in POWER.glob('*') if (p / 'type').exists()}
    pct = [int((p / 'capacity').read_text()) for p, k in kinds.items() if k == 'Battery' and p.name.startswith('BAT')]
    plugged = any((p / 'online').read_text().strip() == '1' for p, k in kinds.items() if k in ('Mains', 'USB') and (p / 'online').exists())
    return (round(sum(pct) / len(pct)), plugged) if pct else (None, False)


def jobs(program):
    if not os.access(program, os.X_OK):
        return []
    out = []
    for line in subprocess.run([program], capture_output=True, text=True, timeout=40).stdout.splitlines():
        kind, name, pct, note = (line.split('\t') + [''] * 4)[:4]
        if name:
            out.append({'kind': kind, 'name': name, 'pct': int(float(pct)) if pct else None, 'note': note})
    return out


def main():
    cfg = dict(line.strip().split('=', 1) for line in (HOME / 'config').read_text().splitlines() if '=' in line)
    pct, plugged = battery()
    try:
        work = jobs(HOME / 'jobs')
    except (OSError, ValueError, subprocess.SubprocessError) as e:   # the battery still goes
        print(f'jobs: {e}', file=sys.stderr)
        work = []
    body = json.dumps({'name': cfg['name'], 'battery': pct, 'charging': plugged, 'jobs': work}).encode()
    req = urllib.request.Request(cfg['url'], data=body, headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg['token'], 'User-Agent': 'famiglia-invia'})
    urllib.request.urlopen(req, timeout=15).read()


if __name__ == '__main__':
    main()
