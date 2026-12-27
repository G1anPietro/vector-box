# Nightly backup to the USB stick

`tools/backup.sh` copies, every night:

- **the database** (users, chat, private messages, books, games): a consistent copy made while the
  site is running, checked with `PRAGMA integrity_check`, compressed. The last 30 days are kept.
- **`.env`**: needed to restore. It contains passwords and secrets, so the stick stays at home.
- **the files in `data/`**: uploaded books, covers, logs (not the sessions).

The script refuses to run if the stick is not mounted, so it can never fill the internal disk.
The stick is a **second copy**: the live database stays on the internal disk (sticks wear out
with many small writes and break if unplugged).

Since the 2026-11 update the script also:

- **checks the copy three ways** (SQLite integrity check, `gzip -t`, and the unpacked copy is opened and must have the site's tables);
- keeps **30 daily, 12 weekly (Sunday) and 12 monthly (day 1)** database copies, so a mistake noticed late can still be undone;
- writes a **manifest** (`manifest-DATE.txt`: code version, schema version, size, SHA-256 of the copy; no secrets);
- **leaves out** half-finished uploads (`appunti-tmp/`), temp zips, lock files and the e-mail test log;
- refuses to run when the stick is **too full**, and cannot run twice at once;
- sends **one short push** to `NTFY_TOPIC_URL` (from `.env`) if anything fails: no paths, no data in the message;
- has `--check`, which writes nothing and says whether the newest backup is fresh (under 26 hours) and restorable.
- has `--restore-test`: restores the newest daily, weekly and monthly copy into a temp folder (nothing is written on the stick or in the live site), runs today's migrations on it, checks there is an admin account and that every book and cover named in the database exists in the files mirror. Exit 1 and one push on any problem. Run it monthly: `0 4 1 * * root bash /var/www/vector-box/tools/backup.sh --restore-test >> /var/log/vector-box-backup.log 2>&1` (in `/etc/cron.d/`, like the weekly `--check`).

Nothing here runs automatically until you do the steps below.

## 1. Find the stick

```bash
lsblk -f
```

Look for a ~238G device, e.g. `sdb` with a partition `sdb1`. Note its `FSTYPE` and `UUID`.

## 2. Format it (only if it is empty or you don't need what's on it)

**This erases the stick.** Check twice that `sdb1` is the stick and not a disk.

```bash
sudo mkfs.ext4 -L vbbackup /dev/sdb1
```

ext4 keeps Linux permissions; exFAT/FAT32 work too, but `.env` would not stay private.

## 3. Mount it at /mnt/usb, also after reboots

```bash
sudo mkdir -p /mnt/usb
sudo blkid /dev/sdb1          # copy the UUID="..." value
sudo nano /etc/fstab          # add this line, with your UUID:
```

```
UUID=xxxx-xxxx  /mnt/usb  ext4  defaults,nofail,noatime  0  2
```

`nofail` lets the server boot even if the stick is unplugged. Then:

```bash
sudo mount -a && mountpoint /mnt/usb    # must say "/mnt/usb is a mountpoint"
sudo mkdir -p /mnt/usb/vector-box-backups && sudo chmod 700 /mnt/usb/vector-box-backups
```

## 4. Try it once

```bash
sudo bash /var/www/vector-box/tools/backup.sh
ls -lh /mnt/usb/vector-box-backups/db
```

## 5. Every night at 03:30

```bash
echo '30 3 * * * root bash /var/www/vector-box/tools/backup.sh >> /var/log/vector-box-backup.log 2>&1' | sudo tee /etc/cron.d/vector-box-backup
```

Check it the next morning: `tail /var/log/vector-box-backup.log`.

And a weekly proof that the backup is really usable (exit code 1 plus a push if it is not):

```bash
echo '15 9 * * 1 root bash /var/www/vector-box/tools/backup.sh --check >> /var/log/vector-box-backup.log 2>&1' | sudo tee /etc/cron.d/vector-box-backup-check
```

The script lives in the repository, so a normal deploy updates it: nothing to copy by hand.

## Restoring the database

```bash
cd /var/www/vector-box
sudo systemctl stop php8.5-fpm                       # nobody writes while you swap
sudo cp data/vector_uplink.sqlite /root/vector_uplink.before-restore.sqlite
gunzip -c /mnt/usb/vector-box-backups/db/vector_uplink-YYYY-MM-DD_HHMM.sqlite.gz | sudo tee data/vector_uplink.sqlite > /dev/null
sudo rm -f data/vector_uplink.sqlite-wal data/vector_uplink.sqlite-shm
sudo chown www-data:www-data data/vector_uplink.sqlite && sudo chmod 640 data/vector_uplink.sqlite
sudo systemctl start php8.5-fpm
```

## A copy in another house

The stick is next to the server: a thief, a fire or a power surge takes both. `--offsite` sends the newest copy to a machine in another
house (about 320 MB the first time, then only what changed) with [restic](https://restic.net). It is encrypted **before** it leaves: the other machine
never sees the password and cannot read anything. Its SSH key only lets this server **add** copies, so whoever breaks in here cannot
delete them. Not active until these steps are done.

**On the other machine** (Debian or Ubuntu; `KEY` = the public key made below, `PLACE` = a folder with a few GB free):

```bash
sudo apt install rclone
sudo useradd --system --create-home --home-dir PLACE --shell /bin/sh copie
sudo install -d -o copie -g copie -m 700 PLACE/.ssh PLACE/copia
echo 'restrict,command="rclone serve restic --stdio --append-only PLACE/copia" KEY' | sudo tee PLACE/.ssh/authorized_keys
```

**On this server** (`HOST` = the other machine, better through Tailscale or WireGuard than with an open port):

```bash
sudo apt install restic
sudo ssh-keygen -t ed25519 -N '' -C vector-box-offsite -f /root/.ssh/vector-box-offsite    # the .pub file is KEY
openssl rand -base64 30 | sudo tee /root/vector-box-offsite.password && sudo chmod 600 /root/vector-box-offsite.password
sudo ssh -i /root/.ssh/vector-box-offsite copie@HOST        # once, to accept the other machine's key; then Ctrl+C
sudo restic -r rclone:copy -o rclone.program="ssh -i /root/.ssh/vector-box-offsite copie@HOST" --password-file /root/vector-box-offsite.password init
sudo OFFSITE_SSH=copie@HOST bash /var/www/vector-box/tools/backup.sh --offsite
sudo OFFSITE_SSH=copie@HOST bash /var/www/vector-box/tools/backup.sh --offsite-check
```

**Write the password on paper or in a password manager, outside this house.** Without it the copy is useless, and the only other place it is
written is the server you may have lost. Then, every night and every Sunday:

```bash
printf '%s\n' 'OFFSITE_SSH=copie@HOST' '50 4 * * * root bash /var/www/vector-box/tools/backup.sh --offsite >> /var/log/vector-box-backup.log 2>&1' \
    '20 5 * * 0 root bash /var/www/vector-box/tools/backup.sh --offsite-check >> /var/log/vector-box-backup.log 2>&1' | sudo tee /etc/cron.d/vector-box-offsite
```

A failure sends the same short push as the other backups. The upload is kept under 500 KB/s, about 40% of the line.

**Getting everything back on a new machine:** install restic, put the password in a file and the SSH key in place, then
`restic -r rclone:copy -o rclone.program="ssh -i KEYFILE copie@HOST" --password-file FILE restore latest --target /tmp/copy`, and go on from "Restoring the database".
If the key was lost with the server, copy the folder `PLACE/copia` from the other machine and use `restic -r /path/to/copia`.

**Old copies** are never deleted, on purpose (about 1 GB a year). To make room, once in a while, sitting at the other machine and typing the password there:
`restic -r PLACE/copia forget --keep-daily 30 --keep-weekly 12 --keep-monthly 24 --prune`, then `sudo chown -R copie: PLACE/copia`.

## Options

Environment variables for `tools/backup.sh`: `BACKUP_MOUNT` (default `/mnt/usb`), `BACKUP_DIR`,
`KEEP_DAYS` (30), `KEEP_WEEKS` (12), `KEEP_MONTHS` (12), `PROJECT_DIR` (default `/var/www/vector-box`), `BACKUP_MAX_AGE_HOURS` (26, for `--check`), `BACKUP_NOTIFY=0` to stay silent, and for the copy in another house `OFFSITE_SSH`, `OFFSITE_KEY`, `OFFSITE_PASSWORD_FILE`, `OFFSITE_LIMIT_KB` (500).

The Minecraft server now runs on the other machine under Crafty Controller, which has its own
scheduled backups (Crafty → server → Backups): use those for the worlds.
