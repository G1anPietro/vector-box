#!/usr/bin/env python3
"""tools/build-catena.py — builds public/js/catena-sfide.js, the challenges of "Wikisprint" (pages/catena.html).

Each challenge is a path of real articles of the offline Wikipedia (kiwix, /wiki/content/<ZIM>/): the script downloads
only the pages on the paths below (one request per second, cached on disk), checks that every step is a link the game
will show (same rules as public/js/catena.js: links in the article text, not in tables, notes or footnotes), follows
redirects to the real title, and cuts the path when a page already links a later step (a shorter known path).
It cannot prove a path is the shortest of all Wikipedia: it is the shortest *known* one.

Usage:  python3 tools/build-catena.py                 (check the paths and write public/js/catena-sfide.js)
        python3 tools/build-catena.py --links Nutella  (print the links the game shows on one article, to plan paths)
Options: --base https://talvera.site (default)  --cache DIR (default /tmp/catena-cache)
"""
import html.parser, json, os, sys, time, urllib.error, urllib.parse, urllib.request, hashlib

ZIM = 'wikipedia_it_all_maxi_2026-08'
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'js', 'catena-sfide.js')

# start → ... → target, written with the link names as they appear on each page (underscores or spaces).
# Targets: historical events, disasters and science; no politics, religion or gratuitously macabre topics.
PATHS = [
    ['Nutella', 'Germania', 'Prima_guerra_mondiale', 'Attentato_di_Sarajevo'],
    ['LEGO', 'Rover_lunare', 'Programma_Apollo', 'Apollo_11'],
    ['Topolino', 'New_York', 'Londra', 'Grande_incendio_di_Londra'],
    ['Gelato', 'Ghiaccio', 'Iceberg', 'RMS_Titanic', 'Ipotermia'],
    ['Celine_Dion', 'Titanic_(film_1997)', 'RMS_Titanic'],
    ['Super_Mario', 'Giappone', 'Terremoto_e_maremoto_del_Tōhoku_del_2011'],
    ['Spaghetti', 'Napoli', 'Vesuvio', 'Eruzione_del_Vesuvio_del_79'],
    ['Calcio_(sport)', 'Inghilterra', 'Londra', 'Peste_nera'],
    ['Coca-Cola', 'Space_Shuttle_Challenger', 'Disastro_dello_Space_Shuttle_Challenger'],
    ['Spotify', 'Indonesia', 'Krakatoa', 'Eruzione_del_Krakatoa_del_1883'],
    ['Gatto', 'Vaccino', 'Poliomielite', "Polmone_d'acciaio"],
    ['Minecraft', 'Carbone', 'Elettricità', 'Centrale_elettrica', 'Centrale_nucleare', 'Energia_nucleare', "Disastro_di_Černobyl'"],
    ['Pinguino', 'Antartide', "Storia_dell'Antartide", 'Robert_Falcon_Scott'],
    ['Jurassic_Park_(film)', 'Dinosauri', 'Estinzione_di_massa_del_Cretaceo-Paleocene'],
    ['Mongolfiera', 'Dirigibile', 'LZ_129_Hindenburg'],
    ['Pokémon', 'Giappone', 'Bombardamenti_atomici_di_Hiroshima_e_Nagasaki'],
    ['Croissant', 'Francia', 'Rivoluzione_francese', 'Presa_della_Bastiglia'],
    ['Leonardo_da_Vinci', 'Firenze', 'Alluvione_di_Firenze_del_4_novembre_1966'],
    ['Elefante', 'Annibale', 'Seconda_guerra_punica', 'Battaglia_di_Canne'],
    ['Computer', 'Alan_Turing', 'Enigma_(crittografia)'],
    ['Golden_Gate_Bridge', 'San_Francisco', 'Terremoto_di_San_Francisco_del_1906'],
    ['Cioccolato', 'Aztechi', 'Hernán_Cortés', 'Tenochtitlán'],
    ['Venezia', 'Repubblica_di_Venezia', 'Battaglia_di_Lepanto'],
    ['Aeroplano', 'Fratelli_Wright', 'Wright_Flyer'],
    ['Mummia', 'Antico_Egitto', 'Tutankhamon'],
    ['Sushi', 'Giappone', 'Attacco_di_Pearl_Harbor'],
    ['Birra', 'Germania', 'Muro_di_Berlino'],
    ['Banana', 'Honduras', 'Uragano_Mitch'],
    ['Surf', 'Hawaii', 'Attacco_di_Pearl_Harbor'],
    ['Geyser', 'Islanda', "Eruzione_dell'Eyjafjöll_del_2010"],
    ['Tulipano', 'Paesi_Bassi', 'Inondazione_causata_dal_Mare_del_Nord_nel_1953'],
    ['Pallacanestro', "Stati_Uniti_d'America", 'Guerra_civile_americana'],
    ['Hamburger', 'Amburgo', 'Grande_incendio_di_Amburgo'],
    ['Wolfgang_Amadeus_Mozart', 'Vienna', 'Impero_ottomano', 'Battaglia_di_Vienna'],
    ['Caffè', 'Etiopia', 'Lucy_(australopiteco)'],
    ['Pizza', 'Napoli', 'Vesuvio', 'Pompei_(città_antica)'],
    ['Big_Ben', 'Londra', 'London_Blitz'],
    ['Smartphone', 'IPhone', 'Steve_Jobs'],
    ['Torta_di_mele', 'Mela', 'Isaac_Newton'],
    ['Pastel_de_nata', 'Lisbona', 'Terremoto_di_Lisbona_del_1755'],
    ['Netflix', "Stati_Uniti_d'America", 'Grande_depressione'],
    ['Vichinghi', 'Islanda', 'Laki'],
    ['Canguro', 'Australia', 'Grande_barriera_corallina'],
    # three clicks, and none shorter: every page linked from the start was searched for the target (December 2026)
    ['Forchetta', 'Venezia', "Gabriele_D'Annunzio", 'Volo_su_Vienna'],
    ['Karaoke', 'Musica', 'Johann_Sebastian_Bach', 'Voyager_Golden_Record'],
    ['Ombrello', 'Sole', 'Luna', 'Apollo_13'],
    ['Yo-yo', 'Gravità', 'Cometa', 'Evento_di_Tunguska'],
    ['Tetris', 'Russia', 'Sputnik_1', 'Laika'],
    ['Pallavolo', 'Cuoio', 'Ovis_aries', 'Dolly_(pecora)'],
    ['Barbie', 'Germania', 'Praga', 'Defenestrazione_di_Praga_(1618)'],
    ['Bicicletta', 'Italia', 'Sandro_Botticelli', 'Congiura_dei_Pazzi'],
    ['Lasagne', 'Napoli', 'Strasburgo', 'Piaga_del_ballo_del_1518'],
    ['Sudoku', 'Prima_guerra_mondiale', 'Piave', 'Disastro_del_Vajont'],
    ['Popcorn', 'Forno_a_microonde', 'Computer', 'Macchina_di_Anticitera'],
    ['Tiramisù', 'Italia', 'Enrico_Fermi', 'Chicago_Pile-1'],
    ['Frisbee', 'Aria', 'Vita', 'Esperimento_di_Miller-Urey'],
    ['Emoji', 'Android', 'Bicicletta', 'Anno_senza_estate'],
    ['Pallavolo', 'Italia', 'Risorgimento', 'Disfida_di_Barletta'],
    ['Karaoke', 'Italia', 'Sbarco_in_Sicilia', 'Operazione_Mincemeat'],
    ['Karaoke', 'Asia', 'Urali', 'Incidente_del_passo_di_Djatlov'],
    ['Barbie', 'Egitto', 'Miele', 'Codice_di_Hammurabi'],
    ['Popcorn', 'XIX_secolo', 'Chicago', 'Grande_incendio_di_Chicago'],
    ['Barbie', 'Mattel', 'Enciclopedia_Britannica', 'Stele_di_Rosetta'],
    # four clicks, and none shorter found
    ['Frisbee', 'Lingua_inglese', 'Bermuda', 'Triangolo_delle_Bermude', 'Mary_Celeste'],
    ['Ombrello', 'Cina', 'Seconda_guerra_mondiale', 'Sbarco_in_Sicilia', 'Operazione_Mincemeat'],
    ['Barbie', 'Germania', 'Reno', 'Strasburgo', 'Piaga_del_ballo_del_1518'],
    ['Yo-yo', 'Giocattolo', 'Lana', 'Ovis_aries', 'Dolly_(pecora)'],
    ['Sudoku', 'Logica', 'Filosofia', 'Materialismo', 'Esperimento_di_Miller-Urey'],
    ['Bicicletta', 'Classe_sociale', 'Karl_Marx', 'Cimitero_di_Highgate', 'Carica_della_brigata_leggera'],
    ['Lasagne', 'Isidoro_di_Siviglia', 'Papa_Giovanni_Paolo_II', 'Kurt_Waldheim', 'Voyager_Golden_Record'],
    ['Yo-yo', 'Seconda_guerra_mondiale', 'Mannheim', 'Heidelberg', 'Anno_senza_estate'],
    ['Popcorn', 'Sale', 'Elettricità', "Storia_dell'elettricità", 'Batteria_di_Baghdad'],
    ['Tetris', 'Russia', 'Antartide', "Storia_dell'Antartide", 'Endurance_(nave)'],
    ['Pallavolo', 'Argentina', 'Georgia_del_Sud', 'Ernest_Shackleton', 'Endurance_(nave)'],
    ['Yo-yo', 'Lingua_italiana', 'Svezia', 'Gustavo_II_Adolfo_di_Svezia', 'Vasa_(galeone)'],
    ['Sudoku', 'Indiana', 'XX_secolo', '1959', 'Incidente_del_passo_di_Djatlov'],
    ['Yo-yo', 'Lingua_italiana', 'Regno_Unito', 'Cambiamento_climatico', 'Eruzione_del_Tambora_del_1815'],
    ['Lasagne', 'Pasta', 'Thailandia', 'Bangkok', 'Vajra'],
    ['Chitarra', 'The_Clash', 'Malcolm_McLaren', 'Cimitero_di_Highgate', 'Carica_della_brigata_leggera'],
    ['Popcorn', 'XIX_secolo', 'New_York', 'Strasburgo', 'Piaga_del_ballo_del_1518'],
    ['Tiramisù', 'New_York', 'American_Museum_of_Natural_History', 'Presidenza_di_Ulysses_S._Grant', 'Mary_Celeste'],
]

SKIP_TAGS = {'table', 'sup', 'style', 'script', 'figure', 'img', 'math', 'svg'}
SKIP_CLASSES = {'reference', 'references', 'mw-references-wrap', 'navbox', 'noprint', 'mw-editsection', 'metadata'}
NAMESPACES = ('File:', 'Categoria:', 'Aiuto:', 'Wikipedia:', 'Portale:', 'Template:', 'Speciale:', 'Discussione:',
              'Progetto:', 'Utente:', 'Modulo:', 'Immagine:', 'Media:')
VOID = {'br', 'hr', 'img', 'meta', 'link', 'input', 'wbr', 'col', 'area', 'source', 'track', 'embed', 'param', 'base'}


def title_of(href, page_url):
    """Article title (with underscores) a link points to, or None if the game does not show it as a link."""
    if not href or href.startswith('#'):
        return None
    u = urllib.parse.urlparse(urllib.parse.urljoin(page_url, href))
    pre = f'/wiki/content/{ZIM}/'
    if not u.path.startswith(pre):
        return None
    t = urllib.parse.unquote(u.path[len(pre):])
    if not t or t.startswith(('_res_', '_mw_', '_assets_', '-/')) or t.startswith(NAMESPACES):
        return None
    return t


class Links(html.parser.HTMLParser):
    """Collects the wiki links inside #mw-content-text, skipping the same subtrees the game skips."""
    def __init__(self, page_url):
        super().__init__(convert_charrefs=True)
        self.url, self.stack, self.out, self.inside = page_url, [], [], 0

    def handle_starttag(self, tag, attrs):
        if tag in VOID:
            return
        a = dict(attrs)
        cls = set((a.get('class') or '').split())
        skip = bool(self.stack and self.stack[-1][1]) or tag in SKIP_TAGS or bool(cls & SKIP_CLASSES)
        content = a.get('id') == 'mw-content-text'
        self.stack.append((tag, skip, content))
        if content:
            self.inside += 1
        if tag == 'a' and self.inside and not skip and 'mw:WikiLink' in (a.get('rel') or '').split():
            t = title_of(a.get('href'), self.url)
            if t and t not in self.out:
                self.out.append(t)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        while self.stack:
            t, _, content = self.stack.pop()
            if content:
                self.inside -= 1
            if t == tag:
                break


_last = [0.0]


def fetch(base, cache, title):
    """(final title, html) of an article; follows kiwix redirects. Cached, at most one request per second."""
    os.makedirs(cache, exist_ok=True)
    key = os.path.join(cache, hashlib.sha1(title.encode()).hexdigest())
    if os.path.exists(key):
        with open(key, encoding='utf-8') as f:
            final, body = f.read().split('\n', 1)
            return final, body
    wait = 1.0 - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    url = f'{base}/wiki/content/{ZIM}/' + urllib.parse.quote(title.replace(' ', '_'))
    req = urllib.request.Request(url, headers={'User-Agent': 'vector-box catena builder'})
    _last[0] = time.time()
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read().decode('utf-8', 'replace')
        final = urllib.parse.unquote(urllib.parse.urlparse(r.geturl()).path.split(f'/{ZIM}/', 1)[1])
    with open(key, 'w', encoding='utf-8') as f:
        f.write(final + '\n' + body)
    return final, body


def links(base, cache, title):
    final, body = fetch(base, cache, title)
    p = Links(f'{base}/wiki/content/{ZIM}/' + urllib.parse.quote(final))
    p.feed(body)
    return final, p.out


def build(base, cache):
    out, bad = [], 0
    for raw in PATHS:
        raw = [s.replace(' ', '_') for s in raw]
        steps, ok = [], True
        title, ls = links(base, cache, raw[0])
        steps.append({'t': title, 'via': raw[0]})
        pages = [ls]
        for nxt in raw[1:]:
            if nxt not in pages[-1]:
                print(f'  NO LINK  {steps[-1]["t"]} -> {nxt}', file=sys.stderr)
                ok = False
                break
            try:
                t, ls = links(base, cache, nxt)
            except urllib.error.HTTPError as e:
                print(f'  HTTP {e.code}  {nxt}', file=sys.stderr)
                ok = False
                break
            steps.append({'t': t, 'via': nxt})
            pages.append(ls)
        if not ok:
            bad += 1
            continue
        # a page that already links a later step makes the path shorter: jump ahead
        i, short = 0, [steps[0]]
        while i < len(steps) - 1:
            j = max(k for k in range(i + 1, len(steps)) if k == i + 1 or steps[k]['via'] in pages[i] or steps[k]['t'] in pages[i])
            via = steps[j]['via'] if steps[j]['via'] in pages[i] else steps[j]['t']
            short.append({'t': steps[j]['t'], 'via': via})
            i = j
        if len(short) < 3:
            print(f'  too short (one click): {raw[0]} > {raw[-1]}', file=sys.stderr)
            bad += 1
            continue
        if len(short) < len(steps):
            print(f'  shorter: {" > ".join(s["t"] for s in short)}', file=sys.stderr)
        print(f'ok {len(short) - 1} click: {" > ".join(s["t"] for s in short)}')
        out.append([[s['t'], s['via']] for s in short])
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// js/catena-sfide.js — GENERATED by tools/build-catena.py: do not edit by hand.\n'
                '// Each challenge: [[article title (underscores), link as written on the previous page], ...] from the start to the target,\n'
                '// checked on the offline Wikipedia (' + ZIM + ').\n'
                '(function (root) {\n    const SFIDE = ' + json.dumps(out, ensure_ascii=False, indent=None) + ';\n'
                "    if (typeof module !== 'undefined' && module.exports) { module.exports = SFIDE; return; }\n"
                '    root.CatenaSfide = SFIDE;\n})(this);\n')
    print(f'{len(out)} challenges written, {bad} paths broken')
    return bad


if __name__ == '__main__':
    args = sys.argv[1:]
    opt = lambda n, d: args[args.index(n) + 1] if n in args else d
    base, cache = opt('--base', 'https://talvera.site').rstrip('/'), opt('--cache', '/tmp/catena-cache')
    if '--links' in args:
        t, ls = links(base, cache, opt('--links', ''))
        print(t, len(ls))
        print(' | '.join(ls))
    else:
        sys.exit(1 if build(base, cache) else 0)
