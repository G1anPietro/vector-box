// js/strumenti/comandi.js — Linux commands searchable by problem ("the disk is full"), not by command name.
// All data is in this file. Pure logic (DATA, CATS, POPULAR, RISKY, normalize, search) is exported for tests/strumenti-comandi.test.js.
(function (root) {
    'use strict';
    const CATS = {
        disco: ['Disco e file', 'Disk and files'], memoria: ['Memoria e CPU', 'Memory and CPU'], processi: ['Processi', 'Processes'],
        rete: ['Rete e porte', 'Network and ports'], permessi: ['Permessi e utenti', 'Permissions and users'], servizi: ['Servizi (systemd)', 'Services (systemd)'],
        log: ['Log', 'Logs'], ssh: ['SSH e accesso remoto', 'SSH and remote access'], pacchetti: ['Pacchetti (apt / pacman / dnf)', 'Packages (apt / pacman / dnf)'],
        archivi: ['Archivi e compressione', 'Archives and compression'], testo: ['Testo e ricerca', 'Text and search'], git: ['Git', 'Git'],
        docker: ['Docker', 'Docker'], cron: ['Cron e orari', 'Cron and time'], sicurezza: ['Sicurezza e firewall', 'Security and firewall'], sistema: ['Sistema e hardware', 'System and hardware'],
    };
    const POPULAR = ['disco-pieno', 'porta-occupata', 'servizio-non-parte', 'troppa-ram', 'annulla-commit', 'docker-pulizia', 'ssh-non-connette', 'server-lento'];
    // commands that delete, rewrite, kill, change access or open the firewall: they must carry a warn text (checked by the tests) and are drawn with the warning style
    const RISKY = /(^|[|;&]\s*|\bsudo\s+|xargs\s+)(rm|kill|killall|pkill|shred|truncate|mkfs\S*|fsck|userdel|reboot|shutdown|poweroff)(\s|$)|\bkill\b|chmod -R|chown -R|chattr|reset --hard|git clean -\w*f|push\b[^|]*--force|branch -D|push \S+ --delete|commit --amend|git rebase|\bprune\b|ufw (allow|deny|enable|delete)|firewall-cmd --(add|remove)|iptables|systemctl (stop|disable|mask)|apt remove|apt purge|apt autoremove(?! --dry-run)|pacman -R|pacman -Sc|dnf remove|sed -i|crontab -r|passwd -l|usermod -L|dd if=|compose down|ssh-keygen -R|--vacuum|git restore (?!--staged)|checkout --|stash drop|-delete\b|git rm (?!--cached)|setfacl -R|swapoff/;

    const BASE = [];
    const two = (s) => { const p = s.split(' | '); return { it: p[0], en: p[1] !== undefined ? p[1] : p[0] }; };
    const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
    // E(id, category, "IT | EN problem", "it keys | en keys", [[cmd, "IT | EN why"], ...], "IT | EN warning")
    function E(id, cat, problem, keys, steps, warn) {
        const k = keys.split(' | ');
        const e = { id, cat, problem: two(problem), keys: { it: list(k[0]), en: list(k[1] || '') }, steps: steps.map((s) => ({ cmd: s[0], why: two(s[1]) })) };
        if (warn) e.warn = two(warn);
        BASE.push(e);
    }

    E('disco-pieno', 'disco', 'Il disco è pieno, cosa occupa spazio? | The disk is full, what is using the space?',
        'disco pieno, spazio esaurito, spazio finito, no space left on device, partizione piena, poco spazio, memoria piena, cosa occupa spazio, liberare spazio | disk full, out of space, no space left, disk space, what takes space, free up space, partition full',
        [['df -h', 'Spazio per ogni partizione: guarda quella al 100% | Space per partition: look for the one at 100%'],
         ['du -xh --max-depth=1 / 2>/dev/null | sort -h | tail', 'Le cartelle più grosse sotto / (cambia / per scendere) | The biggest folders under / (change / to go deeper)'],
         ['ncdu -x /', 'Esploratore interattivo (da installare: pacchetto ncdu) | Interactive explorer (install the ncdu package)']]);
    E('inode-esauriti', 'disco', 'Spazio libero ma "No space left on device": inode finiti | Free space but "No space left on device": out of inodes',
        'inode, inode finiti, inode esauriti, troppi file piccoli, no space left ma spazio libero, spazio esaurito | inodes, out of inodes, too many small files, no space left but free space',
        [['df -i', 'Se IUse% è al 100% hai finito gli inode, non i byte | If IUse% is 100% you ran out of inodes, not bytes'],
         ['find / -xdev -type f | cut -d/ -f2-3 | sort | uniq -c | sort -n | tail', 'Quali cartelle contengono più file (lento, aspetta) | Which folders hold the most files (slow, wait)']]);
    E('file-grossi', 'disco', 'Trovare i file più grandi | Find the biggest files',
        'file grandi, file grossi, file pesanti, file più grandi, cosa pesa, trovare file grandi | big files, large files, biggest files, heavy files, find large files',
        [['find / -xdev -type f -size +500M -exec ls -lh {} + 2>/dev/null', 'File sopra 500 MB sulla partizione corrente | Files over 500 MB on the current partition'],
         ['du -ah <cartella> | sort -rh | head -20', 'I 20 elementi più pesanti di una cartella | The 20 heaviest items of a folder']]);
    E('spazio-cartella', 'disco', 'Quanto pesa una cartella? | How big is a folder?',
        'dimensione cartella, peso cartella, quanto pesa, grandezza directory, dimensione file | folder size, directory size, how big, size of folder',
        [['du -sh <cartella>', 'Totale della cartella | Total for the folder'],
         ['du -h --max-depth=1 <cartella> | sort -h', 'Totale per ogni sottocartella, in ordine | Total per subfolder, sorted'],
         ['ls -lh <file>', 'Dimensione di un singolo file | Size of a single file']]);
    E('trovare-file', 'disco', 'Trovare un file per nome | Find a file by name',
        'trovare file, cercare file, dov è il file, file perso, cercare per nome, non trovo il file, localizzare | find a file, search file, where is the file, locate file, lost file, search by name',
        [['find <cartella> -name "<nome>"', 'Cerca per nome esatto (usa "*.txt" per i pattern); -iname ignora le maiuscole | Search by exact name ("*.txt" for patterns); -iname ignores case'],
         ['locate <nome>', 'Ricerca rapida su un indice (pacchetto plocate/mlocate) | Fast search on an index (plocate/mlocate package)'],
         ['sudo updatedb', 'Aggiorna l\'indice di locate se il file è recente | Refresh the locate index if the file is new']]);
    E('file-eliminato-spazio', 'disco', 'Ho cancellato dei file ma lo spazio non torna | I deleted files but the space did not come back',
        'spazio non liberato, cancellato ma pieno, file eliminati spazio, disco ancora pieno dopo rm, file cancellato aperto | deleted but still full, space not freed, deleted file still open, disk still full after rm',
        [['sudo lsof +L1', 'File cancellati ma ancora aperti da un processo | Deleted files still held open by a process'],
         ['sudo systemctl restart <servizio>', 'Riavviare il processo che li tiene aperti libera lo spazio | Restarting the process that holds them frees the space']]);
    E('montare-disco', 'disco', 'Montare una chiavetta USB o un disco | Mount a USB stick or a disk',
        'montare disco, montare usb, chiavetta, mount, partizione, collegare disco, disco esterno | mount disk, mount usb, flash drive, external disk, mount partition',
        [['lsblk -f', 'Elenca dischi e partizioni con file system e UUID | List disks and partitions with file system and UUID'],
         ['sudo mkdir -p /mnt/<nome>', 'Crea la cartella di mount | Create the mount folder'],
         ['sudo mount /dev/<sdb1> /mnt/<nome>', 'Monta la partizione (sdb1 = quella vista da lsblk) | Mount the partition (sdb1 = the one lsblk showed)']]);
    E('smontare-occupato', 'disco', 'Non riesco a smontare: "target is busy" | Cannot unmount: "target is busy"',
        'smontare, umount, target is busy, device busy, dispositivo occupato, non riesco a smontare | unmount, umount busy, device is busy, cannot unmount',
        [['sudo umount /mnt/<nome>', 'Prova a smontare | Try to unmount'],
         ['sudo lsof +f -- /mnt/<nome>', 'Chi sta usando il mount | Who is using the mount'],
         ['sudo fuser -vm /mnt/<nome>', 'Alternativa: processi che lo usano | Alternative: processes using it']]);
    E('fs-sola-lettura', 'disco', 'Il file system è in sola lettura | The file system became read-only',
        'sola lettura, read only, read-only file system, non posso scrivere, disco read only | read-only file system, cannot write, remounted read-only',
        [['mount | grep " ro,"', 'Quali mount sono in sola lettura | Which mounts are read-only'],
         ['sudo dmesg -T | tail -30', 'Errori del disco che hanno causato il passaggio a ro | Disk errors that caused the switch to ro'],
         ['sudo mount -o remount,rw /', 'Riprova a rimontare in scrittura (se il disco è malato tornerà ro) | Try remounting read-write (a sick disk will go ro again)']]);
    E('salute-disco', 'disco', 'Controllare la salute di un disco (SMART) | Check disk health (SMART)',
        'salute disco, smart, disco guasto, disco rotto, errori disco, settori danneggiati, bad sectors | disk health, smart, failing disk, bad sectors, disk errors',
        [['sudo smartctl -H /dev/<sda>', 'Verdetto rapido (pacchetto smartmontools) | Quick verdict (smartmontools package)'],
         ['sudo smartctl -a /dev/<sda>', 'Tutti gli attributi: guarda Reallocated e Pending | All attributes: look at Reallocated and Pending']]);
    E('fsck', 'disco', 'Controllare il file system per errori | Check the file system for errors',
        'fsck, controllare file system, errori file system, riparare disco, file system corrotto | fsck, check filesystem, filesystem errors, repair disk, corrupted filesystem',
        [['sudo fsck -n /dev/<sda1>', 'Solo controllo, non modifica nulla (-n) | Check only, changes nothing (-n)'],
         ['sudo fsck /dev/<sda1>', 'Ripara: solo su partizione SMONTATA | Repairs: only on an UNMOUNTED partition']],
        'fsck senza -n scrive sul disco: mai su una partizione montata, fai prima un backup. | fsck without -n writes to the disk: never on a mounted partition, back up first.');
    E('eliminare-file', 'disco', 'Eliminare un file o una cartella | Delete a file or a folder',
        'eliminare file, cancellare file, rimuovere file, cancellare cartella, rm, togliere | delete file, remove file, delete folder, remove directory, rm',
        [['ls -l <file>', 'Controlla prima cosa stai per togliere | Check first what you are about to remove'],
         ['rm -i <file>', 'Chiede conferma per ogni file | Asks confirmation for each file'],
         ['rm -r <cartella>', 'Elimina una cartella con il contenuto | Removes a folder with its contents']],
        'rm cancella per sempre, non c\'è cestino. Controlla il percorso due volte. | rm deletes for good, there is no trash. Check the path twice.');
    E('vecchi-file', 'disco', 'Cancellare i file vecchi (log, temporanei) | Delete old files (logs, temp)',
        'file vecchi, pulire vecchi file, cancellare log vecchi, pulizia automatica, file più vecchi di | old files, clean old files, delete old logs, older than days',
        [['find <cartella> -name "*.log" -mtime +30', 'PRIMA elenca i file più vecchi di 30 giorni | FIRST list the files older than 30 days'],
         ['find <cartella> -name "*.log" -mtime +30 -delete', 'Poi li cancella (stesso filtro) | Then deletes them (same filter)']],
        '-delete è definitivo: rilancia sempre prima senza -delete e leggi l\'elenco. | -delete is permanent: always run without -delete first and read the list.');
    E('copiare-file', 'disco', 'Copiare file e cartelle | Copy files and folders',
        'copiare, copia file, copiare cartella, duplicare, backup cartella, sincronizzare | copy, copy files, copy folder, duplicate, sync folders',
        [['cp -a <origine> <destinazione>', 'Copia mantenendo permessi e date, anche cartelle | Copy keeping permissions and dates, folders too'],
         ['rsync -avh --progress <origine>/ <destinazione>/', 'Copia con avanzamento, riprende se interrotta | Copy with progress, resumes if interrupted']]);
    E('spostare-rinominare', 'disco', 'Spostare o rinominare un file | Move or rename a file',
        'spostare file, rinominare, cambiare nome file, mv, muovere | move file, rename, rename file, mv',
        [['mv <vecchio> <nuovo>', 'Rinomina (stessa cartella) o sposta (altra cartella) | Rename (same folder) or move (other folder)'],
         ['mv -i <vecchio> <nuovo>', 'Chiede conferma prima di sovrascrivere | Asks before overwriting']]);
    E('modificati-di-recente', 'disco', 'File modificati di recente | Recently modified files',
        'file recenti, modificati di recente, cosa è cambiato, ultimi file modificati, file nuovi | recent files, recently modified, what changed, newest files',
        [['find <cartella> -type f -mmin -60', 'Modificati nell\'ultima ora | Modified in the last hour'],
         ['find <cartella> -type f -mtime -1', 'Modificati nelle ultime 24 ore | Modified in the last 24 hours'],
         ['ls -lt <cartella> | head', 'I più recenti in cima | Newest first']]);
    E('file-duplicati', 'disco', 'Trovare file duplicati | Find duplicate files',
        'file duplicati, doppioni, file uguali, copie identiche | duplicate files, duplicates, identical files',
        [['fdupes -r <cartella>', 'Elenca i duplicati (pacchetto fdupes) | Lists duplicates (fdupes package)'],
         ['find <cartella> -type f -exec md5sum {} + | sort | uniq -w32 -dD', 'Senza installare nulla: stessi hash = stesso contenuto | Nothing to install: same hash = same content']]);
    E('link-simbolico', 'disco', 'Creare un collegamento (link simbolico) | Create a link (symlink)',
        'link simbolico, collegamento, symlink, scorciatoia, ln -s | symlink, symbolic link, shortcut, ln -s',
        [['ln -s <destinazione> <nome-link>', 'Crea il link: il primo argomento è dove punta | Creates the link: the first argument is the target'],
         ['ls -l <nome-link>', 'Mostra dove punta il link | Shows where the link points']]);
    E('tipo-file', 'disco', 'Che tipo di file è? Informazioni su un file | What kind of file is it? Info about a file',
        'tipo di file, che file è, estensione, informazioni file, data file, stat | file type, what file is it, file info, extension, stat',
        [['file <file>', 'Riconosce il tipo dal contenuto | Detects the type from the content'],
         ['stat <file>', 'Dimensione, permessi, date | Size, permissions, dates']]);
    E('formattare-disco', 'disco', 'Formattare un disco o una partizione | Format a disk or partition',
        'formattare, formattazione, creare file system, ext4, cancellare disco, nuovo disco | format disk, format partition, create filesystem, ext4, new disk',
        [['lsblk -f', 'Verifica con attenzione quale dispositivo è quello giusto | Check carefully which device is the right one'],
         ['sudo mkfs.ext4 /dev/<sdb1>', 'Crea un file system ext4 sulla partizione | Creates an ext4 file system on the partition']],
        'mkfs CANCELLA tutto sulla partizione. Se sbagli lettera (sda/sdb) perdi i dati. | mkfs ERASES everything on the partition. A wrong letter (sda/sdb) loses your data.');
    E('scrivere-iso', 'disco', 'Scrivere un\'immagine ISO su una chiavetta | Write an ISO image to a USB stick',
        'iso, chiavetta avviabile, usb avviabile, creare usb boot, scrivere immagine, dd | bootable usb, write iso, flash image, make bootable, dd',
        [['lsblk', 'Individua la chiavetta (dimensione giusta, nessun mount di sistema) | Find the stick (right size, no system mount)'],
         ['sudo dd if=<immagine.iso> of=/dev/<sdX> bs=4M status=progress conv=fsync', 'Scrive l\'immagine sul dispositivo intero | Writes the image to the whole device']],
        'dd sovrascrive il dispositivo senza chiedere: of= sbagliato = disco di sistema distrutto. | dd overwrites the device without asking: a wrong of= destroys your system disk.');
    E('fstab', 'disco', 'Montare un disco automaticamente all\'avvio (fstab) | Mount a disk automatically at boot (fstab)',
        'fstab, montaggio automatico, mount all avvio, disco al boot, uuid | fstab, automount, mount at boot, uuid',
        [['lsblk -f', 'Trova l\'UUID della partizione | Find the partition UUID'],
         ['sudo nano /etc/fstab', 'Aggiungi: UUID=<uuid> /mnt/<nome> ext4 defaults,nofail 0 2 | Add: UUID=<uuid> /mnt/<name> ext4 defaults,nofail 0 2'],
         ['sudo mount -a', 'Prova subito: se dà errore correggi prima del riavvio | Test now: if it errors, fix it before rebooting']]);
    E('disco-lento', 'disco', 'Il disco è lento, chi lo sta usando? | The disk is slow, who is using it?',
        'disco lento, io lento, disco al 100, iowait, scrittura lenta, chi scrive sul disco | slow disk, high io, iowait, slow writes, who writes to disk',
        [['iostat -x 1 3', 'Utilizzo per disco: guarda %util e await (pacchetto sysstat) | Per-disk usage: watch %util and await (sysstat package)'],
         ['sudo iotop -o', 'Processi che stanno leggendo/scrivendo adesso | Processes reading/writing right now'],
         ['sudo hdparm -t /dev/<sda>', 'Velocità di lettura del disco | Disk read speed']]);
    E('svuotare-file', 'disco', 'Svuotare un file senza cancellarlo | Empty a file without deleting it',
        'svuotare file, azzerare file, troncare, file log enorme, file vuoto | empty a file, truncate, zero a file, huge log file, clear file',
        [['ls -lh <file>', 'Controlla la dimensione | Check the size'],
         ['truncate -s 0 <file>', 'Lo porta a 0 byte, il processo che lo scrive continua | Sets it to 0 bytes, the writing process keeps going']],
        'Il contenuto è perso: se serve, copialo prima. | The content is gone: copy it first if you need it.');
    E('cartella-vuota', 'disco', 'Creare cartelle e vedere il contenuto | Create folders and list content',
        'creare cartella, mkdir, elencare file, ls, vedere contenuto cartella, cartelle annidate | create folder, mkdir, list files, ls, show folder content, nested folders',
        [['mkdir -p <a>/<b>/<c>', 'Crea anche le cartelle intermedie | Also creates the intermediate folders'],
         ['ls -lah <cartella>', 'Elenco dettagliato con file nascosti | Detailed list with hidden files'],
         ['tree -L 2 <cartella>', 'Albero a 2 livelli (pacchetto tree) | 2-level tree (tree package)']]);

    E('troppa-ram', 'memoria', 'Troppa RAM usata, chi la consuma? | Too much RAM used, who is eating it?',
        'troppa ram, ram piena, memoria piena, memoria esaurita, consumo memoria, chi usa la ram, poca memoria | too much ram, ram full, memory full, out of memory, memory usage, who uses ram, low memory',
        [['free -h', 'Guarda la colonna "available", non "free" | Look at the "available" column, not "free"'],
         ['ps aux --sort=-%mem | head', 'I 10 processi che usano più memoria | The 10 processes using most memory'],
         ['htop', 'Vista interattiva (F6 per ordinare per MEM%) | Interactive view (F6 to sort by MEM%)']]);
    E('chi-usa-cpu', 'memoria', 'Chi sta usando la CPU? | Who is using the CPU?',
        'chi usa la cpu, cpu al 100, cpu alta, processore al massimo, processo pesante, ventola, consumo cpu | cpu usage, cpu 100, high cpu, who uses cpu, busy processor, cpu hog',
        [['top -o %CPU', 'Processi ordinati per CPU (q per uscire) | Processes sorted by CPU (q to quit)'],
         ['ps aux --sort=-%cpu | head', 'I 10 più affamati, una volta sola | The 10 hungriest, one snapshot'],
         ['htop', 'Vista interattiva a colori | Interactive coloured view']]);
    E('server-lento', 'memoria', 'Il server è lento, da dove parto? | The server is slow, where do I start?',
        'server lento, sistema lento, pc lento, lentezza, rallenta, carico alto, load alto, tutto lento | slow server, slow system, slow pc, high load, load average, everything is slow',
        [['uptime', 'I tre numeri sono il carico a 1, 5, 15 minuti: confrontali con i core (nproc) | The three numbers are load over 1, 5, 15 minutes: compare with the cores (nproc)'],
         ['top', 'CPU, memoria, swap e processi in un colpo | CPU, memory, swap and processes at once'],
         ['vmstat 1 5', 'Se "wa" è alto è il disco, se "si/so" sono alti è lo swap | High "wa" means disk, high "si/so" means swap'],
         ['ps aux --sort=-%mem | head', 'I processi più pesanti per memoria | Heaviest processes by memory']]);
    E('swap', 'memoria', 'Lo swap è pieno o il sistema va in swap | Swap is full or the system is swapping',
        'swap, swap pieno, usa lo swap, memoria virtuale, scambio, rallenta per lo swap | swap, swap full, swapping, virtual memory, slow because of swap',
        [['swapon --show', 'Dimensione e uso dello swap | Swap size and usage'],
         ['free -h', 'RAM e swap insieme | RAM and swap together'],
         ['vmstat 1 5', 'Colonne si/so: pagine in/out dallo swap | si/so columns: pages swapped in/out']]);
    E('oom-killer', 'memoria', 'Un programma è stato ucciso da solo (OOM killer) | A program was killed on its own (OOM killer)',
        'oom, out of memory, killed, processo ucciso, programma terminato da solo, memoria finita, crash improvviso | oom killer, out of memory, killed process, process died, random crash',
        [['sudo journalctl -k -b | grep -i -E "out of memory|killed process"', 'Il kernel scrive quale processo ha ucciso e perché | The kernel logs which process it killed and why'],
         ['sudo dmesg -T | grep -i oom', 'Stessa informazione da dmesg | Same information from dmesg'],
         ['free -h', 'Quanta memoria ti resta ora | How much memory you have left now']]);
    E('quanti-core', 'memoria', 'Quanti core e che CPU ho? | How many cores and which CPU do I have?',
        'quanti core, numero cpu, processore, modello cpu, thread, quanti processori | how many cores, cpu count, cpu model, threads, processor info',
        [['nproc', 'Numero di core logici | Number of logical cores'],
         ['lscpu', 'Modello, core, thread, frequenze, cache | Model, cores, threads, frequencies, cache']]);
    E('memoria-processo', 'memoria', 'Quanta memoria usa un processo? | How much memory does one process use?',
        'memoria processo, rss, consumo processo, quanta ram usa, memory leak, perdita di memoria | process memory, rss, how much ram does it use, memory leak',
        [['ps -o pid,rss,vsz,cmd -p <pid>', 'RSS = memoria reale in KB | RSS = real memory in KB'],
         ['pmap -x <pid> | tail -1', 'Totale mappato del processo | Total mapped by the process'],
         ['watch -n 5 "ps -o rss= -p <pid>"', 'Se cresce sempre c\'è una perdita di memoria | If it only grows, it is leaking']]);
    E('aggiungere-swap', 'memoria', 'Aggiungere un file di swap | Add a swap file',
        'aggiungere swap, creare swap, file swap, poca ram, swapfile | add swap, create swap, swap file, low ram, swapfile',
        [['sudo fallocate -l 2G /swapfile', 'Riserva 2 GB | Reserves 2 GB'],
         ['sudo chmod 600 /swapfile', 'Solo root può leggerlo | Only root can read it'],
         ['sudo mkswap /swapfile', 'Lo prepara come swap | Formats it as swap'],
         ['sudo swapon /swapfile', 'Lo attiva (per renderlo permanente aggiungilo a /etc/fstab) | Enables it (add it to /etc/fstab to make it permanent)']],
        'Se /swapfile esiste già viene sovrascritto: controlla con ls -l /swapfile. | An existing /swapfile gets overwritten: check with ls -l /swapfile.');
    E('storico-carico', 'memoria', 'Com\'era il carico ieri? Storico di CPU e memoria | What was the load yesterday? CPU and memory history',
        'storico carico, cpu ieri, grafico, statistiche passate, sar, picco di carico | load history, cpu yesterday, past stats, sar, load spike',
        [['sar -u 1 3', 'CPU adesso (pacchetto sysstat, servizio sysstat attivo) | CPU now (sysstat package, sysstat service enabled)'],
         ['sar -u -f /var/log/sysstat/sa<GG>', 'CPU del giorno <GG> (percorso /var/log/sa/ su Fedora/Arch) | CPU of day <DD> (path is /var/log/sa/ on Fedora/Arch)']]);
    E('frequenza-cpu', 'memoria', 'La CPU è lenta (frequenza bassa o throttling) | The CPU is slow (low frequency or throttling)',
        'frequenza cpu, cpu lenta, throttling, mhz, governor, risparmio energetico | cpu frequency, slow cpu, throttling, mhz, governor, power saving',
        [['lscpu | grep -i mhz', 'Frequenza attuale e massima | Current and maximum frequency'],
         ['cpupower frequency-info', 'Governor e limiti (pacchetto cpupower) | Governor and limits (cpupower package)'],
         ['sensors', 'Se è molto caldo il kernel la rallenta | If it is very hot the kernel slows it down']]);

    E('trovare-processo', 'processi', 'Trovare un processo per nome | Find a process by name',
        'trovare processo, cercare processo, pid, processo attivo, è in esecuzione, quale pid | find process, search process, pid, is it running, which pid',
        [['pgrep -a <nome>', 'PID e comando dei processi che contengono il nome | PID and command of matching processes'],
         ['ps aux | grep "[<n>]ome"', 'Alternativa classica (le parentesi escludono il grep stesso) | Classic alternative (the brackets exclude grep itself)']]);
    E('uccidere-processo', 'processi', 'Terminare un processo bloccato | Stop a frozen process',
        'uccidere processo, terminare processo, processo bloccato, programma bloccato, kill, non risponde, chiudere forzatamente | kill process, stop process, frozen program, not responding, force quit, hung process',
        [['pgrep -a <nome>', 'Trova il PID | Find the PID'],
         ['kill <pid>', 'Chiede gentilmente di chiudersi (SIGTERM) | Asks it politely to quit (SIGTERM)'],
         ['kill -9 <pid>', 'Solo se non risponde: chiusura immediata (SIGKILL) | Only if it does not answer: immediate kill (SIGKILL)']],
        'kill -9 non lascia salvare nulla: dati non scritti vanno persi. Controlla bene il PID. | kill -9 gives no chance to save: unwritten data is lost. Double-check the PID.');
    E('uccidere-per-nome', 'processi', 'Terminare tutti i processi con un certo nome | Stop all processes with a given name',
        'killall, pkill, uccidere per nome, chiudere tutti i processi, terminare programma per nome | killall, pkill, kill by name, stop all processes of a program',
        [['pgrep -a <nome>', 'Prima guarda cosa verrebbe colpito | First see what would be hit'],
         ['pkill <nome>', 'Invia SIGTERM a tutti quelli che corrispondono | Sends SIGTERM to all matches']],
        'pkill usa un pattern: un nome corto può colpire anche altri processi. | pkill uses a pattern: a short name can hit other processes too.');
    E('zombie', 'processi', 'Processi zombie | Zombie processes',
        'zombie, defunct, processo defunto, processi morti, z | zombie, defunct, dead processes',
        [['ps -eo pid,ppid,stat,cmd | awk \'$3 ~ /^Z/\'', 'Elenca gli zombie e il padre (PPID) | Lists zombies and their parent (PPID)'],
         ['ps -o pid,cmd -p <ppid>', 'Il padre deve leggerli: riavvia o correggi lui | The parent must reap them: restart or fix the parent']]);
    E('background-nohup', 'processi', 'Lasciare un comando in esecuzione dopo aver chiuso il terminale | Keep a command running after closing the terminal',
        'nohup, background, in background, dopo chiusura terminale, lasciare in esecuzione, processo lungo, detach | nohup, background, after closing terminal, keep running, long process, detach',
        [['nohup <comando> > out.log 2>&1 &', 'Parte in background, l\'output va in out.log | Runs in background, output goes to out.log'],
         ['tmux new -s <nome>', 'Più comodo: sessione che puoi riaprire (stacca con Ctrl+B poi D) | Handier: a session you can reopen (detach with Ctrl+B then D)'],
         ['tmux attach -t <nome>', 'Riprendi la sessione | Reattach to the session']]);
    E('processi-utente', 'processi', 'Processi di un utente | Processes of one user',
        'processi utente, cosa sta facendo l utente, programmi di un utente | user processes, what is user running, processes by user',
        [['ps -u <utente>', 'Processi di quell\'utente | That user\'s processes'],
         ['top -u <utente>', 'Vista live filtrata per utente | Live view filtered by user']]);
    E('priorita-processo', 'processi', 'Dare meno priorità a un processo (nice) | Lower a process priority (nice)',
        'priorità, nice, renice, rallentare processo, processo pesante in background, cpu limitata | priority, nice, renice, slow down process, lower priority',
        [['nice -n 10 <comando>', 'Avvia con priorità più bassa (10; fino a 19) | Start with lower priority (10; up to 19)'],
         ['renice 10 -p <pid>', 'Abbassa la priorità di un processo già in esecuzione | Lower the priority of a running process']]);
    E('albero-processi', 'processi', 'Vedere chi ha avviato chi (albero dei processi) | See who started what (process tree)',
        'albero processi, processo padre, figli, gerarchia processi, pstree | process tree, parent process, children, process hierarchy, pstree',
        [['pstree -p', 'Albero con i PID | Tree with PIDs'],
         ['ps auxf', 'Albero nella lista dettagliata | Tree inside the detailed list']]);
    E('file-aperti-processo', 'processi', 'Quali file ha aperto un processo? | Which files does a process have open?',
        'file aperti, lsof, cosa sta usando il file, file in uso, chi usa questo file | open files, lsof, who is using this file, file in use',
        [['sudo lsof -p <pid>', 'File e socket aperti dal processo | Files and sockets opened by the process'],
         ['sudo lsof <file>', 'Chi sta usando un file specifico | Who is using one specific file']]);
    E('sospendere-processo', 'processi', 'Mettere in pausa o in background un programma nel terminale | Pause or background a program in the terminal',
        'ctrl z, sospendere, riprendere, fg, bg, jobs, mettere in background | ctrl z, suspend, resume, fg, bg, jobs, send to background',
        [['jobs', 'Elenca i lavori sospesi o in background (dopo Ctrl+Z) | Lists suspended/background jobs (after Ctrl+Z)'],
         ['bg %1', 'Fa proseguire il lavoro 1 in background | Continues job 1 in the background'],
         ['fg %1', 'Lo riporta in primo piano | Brings it back to the foreground']]);
    E('da-quanto-gira', 'processi', 'Da quanto tempo gira un processo? | How long has a process been running?',
        'da quanto tempo, tempo di esecuzione, etime, quando è partito | how long running, elapsed time, etime, when did it start',
        [['ps -o pid,etime,lstart,cmd -p <pid>', 'Tempo trascorso e data di avvio | Elapsed time and start date']]);
    E('programma-bloccato-strace', 'processi', 'Cosa sta facendo un programma bloccato? | What is a hung program doing?',
        'programma bloccato, strace, cosa fa il processo, si è piantato, appeso, debug processo | hung program, strace, what is the process doing, stuck, debug process',
        [['sudo strace -p <pid> -f -tt', 'Mostra le chiamate di sistema in tempo reale (Ctrl+C per fermare) | Shows system calls live (Ctrl+C to stop)'],
         ['ps -eo pid,stat,wchan:20,cmd | awk \'$2 ~ /D/\'', 'Processi in stato D: aspettano il disco o la rete | State-D processes: waiting for disk or network']]);
    E('too-many-open-files', 'processi', '"Too many open files" | "Too many open files"',
        'too many open files, troppi file aperti, ulimit, limite file, nofile | too many open files, ulimit, file limit, nofile',
        [['ulimit -n', 'Limite attuale per questa shell | Current limit for this shell'],
         ['sudo ls /proc/<pid>/fd | wc -l', 'Quanti ne ha aperti il processo | How many the process has open'],
         ['cat /proc/sys/fs/file-max', 'Limite globale del sistema | System-wide limit']]);

    E('porta-occupata', 'rete', 'La porta è occupata, chi la sta usando? | The port is in use, who is using it?',
        'porta occupata, porta in uso, address already in use, eaddrinuse, chi usa la porta, porta 80, porta 8080, porta bloccata, bind | port in use, port busy, address already in use, eaddrinuse, who uses port, port 80, port 8080, bind failed',
        [['sudo ss -tulpn | grep :<80>', 'Mostra il processo (colonna users) sulla porta | Shows the process (users column) on the port'],
         ['sudo lsof -i :<80>', 'Alternativa con lsof | Alternative with lsof'],
         ['sudo fuser <80>/tcp', 'Solo il PID | PID only']]);
    E('porte-in-ascolto', 'rete', 'Quali porte sono in ascolto? | Which ports are listening?',
        'porte aperte, porte in ascolto, listening, servizi in ascolto, quali porte, ss, netstat | open ports, listening ports, listening services, which ports, ss, netstat',
        [['sudo ss -tulpn', 'TCP e UDP in ascolto con processo | Listening TCP and UDP with process'],
         ['sudo ss -tlpn', 'Solo TCP | TCP only']]);
    E('internet-non-funziona', 'rete', 'Non ho internet / la rete non funziona | No internet / network is down',
        'internet non funziona, non ho internet, rete non funziona, niente connessione, offline, non naviga, no network | no internet, network down, no connection, offline, cannot reach internet',
        [['ip -br a', 'L\'interfaccia ha un indirizzo IP? | Does the interface have an IP address?'],
         ['ip route | grep default', 'C\'è un gateway predefinito? | Is there a default gateway?'],
         ['ping -c 3 1.1.1.1', 'Se risponde la rete va: il problema è il DNS | If it answers the network works: the problem is DNS'],
         ['ping -c 3 example.com', 'Se fallisce solo questo, è il DNS | If only this fails, it is DNS']]);
    E('dns', 'rete', 'Il DNS non risolve i nomi | DNS does not resolve names',
        'dns, non risolve, risoluzione nomi, resolv.conf, could not resolve host, temporary failure in name resolution, nome host | dns, does not resolve, name resolution, resolv.conf, could not resolve host, temporary failure in name resolution',
        [['resolvectl status', 'Quali server DNS sta usando | Which DNS servers it is using'],
         ['dig +short <dominio>', 'Interroga il DNS (pacchetto dnsutils/bind-tools) | Queries DNS (dnsutils/bind-tools package)'],
         ['dig @1.1.1.1 +short <dominio>', 'Prova con un altro server per capire se è quello locale | Try another server to see if the local one is at fault'],
         ['getent hosts <dominio>', 'Cosa risolve il sistema davvero | What the system really resolves']]);
    E('mio-ip', 'rete', 'Qual è il mio indirizzo IP? | What is my IP address?',
        'mio ip, indirizzo ip, ip locale, ip pubblico, ifconfig, che ip ho | my ip, ip address, local ip, public ip, ifconfig, what is my ip',
        [['ip -br a', 'Indirizzi locali per interfaccia | Local addresses per interface'],
         ['curl -s https://ifconfig.me', 'Indirizzo IP pubblico (come ti vede internet) | Public IP (how the internet sees you)']]);
    E('sito-risponde', 'rete', 'Il sito risponde? Controllare un URL | Does the site answer? Check a URL',
        'sito non risponde, sito giù, controllare url, codice http, curl, status http, sito raggiungibile | site down, check url, http status, curl, site reachable',
        [['curl -I https://<sito>', 'Solo intestazioni: guarda il codice (200, 301, 502...) | Headers only: look at the code (200, 301, 502...)'],
         ['curl -v -o /dev/null https://<sito>', 'Dettagli di connessione, TLS e redirect | Connection, TLS and redirect details'],
         ['curl -w "%{time_total}\\n" -o /dev/null -s https://<sito>', 'Tempo totale della richiesta | Total request time']]);
    E('porta-raggiungibile', 'rete', 'Una porta su un altro computer è raggiungibile? | Is a port on another machine reachable?',
        'porta raggiungibile, porta chiusa, connection refused, timeout, testare porta, nc, telnet, connessione rifiutata | port reachable, closed port, connection refused, timeout, test port, nc, telnet',
        [['nc -zv <host> <porta>', 'Prova la connessione TCP (pacchetto netcat) | Tests the TCP connection (netcat package)'],
         ['ping -c 3 <host>', 'L\'host è vivo? (può essere bloccato dal firewall) | Is the host alive? (may be blocked by a firewall)'],
         ['traceroute <host>', 'Dove si ferma il percorso | Where the path stops']]);
    E('traceroute', 'rete', 'Dove si perde la connessione? (percorso dei pacchetti) | Where does the connection drop? (packet path)',
        'traceroute, mtr, percorso pacchetti, perdita pacchetti, latenza, lag, hop | traceroute, mtr, packet path, packet loss, latency, lag, hops',
        [['mtr -rw -c 20 <host>', 'Report con perdita e latenza per ogni salto | Report with loss and latency per hop'],
         ['traceroute <host>', 'Elenco dei salti | List of hops'],
         ['tracepath <host>', 'Senza privilegi di root | No root needed']]);
    E('scaricare-file', 'rete', 'Scaricare un file da un URL | Download a file from a URL',
        'scaricare, download, wget, curl, scaricare file, riprendere download | download, wget, curl, download file, resume download',
        [['curl -LO <url>', 'Scarica seguendo i redirect, con il nome originale | Downloads following redirects, with the original name'],
         ['wget -c <url>', 'Come sopra ma riprende se interrotto | Same but resumes if interrupted']]);
    E('banda-traffico', 'rete', 'Chi consuma la banda? Traffico di rete | Who is using the bandwidth? Network traffic',
        'banda, traffico, consumo rete, upload, download lento, chi usa la rete, velocità rete | bandwidth, traffic, network usage, who uses network, network speed',
        [['ip -s link', 'Byte e errori per interfaccia | Bytes and errors per interface'],
         ['sudo iftop', 'Traffico per connessione in tempo reale (pacchetto iftop) | Live traffic per connection (iftop package)'],
         ['sudo nethogs', 'Traffico per processo (pacchetto nethogs) | Traffic per process (nethogs package)']]);
    E('connessioni-attive', 'rete', 'Vedere le connessioni attive | See active connections',
        'connessioni attive, connessioni stabilite, chi è connesso, established, numero connessioni | active connections, established connections, who is connected, connection count',
        [['ss -tn state established', 'Connessioni TCP stabilite | Established TCP connections'],
         ['ss -s', 'Riepilogo numerico | Numeric summary']]);
    E('scansione-rete', 'rete', 'Quali dispositivi ci sono nella mia rete? | Which devices are on my network?',
        'dispositivi in rete, scansione rete, ip dei dispositivi, chi è connesso al wifi, nmap, arp | devices on network, network scan, device ips, who is on wifi, nmap, arp',
        [['ip neigh', 'Dispositivi già visti (tabella ARP) | Devices already seen (ARP table)'],
         ['nmap -sn 192.168.1.0/24', 'Scansione ping della rete (adatta l\'indirizzo) | Ping scan of the network (adapt the address)']],
        'Scansiona solo reti tue o con permesso: altrimenti è un abuso. | Scan only your own network or with permission: otherwise it is abuse.');
    E('wifi', 'rete', 'Gestire il Wi-Fi da terminale | Manage Wi-Fi from the terminal',
        'wifi, wi-fi, reti wireless, connettersi al wifi, scheda wifi, nmcli | wifi, wireless networks, connect to wifi, wifi card, nmcli',
        [['nmcli device status', 'Stato delle interfacce | Interface status'],
         ['nmcli device wifi list', 'Reti disponibili | Available networks'],
         ['nmcli device wifi connect <ssid> --ask', 'Si connette e chiede la password | Connects and asks for the password']]);
    E('riavviare-rete', 'rete', 'Riavviare la rete | Restart the network',
        'riavviare rete, reset rete, rete bloccata, networkmanager, riavviare network | restart network, reset network, network stuck, networkmanager',
        [['sudo systemctl restart NetworkManager', 'Riavvia il gestore di rete (può cadere la sessione SSH) | Restarts the network manager (an SSH session may drop)'],
         ['sudo ip link set <eth0> up', 'Riattiva una singola interfaccia | Brings a single interface up']]);
    E('tcpdump', 'rete', 'Vedere i pacchetti che passano (tcpdump) | See the packets going by (tcpdump)',
        'tcpdump, sniffare, catturare pacchetti, analizzare traffico, wireshark | tcpdump, sniff, capture packets, analyse traffic, wireshark',
        [['sudo tcpdump -i any port <80> -n -c 50', 'Cattura 50 pacchetti sulla porta e si ferma | Captures 50 packets on the port and stops'],
         ['sudo tcpdump -i any host <ip> -n -c 50', 'Solo il traffico con un host | Only traffic with one host']]);
    E('hostname', 'rete', 'Vedere o cambiare il nome del computer | See or change the hostname',
        'hostname, nome computer, nome macchina, cambiare nome host | hostname, computer name, machine name, change hostname',
        [['hostnamectl', 'Nome e informazioni di sistema | Name and system information'],
         ['sudo hostnamectl set-hostname <nome>', 'Cambia il nome (riapri la shell) | Changes the name (reopen the shell)']]);
    E('file-hosts', 'rete', 'Far puntare un nome a un IP (file hosts) | Point a name to an IP (hosts file)',
        'hosts, etc hosts, dominio locale, puntare dominio, nome locale | hosts file, etc hosts, local domain, point domain, local name',
        [['cat /etc/hosts', 'Contenuto attuale | Current content'],
         ['sudo nano /etc/hosts', 'Aggiungi una riga: 192.168.1.50 <nome> | Add a line: 192.168.1.50 <name>']]);
    E('certificato-scadenza', 'rete', 'Quando scade il certificato SSL di un sito? | When does a site SSL certificate expire?',
        'certificato ssl, scadenza certificato, https scaduto, tls, certificato scaduto, openssl | ssl certificate, certificate expiry, https expired, tls, expired certificate, openssl',
        [['echo | openssl s_client -connect <dominio>:443 -servername <dominio> 2>/dev/null | openssl x509 -noout -dates', 'Date di inizio e fine validità | Start and end validity dates'],
         ['echo | openssl s_client -connect <dominio>:443 -servername <dominio> 2>/dev/null | openssl x509 -noout -issuer -subject', 'Chi lo ha emesso e per quale nome | Who issued it and for which name']]);
    E('server-web-veloce', 'rete', 'Servire una cartella via web al volo | Serve a folder over HTTP quickly',
        'server web veloce, condividere cartella, http server, python server, condividere file in rete | quick web server, share folder, http server, python server, share files on network',
        [['python3 -m http.server 8000', 'Serve la cartella corrente su http://<ip>:8000 (Ctrl+C per fermare) | Serves the current folder at http://<ip>:8000 (Ctrl+C to stop)']],
        'Chiunque nella rete vede i file della cartella: usalo solo in reti fidate. | Anyone on the network can see the folder files: use it only on trusted networks.');
    E('curl-post', 'rete', 'Chiamare un\'API con curl (POST JSON) | Call an API with curl (POST JSON)',
        'curl post, api, chiamata api, inviare json, richiesta http, testare api | curl post, api, api call, send json, http request, test api',
        [['curl -s -X POST -H "Content-Type: application/json" -d \'{"chiave":"valore"}\' <url>', 'POST con corpo JSON | POST with a JSON body'],
         ['curl -s <url> | jq .', 'GET con output JSON leggibile (pacchetto jq) | GET with readable JSON output (jq package)']]);
    E('velocita-internet', 'rete', 'Misurare la velocità di internet | Measure internet speed',
        'velocità internet, speedtest, test velocità, banda disponibile, quanto va la connessione | internet speed, speedtest, speed test, available bandwidth',
        [['speedtest-cli', 'Test di velocità (pacchetto speedtest-cli) | Speed test (speedtest-cli package)'],
         ['curl -o /dev/null -w "%{speed_download}\\n" <url-file-grande>', 'Velocità in byte/s scaricando un file grande | Speed in bytes/s downloading a large file']]);
    E('whois-dns', 'rete', 'Informazioni su un dominio (whois, record DNS) | Info about a domain (whois, DNS records)',
        'whois, record dns, proprietario dominio, mx, ns, txt, scadenza dominio | whois, dns records, domain owner, mx, ns, txt, domain expiry',
        [['whois <dominio>', 'Registrar, date, name server | Registrar, dates, name servers'],
         ['dig <dominio> MX +short', 'Record mail (sostituisci MX con A, NS, TXT) | Mail records (replace MX with A, NS, TXT)']]);
    E('gateway-rotte', 'rete', 'Vedere gateway e rotte | See the gateway and routes',
        'gateway, rotte, routing, tabella di routing, router, default route | gateway, routes, routing, routing table, router, default route',
        [['ip route', 'Tabella di routing, "default via" è il gateway | Routing table, "default via" is the gateway'],
         ['ip route get 1.1.1.1', 'Per quale interfaccia passerebbe un pacchetto | Which interface a packet would use']]);

    E('permission-denied', 'permessi', '"Permission denied" su un file o una cartella | "Permission denied" on a file or folder',
        'permission denied, permesso negato, accesso negato, non ho i permessi, non posso scrivere, non posso leggere, errore permessi, operation not permitted | permission denied, access denied, no permission, cannot write, cannot read, permissions error',
        [['ls -l <file>', 'Proprietario, gruppo e permessi (rwx) | Owner, group and permissions (rwx)'],
         ['namei -l <percorso/completo>', 'Permessi di ogni cartella lungo il percorso: spesso il blocco è più in alto | Permissions of every folder along the path: the block is often higher up'],
         ['id', 'Chi sei e in quali gruppi | Who you are and which groups you are in']]);
    E('cambiare-permessi', 'permessi', 'Cambiare i permessi di un file (chmod) | Change file permissions (chmod)',
        'cambiare permessi, chmod, rendere eseguibile, permessi file, 755, 644, rwx | change permissions, chmod, make executable, file permissions, 755, 644, rwx',
        [['chmod 644 <file>', 'rw- per te, r-- per gli altri: file normale | rw- for you, r-- for others: normal file'],
         ['chmod 755 <cartella-o-script>', 'rwx per te, r-x per gli altri: cartelle e script | rwx for you, r-x for others: folders and scripts'],
         ['chmod u+x <script>', 'Aggiunge solo "eseguibile" per il proprietario | Adds only "executable" for the owner']]);
    E('cambiare-proprietario', 'permessi', 'Cambiare proprietario di un file (chown) | Change file owner (chown)',
        'chown, cambiare proprietario, proprietario file, chgrp, cambiare gruppo, owner | chown, change owner, file owner, chgrp, change group, owner',
        [['ls -l <file>', 'Proprietario attuale | Current owner'],
         ['sudo chown <utente>:<gruppo> <file>', 'Imposta proprietario e gruppo | Sets owner and group'],
         ['sudo chown -R <utente>:<gruppo> <cartella>', 'Come sopra per tutta la cartella | Same for the whole folder']],
        '-R cambia tutto l\'albero: un percorso sbagliato (come /) rompe il sistema. | -R changes the whole tree: a wrong path (like /) breaks the system.');
    E('dimenticato-sudo', 'permessi', 'Ho dimenticato di usare sudo | I forgot to use sudo',
        'dimenticato sudo, dimenticato di usare sudo, manca sudo, rilanciare con sudo, ripetere con sudo, devi essere root, serve root | forgot sudo, forgot to use sudo, missing sudo, rerun with sudo, repeat with sudo, must be root',
        [['sudo !!', 'Ripete l\'ultimo comando con sudo davanti | Repeats the last command prefixed with sudo'],
         ['sudo -i', 'Apre una shell da root (esci con exit) | Opens a root shell (leave with exit)']],
        'Con sudo il comando ha pieno potere: rileggi cosa stai rilanciando. | With sudo the command has full power: reread what you are rerunning.');
    E('script-non-eseguibile', 'permessi', 'Eseguire uno script: "Permission denied" o "command not found" | Run a script: "Permission denied" or "command not found"',
        'eseguire script, script non parte, rendere eseguibile, ./script, bash script, sh script | run script, script will not run, make executable, ./script, bash script',
        [['chmod +x <script.sh>', 'Rende il file eseguibile | Makes the file executable'],
         ['./<script.sh>', 'Si usa ./ perché la cartella corrente non è nel PATH | Use ./ because the current folder is not in PATH'],
         ['bash <script.sh>', 'Alternativa senza cambiare i permessi | Alternative without changing permissions']]);
    E('utente-in-gruppo', 'permessi', 'Aggiungere un utente a un gruppo | Add a user to a group',
        'aggiungere utente a gruppo, usermod, gruppo, non fa parte del gruppo, gruppo sudo, gruppo docker | add user to group, usermod, group, not in group, sudo group, docker group',
        [['sudo usermod -aG <gruppo> <utente>', 'Aggiunge (-a è importante: senza toglie gli altri gruppi) | Appends (-a matters: without it other groups are removed)'],
         ['id <utente>', 'Verifica; l\'utente deve riaprire la sessione | Verify; the user must log in again']]);
    E('creare-utente', 'permessi', 'Creare un nuovo utente | Create a new user',
        'creare utente, nuovo utente, aggiungere utente, adduser, useradd | create user, new user, add user, adduser, useradd',
        [['sudo adduser <nome>', 'Debian/Ubuntu: guidato, crea anche la home | Debian/Ubuntu: guided, also creates the home'],
         ['sudo useradd -m -s /bin/bash <nome>', 'Arch/Fedora: crea la home e imposta la shell | Arch/Fedora: creates the home and sets the shell'],
         ['sudo passwd <nome>', 'Imposta la password | Sets the password']]);
    E('cambiare-password', 'permessi', 'Cambiare una password | Change a password',
        'cambiare password, password dimenticata, reset password utente, passwd | change password, forgotten password, reset user password, passwd',
        [['passwd', 'Cambia la tua password | Changes your own password'],
         ['sudo passwd <utente>', 'Imposta quella di un altro utente | Sets another user\'s password']]);
    E('chi-sono', 'permessi', 'Chi sono e a quali gruppi appartengo? | Who am I and which groups do I belong to?',
        'chi sono, utente corrente, miei gruppi, whoami, sono root, sono sudo | who am i, current user, my groups, whoami, am i root, am i sudo',
        [['whoami', 'Nome utente | User name'], ['id', 'UID, GID e gruppi | UID, GID and groups'], ['sudo -l', 'Cosa puoi fare con sudo | What you may do with sudo']]);
    E('eliminare-utente', 'permessi', 'Eliminare un utente | Delete a user',
        'eliminare utente, cancellare utente, rimuovere utente, userdel, deluser | delete user, remove user, userdel, deluser',
        [['sudo ls -la /home/<utente>', 'Guarda cosa c\'è nella home prima | See what is in the home first'],
         ['sudo userdel <utente>', 'Elimina l\'account e mantiene la home | Removes the account and keeps the home'],
         ['sudo userdel -r <utente>', 'Elimina anche home e posta | Also removes home and mail']],
        'Con -r i file dell\'utente sono cancellati per sempre. | With -r the user\'s files are deleted for good.');
    E('utenti-connessi', 'permessi', 'Chi è connesso al sistema? | Who is logged in?',
        'utenti connessi, chi è collegato, sessioni attive, who, last, ultimi accessi | logged in users, who is connected, active sessions, who, last, recent logins',
        [['who', 'Utenti connessi adesso | Users logged in now'], ['w', 'Con cosa stanno facendo | With what they are doing'], ['last -n 10', 'Ultimi 10 accessi | Last 10 logins']]);
    E('sudoers', 'permessi', 'Dare o togliere i permessi sudo | Grant or remove sudo rights',
        'sudoers, dare sudo, utente sudo, amministratore, visudo, non è nel file sudoers | sudoers, give sudo, sudo user, administrator, visudo, not in the sudoers file',
        [['sudo usermod -aG sudo <utente>', 'Debian/Ubuntu: gruppo sudo (su Arch/Fedora il gruppo si chiama wheel) | Debian/Ubuntu: sudo group (on Arch/Fedora it is called wheel)'],
         ['sudo visudo', 'Modifica /etc/sudoers con controllo della sintassi | Edits /etc/sudoers with a syntax check']]);
    E('bloccare-utente', 'permessi', 'Bloccare un account utente | Lock a user account',
        'bloccare utente, disabilitare account, sospendere utente, impedire accesso | lock user, disable account, suspend user, block login',
        [['sudo usermod -L <utente>', 'Blocca la password | Locks the password'],
         ['sudo usermod -U <utente>', 'Lo sblocca di nuovo | Unlocks again'],
         ['sudo chage -l <utente>', 'Stato di scadenza dell\'account | Account expiry status']],
        'Se blocchi il tuo unico utente admin non potrai più entrare. | Locking your only admin user locks you out.');
    E('permessi-ereditati-acl', 'permessi', 'Dare accesso a un file a un utente in più (ACL) | Give one more user access to a file (ACL)',
        'acl, setfacl, getfacl, accesso a un solo utente, permessi extra | acl, setfacl, getfacl, access for one user, extra permissions',
        [['getfacl <file>', 'ACL attuali | Current ACLs'],
         ['setfacl -m u:<utente>:rw <file>', 'Concede lettura/scrittura a quell\'utente | Grants read/write to that user']]);
    E('operation-not-permitted', 'permessi', '"Operation not permitted" anche da root (file immutabile) | "Operation not permitted" even as root (immutable file)',
        'operation not permitted, file immutabile, non riesco a cancellare nemmeno da root, chattr, attributo i | operation not permitted, immutable file, cannot delete even as root, chattr, i attribute',
        [['lsattr <file>', 'Se vedi una "i" il file è immutabile | An "i" means the file is immutable'],
         ['sudo chattr -i <file>', 'Toglie l\'attributo immutabile | Removes the immutable attribute']],
        'Qualcuno lo ha reso immutabile di proposito: sappi perché prima di toglierlo. | Someone made it immutable on purpose: know why before removing it.');
    E('eseguire-come-utente', 'permessi', 'Eseguire un comando come un altro utente | Run a command as another user',
        'come altro utente, sudo -u, su, cambiare utente, diventare root, eseguire come | as another user, sudo -u, su, switch user, become root, run as',
        [['sudo -u <utente> <comando>', 'Un comando singolo come quell\'utente | A single command as that user'],
         ['sudo -iu <utente>', 'Una shell completa come quell\'utente | A full shell as that user'],
         ['su - <utente>', 'Alternativa: chiede la password di quell\'utente | Alternative: asks that user\'s password']]);
    E('cartella-condivisa', 'permessi', 'Cartella condivisa tra più utenti di un gruppo | Folder shared by a group of users',
        'cartella condivisa, directory di gruppo, condividere cartella tra utenti, setgid | shared folder, group directory, share folder between users, setgid',
        [['sudo chgrp <gruppo> <cartella>', 'Assegna il gruppo alla cartella | Assigns the group to the folder'],
         ['sudo chmod 2775 <cartella>', 'Il 2 (setgid) fa ereditare il gruppo ai nuovi file | The 2 (setgid) makes new files inherit the group']]);

    E('servizio-non-parte', 'servizi', 'Un servizio non parte o è fallito | A service will not start or failed',
        'servizio non parte, servizio fallito, failed, non si avvia, systemctl failed, unit failed, demone non parte, non parte nginx, non parte apache | service will not start, service failed, failed, does not start, systemctl failed, unit failed, daemon not starting',
        [['systemctl status <servizio>', 'Stato e ultime righe di log | State and the last log lines'],
         ['journalctl -u <servizio> -b --no-pager | tail -50', 'Gli ultimi 50 messaggi dall\'avvio: la causa è quasi sempre qui | The last 50 messages since boot: the cause is almost always here'],
         ['systemctl cat <servizio>', 'Il file unit che sta usando davvero | The unit file actually in use']]);
    E('avviare-fermare', 'servizi', 'Avviare, fermare o riavviare un servizio | Start, stop or restart a service',
        'avviare servizio, fermare servizio, riavviare servizio, restart, start, stop, systemctl | start service, stop service, restart service, restart, start, stop, systemctl',
        [['sudo systemctl start <servizio>', 'Avvia | Start'],
         ['sudo systemctl restart <servizio>', 'Riavvia (interrompe le connessioni aperte) | Restart (drops open connections)'],
         ['sudo systemctl stop <servizio>', 'Ferma | Stop']],
        'Fermare o riavviare un servizio interrompe chi lo sta usando (database, SSH, web). | Stopping or restarting a service interrupts whoever uses it (database, SSH, web).');
    E('abilitare-avvio', 'servizi', 'Far partire un servizio all\'avvio del sistema | Start a service at boot',
        'abilitare servizio, avvio automatico, partire al boot, enable, disable, autostart | enable service, start at boot, autostart, enable, disable',
        [['sudo systemctl enable --now <servizio>', 'Lo abilita e lo avvia subito | Enables and starts it right now'],
         ['systemctl is-enabled <servizio>', 'Verifica se parte al boot | Check whether it starts at boot']]);
    E('ricaricare-config', 'servizi', 'Applicare una nuova configurazione senza fermare il servizio | Apply new config without stopping the service',
        'ricaricare configurazione, reload, applicare config, senza riavviare, nginx reload | reload configuration, reload, apply config, without restart, nginx reload',
        [['sudo nginx -t', 'Controlla la sintassi prima (per nginx; altri servizi hanno un comando simile) | Check the syntax first (for nginx; other services have a similar command)'],
         ['sudo systemctl reload <servizio>', 'Rilegge la configurazione senza interrompere le connessioni | Rereads the configuration without dropping connections']]);
    E('servizi-falliti', 'servizi', 'Quali servizi sono falliti? | Which services failed?',
        'servizi falliti, unit fallite, cosa non funziona, degraded, reset-failed | failed services, failed units, what is broken, degraded, reset-failed',
        [['systemctl --failed', 'Elenco delle unit in errore | List of units in error'],
         ['sudo systemctl reset-failed', 'Azzera lo stato "failed" dopo aver risolto | Clears the "failed" state after fixing']]);
    E('servizi-attivi', 'servizi', 'Elencare i servizi attivi | List running services',
        'elenco servizi, servizi attivi, servizi in esecuzione, cosa gira, demoni | list services, running services, what is running, daemons',
        [['systemctl list-units --type=service --state=running', 'Servizi in esecuzione adesso | Services running now'],
         ['systemctl list-unit-files --state=enabled', 'Servizi che partono al boot | Services that start at boot']]);
    E('creare-servizio', 'servizi', 'Creare un servizio systemd per il mio programma | Create a systemd service for my program',
        'creare servizio, nuovo servizio, unit file, systemd service, far partire script come servizio, demone personale | create service, new service, unit file, systemd service, run script as service, own daemon',
        [['sudo systemctl edit --force --full <nome>.service', 'Apre l\'editor: scrivi [Unit] Description=, [Service] ExecStart=<percorso assoluto>, Restart=on-failure, [Install] WantedBy=multi-user.target | Opens the editor: write [Unit] Description=, [Service] ExecStart=<absolute path>, Restart=on-failure, [Install] WantedBy=multi-user.target'],
         ['sudo systemctl daemon-reload', 'Rilegge i file unit | Rereads the unit files'],
         ['sudo systemctl enable --now <nome>.service', 'Abilita e avvia | Enable and start']]);
    E('avvio-lento', 'servizi', 'Il sistema ci mette tanto ad avviarsi | The system takes long to boot',
        'avvio lento, boot lento, ci mette tanto ad accendersi, tempo di avvio, systemd-analyze | slow boot, slow startup, takes long to boot, boot time, systemd-analyze',
        [['systemd-analyze', 'Tempo totale di avvio | Total boot time'],
         ['systemd-analyze blame | head', 'I servizi più lenti | The slowest services'],
         ['systemd-analyze critical-chain', 'La catena che ha trattenuto l\'avvio | The chain that held the boot back']]);
    E('unit-cambiata', 'servizi', '"Unit file changed on disk" dopo aver modificato un servizio | "Unit file changed on disk" after editing a service',
        'daemon-reload, unit cambiata, modificato servizio, changed on disk | daemon-reload, unit changed, edited service, changed on disk',
        [['sudo systemctl daemon-reload', 'Rilegge i file unit modificati | Rereads the edited unit files'],
         ['sudo systemctl restart <servizio>', 'Poi riavvia il servizio | Then restart the service']]);
    E('timer-systemd', 'servizi', 'Vedere i timer di systemd | See systemd timers',
        'timer systemd, timer attivi, prossima esecuzione, systemd timer | systemd timers, active timers, next run, systemd timer',
        [['systemctl list-timers --all', 'Prossima e ultima esecuzione di ogni timer | Next and last run of each timer']]);
    E('spegnere-riavviare', 'servizi', 'Spegnere o riavviare il computer | Shut down or reboot the computer',
        'spegnere, riavviare, reboot, shutdown, poweroff, spegnimento programmato | shut down, reboot, restart computer, poweroff, scheduled shutdown',
        [['sudo reboot', 'Riavvia subito | Reboots now'],
         ['sudo shutdown -h +10', 'Spegne tra 10 minuti | Powers off in 10 minutes'],
         ['sudo shutdown -c', 'Annulla uno spegnimento programmato | Cancels a scheduled shutdown']],
        'Su un server remoto controlla chi è connesso (who) prima di riavviare. | On a remote server check who is logged in (who) before rebooting.');
    E('web-server-errore', 'servizi', 'Nginx o Apache danno errore 502 / 500 | Nginx or Apache return 502 / 500',
        'errore 502, bad gateway, errore 500, nginx errore, apache errore, sito non carica, 504 | 502 error, bad gateway, 500 error, nginx error, apache error, site not loading, 504',
        [['sudo tail -n 50 /var/log/nginx/error.log', 'L\'errore preciso (per Apache: /var/log/apache2/error.log) | The exact error (for Apache: /var/log/apache2/error.log)'],
         ['sudo nginx -t', 'La configurazione è valida? | Is the configuration valid?'],
         ['systemctl status php-fpm', 'Il backend (PHP/app) è vivo? Il nome varia: php8.3-fpm... | Is the backend (PHP/app) alive? The name varies: php8.3-fpm...']]);

    E('log-tempo-reale', 'log', 'Vedere i log in tempo reale | Watch logs live',
        'log in tempo reale, seguire log, tail f, follow, log live, journalctl -f | live logs, follow logs, tail -f, follow, journalctl -f',
        [['journalctl -f', 'Tutto il journal in diretta (Ctrl+C per uscire) | The whole journal live (Ctrl+C to quit)'],
         ['journalctl -u <servizio> -f', 'Solo un servizio | One service only'],
         ['tail -f /var/log/<file.log>', 'Un file di log classico | A classic log file']]);
    E('log-servizio', 'log', 'Log di un servizio in un certo periodo | Logs of a service in a given period',
        'log servizio, log di un servizio, journalctl, log di oggi, log ultima ora, errori del servizio | service logs, logs of a service, journalctl, today logs, last hour logs',
        [['journalctl -u <servizio> --since "1 hour ago" --no-pager', 'Ultima ora | Last hour'],
         ['journalctl -u <servizio> --since today --no-pager | tail -100', 'Da oggi, ultime 100 righe | Since today, last 100 lines']]);
    E('errori-recenti', 'log', 'Cosa è andato storto di recente? Errori nei log | What went wrong lately? Errors in the logs',
        'errori recenti, errori sistema, cosa è andato storto, errori nel log, problemi sistema | recent errors, system errors, what went wrong, errors in the log, system problems',
        [['journalctl -p err -b --no-pager | tail -50', 'Errori da questo avvio | Errors since this boot'],
         ['sudo dmesg -T --level=err,warn | tail -30', 'Errori del kernel e dell\'hardware | Kernel and hardware errors']]);
    E('log-boot-precedente', 'log', 'Perché si è riavviato o spento? Log dell\'avvio precedente | Why did it reboot or shut down? Previous boot logs',
        'avvio precedente, crash, riavviato da solo, si è spento, perché si è riavviato, log ultimo boot | previous boot, crash, rebooted on its own, shut itself off, why did it reboot, last boot log',
        [['journalctl --list-boots', 'Elenco degli avvii registrati | List of recorded boots'],
         ['journalctl -b -1 -p warning --no-pager | tail -50', 'Avvisi ed errori dell\'avvio precedente (le ultime righe dicono come è finito) | Warnings and errors of the previous boot (the last lines show how it ended)'],
         ['last -x reboot shutdown | head', 'Quando ci sono stati riavvii e spegnimenti | When reboots and shutdowns happened']]);
    E('messaggi-kernel', 'log', 'Messaggi del kernel (dmesg) | Kernel messages (dmesg)',
        'dmesg, messaggi kernel, driver, hardware errori, usb collegata, kernel log | dmesg, kernel messages, driver, hardware errors, usb plugged, kernel log',
        [['sudo dmesg -T | tail -50', 'Ultimi messaggi con data leggibile | Last messages with readable dates'],
         ['sudo dmesg -w', 'In diretta: collega un dispositivo e guarda cosa dice | Live: plug a device and see what it says']]);
    E('journal-spazio', 'log', 'Il journal occupa troppo spazio | The journal uses too much space',
        'journal grande, log occupano spazio, journald, ridurre log, pulire journal | big journal, logs take space, journald, shrink logs, clean journal',
        [['journalctl --disk-usage', 'Quanto occupa | How much it takes'],
         ['sudo journalctl --vacuum-size=200M', 'Lo riduce a 200 MB cancellando i più vecchi | Shrinks it to 200 MB deleting the oldest']],
        'I log più vecchi vengono cancellati per sempre. | The oldest logs are deleted for good.');
    E('cercare-nei-log', 'log', 'Cercare un errore dentro i file di log | Search for an error inside log files',
        'cercare nei log, grep log, trovare errore nel log, file log, syslog | search logs, grep log, find error in log, log file, syslog',
        [['grep -i "error" /var/log/<file.log> | tail -50', 'Ultimi 50 errori | Last 50 errors'],
         ['zgrep -i "error" /var/log/<file.log>.*.gz', 'Anche nei log ruotati e compressi | Also in rotated, compressed logs'],
         ['grep -c "error" /var/log/<file.log>', 'Quante volte compare | How many times it appears']]);
    E('login-falliti', 'log', 'Tentativi di accesso falliti | Failed login attempts',
        'login falliti, tentativi di accesso, password sbagliate, attacco brute force, accessi sospetti | failed logins, login attempts, wrong passwords, brute force attack, suspicious logins',
        [['sudo journalctl -u ssh -u sshd --since today --no-pager | grep -i "failed" | tail -30', 'Falliti via SSH oggi (il servizio si chiama ssh o sshd) | Failed via SSH today (the service is named ssh or sshd)'],
         ['sudo lastb | head', 'Ultimi accessi falliti | Last failed logins']]);
    E('log-nginx-ip', 'log', 'Chi visita di più il mio sito? (log di Nginx) | Who visits my site most? (Nginx log)',
        'log nginx, ip che visitano, visitatori, access log, richieste, traffico sito, ip più attivi | nginx log, visiting ips, visitors, access log, requests, site traffic, top ips',
        [['awk \'{print $1}\' /var/log/nginx/access.log | sort | uniq -c | sort -rn | head', 'I 10 IP con più richieste | The 10 IPs with the most requests'],
         ['awk \'{print $9}\' /var/log/nginx/access.log | sort | uniq -c | sort -rn', 'Quanti 200, 404, 500... | How many 200, 404, 500...']]);
    E('logrotate', 'log', 'Controllare la rotazione dei log (logrotate) | Check log rotation (logrotate)',
        'logrotate, rotazione log, log non ruotano, log enormi | logrotate, log rotation, logs not rotating, huge logs',
        [['sudo logrotate -d /etc/logrotate.conf', 'Prova a secco: mostra cosa farebbe senza farlo | Dry run: shows what it would do without doing it'],
         ['ls -lh /var/log | sort -k5 -h | tail', 'I log più grandi | The biggest logs']]);
    E('quando-riavviato', 'log', 'Da quanto tempo è acceso il sistema? | How long has the system been up?',
        'uptime, da quanto è acceso, ultimo riavvio, quando si è riavviato | uptime, how long up, last reboot, when did it reboot',
        [['uptime -p', 'Da quanto è acceso, leggibile | Time up, readable'],
         ['uptime -s', 'Data e ora dell\'ultimo avvio | Date and time of the last boot']]);

    E('ssh-non-connette', 'ssh', 'Non riesco a connettermi in SSH | I cannot connect over SSH',
        'ssh non funziona, non riesco a connettermi, connection refused, connection timed out, ssh timeout, non mi collego, ssh rifiutata, no route to host | ssh not working, cannot connect, connection refused, connection timed out, ssh timeout, ssh refused, no route to host',
        [['ssh -v <utente>@<host>', 'Modalità dettagliata: l\'ultimo messaggio dice dove si ferma | Verbose mode: the last message says where it stops'],
         ['nc -zv <host> 22', 'La porta 22 è raggiungibile? (timeout = firewall o rete; refused = sshd spento) | Is port 22 reachable? (timeout = firewall or network; refused = sshd down)'],
         ['ping -c 3 <host>', 'L\'host è acceso e raggiungibile? | Is the host up and reachable?'],
         ['systemctl status sshd', 'Sul server: il servizio è attivo? (su Debian si chiama ssh) | On the server: is the service active? (on Debian it is called ssh)']]);
    E('ssh-permission-denied', 'ssh', 'SSH: "Permission denied (publickey)" | SSH: "Permission denied (publickey)"',
        'ssh permission denied, publickey, permission denied publickey, chiave ssh non accettata, accesso ssh negato, password ssh non accettata, too many authentication failures | ssh permission denied, publickey, permission denied publickey, ssh key not accepted, ssh access denied, too many authentication failures',
        [['ssh -v <utente>@<host>', 'Guarda quali chiavi prova e cosa risponde il server | See which keys it tries and what the server answers'],
         ['ls -ld ~/.ssh ~/.ssh/authorized_keys', 'Sul server: la cartella deve essere 700 e il file 600, di tua proprietà | On the server: the folder must be 700 and the file 600, owned by you'],
         ['chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys', 'Sistema i permessi (sul server) | Fixes the permissions (on the server)'],
         ['ssh -i ~/.ssh/<chiave> <utente>@<host>', 'Indica la chiave giusta a mano | Pass the right key by hand']]);
    E('ssh-chiave', 'ssh', 'Creare una chiave SSH e copiarla sul server | Create an SSH key and copy it to the server',
        'chiave ssh, ssh-keygen, login senza password, ssh-copy-id, accesso con chiave, generare chiave | ssh key, ssh-keygen, passwordless login, ssh-copy-id, key login, generate key',
        [['ssh-keygen -t ed25519 -C "<commento>"', 'Crea la coppia di chiavi (usa una passphrase) | Creates the key pair (use a passphrase)'],
         ['ssh-copy-id <utente>@<host>', 'Installa la chiave pubblica sul server | Installs the public key on the server'],
         ['ssh <utente>@<host>', 'Ora entra senza password del server | Now it logs in without the server password']]);
    E('copiare-su-server', 'ssh', 'Copiare file da/verso un server (scp, rsync) | Copy files to/from a server (scp, rsync)',
        'scp, copiare file sul server, caricare file, scaricare dal server, rsync ssh, trasferire file | scp, copy file to server, upload file, download from server, rsync ssh, transfer files',
        [['scp <file> <utente>@<host>:<cartella>/', 'Verso il server | To the server'],
         ['scp <utente>@<host>:<percorso> .', 'Dal server alla cartella corrente | From the server to the current folder'],
         ['rsync -avzh --progress <cartella>/ <utente>@<host>:<cartella>/', 'Cartelle intere, riprende se si interrompe | Whole folders, resumes if interrupted']]);
    E('tunnel-ssh', 'ssh', 'Raggiungere una porta del server tramite tunnel SSH | Reach a server port through an SSH tunnel',
        'tunnel ssh, port forwarding, inoltro porta, ssh -L, accedere a servizio interno, proxy ssh | ssh tunnel, port forwarding, ssh -L, reach internal service, ssh proxy',
        [['ssh -L 8080:localhost:<80> <utente>@<host>', 'Apri http://localhost:8080 e arrivi alla porta 80 del server | Open http://localhost:8080 and you reach the server port 80'],
         ['ssh -N -D 1080 <utente>@<host>', 'Proxy SOCKS locale sulla porta 1080 | Local SOCKS proxy on port 1080']]);
    E('sshd-config', 'ssh', 'Cambiare la configurazione di SSH (porta, solo chiavi) | Change SSH configuration (port, keys only)',
        'sshd_config, cambiare porta ssh, disabilitare password ssh, sicurezza ssh, configurare ssh server | sshd_config, change ssh port, disable ssh password, ssh hardening, configure ssh server',
        [['sudo nano /etc/ssh/sshd_config', 'Es. Port, PasswordAuthentication no, PermitRootLogin no | E.g. Port, PasswordAuthentication no, PermitRootLogin no'],
         ['sudo sshd -t', 'Controlla la sintassi: nessun output = ok | Checks syntax: no output = ok'],
         ['sudo systemctl reload sshd', 'Applica (su Debian: ssh). Tieni aperta una seconda sessione per sicurezza | Apply (on Debian: ssh). Keep a second session open to be safe']],
        'Un errore qui può chiuderti fuori dal server: prima di chiudere la sessione prova un nuovo accesso. | A mistake here can lock you out: test a new login before closing your session.');
    E('host-key-cambiata', 'ssh', '"REMOTE HOST IDENTIFICATION HAS CHANGED" | "REMOTE HOST IDENTIFICATION HAS CHANGED"',
        'host key cambiata, identification has changed, known_hosts, offending key, avviso ssh chiave server | host key changed, identification has changed, known_hosts, offending key, ssh warning server key',
        [['ssh-keygen -R <host>', 'Toglie la vecchia chiave da known_hosts | Removes the old key from known_hosts'],
         ['ssh <utente>@<host>', 'Riconnettiti e accetta la nuova impronta | Reconnect and accept the new fingerprint']],
        'Può essere una reinstallazione, ma anche un attacco: verifica l\'impronta con l\'amministratore. | It may be a reinstall, but also an attack: verify the fingerprint with the admin.');
    E('ssh-config-alias', 'ssh', 'Accorciare il comando SSH con un alias | Shorten the SSH command with an alias',
        'alias ssh, ssh config, scorciatoia ssh, nome breve server, non ricordo host | ssh alias, ssh config, ssh shortcut, short server name',
        [['nano ~/.ssh/config', 'Aggiungi: Host <alias> / HostName <host> / User <utente> / Port <porta> | Add: Host <alias> / HostName <host> / User <user> / Port <port>'],
         ['ssh <alias>', 'Da ora basta questo | From now on this is enough']]);
    E('ssh-agent', 'ssh', 'Non voler digitare la passphrase ogni volta (ssh-agent) | Stop typing the passphrase every time (ssh-agent)',
        'ssh-agent, ssh-add, passphrase, passphrase ogni volta, chiave sbloccata | ssh-agent, ssh-add, passphrase, passphrase every time, unlock key',
        [['eval "$(ssh-agent -s)"', 'Avvia l\'agente per questa shell | Starts the agent for this shell'],
         ['ssh-add ~/.ssh/<chiave>', 'Sblocca la chiave una volta | Unlocks the key once'],
         ['ssh-add -l', 'Chiavi caricate | Loaded keys']]);
    E('ssh-timeout-sessione', 'ssh', 'La sessione SSH si chiude da sola o si blocca | The SSH session drops or freezes',
        'ssh si blocca, ssh si disconnette, broken pipe, sessione ssh cade, keepalive, connessione ssh instabile | ssh freezes, ssh disconnects, broken pipe, ssh session drops, keepalive, unstable ssh',
        [['ssh -o ServerAliveInterval=60 <utente>@<host>', 'Manda un segnale ogni 60 secondi per tenere viva la connessione | Sends a signal every 60 seconds to keep the connection alive'],
         ['tmux new -s <nome>', 'Così se cade il lavoro continua sul server | So if it drops the work continues on the server']]);
    E('ssh-chi-connesso', 'ssh', 'Chi è connesso al mio server via SSH? | Who is connected to my server over SSH?',
        'chi è connesso ssh, sessioni ssh, ssh attive, controllare accessi ssh | who is connected ssh, ssh sessions, active ssh, check ssh logins',
        [['who', 'Sessioni aperte con IP di provenienza | Open sessions with the source IP'],
         ['ss -tn state established "( sport = :22 )"', 'Connessioni TCP sulla porta 22 | TCP connections on port 22']]);
    E('ssh-porta-diversa', 'ssh', 'Connettersi in SSH a una porta diversa | Connect over SSH to a different port',
        'ssh porta diversa, ssh -p, porta ssh non standard, porta 2222 | ssh different port, ssh -p, non standard ssh port, port 2222',
        [['ssh -p <2222> <utente>@<host>', 'Indica la porta con -p (minuscolo) | Give the port with -p (lowercase)'],
         ['scp -P <2222> <file> <utente>@<host>:', 'Con scp la porta è -P (maiuscolo) | With scp the port is -P (uppercase)']]);
    E('montare-remoto', 'ssh', 'Montare una cartella del server sul mio computer (sshfs) | Mount a server folder on my computer (sshfs)',
        'sshfs, montare cartella remota, cartella server locale, file system remoto | sshfs, mount remote folder, server folder locally, remote filesystem',
        [['mkdir -p ~/remoto', 'Cartella di mount locale | Local mount folder'],
         ['sshfs <utente>@<host>:<cartella> ~/remoto', 'Monta (pacchetto sshfs) | Mounts (sshfs package)'],
         ['fusermount -u ~/remoto', 'Smonta | Unmounts']]);









    const EXTRA = [].concat(
[
{ id: 'pacchetti-installa', cat: 'pacchetti', problem: { it: 'Come installo un programma', en: 'How do I install a program' },
  keys: { it: ['installare','programma','pacchetto','software','apt','pacman','dnf','aggiungere'], en: ['install','program','package','software','apt','pacman','dnf','add'] },
  steps: [ { cmd: 'sudo apt install <pacchetto>', why: { it: 'Debian, Ubuntu, Mint', en: 'Debian, Ubuntu, Mint' } }, { cmd: 'sudo pacman -S <pacchetto>', why: { it: 'Arch, Manjaro', en: 'Arch, Manjaro' } }, { cmd: 'sudo dnf install <pacchetto>', why: { it: 'Fedora, RHEL', en: 'Fedora, RHEL' } } ] },
{ id: 'pacchetti-cerca', cat: 'pacchetti', problem: { it: 'Cerco un pacchetto ma non so il nome esatto', en: 'I am looking for a package but do not know its exact name' },
  keys: { it: ['cercare','ricerca','pacchetto','nome','trovare','search'], en: ['search','find','package','name','lookup','apt-cache'] },
  steps: [ { cmd: 'apt search <parola>', why: { it: 'Cerca nei repository apt', en: 'Searches the apt repositories' } }, { cmd: 'pacman -Ss <parola>', why: { it: 'Cerca nei repository pacman', en: 'Searches the pacman repositories' } }, { cmd: 'dnf search <parola>', why: { it: 'Cerca nei repository dnf', en: 'Searches the dnf repositories' } } ] },
{ id: 'pacchetti-info', cat: 'pacchetti', problem: { it: 'Voglio vedere versione e descrizione di un pacchetto', en: 'I want to see the version and description of a package' },
  keys: { it: ['informazioni','info','versione','descrizione','dettagli','pacchetto'], en: ['info','version','description','details','show','package'] },
  steps: [ { cmd: 'apt show <pacchetto>', why: { it: 'Mostra versione, dipendenze e descrizione (apt)', en: 'Shows version, dependencies and description (apt)' } }, { cmd: 'pacman -Si <pacchetto>', why: { it: 'Stessa cosa su Arch (-Qi se è già installato)', en: 'Same on Arch (-Qi if already installed)' } }, { cmd: 'dnf info <pacchetto>', why: { it: 'Stessa cosa su Fedora', en: 'Same on Fedora' } } ] },
{ id: 'pacchetti-aggiorna', cat: 'pacchetti', problem: { it: 'Come aggiorno tutto il sistema', en: 'How do I update the whole system' },
  keys: { it: ['aggiornare','aggiornamento','update','upgrade','sistema','tutto'], en: ['update','upgrade','system','everything','refresh','patch'] },
  steps: [ { cmd: 'sudo apt update && sudo apt upgrade', why: { it: 'Aggiorna l\'elenco dei pacchetti e poi li aggiorna (apt)', en: 'Refreshes the package list, then upgrades (apt)' } }, { cmd: 'sudo pacman -Syu', why: { it: 'Sincronizza e aggiorna tutto su Arch', en: 'Syncs and upgrades everything on Arch' } }, { cmd: 'sudo dnf upgrade --refresh', why: { it: 'Aggiorna tutto su Fedora', en: 'Upgrades everything on Fedora' } } ] },
{ id: 'pacchetti-rimuovi', cat: 'pacchetti', problem: { it: 'Voglio disinstallare un programma', en: 'I want to uninstall a program' },
  keys: { it: ['disinstallare','rimuovere','cancellare','togliere','remove','programma'], en: ['uninstall','remove','delete','program','package'] },
  steps: [ { cmd: 'sudo apt remove <pacchetto>', why: { it: 'Toglie il programma ma lascia i file di configurazione (apt)', en: 'Removes the program but keeps config files (apt)' } }, { cmd: 'sudo pacman -Rs <pacchetto>', why: { it: 'Toglie il pacchetto e le dipendenze non usate da altri (Arch)', en: 'Removes the package and dependencies nothing else needs (Arch)' } }, { cmd: 'sudo dnf remove <pacchetto>', why: { it: 'Disinstalla su Fedora', en: 'Uninstalls on Fedora' } } ],
  warn: { it: 'Controlla l\'elenco dei pacchetti che verranno rimossi prima di confermare: le dipendenze possono portarsi via altro software.', en: 'Read the list of packages to be removed before confirming: dependencies can take other software with them.' } },
{ id: 'pacchetti-purge-config', cat: 'pacchetti', problem: { it: 'Disinstallare un pacchetto cancellando anche la sua configurazione', en: 'Uninstall a package and delete its configuration too' },
  keys: { it: ['purge','configurazione','cancellare','completamente','disinstallare','residui'], en: ['purge','configuration','config','completely','uninstall','leftovers'] },
  steps: [ { cmd: 'sudo apt purge <pacchetto>', why: { it: 'Rimuove il pacchetto e i file di configurazione in /etc', en: 'Removes the package and its config files in /etc' } } ],
  warn: { it: 'Le tue impostazioni personalizzate in /etc vanno perse: fai una copia prima se ti servono.', en: 'Your custom settings in /etc are lost: copy them first if you need them.' } },
{ id: 'pacchetti-non-trovato', cat: 'pacchetti', problem: { it: 'Errore "Unable to locate package" o pacchetto non trovato', en: 'Error "Unable to locate package" or package not found' },
  keys: { it: ['non trovato','unable to locate','impossibile trovare','pacchetto','errore','apt update'], en: ['not found','unable to locate','cannot find','package','error','apt update'] },
  steps: [ { cmd: 'sudo apt update', why: { it: 'Spesso l\'elenco dei pacchetti è vecchio o vuoto', en: 'Often the package list is stale or empty' } }, { cmd: 'apt search <parte-del-nome>', why: { it: 'Controlla il nome esatto: potrebbe essere diverso', en: 'Check the exact name: it may differ' } }, { cmd: 'apt policy <pacchetto>', why: { it: 'Mostra se esiste in qualche repository attivo', en: 'Shows whether any enabled repository provides it' } } ] },
{ id: 'pacchetti-dipendenze-rotte', cat: 'pacchetti', problem: { it: 'Dipendenze rotte o installazione interrotta a metà', en: 'Broken dependencies or an interrupted installation' },
  keys: { it: ['dipendenze','rotte','broken','interrotta','unmet dependencies','riparare'], en: ['dependencies','broken','interrupted','unmet dependencies','fix','repair'] },
  steps: [ { cmd: 'sudo dpkg --configure -a', why: { it: 'Termina la configurazione dei pacchetti rimasti a metà', en: 'Finishes configuring half-installed packages' } }, { cmd: 'sudo apt --fix-broken install', why: { it: 'Prova a risolvere le dipendenze mancanti', en: 'Tries to resolve missing dependencies' } }, { cmd: 'sudo apt update && sudo apt full-upgrade', why: { it: 'Riallinea le versioni, risolvendo anche conflitti', en: 'Realigns versions, resolving conflicts too' } } ] },
{ id: 'pacchetti-dpkg-lock', cat: 'pacchetti', problem: { it: 'Errore "Could not get lock /var/lib/dpkg/lock"', en: 'Error "Could not get lock /var/lib/dpkg/lock"' },
  keys: { it: ['lock','bloccato','dpkg','apt','occupato','altro processo'], en: ['lock','locked','dpkg','apt','busy','another process'] },
  steps: [ { cmd: 'ps aux | grep -E \'apt|dpkg\'', why: { it: 'Vedi quale processo tiene il blocco: di solito basta aspettare che finisca', en: 'See which process holds the lock: usually just wait for it to finish' } }, { cmd: 'sudo lsof /var/lib/dpkg/lock-frontend', why: { it: 'Mostra il PID che usa il file di blocco', en: 'Shows the PID using the lock file' } }, { cmd: 'sudo kill <pid>', why: { it: 'Solo se il processo è bloccato davvero; poi esegui sudo dpkg --configure -a', en: 'Only if the process is truly stuck; then run sudo dpkg --configure -a' } } ],
  warn: { it: 'Non cancellare i file di lock a mano mentre un aggiornamento è in corso: puoi corrompere il database dei pacchetti.', en: 'Do not delete lock files by hand while an upgrade runs: you can corrupt the package database.' } },
{ id: 'pacchetti-chi-possiede-file', cat: 'pacchetti', problem: { it: 'Quale pacchetto ha installato questo file', en: 'Which package installed this file' },
  keys: { it: ['quale pacchetto','proprietario','file','appartiene','dpkg -S','pacman -Qo'], en: ['which package','owns','file','belongs','dpkg -S','pacman -Qo'] },
  steps: [ { cmd: 'dpkg -S /percorso/del/file', why: { it: 'Debian/Ubuntu: dice a quale pacchetto appartiene', en: 'Debian/Ubuntu: tells which package owns it' } }, { cmd: 'pacman -Qo /percorso/del/file', why: { it: 'Arch', en: 'Arch' } }, { cmd: 'rpm -qf /percorso/del/file', why: { it: 'Fedora/RHEL', en: 'Fedora/RHEL' } } ] },
{ id: 'pacchetti-file-del-pacchetto', cat: 'pacchetti', problem: { it: 'Quali file ha installato un pacchetto', en: 'Which files did a package install' },
  keys: { it: ['file','contenuto','pacchetto','elenco','dove','installato'], en: ['files','content','package','list','where','installed'] },
  steps: [ { cmd: 'dpkg -L <pacchetto>', why: { it: 'Debian/Ubuntu: elenca i file installati', en: 'Debian/Ubuntu: lists installed files' } }, { cmd: 'pacman -Ql <pacchetto>', why: { it: 'Arch', en: 'Arch' } }, { cmd: 'rpm -ql <pacchetto>', why: { it: 'Fedora/RHEL', en: 'Fedora/RHEL' } } ] },
{ id: 'pacchetti-elenco-installati', cat: 'pacchetti', problem: { it: 'Elencare i pacchetti installati', en: 'List installed packages' },
  keys: { it: ['elenco','installati','lista','pacchetti','quali','installato'], en: ['list','installed','packages','which','show all'] },
  steps: [ { cmd: 'apt list --installed', why: { it: 'Tutti i pacchetti installati (apt)', en: 'All installed packages (apt)' } }, { cmd: 'apt list --installed | grep <nome>', why: { it: 'Per controllare se uno specifico è presente', en: 'To check whether a specific one is present' } }, { cmd: 'pacman -Qe', why: { it: 'Arch: solo quelli installati esplicitamente da te', en: 'Arch: only those you explicitly installed' } }, { cmd: 'dnf list installed', why: { it: 'Fedora', en: 'Fedora' } } ] },
{ id: 'pacchetti-pulisci-cache', cat: 'pacchetti', problem: { it: 'Liberare spazio dalla cache dei pacchetti', en: 'Free space from the package cache' },
  keys: { it: ['cache','pulire','spazio','liberare','scaricati','clean'], en: ['cache','clean','space','free','downloaded','clear'] },
  steps: [ { cmd: 'sudo apt clean', why: { it: 'Cancella i .deb scaricati in /var/cache/apt', en: 'Deletes downloaded .deb files in /var/cache/apt' } }, { cmd: 'sudo pacman -Sc', why: { it: 'Arch: toglie dalla cache le versioni non installate', en: 'Arch: drops uninstalled versions from the cache' } }, { cmd: 'sudo dnf clean all', why: { it: 'Fedora', en: 'Fedora' } } ],
  warn: { it: 'Dopo la pulizia i pacchetti vanno riscaricati se ti servono di nuovo (per esempio per tornare a una versione precedente).', en: 'After cleaning, packages have to be downloaded again if you need them (for example to roll back to an older version).' } },
{ id: 'pacchetti-orfani', cat: 'pacchetti', problem: { it: 'Eliminare i pacchetti orfani e inutilizzati', en: 'Remove orphaned and unused packages' },
  keys: { it: ['orfani','inutilizzati','autoremove','dipendenze','pulizia','non servono'], en: ['orphans','unused','autoremove','dependencies','cleanup','not needed'] },
  steps: [ { cmd: 'apt-get -s autoremove', why: { it: 'Simulazione: mostra cosa verrebbe tolto senza toccare nulla', en: 'Simulation: shows what would be removed without touching anything' } }, { cmd: 'sudo apt autoremove', why: { it: 'Rimuove davvero le dipendenze non più necessarie', en: 'Actually removes dependencies no longer needed' } }, { cmd: 'pacman -Qtdq', why: { it: 'Arch: elenca gli orfani (poi sudo pacman -Rns $(pacman -Qtdq))', en: 'Arch: lists orphans (then sudo pacman -Rns $(pacman -Qtdq))' } } ],
  warn: { it: 'Leggi sempre la lista della simulazione: autoremove può togliere qualcosa che usi ancora.', en: 'Always read the simulation list first: autoremove may remove something you still use.' } },
{ id: 'pacchetti-aggiungi-repo', cat: 'pacchetti', problem: { it: 'Aggiungere un repository (PPA) esterno', en: 'Add an external repository (PPA)' },
  keys: { it: ['repository','ppa','aggiungere','sorgente','add-apt-repository','sources.list'], en: ['repository','ppa','add','source','add-apt-repository','sources.list'] },
  steps: [ { cmd: 'sudo add-apt-repository ppa:<utente>/<ppa>', why: { it: 'Ubuntu: aggiunge il PPA indicato', en: 'Ubuntu: adds the given PPA' } }, { cmd: 'sudo apt update', why: { it: 'Necessario per vedere i nuovi pacchetti', en: 'Needed to see the new packages' } }, { cmd: 'sudo dnf config-manager addrepo --from-repofile=<url>', why: { it: 'Fedora 41 e successive: aggiunge un repo da file .repo', en: 'Fedora 41 and later: adds a repo from a .repo file' } } ],
  warn: { it: 'Aggiungi solo repository di cui ti fidi: possono sostituire pacchetti di sistema.', en: 'Only add repositories you trust: they can replace system packages.' } },
{ id: 'pacchetti-bloccati-hold', cat: 'pacchetti', problem: { it: 'Impedire l\'aggiornamento di un pacchetto (hold)', en: 'Stop a package from being upgraded (hold)' },
  keys: { it: ['bloccare','hold','versione','non aggiornare','mark hold','fissare'], en: ['hold','pin','version','do not upgrade','mark hold','freeze'] },
  steps: [ { cmd: 'sudo apt-mark hold <pacchetto>', why: { it: 'Blocca la versione attuale', en: 'Keeps the current version' } }, { cmd: 'apt-mark showhold', why: { it: 'Elenca i pacchetti bloccati', en: 'Lists held packages' } }, { cmd: 'sudo apt-mark unhold <pacchetto>', why: { it: 'Toglie il blocco', en: 'Removes the hold' } } ] },
{ id: 'pacchetti-trattenuti-aggiornamento', cat: 'pacchetti', problem: { it: 'L\'upgrade dice "pacchetti trattenuti" (kept back)', en: 'Upgrade says packages "kept back"' },
  keys: { it: ['trattenuti','kept back','upgrade','non si aggiorna','bloccati'], en: ['kept back','upgrade','not updating','held','stuck'] },
  steps: [ { cmd: 'apt-mark showhold', why: { it: 'Controlla prima se li hai bloccati tu', en: 'First check whether you held them yourself' } }, { cmd: 'sudo apt full-upgrade', why: { it: 'Permette di installare/rimuovere pacchetti per risolvere nuove dipendenze', en: 'Allows installing/removing packages to satisfy new dependencies' } } ] },
{ id: 'pacchetti-installa-deb', cat: 'pacchetti', problem: { it: 'Installare un file .deb scaricato', en: 'Install a downloaded .deb file' },
  keys: { it: ['deb','installare','file','scaricato','dpkg','pacchetto locale'], en: ['deb','install','file','downloaded','dpkg','local package'] },
  steps: [ { cmd: 'sudo apt install ./<file>.deb', why: { it: 'Installa il file e scarica da solo le dipendenze (serve ./ davanti)', en: 'Installs the file and fetches dependencies itself (needs ./ in front)' } } ] },
{ id: 'pacchetti-versione-installata', cat: 'pacchetti', problem: { it: 'Quale versione ho installato e quali sono disponibili', en: 'Which version is installed and which are available' },
  keys: { it: ['versione','installata','disponibili','policy','madison'], en: ['version','installed','available','policy','madison'] },
  steps: [ { cmd: 'apt policy <pacchetto>', why: { it: 'Mostra versione installata, candidata e repository', en: 'Shows installed and candidate versions and repositories' } }, { cmd: 'sudo apt install <pacchetto>=<versione>', why: { it: 'Installa una versione precisa (anche più vecchia)', en: 'Installs an exact version (even an older one)' } } ] },

{ id: 'archivi-estrai-tar', cat: 'archivi', problem: { it: 'Estrarre un file .tar.gz / .tgz', en: 'Extract a .tar.gz / .tgz file' },
  keys: { it: ['estrarre','decomprimere','tar.gz','tgz','tar','aprire archivio'], en: ['extract','decompress','tar.gz','tgz','tar','open archive'] },
  steps: [ { cmd: 'tar -xzf <archivio>.tar.gz', why: { it: 'x estrai, z gzip, f file', en: 'x extract, z gzip, f file' } }, { cmd: 'tar -xzf <archivio>.tar.gz -C <cartella>', why: { it: 'Estrae in una cartella esistente scelta da te', en: 'Extracts into an existing folder you choose' } } ] },
{ id: 'archivi-estrai-bz2-xz', cat: 'archivi', problem: { it: 'Estrarre .tar.bz2 o .tar.xz', en: 'Extract .tar.bz2 or .tar.xz' },
  keys: { it: ['bz2','xz','estrarre','tar','decomprimere'], en: ['bz2','xz','extract','tar','decompress'] },
  steps: [ { cmd: 'tar -xf <archivio>.tar.xz', why: { it: 'GNU tar riconosce da solo il formato (xz, bz2, gz, zst)', en: 'GNU tar detects the format by itself (xz, bz2, gz, zst)' } }, { cmd: 'tar -xjf <archivio>.tar.bz2', why: { it: 'Forma esplicita per bzip2', en: 'Explicit form for bzip2' } } ] },
{ id: 'archivi-crea-tar-gz', cat: 'archivi', problem: { it: 'Creare un archivio compresso di una cartella', en: 'Create a compressed archive of a folder' },
  keys: { it: ['creare','comprimere','archivio','cartella','tar','backup'], en: ['create','compress','archive','folder','tar','backup'] },
  steps: [ { cmd: 'tar -czf <archivio>.tar.gz <cartella>', why: { it: 'c crea, z gzip, f nome del file', en: 'c create, z gzip, f file name' } } ] },
{ id: 'archivi-lista-tar', cat: 'archivi', problem: { it: 'Vedere cosa c\'è dentro un archivio senza estrarlo', en: 'See what is inside an archive without extracting' },
  keys: { it: ['elencare','contenuto','vedere','senza estrarre','lista','dentro'], en: ['list','contents','see','without extracting','inside','view'] },
  steps: [ { cmd: 'tar -tf <archivio>.tar.gz', why: { it: 't elenca i file', en: 't lists the files' } }, { cmd: 'unzip -l <archivio>.zip', why: { it: 'Per i file zip', en: 'For zip files' } }, { cmd: '7z l <archivio>.7z', why: { it: 'Per i file 7z (pacchetto p7zip)', en: 'For 7z files (p7zip package)' } } ] },
{ id: 'archivi-estrai-un-file', cat: 'archivi', problem: { it: 'Estrarre un solo file da un archivio', en: 'Extract a single file from an archive' },
  keys: { it: ['singolo','un file','estrarre','solo','specifico'], en: ['single','one file','extract','only','specific'] },
  steps: [ { cmd: 'tar -tf <archivio>.tar.gz | grep <nome>', why: { it: 'Trova il percorso esatto dentro l\'archivio', en: 'Find the exact path inside the archive' } }, { cmd: 'tar -xzf <archivio>.tar.gz <percorso/nel/archivio>', why: { it: 'Estrae solo quel file', en: 'Extracts only that file' } }, { cmd: 'unzip <archivio>.zip <percorso/nel/zip>', why: { it: 'Stessa cosa per zip', en: 'Same for zip' } } ] },
{ id: 'archivi-zip-crea', cat: 'archivi', problem: { it: 'Creare un file zip di una cartella', en: 'Create a zip file from a folder' },
  keys: { it: ['zip','creare','comprimere','cartella','windows'], en: ['zip','create','compress','folder','windows'] },
  steps: [ { cmd: 'zip -r <archivio>.zip <cartella>', why: { it: '-r include le sottocartelle', en: '-r includes subfolders' } }, { cmd: 'zip -e -r <archivio>.zip <cartella>', why: { it: 'Come sopra, ma chiede una password', en: 'Same, but asks for a password' } } ] },
{ id: 'archivi-unzip', cat: 'archivi', problem: { it: 'Aprire un file zip', en: 'Open a zip file' },
  keys: { it: ['unzip','zip','aprire','estrarre','decomprimere'], en: ['unzip','zip','open','extract','decompress'] },
  steps: [ { cmd: 'unzip <archivio>.zip -d <cartella>', why: { it: 'Estrae nella cartella indicata (la crea se manca)', en: 'Extracts into the given folder (created if missing)' } } ] },
{ id: 'archivi-zip-non-sovrascrivere', cat: 'archivi', problem: { it: 'Unzip mi chiede se sovrascrivere i file', en: 'Unzip asks me whether to overwrite files' },
  keys: { it: ['sovrascrivere','replace','unzip','conferma','esistono'], en: ['overwrite','replace','unzip','confirm','already exist'] },
  steps: [ { cmd: 'unzip -n <archivio>.zip', why: { it: '-n non sovrascrive mai i file già presenti', en: '-n never overwrites existing files' } }, { cmd: 'unzip -o <archivio>.zip', why: { it: '-o sovrascrive senza chiedere', en: '-o overwrites without asking' } } ],
  warn: { it: 'Con -o i file con lo stesso nome vengono sostituiti senza conferma.', en: 'With -o files of the same name are replaced without confirmation.' } },
{ id: 'archivi-gzip-xz', cat: 'archivi', problem: { it: 'Comprimere o decomprimere un singolo file con gzip o xz', en: 'Compress or decompress a single file with gzip or xz' },
  keys: { it: ['gzip','xz','gunzip','comprimere','file singolo','.gz'], en: ['gzip','xz','gunzip','compress','single file','.gz'] },
  steps: [ { cmd: 'gzip -k <file>', why: { it: '-k tiene anche l\'originale (senza -k viene sostituito da file.gz)', en: '-k keeps the original (without -k it is replaced by file.gz)' } }, { cmd: 'gunzip -k <file>.gz', why: { it: 'Decomprime tenendo il .gz', en: 'Decompresses keeping the .gz' } }, { cmd: 'xz -k <file>', why: { it: 'Come gzip ma comprime di più', en: 'Like gzip but compresses more' } } ] },
{ id: 'archivi-alta-compressione', cat: 'archivi', problem: { it: 'Comprimere il più possibile', en: 'Compress as much as possible' },
  keys: { it: ['massima compressione','alta','piccolo','ridurre dimensione','xz','7z'], en: ['maximum compression','high ratio','smaller','reduce size','xz','7z'] },
  steps: [ { cmd: 'tar -cf - <cartella> | xz -9e -T0 > <archivio>.tar.xz', why: { it: 'xz livello massimo su tutti i core: lento ma molto compatto', en: 'xz at top level on all cores: slow but very compact' } }, { cmd: '7z a -mx=9 <archivio>.7z <cartella>', why: { it: '7z con compressione massima', en: '7z with maximum compression' } } ] },
{ id: 'archivi-7z', cat: 'archivi', problem: { it: 'Aprire o creare un file .7z', en: 'Open or create a .7z file' },
  keys: { it: ['7z','7zip','p7zip','estrarre','creare'], en: ['7z','7zip','p7zip','extract','create'] },
  steps: [ { cmd: '7z x <archivio>.7z', why: { it: 'Estrae mantenendo le cartelle', en: 'Extracts keeping folders' } }, { cmd: '7z a <archivio>.7z <cartella>', why: { it: 'Crea l\'archivio', en: 'Creates the archive' } } ] },
{ id: 'archivi-spezza', cat: 'archivi', problem: { it: 'Dividere un archivio grande in parti', en: 'Split a big archive into parts' },
  keys: { it: ['dividere','spezzare','split','parti','troppo grande','volumi'], en: ['split','divide','parts','too big','volumes','chunks'] },
  steps: [ { cmd: 'split -b 500M <archivio>.tar.gz <archivio>.tar.gz.part-', why: { it: 'Crea pezzi da 500 MB con suffisso aa, ab...', en: 'Creates 500 MB pieces with suffix aa, ab...' } }, { cmd: 'cat <archivio>.tar.gz.part-* > <archivio>.tar.gz', why: { it: 'Per riunirli di nuovo', en: 'To join them again' } }, { cmd: '7z a -v500m <archivio>.7z <cartella>', why: { it: 'Alternativa: 7z crea già i volumi', en: 'Alternative: 7z makes volumes directly' } } ] },
{ id: 'archivi-removing-leading', cat: 'archivi', problem: { it: 'tar dice "Removing leading /"', en: 'tar says "Removing leading /"' },
  keys: { it: ['removing leading','percorsi assoluti','tar','avviso','slash'], en: ['removing leading','absolute paths','tar','warning','slash'] },
  steps: [ { cmd: 'tar -czf <archivio>.tar.gz -C / etc/<cartella>', why: { it: 'Non è un errore: tar toglie la / iniziale per sicurezza. Con -C / usi percorsi relativi e il messaggio sparisce', en: 'Not an error: tar strips the leading / for safety. With -C / you use relative paths and the message goes away' } } ] },
{ id: 'archivi-verifica', cat: 'archivi', problem: { it: 'Controllare che un archivio non sia corrotto', en: 'Check that an archive is not corrupted' },
  keys: { it: ['integrità','corrotto','verificare','test','controllare'], en: ['integrity','corrupted','verify','test','check'] },
  steps: [ { cmd: 'gzip -t <archivio>.gz', why: { it: 'Testa un file gzip (nessun output = ok)', en: 'Tests a gzip file (no output = ok)' } }, { cmd: 'tar -tzf <archivio>.tar.gz > /dev/null', why: { it: 'Legge tutto l\'archivio tar; errori se danneggiato', en: 'Reads the whole tar archive; errors if damaged' } }, { cmd: 'unzip -t <archivio>.zip', why: { it: 'Testa uno zip', en: 'Tests a zip' } }, { cmd: '7z t <archivio>.7z', why: { it: 'Testa un 7z', en: 'Tests a 7z' } } ] },
{ id: 'archivi-escludi', cat: 'archivi', problem: { it: 'Creare un tar escludendo alcune cartelle (es. node_modules)', en: 'Create a tar excluding some folders (e.g. node_modules)' },
  keys: { it: ['escludere','exclude','node_modules','tar','ignorare'], en: ['exclude','skip','node_modules','tar','ignore'] },
  steps: [ { cmd: 'tar -czf <archivio>.tar.gz --exclude=\'node_modules\' --exclude=\'.git\' <cartella>', why: { it: 'Lascia fuori i percorsi indicati', en: 'Leaves out the listed paths' } } ] },
{ id: 'archivi-estrai-ovunque', cat: 'archivi', problem: { it: 'Non so che formato sia: estrarre un archivio qualunque', en: 'I do not know the format: extract any archive' },
  keys: { it: ['formato','sconosciuto','qualunque','file','tipo','estrarre'], en: ['format','unknown','any','file','type','extract'] },
  steps: [ { cmd: 'file <archivio>', why: { it: 'Dice che tipo di file è davvero', en: 'Tells what kind of file it really is' } }, { cmd: '7z x <archivio>', why: { it: '7z apre la maggior parte dei formati (zip, rar, tar, iso...)', en: '7z opens most formats (zip, rar, tar, iso...)' } } ] },

{ id: 'testo-cerca-in-file', cat: 'testo', problem: { it: 'Cercare una parola in tutti i file di una cartella', en: 'Search for a word in all files of a folder' },
  keys: { it: ['cercare','testo','parola','grep','ricorsivo','cartella','file'], en: ['search','text','word','grep','recursive','folder','files'] },
  steps: [ { cmd: 'grep -rn \'<testo>\' <cartella>', why: { it: '-r ricorsivo, -n numero di riga', en: '-r recursive, -n line number' } }, { cmd: 'grep -rniI \'<testo>\' .', why: { it: '-i ignora maiuscole, -I salta i file binari', en: '-i ignore case, -I skips binary files' } }, { cmd: 'grep -rl \'<testo>\' .', why: { it: 'Solo i nomi dei file che contengono il testo', en: 'Only names of files containing the text' } } ] },
{ id: 'testo-grep-escludi', cat: 'testo', problem: { it: 'Mostrare le righe che NON contengono una parola', en: 'Show lines that do NOT contain a word' },
  keys: { it: ['escludere','invertire','non contiene','grep -v','filtrare'], en: ['exclude','invert','does not contain','grep -v','filter'] },
  steps: [ { cmd: 'grep -v \'<parola>\' <file>', why: { it: '-v inverte la ricerca', en: '-v inverts the match' } }, { cmd: 'grep -vE \'^(#|$)\' <file>', why: { it: 'Utile per togliere commenti e righe vuote da un file di configurazione', en: 'Handy to strip comments and blank lines from a config file' } } ] },
{ id: 'testo-sostituisci', cat: 'testo', problem: { it: 'Sostituire una parola con un\'altra in un file', en: 'Replace a word with another in a file' },
  keys: { it: ['sostituire','cambiare','sed','rimpiazzare','testo','cerca e sostituisci'], en: ['replace','change','sed','substitute','text','find and replace'] },
  steps: [ { cmd: 'sed \'s/<vecchio>/<nuovo>/g\' <file>', why: { it: 'Anteprima: stampa il risultato senza modificare il file', en: 'Preview: prints the result without changing the file' } }, { cmd: 'sed -i.bak \'s/<vecchio>/<nuovo>/g\' <file>', why: { it: 'Modifica il file e salva una copia <file>.bak', en: 'Edits the file and keeps a <file>.bak copy' } } ],
  warn: { it: 'sed -i modifica il file sul posto: la copia .bak è la tua rete di sicurezza.', en: 'sed -i edits the file in place: the .bak copy is your safety net.' } },
{ id: 'testo-sostituisci-molti', cat: 'testo', problem: { it: 'Sostituire una parola in molti file insieme', en: 'Replace a word in many files at once' },
  keys: { it: ['sostituire','molti file','tutti','sed','ricorsivo','massa'], en: ['replace','many files','all','sed','recursive','bulk'] },
  steps: [ { cmd: 'grep -rl \'<vecchio>\' <cartella>', why: { it: 'Prima guarda quali file verrebbero toccati', en: 'First look at which files would be touched' } }, { cmd: 'grep -rl \'<vecchio>\' <cartella> | xargs sed -i.bak \'s/<vecchio>/<nuovo>/g\'', why: { it: 'Sostituisce in tutti, lasciando i .bak', en: 'Replaces in all of them, leaving .bak files' } } ],
  warn: { it: 'Modifica molti file insieme: lavora su una cartella sotto git o fai prima un backup. Evita .git nel percorso.', en: 'Edits many files at once: work in a git-tracked folder or back up first. Keep .git out of the path.' } },
{ id: 'testo-conta-righe', cat: 'testo', problem: { it: 'Contare righe, parole o caratteri di un file', en: 'Count lines, words or characters of a file' },
  keys: { it: ['contare','righe','parole','caratteri','wc','lunghezza'], en: ['count','lines','words','characters','wc','length'] },
  steps: [ { cmd: 'wc -l <file>', why: { it: 'Numero di righe', en: 'Number of lines' } }, { cmd: 'wc -w <file>', why: { it: 'Numero di parole', en: 'Number of words' } }, { cmd: 'grep -c \'<testo>\' <file>', why: { it: 'Quante righe contengono il testo', en: 'How many lines contain the text' } } ] },
{ id: 'testo-duplicati', cat: 'testo', problem: { it: 'Eliminare le righe duplicate', en: 'Remove duplicate lines' },
  keys: { it: ['duplicati','doppie','uniq','sort','rimuovere','righe uguali'], en: ['duplicates','repeated','uniq','sort','remove','same lines'] },
  steps: [ { cmd: 'sort -u <file>', why: { it: 'Ordina e toglie i doppioni', en: 'Sorts and drops duplicates' } }, { cmd: 'awk \'!seen[$0]++\' <file>', why: { it: 'Toglie i doppioni mantenendo l\'ordine originale', en: 'Drops duplicates keeping the original order' } }, { cmd: 'sort <file> | uniq -c | sort -rn', why: { it: 'Conta quante volte compare ogni riga, dalla più frequente', en: 'Counts how often each line appears, most frequent first' } } ] },
{ id: 'testo-file-grandi', cat: 'testo', problem: { it: 'Trovare i file più grandi', en: 'Find the biggest files' },
  keys: { it: ['file grandi','spazio','disco','occupano','pesanti','find','du'], en: ['big files','space','disk','largest','heavy','find','du'] },
  steps: [ { cmd: 'find <cartella> -type f -size +100M', why: { it: 'File più grandi di 100 MB', en: 'Files bigger than 100 MB' } }, { cmd: 'du -ah <cartella> 2>/dev/null | sort -rh | head -n 20', why: { it: 'I 20 elementi più pesanti', en: 'The 20 heaviest items' } } ] },
{ id: 'testo-find-nome', cat: 'testo', problem: { it: 'Trovare un file per nome', en: 'Find a file by name' },
  keys: { it: ['trovare','cercare','file','nome','find','dove','locate'], en: ['find','search','file','name','where','locate'] },
  steps: [ { cmd: 'find <cartella> -name \'<nome>*\'', why: { it: 'Cerca per nome (maiuscole distinte)', en: 'Searches by name (case sensitive)' } }, { cmd: 'find <cartella> -iname \'*<nome>*\'', why: { it: 'Ignora maiuscole/minuscole', en: 'Ignores case' } } ] },
{ id: 'testo-find-data', cat: 'testo', problem: { it: 'Trovare i file modificati di recente', en: 'Find recently modified files' },
  keys: { it: ['modificati','recenti','data','ultimi giorni','find','mtime'], en: ['modified','recent','date','last days','find','mtime'] },
  steps: [ { cmd: 'find <cartella> -type f -mtime -7', why: { it: 'Modificati negli ultimi 7 giorni', en: 'Modified in the last 7 days' } }, { cmd: 'find <cartella> -type f -mmin -30', why: { it: 'Modificati negli ultimi 30 minuti', en: 'Modified in the last 30 minutes' } }, { cmd: 'find <cartella> -type f -newer <file-riferimento>', why: { it: 'Più recenti di un altro file', en: 'Newer than another file' } } ] },
{ id: 'testo-find-elimina', cat: 'testo', problem: { it: 'Cancellare tutti i file di un tipo (es. *.tmp)', en: 'Delete all files of a kind (e.g. *.tmp)' },
  keys: { it: ['cancellare','eliminare','find','delete','tmp','molti file'], en: ['delete','remove','find','tmp','many files'] },
  steps: [ { cmd: 'find <cartella> -type f -name \'*.tmp\'', why: { it: 'Prima elenca cosa verrebbe cancellato', en: 'First list what would be deleted' } }, { cmd: 'find <cartella> -type f -name \'*.tmp\' -delete', why: { it: 'Poi cancella davvero', en: 'Then delete for real' } } ],
  warn: { it: 'Cancellazione definitiva, senza cestino. Esegui sempre prima la versione senza -delete.', en: 'Permanent deletion, no trash. Always run the version without -delete first.' } },
{ id: 'testo-confronta-file', cat: 'testo', problem: { it: 'Confrontare due file o due cartelle', en: 'Compare two files or two folders' },
  keys: { it: ['confrontare','differenze','diff','uguali','paragonare'], en: ['compare','differences','diff','same','compare files'] },
  steps: [ { cmd: 'diff -u <file1> <file2>', why: { it: 'Differenze in formato unificato (+ aggiunto, - tolto)', en: 'Differences in unified format (+ added, - removed)' } }, { cmd: 'diff -rq <cartella1> <cartella2>', why: { it: 'Elenca solo quali file differiscono tra due cartelle', en: 'Lists only which files differ between two folders' } }, { cmd: 'cmp <file1> <file2>', why: { it: 'Per file binari', en: 'For binary files' } } ] },
{ id: 'testo-segui-log', cat: 'testo', problem: { it: 'Seguire un file di log in tempo reale', en: 'Follow a log file in real time' },
  keys: { it: ['log','seguire','tempo reale','tail','ultime righe','monitorare'], en: ['log','follow','real time','tail','last lines','monitor'] },
  steps: [ { cmd: 'tail -f <file.log>', why: { it: 'Mostra le nuove righe appena arrivano (Ctrl+C per uscire)', en: 'Shows new lines as they arrive (Ctrl+C to quit)' } }, { cmd: 'tail -n 100 <file.log>', why: { it: 'Solo le ultime 100 righe', en: 'Only the last 100 lines' } }, { cmd: 'tail -f <file.log> | grep --line-buffered \'<errore>\'', why: { it: 'Segui il log filtrando', en: 'Follow the log while filtering' } } ] },
{ id: 'testo-colonne', cat: 'testo', problem: { it: 'Estrarre una colonna da un file o da un output', en: 'Extract a column from a file or output' },
  keys: { it: ['colonna','estrarre','campo','awk','cut','separatore','csv'], en: ['column','extract','field','awk','cut','separator','csv'] },
  steps: [ { cmd: 'awk \'{print $2}\' <file>', why: { it: 'Seconda colonna, separata da spazi', en: 'Second column, whitespace separated' } }, { cmd: 'cut -d\',\' -f1,3 <file.csv>', why: { it: 'Colonne 1 e 3 di un CSV', en: 'Columns 1 and 3 of a CSV' } }, { cmd: 'awk -F: \'{print $1}\' /etc/passwd', why: { it: 'Separatore personalizzato (qui i due punti)', en: 'Custom separator (here a colon)' } } ] },
{ id: 'testo-maiuscole', cat: 'testo', problem: { it: 'Convertire in maiuscolo/minuscolo o cambiare caratteri', en: 'Convert to upper/lower case or swap characters' },
  keys: { it: ['maiuscolo','minuscolo','tr','convertire','caratteri','sostituire'], en: ['uppercase','lowercase','tr','convert','characters','translate'] },
  steps: [ { cmd: 'tr \'a-z\' \'A-Z\' < <file>', why: { it: 'Tutto in maiuscolo', en: 'Everything to upper case' } }, { cmd: 'tr -d \'\\r\' < <file> > <file-nuovo>', why: { it: 'Toglie i ritorni a capo di Windows (CRLF)', en: 'Strips Windows line endings (CRLF)' } } ] },
{ id: 'testo-ordina', cat: 'testo', problem: { it: 'Ordinare le righe di un file', en: 'Sort the lines of a file' },
  keys: { it: ['ordinare','sort','alfabetico','numerico','righe'], en: ['sort','order','alphabetical','numeric','lines'] },
  steps: [ { cmd: 'sort <file>', why: { it: 'Ordine alfabetico', en: 'Alphabetical order' } }, { cmd: 'sort -n <file>', why: { it: 'Ordine numerico', en: 'Numeric order' } }, { cmd: 'sort -t, -k2 -n <file.csv>', why: { it: 'Ordina un CSV per la seconda colonna', en: 'Sorts a CSV by its second column' } } ] },
{ id: 'testo-righe-specifiche', cat: 'testo', problem: { it: 'Mostrare solo alcune righe di un file', en: 'Show only some lines of a file' },
  keys: { it: ['righe','intervallo','head','tail','sed','prime','ultime'], en: ['lines','range','head','tail','sed','first','last'] },
  steps: [ { cmd: 'head -n 20 <file>', why: { it: 'Prime 20 righe', en: 'First 20 lines' } }, { cmd: 'sed -n \'10,20p\' <file>', why: { it: 'Dalla riga 10 alla 20', en: 'Lines 10 to 20' } } ] },
{ id: 'testo-xargs', cat: 'testo', problem: { it: 'Eseguire un comando su ogni file trovato', en: 'Run a command on every file found' },
  keys: { it: ['xargs','ogni file','find','eseguire','lista','nomi con spazi'], en: ['xargs','every file','find','execute','list','names with spaces'] },
  steps: [ { cmd: 'find <cartella> -name \'*.log\' -print0 | xargs -0 ls -lh', why: { it: '-print0 e -0 gestiscono nomi con spazi', en: '-print0 and -0 handle names with spaces' } }, { cmd: 'find <cartella> -name \'*.sh\' -exec chmod +x {} +', why: { it: 'Alternativa: find esegue il comando da solo', en: 'Alternative: find runs the command itself' } } ] },

{ id: 'git-annulla-ultimo-commit', cat: 'git', problem: { it: 'Ho sbagliato l\'ultimo commit', en: 'I made a mistake in my last commit' },
  keys: { it: ['annullare','commit','rimuovere','ultimo','disfare','sbagliato','undo'], en: ['undo','commit','remove','last','revert','mistake','reset'] },
  steps: [ { cmd: 'git reset --soft HEAD~1', why: { it: 'Toglie il commit ma lascia le modifiche pronte (staged)', en: 'Removes the commit but keeps changes staged' } }, { cmd: 'git reset HEAD~1', why: { it: 'Toglie il commit e lascia le modifiche nei file, non staged', en: 'Removes the commit and leaves changes in files, unstaged' } } ],
  warn: { it: 'Riscrive la storia: se il commit è già su un remoto condiviso usa invece git revert HEAD.', en: 'Rewrites history: if the commit is already on a shared remote use git revert HEAD instead.' } },
{ id: 'git-revert-commit', cat: 'git', problem: { it: 'Annullare un commit già pubblicato senza riscrivere la storia', en: 'Undo an already pushed commit without rewriting history' },
  keys: { it: ['revert','annullare','commit','pubblicato','push','sicuro'], en: ['revert','undo','commit','pushed','published','safe'] },
  steps: [ { cmd: 'git revert <hash>', why: { it: 'Crea un nuovo commit che annulla quello indicato', en: 'Creates a new commit that undoes the given one' } } ] },
{ id: 'git-scarta-modifiche', cat: 'git', problem: { it: 'Voglio buttare le modifiche che ho fatto a un file', en: 'I want to throw away the changes I made to a file' },
  keys: { it: ['scartare','annullare','modifiche','ripristinare','file','checkout','restore'], en: ['discard','undo','changes','restore','file','checkout','revert'] },
  steps: [ { cmd: 'git diff <file>', why: { it: 'Guarda cosa perderesti', en: 'Look at what you would lose' } }, { cmd: 'git restore <file>', why: { it: 'Riporta il file all\'ultimo commit', en: 'Brings the file back to the last commit' } } ],
  warn: { it: 'Le modifiche non committate vanno perse e non si recuperano.', en: 'Uncommitted changes are lost and cannot be recovered.' } },
{ id: 'git-reset-hard', cat: 'git', problem: { it: 'Tornare esattamente all\'ultimo commit scartando tutto', en: 'Go back exactly to the last commit discarding everything' },
  keys: { it: ['reset','hard','scartare tutto','ripulire','tornare','ultimo commit'], en: ['reset','hard','discard everything','clean','go back','last commit'] },
  steps: [ { cmd: 'git status', why: { it: 'Controlla cosa è cambiato', en: 'Check what has changed' } }, { cmd: 'git reset --hard HEAD', why: { it: 'Riporta file e area di staging all\'ultimo commit', en: 'Resets files and staging area to the last commit' } } ],
  warn: { it: 'Distrugge tutte le modifiche non committate nei file tracciati. I file nuovi non tracciati restano.', en: 'Destroys all uncommitted changes in tracked files. Untracked new files stay.' } },
{ id: 'git-pulisci-non-tracciati', cat: 'git', problem: { it: 'Cancellare i file non tracciati dalla cartella', en: 'Delete untracked files from the working folder' },
  keys: { it: ['clean','non tracciati','untracked','pulire','file nuovi','cancellare'], en: ['clean','untracked','new files','delete','remove','wipe'] },
  steps: [ { cmd: 'git clean -nd', why: { it: 'Anteprima: elenca cosa verrebbe cancellato', en: 'Preview: lists what would be deleted' } }, { cmd: 'git clean -fd', why: { it: 'Cancella file e cartelle non tracciati', en: 'Deletes untracked files and folders' } } ],
  warn: { it: 'Cancellazione definitiva (non vanno nel cestino). Esegui sempre prima l\'anteprima -n.', en: 'Permanent deletion (no trash). Always run the -n preview first.' } },
{ id: 'git-correggi-messaggio', cat: 'git', problem: { it: 'Correggere il messaggio dell\'ultimo commit', en: 'Fix the message of the last commit' },
  keys: { it: ['messaggio','correggere','amend','modificare','commit','cambiare'], en: ['message','fix','amend','edit','commit','change'] },
  steps: [ { cmd: 'git commit --amend -m "<nuovo messaggio>"', why: { it: 'Sostituisce il messaggio dell\'ultimo commit', en: 'Replaces the message of the last commit' } } ],
  warn: { it: 'Cambia l\'hash del commit: non farlo se è già stato pubblicato e altri lo usano.', en: 'Changes the commit hash: do not do it if already pushed and others use it.' } },
{ id: 'git-aggiungi-al-commit', cat: 'git', problem: { it: 'Ho dimenticato un file nell\'ultimo commit', en: 'I forgot a file in the last commit' },
  keys: { it: ['dimenticato','file','aggiungere','ultimo commit','amend','no-edit'], en: ['forgot','file','include','last commit','amend','no-edit'] },
  steps: [ { cmd: 'git stage <file>', why: { it: 'Prepara il file dimenticato', en: 'Stages the forgotten file' } }, { cmd: 'git commit --amend --no-edit', why: { it: 'Lo aggiunge all\'ultimo commit mantenendo il messaggio', en: 'Adds it to the last commit keeping the message' } } ],
  warn: { it: 'Riscrive l\'ultimo commit: da evitare se è già stato pubblicato.', en: 'Rewrites the last commit: avoid it if already pushed.' } },
{ id: 'git-stash', cat: 'git', problem: { it: 'Devo cambiare branch ma ho modifiche a metà', en: 'I must switch branch but have half-done changes' },
  keys: { it: ['stash','mettere da parte','modifiche','cambiare branch','temporaneo','nascondere'], en: ['stash','set aside','changes','switch branch','temporary','hide'] },
  steps: [ { cmd: 'git stash push -u -m "<descrizione>"', why: { it: 'Mette da parte modifiche e file nuovi', en: 'Sets aside changes and new files' } }, { cmd: 'git stash list', why: { it: 'Elenca gli stash salvati', en: 'Lists saved stashes' } }, { cmd: 'git stash pop', why: { it: 'Riapplica l\'ultimo stash e lo toglie dalla lista', en: 'Reapplies the latest stash and drops it from the list' } } ] },
{ id: 'git-conflitto', cat: 'git', problem: { it: 'Ho un conflitto di merge da risolvere', en: 'I have a merge conflict to resolve' },
  keys: { it: ['conflitto','merge','risolvere','<<<<<<<','unmerged','conflict'], en: ['conflict','merge','resolve','<<<<<<<','unmerged','conflicting'] },
  steps: [ { cmd: 'git status', why: { it: 'Mostra i file in conflitto (both modified)', en: 'Shows the conflicted files (both modified)' } }, { cmd: 'git diff --name-only --diff-filter=U', why: { it: 'Solo i nomi dei file non risolti; apri ognuno e scegli cosa tenere tra <<<<<<< e >>>>>>>', en: 'Only the unresolved file names; open each and pick what to keep between <<<<<<< and >>>>>>>' } }, { cmd: 'git commit -a', why: { it: 'Dopo aver sistemato i file, conclude il merge', en: 'After fixing the files, completes the merge' } }, { cmd: 'git merge --abort', why: { it: 'Se vuoi rinunciare e tornare a prima del merge', en: 'If you want to give up and return to before the merge' } } ] },
{ id: 'git-cancella-branch', cat: 'git', problem: { it: 'Cancellare un branch', en: 'Delete a branch' },
  keys: { it: ['cancellare','eliminare','branch','rimuovere','ramo'], en: ['delete','remove','branch','drop'] },
  steps: [ { cmd: 'git branch -d <branch>', why: { it: 'Cancella in locale solo se già unito', en: 'Deletes locally only if already merged' } }, { cmd: 'git push origin --delete <branch>', why: { it: 'Cancella il branch sul remoto', en: 'Deletes the branch on the remote' } } ],
  warn: { it: 'La cancellazione sul remoto tocca tutti i collaboratori. Con -D forzi la cancellazione locale anche se non unito.', en: 'Remote deletion affects all collaborators. With -D you force local deletion even if unmerged.' } },
{ id: 'git-rinomina-branch', cat: 'git', problem: { it: 'Rinominare un branch', en: 'Rename a branch' },
  keys: { it: ['rinominare','branch','nome','cambiare nome','rename'], en: ['rename','branch','name','change name'] },
  steps: [ { cmd: 'git branch -m <nuovo-nome>', why: { it: 'Rinomina il branch corrente', en: 'Renames the current branch' } }, { cmd: 'git push -u origin <nuovo-nome>', why: { it: 'Pubblica il nuovo nome e imposta il tracking', en: 'Publishes the new name and sets tracking' } }, { cmd: 'git push origin --delete <vecchio-nome>', why: { it: 'Toglie il vecchio nome dal remoto', en: 'Removes the old name from the remote' } } ],
  warn: { it: 'L\'ultimo comando cancella il vecchio branch sul remoto: avvisa chi lo usa.', en: 'The last command deletes the old branch on the remote: warn people using it.' } },
{ id: 'git-vedere-modifiche', cat: 'git', problem: { it: 'Vedere cosa è cambiato', en: 'See what has changed' },
  keys: { it: ['vedere','modifiche','differenze','diff','status','cosa è cambiato'], en: ['see','changes','differences','diff','status','what changed'] },
  steps: [ { cmd: 'git status -s', why: { it: 'Elenco breve dei file modificati', en: 'Short list of modified files' } }, { cmd: 'git diff', why: { it: 'Modifiche non ancora in staging', en: 'Changes not yet staged' } }, { cmd: 'git diff --staged', why: { it: 'Modifiche già in staging', en: 'Changes already staged' } }, { cmd: 'git log --oneline -n 10', why: { it: 'Ultimi 10 commit in una riga ciascuno', en: 'Last 10 commits, one line each' } } ] },
{ id: 'git-blame', cat: 'git', problem: { it: 'Chi ha modificato questa riga e quando', en: 'Who changed this line and when' },
  keys: { it: ['chi','blame','riga','autore','quando','modificato'], en: ['who','blame','line','author','when','changed'] },
  steps: [ { cmd: 'git blame -L <inizio>,<fine> <file>', why: { it: 'Autore e commit di ogni riga dell\'intervallo', en: 'Author and commit of each line in the range' } }, { cmd: 'git log -p -S\'<testo>\' -- <file>', why: { it: 'Trova il commit in cui un testo è comparso o sparito', en: 'Finds the commit where a text appeared or vanished' } } ] },
{ id: 'git-reflog-recupera-branch', cat: 'git', problem: { it: 'Ho cancellato un branch o perso dei commit: recuperarli', en: 'I deleted a branch or lost commits: recover them' },
  keys: { it: ['recuperare','reflog','branch cancellato','persi','commit persi','ripristinare'], en: ['recover','reflog','deleted branch','lost','lost commits','restore'] },
  steps: [ { cmd: 'git reflog', why: { it: 'Storico di dove è stato HEAD: cerca l\'hash che ti serve', en: 'History of where HEAD has been: find the hash you need' } }, { cmd: 'git branch <nome-recuperato> <hash>', why: { it: 'Ricrea un branch su quel commit', en: 'Recreates a branch at that commit' } } ] },
{ id: 'git-ignora-gia-tracciato', cat: 'git', problem: { it: 'Un file è nel .gitignore ma git lo traccia ancora', en: 'A file is in .gitignore but git still tracks it' },
  keys: { it: ['gitignore','ignorare','già tracciato','tracked','togliere','cached'], en: ['gitignore','ignore','already tracked','tracked','untrack','cached'] },
  steps: [ { cmd: 'git rm --cached <file>', why: { it: 'Smette di tracciarlo ma lo lascia sul disco', en: 'Stops tracking it but leaves it on disk' } }, { cmd: 'git commit -m "Stop tracking <file>"', why: { it: 'Registra la rimozione', en: 'Records the removal' } } ],
  warn: { it: 'Al prossimo pull gli altri collaboratori possono vedere il file sparire dal loro disco. Per le cartelle serve -r.', en: 'On the next pull other collaborators may see the file vanish from their disk. Folders need -r.' } },
{ id: 'git-push-rifiutato', cat: 'git', problem: { it: 'Il push è rifiutato (rejected, non-fast-forward)', en: 'My push is rejected (non-fast-forward)' },
  keys: { it: ['push','rifiutato','rejected','non-fast-forward','fetch first','aggiornare'], en: ['push','rejected','non-fast-forward','fetch first','behind','update'] },
  steps: [ { cmd: 'git pull --rebase', why: { it: 'Scarica i commit remoti e ci rimette sopra i tuoi', en: 'Fetches remote commits and replays yours on top' } }, { cmd: 'git push', why: { it: 'Riprova', en: 'Try again' } } ] },
{ id: 'git-force-push-sicuro', cat: 'git', problem: { it: 'Devo forzare il push dopo un rebase o un amend', en: 'I need to force push after a rebase or amend' },
  keys: { it: ['force','forzare','push','rebase','amend','with-lease'], en: ['force','forced','push','rebase','amend','with-lease'] },
  steps: [ { cmd: 'git push --force-with-lease', why: { it: 'Forza solo se nessuno ha pubblicato altro nel frattempo', en: 'Forces only if nobody has pushed anything else meanwhile' } } ],
  warn: { it: 'Sovrascrive la storia sul remoto. Mai su main o branch condivisi senza accordo; preferisci sempre --force-with-lease a --force.', en: 'Overwrites history on the remote. Never on main or shared branches without agreement; always prefer --force-with-lease over --force.' } },
{ id: 'git-detached-head', cat: 'git', problem: { it: 'Sono in "detached HEAD"', en: 'I am in "detached HEAD" state' },
  keys: { it: ['detached','head','staccato','nessun branch','commit persi'], en: ['detached','head','no branch','lost commits','checkout'] },
  steps: [ { cmd: 'git switch -c <nuovo-branch>', why: { it: 'Se hai fatto commit che vuoi tenere: li metti su un branch', en: 'If you made commits you want to keep: puts them on a branch' } }, { cmd: 'git switch -', why: { it: 'Se non ti serve nulla: torna al branch precedente', en: 'If you need nothing: goes back to the previous branch' } } ] },
{ id: 'git-file-sensibile-storia', cat: 'git', problem: { it: 'Ho committato per errore un file con password o grosso', en: 'I committed a file with a password or a huge file by mistake' },
  keys: { it: ['rimuovere','storia','password','segreto','file grosso','filter-repo','history'], en: ['remove','history','password','secret','big file','filter-repo','purge'] },
  steps: [ { cmd: 'git filter-repo --invert-paths --path <file>', why: { it: 'Toglie il file da tutta la storia (serve il tool git-filter-repo, lavora su un clone nuovo)', en: 'Removes the file from the whole history (needs git-filter-repo, work on a fresh clone)' } }, { cmd: 'git push --force-with-lease --all', why: { it: 'Pubblica la storia riscritta', en: 'Publishes the rewritten history' } } ],
  warn: { it: 'Riscrive tutta la storia: tutti devono riclonare. Se era una password, cambiala comunque: va considerata compromessa.', en: 'Rewrites the whole history: everyone must re-clone. If it was a password, change it anyway: treat it as compromised.' } },
{ id: 'git-upstream', cat: 'git', problem: { it: 'Git dice "no upstream branch" al push', en: 'Git says "no upstream branch" when pushing' },
  keys: { it: ['upstream','no upstream','push','tracking','set-upstream','primo push'], en: ['upstream','no upstream','push','tracking','set-upstream','first push'] },
  steps: [ { cmd: 'git push -u origin <branch>', why: { it: 'Pubblica il branch e collega il tracking, i prossimi push saranno semplici', en: 'Publishes the branch and sets tracking, later pushes are simple' } } ] },
{ id: 'git-squash', cat: 'git', problem: { it: 'Unire gli ultimi commit in uno solo (squash)', en: 'Combine the last commits into one (squash)' },
  keys: { it: ['squash','unire','commit','compattare','rebase','ultimi'], en: ['squash','combine','commits','merge commits','rebase','last'] },
  steps: [ { cmd: 'git reset --soft HEAD~3', why: { it: 'Toglie gli ultimi 3 commit tenendo tutto in staging (cambia 3)', en: 'Removes the last 3 commits keeping all staged (change 3)' } }, { cmd: 'git commit -m "<messaggio>"', why: { it: 'Un solo commit con tutte le modifiche', en: 'One single commit with all the changes' } } ],
  warn: { it: 'Riscrive la storia: se i commit sono già pubblicati servirà poi --force-with-lease.', en: 'Rewrites history: if the commits are already pushed you will need --force-with-lease afterwards.' } },
{ id: 'git-cherry-pick', cat: 'git', problem: { it: 'Prendere un solo commit da un altro branch', en: 'Take a single commit from another branch' },
  keys: { it: ['cherry-pick','un commit','altro branch','copiare commit','prendere'], en: ['cherry-pick','one commit','other branch','copy commit','take'] },
  steps: [ { cmd: 'git log --oneline <altro-branch>', why: { it: 'Trova l\'hash del commit', en: 'Find the commit hash' } }, { cmd: 'git cherry-pick <hash>', why: { it: 'Lo copia sul branch corrente', en: 'Copies it onto the current branch' } } ] },
{ id: 'git-modificato-branch-sbagliato', cat: 'git', problem: { it: 'Ho committato sul branch sbagliato', en: 'I committed on the wrong branch' },
  keys: { it: ['branch sbagliato','commit','spostare','main','errore'], en: ['wrong branch','commit','move','main','mistake'] },
  steps: [ { cmd: 'git branch <nuovo-branch>', why: { it: 'Crea un branch che punta al commit fatto per errore', en: 'Creates a branch pointing at the mistaken commit' } }, { cmd: 'git reset --hard HEAD~1', why: { it: 'Riporta il branch sbagliato indietro di un commit (il commit resta sul nuovo branch)', en: 'Moves the wrong branch back one commit (the commit stays on the new branch)' } }, { cmd: 'git switch <nuovo-branch>', why: { it: 'Continua a lavorare sul branch giusto', en: 'Carry on working on the right branch' } } ],
  warn: { it: 'Il reset --hard scarta anche le modifiche non committate: fai prima git stash se ne hai.', en: 'reset --hard also discards uncommitted changes: git stash first if you have any.' } },
{ id: 'git-sposta-remoto-url', cat: 'git', problem: { it: 'Vedere o cambiare l\'URL del remoto', en: 'See or change the remote URL' },
  keys: { it: ['remote','url','origin','cambiare','repository','indirizzo'], en: ['remote','url','origin','change','repository','address'] },
  steps: [ { cmd: 'git remote -v', why: { it: 'Mostra i remoti configurati', en: 'Shows the configured remotes' } }, { cmd: 'git remote set-url origin <url>', why: { it: 'Cambia l\'indirizzo di origin', en: 'Changes the address of origin' } } ] }
],
[
{ id: 'docker-disco-pieno', cat: 'docker', problem: { it: 'Il disco è pieno per colpa di Docker', en: 'Docker is filling my disk' }, keys: { it: ['spazio','disco','pieno','immagini','pulire','liberare','docker','prune'], en: ['space','disk','full','images','clean','free','docker','prune'] }, steps: [ { cmd: 'docker system df', why: { it: 'Mostra quanto spazio usano immagini, container, volumi e cache.', en: 'Shows how much space images, containers, volumes and build cache use.' } }, { cmd: 'docker system prune', why: { it: 'Rimuove container fermi, reti inutilizzate e immagini dangling.', en: 'Removes stopped containers, unused networks and dangling images.' } } ], warn: { it: 'prune elimina dati per sempre: controlla prima con docker system df e docker ps -a. Non aggiungere -a o --volumes se non sei sicuro.', en: 'prune deletes data for good: check first with docker system df and docker ps -a. Do not add -a or --volumes unless you are sure.' } },
{ id: 'docker-container-non-parte', cat: 'docker', problem: { it: 'Il container non parte o si ferma subito', en: 'The container will not start or exits immediately' }, keys: { it: ['non parte','si ferma','exited','crash','errore','avvio','container'], en: ['wont start','exits','exited','crash','error','startup','container'] }, steps: [ { cmd: 'docker ps -a', why: { it: 'Elenca anche i container fermi, con lo stato e il codice di uscita.', en: 'Lists stopped containers too, with status and exit code.' } }, { cmd: 'docker logs --tail 100 <nome>', why: { it: 'Mostra le ultime 100 righe di log: di solito contengono l\'errore.', en: 'Shows the last 100 log lines, which usually contain the error.' } }, { cmd: 'docker inspect --format \'{{.State.ExitCode}} {{.State.Error}}\' <nome>', why: { it: 'Mostra il codice di uscita e l\'eventuale errore di avvio.', en: 'Shows the exit code and any startup error.' } } ] },
{ id: 'docker-vedere-log', cat: 'docker', problem: { it: 'Voglio vedere i log di un container', en: 'I want to see a container\'s logs' }, keys: { it: ['log','registro','output','seguire','tempo reale','docker logs'], en: ['logs','output','follow','real time','tail','docker logs'] }, steps: [ { cmd: 'docker logs --tail 50 <nome>', why: { it: 'Ultime 50 righe di log.', en: 'Last 50 log lines.' } }, { cmd: 'docker logs --follow --since 10m <nome>', why: { it: 'Segue i log in tempo reale partendo dagli ultimi 10 minuti (Ctrl+C per uscire).', en: 'Follows the logs live starting from the last 10 minutes (Ctrl+C to quit).' } } ] },
{ id: 'docker-entrare-container', cat: 'docker', problem: { it: 'Entrare dentro un container in esecuzione', en: 'Get a shell inside a running container' }, keys: { it: ['entrare','shell','terminale','bash','dentro','exec','accedere'], en: ['enter','shell','terminal','bash','inside','exec','access'] }, steps: [ { cmd: 'docker exec -it <nome> bash', why: { it: 'Apre una shell interattiva nel container.', en: 'Opens an interactive shell in the container.' } }, { cmd: 'docker exec -it <nome> sh', why: { it: 'Alternativa se l\'immagine non ha bash (per esempio Alpine).', en: 'Alternative when the image has no bash (for example Alpine).' } } ] },
{ id: 'docker-porte', cat: 'docker', problem: { it: 'Mappare o controllare le porte di un container', en: 'Map or check a container\'s ports' }, keys: { it: ['porta','porte','mappare','raggiungibile','non risponde','publish','-p'], en: ['port','ports','map','reachable','not responding','publish','-p'] }, steps: [ { cmd: 'docker port <nome>', why: { it: 'Mostra le porte del container pubblicate sull\'host.', en: 'Shows the container ports published on the host.' } }, { cmd: 'docker run -d --name <nome> -p 8080:80 <immagine>', why: { it: 'Pubblica la porta 80 del container sulla porta 8080 dell\'host.', en: 'Publishes container port 80 on host port 8080.' } }, { cmd: 'ss -tlnp | grep 8080', why: { it: 'Verifica che l\'host stia davvero ascoltando su quella porta.', en: 'Checks that the host is really listening on that port.' } } ] },
{ id: 'docker-rimuovere-container-fermi', cat: 'docker', problem: { it: 'Rimuovere i container fermi', en: 'Remove stopped containers' }, keys: { it: ['rimuovere','cancellare','container fermi','eliminare','rm','vecchi'], en: ['remove','delete','stopped containers','old','rm'] }, steps: [ { cmd: 'docker ps -a --filter status=exited', why: { it: 'Prima guarda quali container verrebbero rimossi.', en: 'First see which containers would be removed.' } }, { cmd: 'docker container prune', why: { it: 'Elimina tutti i container fermi (chiede conferma).', en: 'Deletes all stopped containers (asks for confirmation).' } }, { cmd: 'docker rm <nome>', why: { it: 'Elimina un solo container fermo.', en: 'Deletes a single stopped container.' } } ], warn: { it: 'I container eliminati non si recuperano; i dati scritti dentro (non nei volumi) vanno persi.', en: 'Deleted containers cannot be recovered; data written inside them (not in volumes) is lost.' } },
{ id: 'docker-immagini-dangling', cat: 'docker', problem: { it: 'Eliminare immagini inutilizzate o dangling', en: 'Delete unused or dangling images' }, keys: { it: ['immagini','dangling','none','inutilizzate','eliminare','rmi','vecchie'], en: ['images','dangling','none','unused','delete','rmi','old'] }, steps: [ { cmd: 'docker images --filter dangling=true', why: { it: 'Elenca le immagini senza tag (<none>) senza toccarle.', en: 'Lists untagged (<none>) images without touching them.' } }, { cmd: 'docker image prune', why: { it: 'Elimina solo le immagini dangling (chiede conferma).', en: 'Deletes only dangling images (asks for confirmation).' } }, { cmd: 'docker image prune -a', why: { it: 'Elimina tutte le immagini non usate da almeno un container.', en: 'Deletes every image not used by at least one container.' } } ], warn: { it: 'prune -a rimuove anche immagini che dovrai riscaricare; elencale prima con docker images.', en: 'prune -a also removes images you will have to pull again; list them first with docker images.' } },
{ id: 'docker-volumi-pulire', cat: 'docker', problem: { it: 'Pulire i volumi Docker non usati', en: 'Clean up unused Docker volumes' }, keys: { it: ['volumi','volume','dati','pulire','non usati','prune'], en: ['volumes','volume','data','clean','unused','prune'] }, steps: [ { cmd: 'docker volume ls --filter dangling=true', why: { it: 'Mostra i volumi che nessun container usa.', en: 'Shows volumes no container uses.' } }, { cmd: 'docker volume prune', why: { it: 'Elimina i volumi non usati (chiede conferma).', en: 'Deletes unused volumes (asks for confirmation).' } } ], warn: { it: 'I volumi contengono dati (database, upload): eliminati non tornano indietro. Fai un backup prima.', en: 'Volumes hold data (databases, uploads): once deleted they are gone. Back up first.' } },
{ id: 'docker-compose-base', cat: 'docker', problem: { it: 'Avviare, fermare e vedere i log con Docker Compose', en: 'Start, stop and view logs with Docker Compose' }, keys: { it: ['compose','up','down','avviare','fermare','stack','yml','log'], en: ['compose','up','down','start','stop','stack','yml','logs'] }, steps: [ { cmd: 'docker compose up -d', why: { it: 'Crea e avvia i servizi in background.', en: 'Creates and starts the services in the background.' } }, { cmd: 'docker compose logs --follow --tail 50', why: { it: 'Segue i log di tutti i servizi.', en: 'Follows the logs of all services.' } }, { cmd: 'docker compose down', why: { it: 'Ferma e rimuove container e reti (i volumi restano).', en: 'Stops and removes containers and networks (volumes are kept).' } } ], warn: { it: 'Rimuove i container: quello che avevano scritto solo al loro interno (fuori dai volumi) si perde. Con -v cancelleresti anche i volumi.', en: 'Removes the containers: anything written only inside them (outside volumes) is lost. With -v you would delete the volumes too.' } },
{ id: 'docker-compose-rebuild', cat: 'docker', problem: { it: 'Ricostruire le immagini senza cache', en: 'Rebuild images without cache' }, keys: { it: ['rebuild','ricostruire','cache','build','aggiornare','no-cache','modifiche non applicate'], en: ['rebuild','cache','build','update','no-cache','changes not applied'] }, steps: [ { cmd: 'docker compose build --no-cache', why: { it: 'Ricostruisce tutte le immagini ignorando la cache dei layer.', en: 'Rebuilds every image ignoring the layer cache.' } }, { cmd: 'docker compose up -d', why: { it: 'Riavvia i servizi con le nuove immagini.', en: 'Restarts the services with the new images.' } } ] },
{ id: 'docker-permission-denied-sock', cat: 'docker', problem: { it: '"permission denied" su /var/run/docker.sock', en: '"permission denied" on /var/run/docker.sock' }, keys: { it: ['permission denied','permesso negato','docker.sock','sudo','gruppo','utente'], en: ['permission denied','docker.sock','sudo','group','user'] }, steps: [ { cmd: 'id -nG', why: { it: 'Controlla se il tuo utente è già nel gruppo docker.', en: 'Checks whether your user is already in the docker group.' } }, { cmd: 'sudo usermod -aG docker $USER', why: { it: 'Aggiunge l\'utente al gruppo docker.', en: 'Adds your user to the docker group.' } }, { cmd: 'newgrp docker', why: { it: 'Applica il gruppo nella shell corrente (oppure esci e rientra).', en: 'Applies the group in the current shell (or log out and back in).' } } ], warn: { it: 'Chi è nel gruppo docker ha di fatto i permessi di root sulla macchina: aggiungi solo utenti fidati.', en: 'Anyone in the docker group effectively has root on the machine: add trusted users only.' } },
{ id: 'docker-copiare-file', cat: 'docker', problem: { it: 'Copiare file da e verso un container', en: 'Copy files to and from a container' }, keys: { it: ['copiare','file','cp','scaricare','caricare','dentro','fuori'], en: ['copy','file','cp','download','upload','in','out'] }, steps: [ { cmd: 'docker cp <nome>:/percorso/file.txt ./file.txt', why: { it: 'Copia un file dal container alla cartella corrente.', en: 'Copies a file from the container to the current folder.' } }, { cmd: 'docker cp ./file.txt <nome>:/percorso/', why: { it: 'Copia un file dall\'host dentro il container.', en: 'Copies a file from the host into the container.' } } ] },
{ id: 'docker-risorse', cat: 'docker', problem: { it: 'Vedere CPU e memoria usate dai container', en: 'See CPU and memory used by containers' }, keys: { it: ['cpu','memoria','ram','risorse','stats','lento','consumo'], en: ['cpu','memory','ram','resources','stats','slow','usage'] }, steps: [ { cmd: 'docker stats', why: { it: 'Mostra in tempo reale CPU, RAM e rete per container (Ctrl+C per uscire).', en: 'Shows live CPU, RAM and network per container (Ctrl+C to quit).' } }, { cmd: 'docker stats --no-stream', why: { it: 'Una sola fotografia, utile da copiare o salvare.', en: 'A single snapshot, handy to copy or save.' } } ] },
{ id: 'docker-reti', cat: 'docker', problem: { it: 'Ispezionare le reti Docker e gli indirizzi IP', en: 'Inspect Docker networks and IP addresses' }, keys: { it: ['rete','reti','network','ip','indirizzo','comunicare','container'], en: ['network','networks','ip','address','communicate','container'] }, steps: [ { cmd: 'docker network ls', why: { it: 'Elenca le reti esistenti.', en: 'Lists the existing networks.' } }, { cmd: 'docker network inspect <rete>', why: { it: 'Mostra i container collegati e i loro IP.', en: 'Shows the attached containers and their IPs.' } }, { cmd: 'docker inspect --format \'{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}\' <nome>', why: { it: 'Stampa l\'IP di un container.', en: 'Prints a container\'s IP.' } } ] },
{ id: 'docker-fermare-tutto', cat: 'docker', problem: { it: 'Fermare tutti i container in esecuzione', en: 'Stop all running containers' }, keys: { it: ['fermare','stop','tutti','kill','bloccato','non risponde'], en: ['stop','all','kill','stuck','not responding'] }, steps: [ { cmd: 'docker ps', why: { it: 'Vedi cosa sta girando.', en: 'See what is running.' } }, { cmd: 'docker stop $(docker ps -q)', why: { it: 'Ferma in modo pulito tutti i container attivi.', en: 'Gracefully stops every running container.' } }, { cmd: 'docker kill <nome>', why: { it: 'Forza l\'arresto di un container che non risponde allo stop.', en: 'Forces a container that ignores stop to die.' } } ], warn: { it: 'Fermare tutto interrompe i servizi; kill non lascia al processo il tempo di salvare i dati.', en: 'Stopping everything interrupts services; kill gives the process no time to save its data.' } },

{ id: 'cron-elenco-modifica', cat: 'cron', problem: { it: 'Vedere e modificare le attività pianificate (crontab)', en: 'List and edit scheduled jobs (crontab)' }, keys: { it: ['crontab','elenco','modificare','pianificare','cron','attività','lista'], en: ['crontab','list','edit','schedule','cron','jobs'] }, steps: [ { cmd: 'crontab -l', why: { it: 'Mostra il crontab dell\'utente corrente.', en: 'Shows the current user\'s crontab.' } }, { cmd: 'crontab -e', why: { it: 'Apre il crontab nell\'editor: una riga per attività.', en: 'Opens the crontab in your editor: one line per job.' } }, { cmd: 'sudo crontab -l -u <utente>', why: { it: 'Mostra il crontab di un altro utente.', en: 'Shows another user\'s crontab.' } } ] },
{ id: 'cron-non-esegue', cat: 'cron', problem: { it: 'Il job di cron non viene eseguito', en: 'My cron job does not run' }, keys: { it: ['non funziona','non parte','non esegue','cron','job','non gira'], en: ['not working','does not run','not running','cron','job','never runs'] }, steps: [ { cmd: 'systemctl status cron', why: { it: 'Verifica che il servizio sia attivo (su Fedora/Arch si chiama crond).', en: 'Checks the service is active (it is called crond on Fedora/Arch).' } }, { cmd: 'crontab -l', why: { it: 'Controlla la riga: cinque campi orario e poi il comando.', en: 'Check the line: five time fields and then the command.' } }, { cmd: 'journalctl -u cron --since today', why: { it: 'Cerca nei log se il job è stato lanciato.', en: 'Looks in the logs to see whether the job was launched.' } } ] },
{ id: 'cron-log', cat: 'cron', problem: { it: 'Vedere i log di cron', en: 'See cron logs' }, keys: { it: ['log','registro','cron','syslog','journalctl','quando è partito'], en: ['log','logs','cron','syslog','journalctl','when did it run'] }, steps: [ { cmd: 'journalctl -u cron --since "1 hour ago"', why: { it: 'Log di cron dell\'ultima ora (Debian/Ubuntu; altrove -u crond).', en: 'Cron logs for the last hour (Debian/Ubuntu; elsewhere -u crond).' } }, { cmd: 'grep CRON /var/log/syslog | tail -n 20', why: { it: 'Alternativa dove esiste /var/log/syslog.', en: 'Alternative where /var/log/syslog exists.' } } ] },
{ id: 'cron-avvio', cat: 'cron', problem: { it: 'Eseguire un comando all\'avvio del sistema', en: 'Run a command at boot' }, keys: { it: ['avvio','boot','reboot','startup','all\'accensione','automatico'], en: ['boot','reboot','startup','on start','automatic'] }, steps: [ { cmd: 'crontab -e', why: { it: 'Aggiungi la riga: @reboot /percorso/script.sh', en: 'Add the line: @reboot /path/script.sh' } }, { cmd: 'systemctl list-unit-files --type=service --state=enabled', why: { it: 'In alternativa usa un servizio systemd: qui vedi quelli già attivi all\'avvio.', en: 'Alternatively use a systemd service: here you see those already enabled at boot.' } } ] },
{ id: 'cron-timer-systemd', cat: 'cron', problem: { it: 'Vedere i timer di systemd (alternativa a cron)', en: 'See systemd timers (cron alternative)' }, keys: { it: ['timer','systemd','pianificazione','prossima esecuzione','list-timers'], en: ['timer','systemd','schedule','next run','list-timers'] }, steps: [ { cmd: 'systemctl list-timers --all', why: { it: 'Elenca i timer con prossima e ultima esecuzione.', en: 'Lists timers with next and last run.' } }, { cmd: 'systemctl status <nome>.timer', why: { it: 'Dettagli di un timer specifico.', en: 'Details of a specific timer.' } }, { cmd: 'journalctl -u <nome>.service --since today', why: { it: 'Log dell\'ultimo lancio del servizio associato.', en: 'Logs of the associated service\'s latest run.' } } ] },
{ id: 'cron-at', cat: 'cron', problem: { it: 'Eseguire un comando una volta sola a un\'ora precisa', en: 'Run a command once at a given time' }, keys: { it: ['una volta','at','programmare','domani','tra un ora','singolo'], en: ['once','at','schedule','tomorrow','in an hour','one-off'] }, steps: [ { cmd: 'echo "/percorso/script.sh" | at 23:30', why: { it: 'Programma lo script per le 23:30 di oggi (o domani se è passata).', en: 'Schedules the script for 23:30 today (or tomorrow if past).' } }, { cmd: 'atq', why: { it: 'Elenca i lavori in coda.', en: 'Lists queued jobs.' } }, { cmd: 'atrm <numero>', why: { it: 'Annulla il lavoro con quel numero.', en: 'Cancels the job with that number.' } } ], warn: { it: 'atrm elimina definitivamente il lavoro in coda: controlla il numero con atq.', en: 'atrm permanently removes the queued job: check the number with atq.' } },
{ id: 'cron-ambiente', cat: 'cron', problem: { it: 'Lo script funziona a mano ma non in cron (variabili d\'ambiente)', en: 'Script works by hand but not in cron (environment)' }, keys: { it: ['path','ambiente','variabili','command not found','a mano','funziona da terminale'], en: ['path','environment','variables','command not found','by hand','works in terminal'] }, steps: [ { cmd: 'which <comando>', why: { it: 'Trova il percorso assoluto da usare nello script o nel crontab.', en: 'Finds the absolute path to use in the script or crontab.' } }, { cmd: 'crontab -e', why: { it: 'In cima aggiungi: PATH=/usr/local/bin:/usr/bin:/bin e usa percorsi assoluti.', en: 'At the top add: PATH=/usr/local/bin:/usr/bin:/bin and use absolute paths.' } }, { cmd: '* * * * * env > /tmp/cron-env.txt', why: { it: 'Riga temporanea nel crontab per vedere l\'ambiente reale di cron (poi toglila).', en: 'Temporary crontab line to see cron\'s real environment (remove it afterwards).' } } ] },
{ id: 'cron-output-log', cat: 'cron', problem: { it: 'Salvare l\'output di un job in un file di log', en: 'Save a job\'s output to a log file' }, keys: { it: ['output','log','redirect','errori','salvare','file','stderr'], en: ['output','log','redirect','errors','save','file','stderr'] }, steps: [ { cmd: '0 3 * * * /percorso/script.sh >> /home/<utente>/script.log 2>&1', why: { it: 'Riga di crontab: accoda stdout e stderr al file di log.', en: 'Crontab line: appends stdout and stderr to the log file.' } }, { cmd: 'tail -n 50 /home/<utente>/script.log', why: { it: 'Leggi le ultime righe del log.', en: 'Read the last lines of the log.' } } ] },
{ id: 'cron-fuso-orario', cat: 'cron', problem: { it: 'Il job parte all\'ora sbagliata (fuso orario)', en: 'Job runs at the wrong time (timezone)' }, keys: { it: ['fuso orario','ora sbagliata','timezone','utc','orario','cron'], en: ['timezone','wrong time','utc','hour','cron'] }, steps: [ { cmd: 'timedatectl', why: { it: 'Mostra ora locale, UTC e fuso orario del sistema (cron usa quello).', en: 'Shows local time, UTC and the system timezone (cron uses it).' } }, { cmd: 'date', why: { it: 'Confronta con l\'ora che ti aspetti.', en: 'Compare with the time you expect.' } }, { cmd: 'sudo timedatectl set-timezone Europe/Rome', why: { it: 'Imposta il fuso orario; poi riavvia cron.', en: 'Sets the timezone; then restart cron.' } } ] },
{ id: 'cron-sintassi', cat: 'cron', problem: { it: 'Controllare la sintassi di una riga di cron', en: 'Check the syntax of a cron line' }, keys: { it: ['sintassi','formato','minuti','ore','asterisco','verificare','espressione'], en: ['syntax','format','minutes','hours','asterisk','validate','expression'] }, steps: [ { cmd: 'man 5 crontab', why: { it: 'Formato: minuto ora giorno-mese mese giorno-settimana comando.', en: 'Format: minute hour day-of-month month day-of-week command.' } }, { cmd: 'systemd-analyze calendar "*-*-* 03:00:00"', why: { it: 'Per i timer systemd verifica un\'espressione e mostra la prossima esecuzione.', en: 'For systemd timers, validates an expression and shows the next run.' } } ] },
{ id: 'cron-rimuovere', cat: 'cron', problem: { it: 'Cancellare tutto il crontab o una riga', en: 'Delete the whole crontab or one line' }, keys: { it: ['cancellare','rimuovere','togliere','crontab','svuotare','disattivare'], en: ['delete','remove','clear','crontab','empty','disable'] }, steps: [ { cmd: 'crontab -l > ~/crontab-backup.txt', why: { it: 'Salva una copia prima di toccare qualcosa.', en: 'Saves a copy before touching anything.' } }, { cmd: 'crontab -e', why: { it: 'Cancella o commenta (#) solo la riga che non vuoi più.', en: 'Delete or comment out (#) only the line you no longer want.' } }, { cmd: 'crontab -r', why: { it: 'Rimuove l\'intero crontab senza chiedere conferma.', en: 'Removes the entire crontab without asking.' } } ], warn: { it: 'crontab -r cancella tutto subito, senza conferma: tieni il backup.', en: 'crontab -r deletes everything immediately, no confirmation: keep the backup.' } },

{ id: 'sicurezza-ufw-base', cat: 'sicurezza', problem: { it: 'Configurare il firewall con ufw', en: 'Set up the firewall with ufw' }, keys: { it: ['firewall','ufw','attivare','regole','stato','bloccare'], en: ['firewall','ufw','enable','rules','status','block'] }, steps: [ { cmd: 'sudo ufw status verbose', why: { it: 'Mostra se è attivo e le regole correnti.', en: 'Shows whether it is active and the current rules.' } }, { cmd: 'sudo ufw allow OpenSSH', why: { it: 'Permetti SSH PRIMA di attivare, altrimenti ti chiudi fuori.', en: 'Allow SSH BEFORE enabling, or you lock yourself out.' } }, { cmd: 'sudo ufw enable', why: { it: 'Attiva il firewall (default: blocca in entrata, permetti in uscita).', en: 'Enables the firewall (default: deny incoming, allow outgoing).' } } ], warn: { it: 'ufw allow apre una porta al mondo, e attivare senza regola per SSH ti chiude fuori da un server remoto.', en: 'ufw allow opens a port to the world, and enabling without an SSH rule locks you out of a remote server.' } },
{ id: 'sicurezza-aprire-porta', cat: 'sicurezza', problem: { it: 'Aprire o chiudere una porta nel firewall', en: 'Open or close a firewall port' }, keys: { it: ['aprire porta','chiudere porta','firewall','ufw','firewalld','porta'], en: ['open port','close port','firewall','ufw','firewalld','port'] }, steps: [ { cmd: 'sudo ufw allow 8080/tcp', why: { it: 'ufw: apre la porta TCP 8080.', en: 'ufw: opens TCP port 8080.' } }, { cmd: 'sudo ufw delete allow 8080/tcp', why: { it: 'ufw: richiude la porta rimuovendo la regola.', en: 'ufw: closes the port by removing the rule.' } }, { cmd: 'sudo firewall-cmd --permanent --add-port=8080/tcp && sudo firewall-cmd --reload', why: { it: 'firewalld (Fedora/RHEL): apre la porta in modo permanente.', en: 'firewalld (Fedora/RHEL): opens the port permanently.' } } ], warn: { it: 'Apri solo le porte che servono: ogni porta aperta è superficie d\'attacco.', en: 'Open only the ports you need: every open port is attack surface.' } },
{ id: 'sicurezza-nft-iptables', cat: 'sicurezza', problem: { it: 'Vedere le regole del firewall (nftables/iptables)', en: 'View firewall rules (nftables/iptables)' }, keys: { it: ['nftables','iptables','regole','elenco','firewall','catene'], en: ['nftables','iptables','rules','list','firewall','chains'] }, steps: [ { cmd: 'sudo nft list ruleset', why: { it: 'Mostra tutte le regole nftables (solo lettura).', en: 'Shows all nftables rules (read only).' } }, { cmd: 'sudo iptables -L -n -v --line-numbers', why: { it: 'Mostra le regole iptables con contatori, senza risolvere i nomi.', en: 'Shows iptables rules with counters, without resolving names.' } } ], warn: { it: 'Questi comandi sono di sola lettura; non svuotare le regole (iptables -F) su un server remoto: perdi la protezione.', en: 'These commands are read only; do not flush the rules (iptables -F) on a remote server: you lose protection.' } },
{ id: 'sicurezza-reset-firewall', cat: 'sicurezza', problem: { it: 'Azzerare le regole del firewall e ripartire', en: 'Reset firewall rules and start over' }, keys: { it: ['azzerare','reset','ricominciare','svuotare','regole','flush'], en: ['reset','start over','clear','rules','flush'] }, steps: [ { cmd: 'sudo ufw status numbered', why: { it: 'Prima guarda le regole: spesso basta eliminarne una.', en: 'First look at the rules: often deleting one is enough.' } }, { cmd: 'sudo ufw reset', why: { it: 'Disattiva ufw e cancella tutte le regole (chiede conferma).', en: 'Disables ufw and deletes all rules (asks for confirmation).' } } ], warn: { it: 'Cancella tutte le regole; da remoto riapri SSH subito dopo, e non usare iptables -F su un server remoto.', en: 'Deletes every rule; on a remote box re-allow SSH right after, and do not run iptables -F on a remote server.' } },
{ id: 'sicurezza-chi-connesso', cat: 'sicurezza', problem: { it: 'Vedere chi è connesso al sistema', en: 'See who is logged in' }, keys: { it: ['chi è connesso','utenti','sessioni','who','w','login','ssh'], en: ['who is logged in','users','sessions','who','w','login','ssh'] }, steps: [ { cmd: 'who -a', why: { it: 'Elenca gli utenti collegati con terminale e IP di provenienza.', en: 'Lists logged-in users with terminal and source IP.' } }, { cmd: 'w', why: { it: 'Mostra anche cosa sta eseguendo ciascuno.', en: 'Also shows what each one is running.' } }, { cmd: 'last -n 20', why: { it: 'Ultimi 20 accessi, anche passati.', en: 'Last 20 logins, including past ones.' } } ] },
{ id: 'sicurezza-ssh-falliti', cat: 'sicurezza', problem: { it: 'Vedere i tentativi di accesso SSH falliti', en: 'See failed SSH login attempts' }, keys: { it: ['ssh','falliti','tentativi','attacco','brute force','lastb','password errata'], en: ['ssh','failed','attempts','attack','brute force','lastb','wrong password'] }, steps: [ { cmd: 'sudo lastb -n 20', why: { it: 'Ultimi 20 login falliti (richiede /var/log/btmp).', en: 'Last 20 failed logins (needs /var/log/btmp).' } }, { cmd: 'sudo journalctl -u ssh --since today | grep -i "failed"', why: { it: 'Dai log di sshd (su Fedora/Arch l\'unità è sshd).', en: 'From the sshd logs (on Fedora/Arch the unit is sshd).' } } ] },
{ id: 'sicurezza-fail2ban', cat: 'sicurezza', problem: { it: 'Controllare fail2ban e sbloccare un IP', en: 'Check fail2ban and unban an IP' }, keys: { it: ['fail2ban','ban','bannato','ip bloccato','jail','sbloccare'], en: ['fail2ban','ban','banned','blocked ip','jail','unban'] }, steps: [ { cmd: 'sudo fail2ban-client status', why: { it: 'Elenca le jail attive.', en: 'Lists the active jails.' } }, { cmd: 'sudo fail2ban-client status sshd', why: { it: 'Mostra gli IP bannati dalla jail sshd.', en: 'Shows the IPs banned by the sshd jail.' } }, { cmd: 'sudo fail2ban-client set sshd unbanip <ip>', why: { it: 'Sblocca un IP.', en: 'Unbans an IP.' } } ] },
{ id: 'sicurezza-porte-aperte', cat: 'sicurezza', problem: { it: 'Vedere quali porte sono in ascolto', en: 'See which ports are listening' }, keys: { it: ['porte aperte','in ascolto','ss','netstat','servizi','listening'], en: ['open ports','listening','ss','netstat','services','listen'] }, steps: [ { cmd: 'sudo ss -tulpn', why: { it: 'Porte TCP/UDP in ascolto con il processo che le usa.', en: 'Listening TCP/UDP ports with the process using them.' } }, { cmd: 'sudo ss -tlnp | grep :<porta>', why: { it: 'Chi usa una porta precisa.', en: 'Who is using a specific port.' } } ] },
{ id: 'sicurezza-setuid', cat: 'sicurezza', problem: { it: 'Trovare i file setuid sospetti', en: 'Find suspicious setuid files' }, keys: { it: ['setuid','suid','file','privilegi','root','sospetti','find'], en: ['setuid','suid','files','privileges','root','suspicious','find'] }, steps: [ { cmd: 'sudo find / -xdev -perm -4000 -type f 2>/dev/null', why: { it: 'Elenca i file con bit setuid sul filesystem principale.', en: 'Lists files with the setuid bit on the main filesystem.' } }, { cmd: 'sudo find / -xdev -perm -2000 -type f 2>/dev/null', why: { it: 'Lo stesso per il bit setgid.', en: 'The same for the setgid bit.' } } ], warn: { it: 'Molti file setuid (sudo, passwd, mount) sono normali: non rimuovere il bit con chmod senza sapere cosa fa il file.', en: 'Many setuid files (sudo, passwd, mount) are normal: do not remove the bit with chmod unless you know what the file does.' } },
{ id: 'sicurezza-hash-file', cat: 'sicurezza', problem: { it: 'Verificare l\'integrità di un file con un hash', en: 'Verify a file\'s integrity with a hash' }, keys: { it: ['hash','sha256','checksum','integrità','download','verificare','md5'], en: ['hash','sha256','checksum','integrity','download','verify','md5'] }, steps: [ { cmd: 'sha256sum <file>', why: { it: 'Calcola l\'hash SHA-256: confrontalo con quello pubblicato.', en: 'Computes the SHA-256 hash: compare it with the published one.' } }, { cmd: 'sha256sum -c <file>.sha256', why: { it: 'Verifica automaticamente da un file di checksum.', en: 'Verifies automatically from a checksum file.' } } ] },
{ id: 'sicurezza-password-forte', cat: 'sicurezza', problem: { it: 'Generare una password forte', en: 'Generate a strong password' }, keys: { it: ['password','generare','casuale','sicura','openssl','token','chiave'], en: ['password','generate','random','secure','openssl','token','key'] }, steps: [ { cmd: 'openssl rand -base64 24', why: { it: 'Genera 24 byte casuali in base64 (circa 32 caratteri).', en: 'Generates 24 random bytes in base64 (about 32 characters).' } }, { cmd: 'openssl rand -hex 32', why: { it: 'Stringa esadecimale di 64 caratteri, ottima per token e segreti.', en: '64-character hex string, great for tokens and secrets.' } } ] },
{ id: 'sicurezza-chiave-ssh', cat: 'sicurezza', problem: { it: 'Creare una chiave SSH', en: 'Create an SSH key' }, keys: { it: ['chiave ssh','ssh-keygen','generare','accesso senza password','ed25519','pubblica'], en: ['ssh key','ssh-keygen','generate','passwordless','ed25519','public'] }, steps: [ { cmd: 'ssh-keygen -t ed25519 -C "<commento>"', why: { it: 'Crea la coppia di chiavi in ~/.ssh (imposta una passphrase).', en: 'Creates the key pair in ~/.ssh (set a passphrase).' } }, { cmd: 'ssh-copy-id <utente>@<host>', why: { it: 'Copia la chiave pubblica sul server.', en: 'Copies the public key to the server.' } } ] },
{ id: 'sicurezza-certbot', cat: 'sicurezza', problem: { it: 'Rinnovare i certificati Let\'s Encrypt con certbot', en: 'Renew Let\'s Encrypt certificates with certbot' }, keys: { it: ['certbot','rinnovo','certificato','https','ssl','letsencrypt','scaduto'], en: ['certbot','renew','certificate','https','ssl','letsencrypt','expired'] }, steps: [ { cmd: 'sudo certbot certificates', why: { it: 'Elenca i certificati e le scadenze.', en: 'Lists certificates and expiry dates.' } }, { cmd: 'sudo certbot renew --dry-run', why: { it: 'Prova il rinnovo senza modificare nulla.', en: 'Tests renewal without changing anything.' } }, { cmd: 'sudo certbot renew', why: { it: 'Rinnova i certificati in scadenza.', en: 'Renews the certificates close to expiry.' } } ] },
{ id: 'sicurezza-scadenza-certificato', cat: 'sicurezza', problem: { it: 'Controllare la scadenza di un certificato', en: 'Check a certificate\'s expiry date' }, keys: { it: ['scadenza','certificato','openssl','ssl','tls','quando scade'], en: ['expiry','certificate','openssl','ssl','tls','when does it expire'] }, steps: [ { cmd: 'echo | openssl s_client -connect <dominio>:443 -servername <dominio> 2>/dev/null | openssl x509 -noout -dates', why: { it: 'Legge le date di validità del certificato di un sito.', en: 'Reads the validity dates of a site\'s certificate.' } }, { cmd: 'openssl x509 -in <file>.pem -noout -enddate', why: { it: 'Data di scadenza di un certificato su file.', en: 'Expiry date of a certificate file.' } } ] },
{ id: 'sicurezza-log-sudo', cat: 'sicurezza', problem: { it: 'Vedere chi ha usato sudo', en: 'See who used sudo' }, keys: { it: ['sudo','log','chi ha','comandi','auth','storico','audit'], en: ['sudo','log','who ran','commands','auth','history','audit'] }, steps: [ { cmd: 'sudo journalctl _COMM=sudo --since today', why: { it: 'Comandi eseguiti con sudo oggi (da journald).', en: 'Commands run with sudo today (from journald).' } }, { cmd: 'sudo grep sudo /var/log/auth.log | tail -n 20', why: { it: 'Dove esiste auth.log (Debian/Ubuntu).', en: 'Where auth.log exists (Debian/Ubuntu).' } } ] },

{ id: 'sistema-versione', cat: 'sistema', problem: { it: 'Vedere versione del kernel e della distribuzione', en: 'See kernel and distro version' }, keys: { it: ['versione','kernel','distro','distribuzione','os','release'], en: ['version','kernel','distro','distribution','os','release'] }, steps: [ { cmd: 'uname -r', why: { it: 'Versione del kernel in uso.', en: 'Kernel version in use.' } }, { cmd: 'cat /etc/os-release', why: { it: 'Nome e versione della distribuzione.', en: 'Distribution name and version.' } }, { cmd: 'hostnamectl', why: { it: 'Riepilogo: hostname, OS, kernel, architettura.', en: 'Summary: hostname, OS, kernel, architecture.' } } ] },
{ id: 'sistema-uptime', cat: 'sistema', problem: { it: 'Da quanto tempo è acceso il sistema', en: 'How long the system has been up' }, keys: { it: ['uptime','acceso','da quanto','riavvio','carico','load'], en: ['uptime','up','how long','reboot','load'] }, steps: [ { cmd: 'uptime -p', why: { it: 'Tempo di attività in forma leggibile.', en: 'Uptime in readable form.' } }, { cmd: 'uptime -s', why: { it: 'Data e ora dell\'ultimo avvio.', en: 'Date and time of the last boot.' } }, { cmd: 'uptime', why: { it: 'Include anche il carico medio (1, 5, 15 minuti).', en: 'Also includes load average (1, 5, 15 minutes).' } } ] },
{ id: 'sistema-hardware', cat: 'sistema', problem: { it: 'Informazioni su CPU, dischi e hardware', en: 'Information about CPU, disks and hardware' }, keys: { it: ['hardware','cpu','processore','dischi','lscpu','lsblk','lsusb','lspci','scheda'], en: ['hardware','cpu','processor','disks','lscpu','lsblk','lsusb','lspci','card'] }, steps: [ { cmd: 'lscpu', why: { it: 'Modello, core e frequenze della CPU.', en: 'CPU model, cores and frequencies.' } }, { cmd: 'lsblk -f', why: { it: 'Dischi, partizioni, filesystem e punti di mount.', en: 'Disks, partitions, filesystems and mount points.' } }, { cmd: 'lspci', why: { it: 'Dispositivi PCI (scheda video, rete...). Per i dispositivi USB usa lsusb.', en: 'PCI devices (graphics, network...). For USB devices use lsusb.' } } ] },
{ id: 'sistema-dmidecode', cat: 'sistema', problem: { it: 'Modello del computer, BIOS e RAM installata', en: 'Computer model, BIOS and installed RAM' }, keys: { it: ['dmidecode','modello','bios','ram','scheda madre','produttore','seriale'], en: ['dmidecode','model','bios','ram','motherboard','vendor','serial'] }, steps: [ { cmd: 'sudo dmidecode -t system', why: { it: 'Produttore, modello e numero di serie.', en: 'Vendor, model and serial number.' } }, { cmd: 'sudo dmidecode -t memory', why: { it: 'Moduli RAM: dimensione, velocità, slot.', en: 'RAM modules: size, speed, slot.' } }, { cmd: 'sudo dmidecode -t bios', why: { it: 'Versione e data del BIOS/UEFI.', en: 'BIOS/UEFI version and date.' } } ] },
{ id: 'sistema-temperatura', cat: 'sistema', problem: { it: 'Controllare la temperatura della CPU', en: 'Check CPU temperature' }, keys: { it: ['temperatura','caldo','cpu','sensori','ventola','surriscaldamento'], en: ['temperature','hot','cpu','sensors','fan','overheating'] }, steps: [ { cmd: 'sensors', why: { it: 'Legge i sensori (pacchetto lm-sensors; la prima volta esegui sudo sensors-detect).', en: 'Reads the sensors (lm-sensors package; first time run sudo sensors-detect).' } }, { cmd: 'cat /sys/class/thermal/thermal_zone*/temp', why: { it: 'Senza pacchetti: valori in millesimi di grado (45000 = 45 °C).', en: 'No packages needed: values in millidegrees (45000 = 45 °C).' } } ] },
{ id: 'sistema-batteria', cat: 'sistema', problem: { it: 'Vedere lo stato della batteria del portatile', en: 'See the laptop battery status' }, keys: { it: ['batteria','carica','portatile','salute','upower','autonomia'], en: ['battery','charge','laptop','health','upower','runtime'] }, steps: [ { cmd: 'upower -i $(upower -e | grep BAT)', why: { it: 'Carica, stato, capacità e salute della batteria.', en: 'Charge, state, capacity and health of the battery.' } }, { cmd: 'cat /sys/class/power_supply/BAT0/capacity', why: { it: 'Solo la percentuale di carica.', en: 'Only the charge percentage.' } } ] },
{ id: 'sistema-montare-usb', cat: 'sistema', problem: { it: 'Montare una chiavetta USB o un disco', en: 'Mount a USB drive or disk' }, keys: { it: ['montare','usb','chiavetta','disco','mount','smontare','umount','pendrive'], en: ['mount','usb','flash drive','disk','unmount','umount','pendrive'] }, steps: [ { cmd: 'lsblk -f', why: { it: 'Trova il nome della partizione (es. sdb1) e il filesystem.', en: 'Find the partition name (e.g. sdb1) and filesystem.' } }, { cmd: 'sudo mkdir -p /mnt/usb && sudo mount /dev/<sdb1> /mnt/usb', why: { it: 'Monta la partizione in /mnt/usb.', en: 'Mounts the partition on /mnt/usb.' } }, { cmd: 'sudo umount /mnt/usb', why: { it: 'Smonta prima di staccare la chiavetta.', en: 'Unmount before unplugging the drive.' } } ] },
{ id: 'sistema-fstab', cat: 'sistema', problem: { it: 'Montare un disco automaticamente all\'avvio (fstab)', en: 'Mount a disk automatically at boot (fstab)' }, keys: { it: ['fstab','automatico','avvio','uuid','montaggio','permanente'], en: ['fstab','automatic','boot','uuid','mount','permanent'] }, steps: [ { cmd: 'sudo blkid', why: { it: 'Trova l\'UUID della partizione.', en: 'Finds the partition UUID.' } }, { cmd: 'sudo nano /etc/fstab', why: { it: 'Aggiungi: UUID=<uuid> /mnt/dati ext4 defaults,nofail 0 2', en: 'Add: UUID=<uuid> /mnt/data ext4 defaults,nofail 0 2' } }, { cmd: 'sudo mount -a', why: { it: 'Prova le righe di fstab subito: se dà errore correggilo prima di riavviare.', en: 'Tests the fstab lines now: if it errors, fix it before rebooting.' } } ] },
{ id: 'sistema-hostname', cat: 'sistema', problem: { it: 'Cambiare il nome del computer (hostname)', en: 'Change the computer name (hostname)' }, keys: { it: ['hostname','nome','computer','rinominare','cambiare nome'], en: ['hostname','name','computer','rename','change name'] }, steps: [ { cmd: 'hostnamectl', why: { it: 'Mostra l\'hostname attuale.', en: 'Shows the current hostname.' } }, { cmd: 'sudo hostnamectl set-hostname <nuovo-nome>', why: { it: 'Imposta il nuovo nome; aggiorna anche /etc/hosts se serve.', en: 'Sets the new name; update /etc/hosts too if needed.' } } ] },
{ id: 'sistema-ora-ntp', cat: 'sistema', problem: { it: 'Impostare fuso orario e sincronizzazione dell\'ora (NTP)', en: 'Set timezone and time synchronization (NTP)' }, keys: { it: ['ora','fuso orario','timezone','ntp','sincronizzare','timedatectl','data sbagliata'], en: ['time','timezone','ntp','sync','timedatectl','wrong date'] }, steps: [ { cmd: 'timedatectl', why: { it: 'Stato di ora, fuso e sincronizzazione.', en: 'Time, zone and sync status.' } }, { cmd: 'timedatectl list-timezones | grep Europe', why: { it: 'Cerca il nome esatto del fuso.', en: 'Find the exact timezone name.' } }, { cmd: 'sudo timedatectl set-timezone Europe/Rome', why: { it: 'Imposta il fuso orario.', en: 'Sets the timezone.' } }, { cmd: 'sudo timedatectl set-ntp true', why: { it: 'Attiva la sincronizzazione automatica con NTP.', en: 'Turns on automatic NTP synchronization.' } } ] },
{ id: 'sistema-lingua-locale', cat: 'sistema', problem: { it: 'Cambiare lingua e locale del sistema', en: 'Change system language and locale' }, keys: { it: ['lingua','locale','italiano','cambiare lingua','lang','caratteri'], en: ['language','locale','english','change language','lang','characters'] }, steps: [ { cmd: 'locale', why: { it: 'Mostra le impostazioni attuali.', en: 'Shows the current settings.' } }, { cmd: 'locale -a', why: { it: 'Elenca i locale generati e disponibili.', en: 'Lists generated, available locales.' } }, { cmd: 'sudo localectl set-locale LANG=it_IT.UTF-8', why: { it: 'Imposta la lingua (il locale deve esistere; rientra per applicarla).', en: 'Sets the language (the locale must exist; log in again to apply).' } } ] },
{ id: 'sistema-riavvio-spegnimento', cat: 'sistema', problem: { it: 'Riavviare o spegnere il computer da terminale', en: 'Reboot or shut down from the terminal' }, keys: { it: ['riavviare','spegnere','reboot','shutdown','poweroff','programmare'], en: ['reboot','shut down','shutdown','poweroff','restart','schedule'] }, steps: [ { cmd: 'sudo reboot', why: { it: 'Riavvia subito.', en: 'Reboots now.' } }, { cmd: 'sudo shutdown -h +10', why: { it: 'Spegne tra 10 minuti.', en: 'Powers off in 10 minutes.' } }, { cmd: 'sudo shutdown -c', why: { it: 'Annulla lo spegnimento programmato.', en: 'Cancels the scheduled shutdown.' } } ], warn: { it: 'Riavviare o spegnere chiude tutti i programmi e le sessioni; salva il lavoro, e attenzione se sei in SSH su un server.', en: 'Rebooting or powering off closes every program and session; save your work, and be careful over SSH on a server.' } },
{ id: 'sistema-avvio-lento', cat: 'sistema', problem: { it: 'L\'avvio del sistema è lento', en: 'The system boots slowly' }, keys: { it: ['avvio lento','boot','lento','systemd-analyze','blame','tempo di avvio'], en: ['slow boot','boot','slow','systemd-analyze','blame','boot time'] }, steps: [ { cmd: 'systemd-analyze', why: { it: 'Tempo totale di avvio (kernel, userspace).', en: 'Total boot time (kernel, userspace).' } }, { cmd: 'systemd-analyze blame | head -n 15', why: { it: 'I 15 servizi più lenti all\'avvio.', en: 'The 15 slowest services at boot.' } }, { cmd: 'systemd-analyze critical-chain', why: { it: 'La catena di dipendenze che rallenta di più.', en: 'The dependency chain that slows boot the most.' } } ] },
{ id: 'sistema-errori-dmesg', cat: 'sistema', problem: { it: 'Cercare errori hardware e del kernel', en: 'Look for hardware and kernel errors' }, keys: { it: ['dmesg','errori','kernel','hardware','disco','driver','journalctl'], en: ['dmesg','errors','kernel','hardware','disk','driver','journalctl'] }, steps: [ { cmd: 'sudo dmesg --level=err,warn', why: { it: 'Solo errori e avvisi del kernel.', en: 'Only kernel errors and warnings.' } }, { cmd: 'journalctl -k -p err -b', why: { it: 'Errori del kernel dall\'ultimo avvio.', en: 'Kernel errors since the last boot.' } } ] },
{ id: 'sistema-swap', cat: 'sistema', problem: { it: 'Controllare e gestire lo swap', en: 'Check and manage swap' }, keys: { it: ['swap','memoria','ram','esaurita','free','paging'], en: ['swap','memory','ram','exhausted','free','paging'] }, steps: [ { cmd: 'free -h', why: { it: 'RAM e swap usate e libere.', en: 'RAM and swap used and free.' } }, { cmd: 'swapon --show', why: { it: 'Elenca i dispositivi/file di swap attivi.', en: 'Lists active swap devices/files.' } }, { cmd: 'sudo swapoff -a && sudo swapon -a', why: { it: 'Svuota lo swap riportando i dati in RAM (serve RAM libera sufficiente).', en: 'Empties swap by moving data back to RAM (needs enough free RAM).' } } ], warn: { it: 'Se la RAM libera è meno dello swap usato, swapoff può bloccare il sistema o far intervenire l\'OOM killer.', en: 'If free RAM is less than the swap in use, swapoff can freeze the system or trigger the OOM killer.' } }
]
);
    const DATA = BASE.concat(EXTRA);

    // ---------- search
    const STOP = new Set(('il lo la i gli le un uno una di a da in con su per tra fra e ed o ma che non come mi ti si ci del dello della dei degli delle al allo alla ai agli alle dal nel nella sul sulla ' +
        'sono ho ha è cosa quando dove perche perché fare faccio posso riesco voglio vorrei mio mia miei questo questa the a an is are was to of in on my i me how do does can cannot not it its for and or with by at from this that what why where when').split(' '));
    function normalize(s) {
        return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    }
    const STOPN = new Set([...STOP].map(normalize));
    function tokens(s) { return normalize(s).split(' ').filter((t) => t && !STOPN.has(t)); }
    function stem(w) { if (w.length > 4) w = w.replace(/s$/, ''); return w.length > 3 ? w.replace(/[aeiou]+$/, '') : w; }   // plurals and Italian endings: "pieno/piena", "files/file"
    function same(a, b) {      // a = query stem, b = word stem; a prefix match tolerates a missing last letter
        if (a === b) return 1;
        if (a.length >= 4 && b.startsWith(a)) return 0.75;
        if (b.length >= 4 && a.startsWith(b) && a.length - b.length <= 3) return 0.7;
        return 0;
    }
    const INDEX = DATA.map((e) => {
        const st = (s) => [...new Set(tokens(s).map(stem))];
        const phrases = [...e.keys.it, ...e.keys.en].map((k) => st(k)).filter((a) => a.length);
        return {
            e, phrases,
            problem: st(e.problem.it + ' ' + e.problem.en),
            keys: [...new Set(phrases.flat())],
            why: st(e.steps.map((s) => s.why.it + ' ' + s.why.en).join(' ')),
            cmd: [...new Set(e.steps.flatMap((s) => normalize(s.cmd).split(' ').filter((t) => t.length > 1)).map(stem))],
        };
    });
    const best = (q, words) => { let m = 0; for (const w of words) { const v = same(q, w); if (v > m) m = v; if (m === 1) break; } return m; };
    // search(query, lang, cat?) -> entries, best first. lang is accepted for symmetry: both languages are always searched.
    function search(query, lang, cat) {
        const q = [...new Set(tokens(query).map(stem))];
        if (!q.length) return [];
        const out = [];
        for (const ix of INDEX) {
            if (cat && ix.e.cat !== cat) continue;
            let score = 0, hit = 0;
            for (const t of q) {
                const m = Math.max(best(t, ix.problem) * 10, best(t, ix.keys) * 8, best(t, ix.why) * 3, best(t, ix.cmd) * 2);
                if (m) { score += m; hit++; }
            }
            if (!hit) continue;
            for (const p of ix.phrases) { if (p.length > 1 && p.every((w) => q.some((t) => same(t, w) >= 0.75))) score += 6 + p.length; }   // a whole key phrase typed
            if (hit === q.length) score += 6 * hit;              // every word found: strong bonus
            else score *= hit / q.length;                        // some words found nowhere: lower
            out.push({ e: ix.e, score });
        }
        return out.sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id)).map((x) => x.e);
    }

    if (typeof module !== 'undefined' && module.exports) { module.exports = { DATA, CATS, POPULAR, RISKY, normalize, search }; return; }
    if (typeof document === 'undefined') return;

    const it = document.documentElement.lang === 'it';
    const L = it ? 0 : 1;
    const T = it
        ? { ph: 'Cosa non va? Es. "il disco è pieno"', all: 'Tutte', pop: 'Problemi frequenti', none: 'Nessun risultato. Prova con altre parole (es. "porta occupata", "troppa ram").', copy: 'Copia', copied: 'Copiato', risky: 'Attenzione', label: 'Cerca un problema', pick: 'Categorie' }
        : { ph: 'What is wrong? E.g. "the disk is full"', all: 'All', pop: 'Common problems', none: 'No result. Try other words (e.g. "port in use", "too much ram").', copy: 'Copy', copied: 'Copied', risky: 'Careful', label: 'Search for a problem', pick: 'Categories' };
    const lg = it ? 'it' : 'en';
    function el(tag, attrs, ...kids) {
        const n = document.createElement(tag);
        for (const k in attrs || {}) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); }
        n.append(...kids); return n;
    }
    // the site blocks text selection on its pages, so every command has a Copy button
    async function copy(text, button) {
        try { await navigator.clipboard.writeText(text); }
        catch (e) {
            const t = el('textarea', { style: 'position:fixed;opacity:0;' }); t.value = text; document.body.append(t); t.select();
            try { document.execCommand('copy'); } catch (e2) { /* nothing more to try */ }
            t.remove();
        }
        const old = button.textContent; button.textContent = T.copied; setTimeout(() => { button.textContent = old; }, 1500);
    }
    function card(e) {
        const c = el('article', { class: 'cmd-card' + (e.warn ? ' has-warn' : '') });
        c.append(el('h3', { text: e.problem[lg] }), el('span', { class: 'cmd-cat', text: CATS[e.cat][L] }));
        for (const s of e.steps) {
            const b = el('button', { type: 'button', class: 'btn cmd-copy', text: T.copy });
            b.addEventListener('click', () => copy(s.cmd, b));
            c.append(el('div', { class: 'cmd-step' + (RISKY.test(s.cmd) ? ' risky' : '') },
                el('div', { class: 'cmd-line' }, el('code', { class: 'cmd-code', text: s.cmd }), b), el('p', { class: 'cmd-why', text: s.why[lg] })));
        }
        if (e.warn) c.append(el('p', { class: 'cmd-warn', role: 'note', text: '⚠ ' + T.risky + ': ' + e.warn[lg] }));
        return c;
    }
    function init() {
        const host = document.getElementById('tool-comandi');
        if (!host) return;
        let cat = '';
        const input = el('input', { type: 'text', class: 'input cmd-q', placeholder: T.ph, 'aria-label': T.label, autocomplete: 'off', spellcheck: 'false' });
        const cats = el('div', { class: 'cmd-chips', role: 'group', 'aria-label': T.pick });
        const pops = el('div', { class: 'cmd-chips cmd-pop' });
        const res = el('div', { class: 'cmd-res', 'aria-live': 'polite' });
        host.replaceChildren(input, cats, pops, res);
        const chip = (text, on, fn) => { const b = el('button', { type: 'button', class: 'cmd-chip' + (on ? ' on' : ''), text }); b.addEventListener('click', fn); return b; };
        const short = (d) => d.problem[lg].replace(/[?:(].*$/, '').trim();
        function render() {
            const q = input.value.trim();
            cats.replaceChildren(chip(T.all, !cat, () => { cat = ''; render(); }), ...Object.keys(CATS).map((k) => chip(CATS[k][L], cat === k, () => { cat = cat === k ? '' : k; render(); })));
            pops.hidden = !!(q || cat);
            if (!pops.hidden) pops.replaceChildren(el('span', { class: 'cmd-poplabel', text: T.pop + ':' }), ...POPULAR.map((id) => DATA.find((d) => d.id === id)).filter(Boolean).map((d) => chip(short(d), false, () => { input.value = short(d); render(); })));
            const list = q ? search(q, lg, cat).slice(0, 8) : (cat ? DATA.filter((d) => d.cat === cat) : []);
            res.replaceChildren(...(list.length ? list.map(card) : q ? [el('p', { class: 'hint', text: T.none })] : []));
        }
        input.addEventListener('input', render);
        render();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
