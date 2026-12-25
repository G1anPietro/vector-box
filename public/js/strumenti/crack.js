// js/strumenti/crack.js — "How long to crack it?": a password strength explainer with a cosmic timeline. Everything runs in this page:
// the password is never sent, stored or logged. The estimate is a small zxcvbn-style search (Wheeler, USENIX Security 2016): find the
// patterns an attacker would try (common passwords, words, leetspeak, keyboard walks, sequences, repeats, dates, this site's name), then
// the cheapest way to cover the whole password with them; whatever is left is counted as brute force over the characters used.
// Pure logic in `api` (tested in tests/strumenti-crack.test.js); the passphrase generator and its word lists come from password.js.
(function () {
    'use strict';
    const PW = (typeof module !== 'undefined' && module.exports ? require('./password.js') : window.VBPassword) || { WORDS_EN: [], WORDS_IT: [] };

    // The 2000 most common passwords, in order, lowercased (3+ characters): from SecLists "10k-most-common.txt",
    // https://github.com/danielmiessler/SecLists, MIT licence, (c) 2018 Daniel Miessler.
    const TOP = `
password 123456 12345678 1234 qwerty 12345 dragon pussy baseball football letmein monkey 696969 abc123 mustang michael
shadow master jennifer 111111 2000 jordan superman harley 1234567 fuckme hunter fuckyou trustno1 ranger buster thomas
tigger robert soccer fuck batman test pass killer hockey george charlie andrew michelle love sunshine jessica asshole
6969 pepper daniel access 123456789 654321 joshua maggie starwars silver william dallas yankees 123123 ashley 666666
hello amanda orange biteme freedom computer sexy thunder nicole ginger heather hammer summer corvette taylor fucker
austin 1111 merlin matthew 121212 golfer cheese princess martin chelsea patrick richard diamond yellow bigdog secret
asdfgh sparky cowboy camaro anthony matrix falcon iloveyou bailey guitar jackson purple scooter phoenix aaaaaa morgan
tigers porsche mickey maverick cookie nascar peanut justin 131313 money horny samantha panties steelers joseph snoopy
boomer whatever iceman smokey gateway dakota cowboys eagles chicken dick black zxcvbn please andrea ferrari knight
hardcore melissa compaq coffee booboo bitch johnny bulldog xxxxxx welcome james player ncc1701 wizard scooby charles
junior internet bigdick mike brandy tennis blowjob banana monster spider lakers miller rabbit enter mercedes brandon
steven fender john yamaha diablo chris boston tiger marine chicago rangers gandalf winter bigtits barney edward
raiders porn badboy blowme spanky bigdaddy johnson chester london midnight blue fishing 000000 hannah slayer 11111111
rachel sexsex redsox thx1138 asdf marlboro panther zxcvbnm arsenal oliver qazwsx mother victoria 7777777 jasper angel
david winner crystal golden butthead viking jack iwantu shannon murphy angels prince cameron girls madison wilson
carlos hooters willie startrek captain maddog jasmine butter booger angela golf lauren rocket tiffany theman dennis
liverpoo flower forever green jackie muffin turtle sophie danielle redskins toyota jason sierra winston debbie giants
packers newyork jeremy casper bubba 112233 sandra lovers mountain united cooper driver tucker helpme fucking pookie
lucky maxwell 8675309 bear suckit gators 5150 222222 shithead fuckoff jaguar monica fred happy hotdog tits gemini
lover xxxxxxxx 777777 canada nathan victor florida 88888888 nicholas rosebud metallic doctor trouble success stupid
tomcat warrior peaches apples fish qwertyui magic buddy dolphins rainbow gunner 987654 freddy alexis braves cock 2112
1212 cocacola xavier dolphin testing bond007 member calvin voodoo 7777 samson alex apollo fire tester walter beavis
voyager peter porno bonnie rush2112 beer apple scorpio jonathan skippy sydney scott red123 power gordon travis beaver
star jackass flyers boobs 232323 zzzzzz steve rebecca scorpion doggie legend ou812 yankee blazer bill runner birdie
bitches 555555 parker topgun asdfasdf heaven viper animal 2222 bigboy 4444 arthur baby private godzilla donald
williams lifehack phantom dave rock august sammy cool brian platinum jake bronco paul mark frank heka6w2 copper billy
cumshot garfield willow cunt little carter slut albert 69696969 kitten super jordan23 eagle1 shelby america 11111
jessie house free 123321 chevy bullshit white broncos horney surfer nissan 999999 saturn airborne elephant marvin shit
action adidas qwert kevin 1313 explorer walker police christin december benjamin wolf sweet therock king online
dickhead brooklyn teresa cricket sharon dexter racing penis gregory 0000 teens redwings dreams michigan hentai magnum
87654321 nothing donkey trinity digital 333333 stella cartman guinness 123abc speedy buffalo kitty pimpin eagle
einstein kelly nelson nirvana vampire xxxx playboy louise pumpkin snowball test123 girl sucker mexico beatles fantasy
ford gibson celtic marcus cherry cassie 888888 natasha sniper chance genesis hotrod reddog alexande college jester
passw0rd bigcock smith lasvegas carmen slipknot 3333 death kimberly 1q2w3e eclipse 1q2w3e4r stanley samuel drummer
homer montana music aaaa spencer jimmy carolina colorado creative hello1 rocky goober friday bollocks scotty abcdef
bubbles hawaii fluffy mine stephen horses thumper 5555 pussies darkness asdfghjk pamela boobies buddha vanessa sandman
naughty douglas honda matt azerty 6666 shorty money1 beach loveme 4321 simple poohbear 444444 badass destiny sarah
denise vikings lizard melanie assman sabrina nintendo water good howard time 123qwe november xxxxx october leather
bastard young 101010 extreme hard password1 vincent pussy1 lacrosse hotmail spooky amateur alaska badger paradise
maryjane poop crazy mozart video russell vagina spitfire anderson norman eric cherokee cougar barbara long 420420
family horse enigma allison raider brazil blonde jones 55555 dude drowssap jeff school marshall lovely 1qaz2wsx
jeffrey caroline franklin booty molly snickers leslie nipples courtney diesel rocks eminem westside suzuki daddy
passion hummer ladies zachary frankie elvis reggie alpha suckme simpson patricia 147147 pirate tommy semperfi jupiter
redrum freeuser wanker stinky ducati paris natalie babygirl bishop windows spirit pantera monday patches brutus
houston smooth penguin marley forest cream 212121 flash maximus nipple bobby bradley vision pokemon champion fireman
indian softball picard system clinton cobra enjoy lucky1 claire claudia boogie timothy marines security dirty admin
wildcats pimp dancer hardon veronica fucked abcd1234 abcdefg ironman wolverin remember great freepass bigred squirt
justice francis hobbes kermit pearljam mercury domino 9999 denver brooke rascal hitman mistress simon tony bbbbbb
friend peekaboo naked budlight electric sluts stargate saints bondage brittany bigman zombie swimming duke qwerty1
babes scotland disney rooster brenda mookie swordfis candy duncan olivia hunting blink182 alicia 8888 samsung bubba1
whore virginia general passport aaaaaaaa erotic liberty arizona jesus abcd newport skipper rolltide balls happy1
galore christ weasel 242424 wombat digger classic bulldogs poopoo accord popcorn turkey jenny amber bunny mouse 007007
titanic liverpool dreamer everton friends chevelle carrie gabriel psycho nemesis burton pontiac connor eatme lickme
roland cumming mitchell ireland lincoln arnold spiderma patriots goblue devils eugene empire asdfg cardinal brown
shaggy froggy qwer kawasaki kodiak people phpbb light 54321 kramer chopper hooker honey whynot lesbian lisa baxter
adam snake teen ncc1701d qqqqqq airplane britney avalon sandy sugar sublime stewart wildcat raven scarface elizabet
123654 trucks wolfpack pervert lawrence raymond redhead american alyssa bambam movie woody shaved snowman tiger1
chicks raptor 1969 stingray shooter france stars madmax kristen sports jerry 789456 garcia simpsons lights ryan
looking chronic alison hahaha packard hendrix perfect service spring srinivas spike katie 252525 oscar brother bigmac
suck single cannon georgia popeye tattoo texas party bullet taurus sailor wolves panthers japan strike flowers
pussycat chris1 loverboy berlin sticky marina tarheels fisher russia connie wolfgang testtest mature bass catch22
juice michael1 nigger 159753 women alpha1 trooper hawkeye head freaky dodgers pakistan machine pyramid vegeta katana
moose tinker coyote infinity inside pepsi letmein1 bang control hercules morris james1 tickle outlaw browns billybob
pickle test1 michele antonio sucks pavilion changeme caesar prelude tanner adrian darkside bowling wutang sunset
robbie alabama danger zeppelin juan rusty pppppp nick 2001 ping darkstar madonna qwe123 bigone casino cheryl charlie1
mmmmmm integra wrangler apache tweety qwerty12 bobafett simone none business sterling trevor transam dustin harvey
england 2323 seattle ssssss rose harry openup pandora pussys trucker wallace indigo storm malibu weed review babydoll
doggy dilbert pegasus joker catfish flipper valerie herman fuckit detroit kenneth cheyenne bruins stacey smoke joey
seven marino fetish xfiles wonder stinger pizza babe pretty stealth manutd gracie gundam cessna longhorn presario
mnbvcxz wicked mustang1 victory 21122112 shelly awesome athena q1w2e3r4 help holiday knicks street redneck 12341234
casey gizmo scully dragon1 devildog triumph eddie bluebird shotgun peewee ronnie angel1 daisy special metallica madman
country impala lennon roscoe omega access14 enterpri miranda search smitty blizzard unicorn tight rick ronald asdf1234
harrison trigger truck danny home winnie beauty thailand 1234567890 cadillac castle tyler bobcat buddy1 sunny stones
asian freddie chuck butt loveyou norton hellfire hotsex indiana short panzer lonewolf trumpet colors blaster 12121212
fireball logan precious aaron elaine jungle atlanta gold corona curtis nikki polaris timber theone baller chipper
orlando island skyline dragons dogs benson licker goldie engineer kong pencil basketba open hornet world linda barbie
chan farmer valentin wetpussy indians larry redman foobar travel morpheus bernie target 141414 hotstuff photos laura
savage holly rocky1 fuck_inside dollar turbo design newton hottie moon 202020 blondes 4128 lestat avatar future
goforit random abgrtyu jjjjjj cancer q1w2e3 smiley goldberg express virgin zipper wrinkle1 stone andy babylon dong
powers consumer dudley monkey1 serenity samurai 99999999 bigboobs skeeter lindsay joejoe master1 aaaaa chocolat
christia birthday stephani tang 1234qwer alfred ball 98765432 maria sexual maxima 77777777 sampson buckeye highland
kristin seminole reaper bassman nugget lucifer airforce nasty watson warlock 2121 philip always dodge chrissy burger
bird snatch missy pink gang maddie holmes huskers piglet photo joanne hamilton dodger paladin christy chubby buckeyes
hamlet abcdefgh bigfoot sunday manson goldfish garden deftones icecream blondie spartan julie harold charger brandi
stormy sherry pleasure juventus rodney galaxy holland escort zxcvb planet jerome wesley blues song peace david1
ncc1701e 1966 51505150 cavalier gambit karen sidney ripper oicu812 jamie sister marie martha nylons aardvark nadine
minnie whiskey bing plastic anal babylon5 chang savannah loser racecar insane yankees1 mememe hansolo chiefs fredfred
freak frog salmon concrete yvonne zxcv shamrock atlantis warren wordpass julian mariah rommel 1010 harris predator
sylvia massive cats sammy1 mister stud marathon rubber ding trunks desire montreal justme faster kathleen irish 1999
bertha jessica1 alpine sammie diamonds tristan 00000 swinger shan stallion pitbull letmein2 roberto ready april palmer
ming shadow1 audrey chong clitoris wang shirley fuckers jackoff bluesky sundance renegade hollywoo 151515 bernard
wolfman soldier picture pierre ling goddess manager nikita sweety titans hang fang ficken niners bottom bubble
hello123 ibanez webster sweetpea stocking 323232 tornado lindsey content bruce buck aragorn griffin chen campbell
trojan christop newman wayne tina rockstar father geronimo pascal crimson brooks hector penny anna google camera
chandler fatcat lovelove cody cunts waters stimpy finger cindy wheels viper1 latin robin greenday 987654321 creampie
brendan hiphop willy snapper funtime duck trombone adult cotton cookies kaiser mulder westham latino jeep ravens
aurora drizzt madness energy kinky 314159 sophia stefan slick rocker 55555555 freeman french mongoose speed dddddd
hong henry hungry yang catdog cheng ghost gogogo randy tottenha curious butterfl mission january singer sherman shark
techno lancer lalala autumn chichi orion trixie clifford delta bobbob bomber holden kang kiss 1968 spunky liquid mary
beagle granny network bond kkkkkk millie 1973 biggie beetle teacher susan toronto anakin genius dream cocks dang bush
karate snakes bangkok callie fuckyou2 pacific daytona kelsey infantry skywalke foster felix sailing raistlin vanhalen
huang herbert jacob blackie tarzan strider sherlock lang gong sang dietcoke ultimate tree shai sprite ting artist chai
chao devil python ninja misty ytrewq sweetie superfly 456789 tian jing jesus1 freedom1 dian drpepper potter chou
darren hobbit violet yong shen phillip maurice gloria nolimit mylove biscuit yahoo shasta sex4me smoker smile pebbles
pics philly tong tintin lesbians marlin cactus frank1 tttttt chun danni emerald showme pirates lian dogg colleen xiao
xian tazman tanker patton toshiba richie alberto gotcha graham dillon rang emily keng jazz bigguy yuan woman tomtom
marion greg chaos fossil flight racerx tuan creamy boss bobo musicman warcraft window blade shuang sheila shun lick
jian microsoft rong allen feng getsome sally quality kennedy morrison 1977 beng wwwwww yoyoyo zhang seng teddy joanna
andreas harder luke qazxsw qian cong chuan deng nang boeing keeper western isabelle 1963 subaru sheng thuglife teng
jiong miao martina mang maniac pussie tracey a1b2c3 clayton zhou zhuang xing stonecol snow spyder liang jiang memphis
regina ceng magic1 logitech chuang dark million blow sesame shao poison titty terry kuan kuai kyle mian guan hamster
guai ferret florence geng duan pang maiden quan velvet nong neng nookie buttons bian bingo biao zhong zeng xiong zhun
ying zong xuan zang 0.0.000 suan shei shui sharks shang shua small peng pian piao liao meng miami reng guang cang
change ruan diao luan lucas qing chui chuo cuan nuan ning heng huan kansas muscle monroe weng whitney 1passwor
bluemoon zhui zhua xiang zheng zhen zhei zhao zhan yomama zhai zhuo zuan tarheel shou shuo tiao lady leonard leng
kuang jiao 13579 basket qiao qiong qiang chuai nian niao niang huai 22222222 bianca zhuan zhuai shuan shuai stardust
jumper margaret archie 66666666 66668888 charlott forget qwertz bones history milton waterloo 2002 stuff 11223344
office oldman preston trains murray vertigo 246810 black1 swallow smiles standard alexandr parrot luther user nicolas
1976 surfing pioneer pete masters apple1 asdasd auburn hannibal frontier panama lucy buffy brianna welcome1 vette
blue22 shemale 111222 baggins groovy global turner 181818 1979 blades spanking life byteme lobster collins dawg hilton
japanese 1970 1964 2424 polo markus coco deedee mikey 1972 171717 1701 strip jersey green1 capital sasha sadie putter
vader seven7 lester marcel banshee grendel gilbert dicks dead hidden iloveu 1980 sound ledzep michel 147258 female
bugger buffett bryan hell kristina molson 2020
`.trim().split(/\s+/);
    // Italian names, words, places and football teams people put in passwords. Written for this site (no external source), roughly by popularity.
    const ITA = `
amore tiamo tesoro ciao ciaociao vita mamma papa famiglia casa cuore stella sole luna mare cielo angelo bella bello amico amica
italia roma milano napoli torino palermo genova bologna firenze bari catania venezia verona padova trieste brescia parma
modena reggio perugia cagliari pescara salerno lecce taranto messina livorno rimini bergamo como monza sicilia sardegna
juve juventus inter milan lazio fiorentina genoa sampdoria atalanta forzajuve forzainter forzamilan forzanapoli forzaroma
forzalazio forzaitalia scudetto campione campioni calcio pallone totti buffon baggio maradona
francesco alessandro andrea lorenzo matteo leonardo gabriele riccardo tommaso edoardo giuseppe antonio marco luca giovanni
roberto stefano paolo davide simone federico mattia alessio giorgio salvatore vincenzo michele fabio daniele massimo enrico
claudio nicola emanuele filippo pietro mario luigi carlo sergio franco domenico raffaele gianluca cristian christian diego
samuele manuel valerio giacomo alberto maurizio fabrizio gianni pasquale angelo emilio bruno dario ivan jacopo elia
sofia giulia aurora alice ginevra emma giorgia beatrice greta martina chiara sara anna francesca valentina alessia elisa
federica silvia laura paola elena maria rosa lucia giovanna barbara monica cristina simona roberta daniela stefania
veronica ilaria serena erika arianna camilla noemi rebecca viola matilde ludovica bianca nicole asia irene marta claudia
eleonora debora patrizia antonella teresa carmela angela rita luisa grazia manuela giada jessica michela sabrina tiziana
parola parolachiave segreto segreta chiave accesso entra benvenuto prova utente ospite amministratore sicurezza
gatto gattino cane micio fido bambino bambina principessa principe dolce cucciolo topolino orsetto tigre leone drago
lupo aquila farfalla delfino cavallo coniglio pulcino tartaruga
estate inverno primavera autunno natale pasqua gennaio febbraio marzo aprile maggio giugno luglio agosto settembre
ottobre novembre dicembre lunedi martedi mercoledi giovedi venerdi sabato domenica
forza vinci fortuna libero liberta speranza pace felice felicita sorriso sogno sogni magia musica rock
scuola lavoro computer telefono cellulare internet ragazzo ragazza ragazzi fidanzato fidanzata marito moglie nonno nonna
figlio figlia fratello sorella zio zia cugino cugina amicizia baci bacio bacione tvb tvtb tantobene sempre insieme
nero bianco rosso verde giallo azzurro blu rosa viola arancione
pizza pasta caffe birra vino cioccolato nutella gelato
`.trim().split(/\s+/);
    const SITE = ['vectorbox', 'vector', 'talvera', 'vbox'];

    // word -> [dictionary, guesses]. Ranked lists cost their rank; the passphrase word lists (not ranked) cost their size.
    const DICT = new Map();
    function addList(name, list, uniform) {
        list.forEach((w, i) => {
            w = w.toLowerCase();
            const g = uniform ? list.length : i + 1;
            if (w.length >= 3 && (!DICT.has(w) || DICT.get(w)[1] > g)) DICT.set(w, [name, g]);
        });
    }
    addList('site', SITE); addList('top', TOP); addList('ita', ITA); addList('en', PW.WORDS_EN, true); addList('it', PW.WORDS_IT, true);
    const MAX_WORD = 24, MAX_LEN = 100;

    const LEET = { '4': 'a', '@': 'a', '3': 'e', '1': 'il', '!': 'i', '|': 'il', '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't', '8': 'b', '9': 'g' };
    // the two readings of a leet token (1 and | can be i or l); null when nothing was swapped
    function unleet(low) {
        if (![...low].some((c) => LEET[c])) return null;
        return [0, 1].map((k) => [...low].map((c) => (LEET[c] ? LEET[c][Math.min(k, LEET[c].length - 1)] : c)).join(''));
    }
    function nCk(n, k) { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
    // how many ways to place the capitals an attacker has to try (zxcvbn's rule)
    function upperVariations(tok) {
        if (!/[A-Z]/.test(tok) || tok.toLowerCase() === tok) return 1;
        if (/^[A-Z][^A-Z]+$/.test(tok) || /^[^A-Z]+[A-Z]$/.test(tok) || /^[^a-z]+$/.test(tok)) return 2;
        const U = (tok.match(/[A-Z]/g) || []).length, L = (tok.match(/[a-z]/g) || []).length;
        let v = 0; for (let i = 1; i <= Math.min(U, L); i++) v += nCk(U + L, i);
        return v;
    }

    // ---- keyboard: QWERTY rows with their real offsets; two keys are neighbours when they touch, diagonals included
    const ROWS = [['1234567890-=', 0], ['qwertyuiop[]', 0.5], ["asdfghjkl;'", 0.75], ['zxcvbnm,./', 1.25]];
    const SHIFTED = { '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/' };
    const KEYPOS = {};
    ROWS.forEach(([r, off], y) => [...r].forEach((c, x) => { KEYPOS[c] = [x + off, y]; }));
    const keyOf = (c) => { const k = SHIFTED[c] || c.toLowerCase(); return KEYPOS[k] ? [k, k !== c] : null; };
    function keyStep(a, b) {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        if (Math.abs(dy) > 1 || (dx === 0 && dy === 0)) return null;
        if (dy === 0 ? Math.abs(dx) !== 1 : Math.abs(dx) > 1) return null;
        return dy + ',' + Math.sign(dx);
    }
    const KEY_STARTS = 94, KEY_DEGREE = 4.6;   // zxcvbn's figures for QWERTY (shifted keys included)
    function spatialGuesses(len, turns, shifted) {
        let g = 0;
        for (let i = 2; i <= len; i++) for (let j = 1; j <= Math.min(turns, i - 1); j++) g += nCk(i - 1, j - 1) * KEY_STARTS * Math.pow(KEY_DEGREE, j);
        if (shifted) { const u = len - shifted; g *= (shifted === len || u === 0) ? 2 : [...Array(Math.min(shifted, u))].reduce((s, _, i) => s + nCk(len, i + 1), 0); }
        return g;
    }

    const REF_YEAR = 2026, YEAR_SPACE = 20;
    const yearGuesses = (y) => Math.max(Math.abs(y - REF_YEAR), YEAR_SPACE);
    function fullYear(n, s) { if (s.length === 4) return n >= 1900 && n <= 2099 ? n : null; if (s.length === 2) return n > 50 ? 1900 + n : 2000 + n; return null; }
    // a date in any order people write it: d m y / m d y / y m d, 2- or 4-digit year
    function asDate(parts) {
        for (const [a, b, c] of [[0, 1, 2], [1, 0, 2], [2, 1, 0]]) {   // [day, month, year] indexes
            const d = +parts[a], m = +parts[b], y = fullYear(+parts[c], parts[c]);
            if (y && m >= 1 && m <= 12 && d >= 1 && d <= 31 && parts[a].length <= 2 && parts[b].length <= 2) return y;
        }
        return null;
    }
    const DATE_SPLITS = { 4: [[1, 2], [2, 3]], 5: [[1, 3], [2, 3]], 6: [[1, 2], [2, 4], [4, 5]], 7: [[1, 3], [2, 3], [4, 5], [4, 6]], 8: [[2, 4], [4, 6]] };

    function classes(pw) {
        return { lower: /[a-z]/.test(pw), upper: /[A-Z]/.test(pw), digits: /[0-9]/.test(pw), symbols: /[\x20-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]/.test(pw), other: /[^\x20-\x7e]/.test(pw) };
    }
    function poolOf(c) { return (c.lower ? 26 : 0) + (c.upper ? 26 : 0) + (c.digits ? 10 : 0) + (c.symbols ? 33 : 0) + (c.other ? 100 : 0) || 1; }

    // ---- every pattern found in s (an array of characters). guesses = how many tries an attacker who knows the pattern needs.
    function findMatches(s) {
        const n = s.length, out = [];
        const str = (i, j) => s.slice(i, j + 1).join('');
        // dictionaries, also reversed and with leetspeak undone
        for (let i = 0; i < n; i++) for (let j = i + 2; j < Math.min(n, i + MAX_WORD); j++) {
            const tok = str(i, j), low = tok.toLowerCase(), up = upperVariations(tok);
            const hit = DICT.get(low);
            if (hit) out.push({ pattern: 'dict', i, j, token: tok, word: low, dict: hit[0], rank: hit[1], guesses: hit[1] * up, caps: up > 1 });
            const rev = [...low].reverse().join('');
            if (rev !== low && DICT.has(rev)) { const h = DICT.get(rev); out.push({ pattern: 'dict', i, j, token: tok, word: rev, dict: h[0], rank: h[1], guesses: h[1] * up * 2, caps: up > 1, reversed: true }); }
            const lv = unleet(low);
            if (lv) for (const v of new Set(lv)) if (DICT.has(v)) {
                const h = DICT.get(v), subs = [...low].filter((c) => LEET[c]).length;
                out.push({ pattern: 'dict', i, j, token: tok, word: v, dict: h[0], rank: h[1], guesses: h[1] * up * Math.pow(2, subs), caps: up > 1, leet: true });
            }
        }
        // keyboard walks: the longest runs of 3+ neighbouring keys
        for (let i = 0; i < n - 2;) {
            let j = i, turns = 0, dir = null, shifted = keyOf(s[i]) && keyOf(s[i])[1] ? 1 : 0;
            while (j + 1 < n) {
                const a = keyOf(s[j]), b = keyOf(s[j + 1]);
                const d = a && b && keyStep(KEYPOS[a[0]], KEYPOS[b[0]]);
                if (!d) break;
                if (d !== dir) { turns++; dir = d; }
                if (b[1]) shifted++;
                j++;
            }
            if (j - i >= 2) { out.push({ pattern: 'spatial', i, j, token: str(i, j), turns, guesses: spatialGuesses(j - i + 1, turns, shifted) }); i = j; } else i++;
        }
        // sequences: abc, 2468, zyx (same step, same kind of character)
        const kind = (c) => (/[a-z]/.test(c) ? 'l' : /[A-Z]/.test(c) ? 'u' : /[0-9]/.test(c) ? 'd' : null);
        for (let i = 0; i < n - 2;) {
            const d = s[i + 1].codePointAt(0) - s[i].codePointAt(0), k = kind(s[i]);
            let j = i + 1;
            if (k && d !== 0 && Math.abs(d) <= 5 && kind(s[j]) === k) {
                while (j + 1 < n && kind(s[j + 1]) === k && s[j + 1].codePointAt(0) - s[j].codePointAt(0) === d) j++;
            }
            if (j - i >= 2) {
                const base = 'aAzZ019'.includes(s[i]) ? 4 : k === 'd' ? 10 : 26;
                out.push({ pattern: 'sequence', i, j, token: str(i, j), guesses: base * (j - i + 1) * (d < 0 ? 2 : 1) });
                i = j;
            } else i++;
        }
        // repeats: the same block two or more times in a row (aaa, abcabc)
        for (let i = 0; i < n - 1;) {
            let best = null;
            for (let p = 1; i + 2 * p <= n; p++) {
                let k = 1; while (i + (k + 1) * p <= n && str(i + k * p, i + (k + 1) * p - 1) === str(i, i + p - 1)) k++;
                if (k > 1 && (!best || p * k > best.p * best.k)) best = { p, k };
            }
            if (best) {
                const base = str(i, i + best.p - 1);
                out.push({ pattern: 'repeat', i, j: i + best.p * best.k - 1, token: str(i, i + best.p * best.k - 1), base, count: best.k, guesses: Math.pow(2, estimate(base).bits) * best.k });
                i += best.p * best.k;
            } else i++;
        }
        // years and dates
        for (let i = 0; i < n; i++) for (let j = i + 3; j < Math.min(n, i + 10); j++) {
            const tok = str(i, j);
            if (/^\d{4}$/.test(tok) && +tok >= 1900 && +tok <= 2099) out.push({ pattern: 'year', i, j, token: tok, guesses: yearGuesses(+tok) });
            let y = null, sep = false;
            const m = tok.match(/^(\d{1,4})([\s/\\_.-])(\d{1,2})\2(\d{1,4})$/);
            if (m) { y = asDate([m[1], m[3], m[4]]); sep = true; }
            else if (/^\d+$/.test(tok) && DATE_SPLITS[tok.length]) for (const [a, b] of DATE_SPLITS[tok.length]) { y = asDate([tok.slice(0, a), tok.slice(a, b), tok.slice(b)]); if (y) break; }
            if (y) out.push({ pattern: 'date', i, j, token: tok, year: y, guesses: yearGuesses(y) * 365 * (sep ? 4 : 1) });
        }
        // one separator between words (correct-horse-battery): the first costs a few guesses, the same one again costs nothing
        for (const c of ' -_.,+/:;') {
            const parts = s.join('').split(c);
            if (parts.length < 3 || parts.some((p) => [...p].length < 2)) continue;
            const idx = []; s.forEach((ch, k) => { if (ch === c) idx.push(k); });
            idx.forEach((k) => out.push({ pattern: 'sep', i: k, j: k, token: c, guesses: Math.pow(5, 1 / idx.length), free: true }));
            break;
        }
        return out;
    }

    // ---- (what comes after MAX_LEN characters is not looked at and adds nothing: it may be the same letter again)
    // ---- the cheapest cover of the password: product of the pieces' guesses times l! (the attacker does not know which pieces, in which order)
    const LOG2_FACT = [0]; for (let i = 1; i <= MAX_LEN + 1; i++) LOG2_FACT[i] = LOG2_FACT[i - 1] + Math.log2(i);
    function estimate(pw) {
        const all = [...String(pw || '')], s = all.slice(0, MAX_LEN), n = s.length;
        const cls = classes(all.join('')), pool = poolOf(cls), bitsPerChar = Math.log2(pool);
        if (!n) return { bits: 0, log10: 0, sequence: [], length: 0, classes: cls, pool, label: 'veryWeak' };
        const matches = findMatches(s);
        const byEnd = Array.from({ length: n }, () => []);
        for (const m of matches) {
            let g = m.guesses;
            if (!(m.i === 0 && m.j === n - 1) && !m.free) g = Math.max(g, 50);   // a piece of a longer password is never trivially cheap (zxcvbn)
            byEnd[m.j].push([m, Math.log2(Math.max(g, 1))]);
        }
        // best[k][l]: fewest bits to cover the first k characters with l counted pieces
        const best = Array.from({ length: n + 1 }, () => new Map()), back = Array.from({ length: n + 1 }, () => new Map());
        best[0].set(0, 0);
        const relax = (k, l, v, from) => { if (!best[k].has(l) || v < best[k].get(l)) { best[k].set(l, v); back[k].set(l, from); } };
        for (let k = 1; k <= n; k++) {
            for (const [m, b] of byEnd[k - 1]) for (const [l, v] of best[m.i]) relax(k, l + (m.free ? 0 : 1), v + b, [m.i, l, m]);
            for (let i = 0; i < k; i++) for (const [l, v] of best[i]) relax(k, l + 1, v + (k - i) * bitsPerChar, [i, l, null]);   // null = brute force, built below
        }
        let bits = Infinity, L = 0;
        for (const [l, v] of best[n]) { const t = v + LOG2_FACT[Math.min(l, MAX_LEN + 1)]; if (t < bits) { bits = t; L = l; } }
        const sequence = [];
        for (let k = n, l = L; k > 0;) { const [i, pl, m] = back[k].get(l); sequence.unshift(m || { pattern: 'brute', i, j: k - 1, token: s.slice(i, k).join(''), pool }); k = i; l = pl; }
        if (all.length > n) { sequence.push({ pattern: 'brute', i: n, j: all.length - 1, token: all.slice(n).join(''), pool }); }
        return { bits, log10: bits * Math.LOG10E * Math.LN2, sequence, length: all.length, classes: cls, pool, label: label(bits * Math.LOG10E * Math.LN2) };
    }
    // by log10(guesses): under 10^6 falls online; under 10^10 in seconds offline; 10^13 is decades against bcrypt; 10^17 is a year even on a fast-hash rig
    function label(lg) { return lg < 6 ? 'veryWeak' : lg < 10 ? 'weak' : lg < 13 ? 'fair' : lg < 17 ? 'strong' : 'veryStrong'; }

    // ---- attackers (guesses per second) and time
    const SCENARIOS = [
        ['online', 10],          // a login form with a rate limit
        ['bcrypt', 1e4],         // offline, slow hash (bcrypt cost 10-12), one GPU
        ['fast', 1e11],          // offline, fast hash (MD5/NTLM), a rig of big GPUs
        ['state', 1e15],         // a nation-state with a data centre of them
    ];
    const crackLog10 = (log10Guesses, rate) => log10Guesses - Math.log10(rate);   // log10 of seconds
    const YEAR = 31557600;
    // the cosmic milestones, in log10 seconds
    const MILESTONES = [
        ['second', 0], ['day', Math.log10(86400)], ['life', Math.log10(80 * YEAR)], ['history', Math.log10(5000 * YEAR)],
        ['sun', Math.log10(5e9 * YEAR)], ['universe', Math.log10(1.38e10 * YEAR)], ['stars', Math.log10(1e14 * YEAR)],
        ['proton', Math.log10(1e34 * YEAR)], ['blackholes', Math.log10(1e100 * YEAR)],
    ];
    const T_MIN = -2, T_MAX = 108;
    // 0 at the top (a hundredth of a second) to 1 at the bottom (beyond black-hole evaporation); clamped
    const timelinePos = (lgSec) => Math.min(1, Math.max(0, (lgSec - T_MIN) / (T_MAX - T_MIN)));

    // Landauer: erasing one bit costs at least kT ln2. At 2.7 K (deep space) that is ~2.6e-23 J, so a counter running through
    // N values needs at least N * 2.6e-23 J. An approximate physical lower bound for an ideal computer, not a forecast.
    const LANDAUER_J = 1.380649e-23 * 2.725 * Math.LN2;
    const landauerLog10 = (log10Guesses) => log10Guesses + Math.log10(LANDAUER_J);
    const ENERGY_REFS = [['kettle', Math.log10(3.4e5)], ['kwh', Math.log10(3.6e6)], ['humanity', Math.log10(6e20)], ['sunyear', Math.log10(1.21e34)], ['supernova', 44], ['universe', 70]];

    // ---- numbers in words
    const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
    const sup = (n) => String(n).replace(/-/g, '⁻').replace(/\d/g, (d) => SUP[d]);
    function sci(lg, lang) {
        const e = Math.floor(lg + 1e-9), m = Math.pow(10, lg - e);
        const mm = m.toFixed(1).replace(/\.0$/, ''), dot = lang === 'it' ? mm.replace('.', ',') : mm;
        return (mm === '1' ? '' : dot + ' × ') + '10' + sup(e);
    }
    function num(v, lang, fine) { return (v >= 100 || (v >= 10 && !fine) ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString(lang === 'it' ? 'it-IT' : 'en-GB'); }
    function duration(lgSec, lang) {
        const it = lang === 'it';
        if (lgSec < 0) return it ? 'meno di un secondo' : 'less than a second';
        const sec = Math.pow(10, lgSec);
        const U = [[1, 'second', 'seconds', 'secondo', 'secondi'], [60, 'minute', 'minutes', 'minuto', 'minuti'], [3600, 'hour', 'hours', 'ora', 'ore'], [86400, 'day', 'days', 'giorno', 'giorni'], [YEAR, 'year', 'years', 'anno', 'anni']];
        let u = U[0]; for (const x of U) if (sec >= x[0]) u = x;
        const v = sec / u[0];
        if (u[0] !== YEAR || v < 1e6) { const t = num(v, lang); return t + ' ' + (t === '1' ? u[it ? 3 : 1] : u[it ? 4 : 2]); }
        const lgY = lgSec - Math.log10(YEAR);
        if (lgY < 12) { const big = lgY < 9 ? [1e6, 'million', 'milioni'] : [1e9, 'billion', 'miliardi']; return num(Math.pow(10, lgY) / big[0], lang, true) + ' ' + (it ? big[2] + ' di anni' : big[1] + ' years'); }
        return sci(lgY, lang) + (it ? ' anni' : ' years');
    }

    const api = { estimate, findMatches, upperVariations, spatialGuesses, label, SCENARIOS, crackLog10, MILESTONES, timelinePos, T_MIN, T_MAX, LANDAUER_J, landauerLog10, duration, sci, DICT, TOP, ITA };
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
    window.VBCrack = api;   // the checker of password.js uses the estimate

    // ---- UI
    const root = document.getElementById('tool-crack');
    if (!root) return;
    const lang = document.documentElement.lang === 'it' ? 'it' : 'en', it = lang === 'it';
    const T = it ? {
        privacy: 'La password resta in questa pagina: non viene inviata a nessuno, non viene salvata (niente cookie, niente memoria del browser) e sparisce quando chiudi la scheda. Puoi anche staccare la rete: funziona lo stesso.',
        pwIn: 'Scrivi una password', show: 'Mostra', gen: 'Genera una frase segreta forte', words: (n, w, b) => n + ' parole a caso da una lista di ' + w.toLocaleString('it-IT') + ': esattamente ' + Math.round(b) + ' bit. Più opzioni nel ',
        genLink: 'generatore di password', empty: 'Scrivi qualcosa per vedere quanto resisterebbe. Sotto, la scala dei tempi è già pronta.',
        lab: { veryWeak: 'Molto debole', weak: 'Debole', fair: 'Discreta', strong: 'Forte', veryStrong: 'Molto forte' },
        guesses: (g, b) => 'Circa ' + g + ' tentativi (' + b + ' bit)', len: (n) => n + (n === 1 ? ' carattere' : ' caratteri'),
        cls: { lower: 'minuscole', upper: 'maiuscole', digits: 'cifre', symbols: 'simboli', other: 'altri caratteri' },
        why: 'Come la vede chi attacca', scen: 'Quanto ci mette', rate: (r) => sci(Math.log10(r), 'it') + ' tentativi/s',
        sc: { online: ['Online, con limite di tentativi', 'un modulo di accesso che rallenta dopo pochi errori'], bcrypt: ['Offline, hash lento (bcrypt)', 'database rubato, una scheda grafica'], fast: ['Offline, hash veloce (MD5, NTLM)', 'database rubato, un impianto di grosse GPU'], state: ['Uno Stato', 'un data center pieno di acceleratori'] },
        quantum: (b) => 'E un computer quantistico? L\'algoritmo di Grover riduce una ricerca di N tentativi a circa √N passi: in pratica dimezza i bit, quindi questa password varrebbe circa ' + b + ' bit. Ancora nessuna macchina reale ci si avvicina, e l\'algoritmo di Shor (quello che rompe RSA) non serve contro password e hash.',
        line: 'La linea del tempo cosmica', lineHint: 'Scala logaritmica: ogni tacca è dieci volte più lontana della precedente.', top: 'all\'istante', beyond: 'oltre la fine dei buchi neri',
        ms: { second: '1 secondo', day: '1 giorno', life: 'una vita umana (80 anni)', history: 'la storia scritta (5000 anni)', sun: 'il Sole diventa una gigante rossa (5 miliardi di anni)', universe: 'l\'età dell\'universo (13,8 miliardi di anni)', stars: 'si spengono le ultime stelle (10¹⁴ anni)', proton: 'forse decadono i protoni (≥ 10³⁴ anni, ipotesi)', blackholes: 'evaporano i buchi neri (10¹⁰⁰ anni)' },
        energy: 'Il limite fisico', landauer: (e, ref) => 'Secondo il principio di Landauer cancellare un bit costa almeno kT·ln2 di energia: a 2,7 K, la temperatura dello spazio profondo, circa 2,6 × 10⁻²³ joule. Anche un computer perfetto, solo per contare fino al numero di tentativi di questa password, userebbe almeno ' + e + ' J' + ref + '.',
        ref: { kettle: 'per scaldare un litro d\'acqua', kwh: 'un kilowattora', humanity: 'l\'energia usata dall\'umanità in un anno', sunyear: 'tutta l\'energia che il Sole emette in un anno', supernova: 'l\'energia di una supernova', universe: 'tutta la massa-energia dell\'universo osservabile' },
        refMore: (x, r) => ': più di ' + x + ' volte ' + r, refLess: (r) => ': meno di quella che serve ' + r,
        k256: 'Per una chiave di 256 bit (come AES-256) il conto arriva a circa 3 × 10⁵⁴ J: l\'energia di decine di miliardi di supernove. Si sente dire che è più dell\'energia dell\'universo: non è vero (l\'universo osservabile ne contiene circa 10⁷⁰ J), ma nessuna stella o civiltà potrebbe fornirla. È un limite approssimato, non una previsione.',
        tipsT: 'Come farla meglio', tips: ['Usa una frase di 4-6 parole scelte a caso (dal generatore, non da te): è lunga, facile da ricordare e difficile da indovinare.', 'Usa un gestore di password (Bitwarden, KeePassXC, quello del browser): crea e ricorda password diverse per ogni sito.', 'Non riusare la stessa password: se un sito viene violato, chi attacca la prova ovunque.', 'Attiva la verifica in due passaggi dove c\'è: una password rubata da sola non basta più.'],
        p: {
            top: (t, r) => '"' + t + '" è nella lista delle password più usate (n. ' + r.toLocaleString('it-IT') + '): è tra i primi tentativi.',
            ita: (t) => '"' + t + '" è un nome o una parola italiana molto comune nelle password.',
            en: (t, r) => '"' + t + '" è una parola inglese comune: vale come una scelta tra qualche migliaio di parole, non come ' + t.length + ' lettere a caso.',
            it: (t, r) => '"' + t + '" è una parola italiana comune: vale come una scelta tra qualche migliaio di parole, non come ' + t.length + ' lettere a caso.',
            site: (t) => '"' + t + '" è il nome di questo sito: chi attacca proprio qui lo prova subito.',
            leet: ' Cambiare lettere con simboli simili (@ per a, 0 per o, 1 per i) è una regola che ogni programma di attacco conosce.',
            reversed: ' Scritta al contrario: raddoppia appena il lavoro.', caps: ' Le maiuscole in posti prevedibili (la prima, o tutte) aggiungono pochissimo.',
            spatial: (t) => '"' + t + '" è una passeggiata su tasti vicini della tastiera: viene provata presto.',
            sequence: (t) => '"' + t + '" è una sequenza (ogni carattere segue il precedente): bastano pochi tentativi.',
            repeat: (t, b, n) => '"' + t + '" ripete "' + b + '" ' + n + ' volte: le copie non aggiungono quasi nulla.',
            year: (t) => '"' + t + '" sembra un anno: gli anni recenti vengono provati per primi.',
            date: (t) => '"' + t + '" sembra una data: si provano tutti i giorni degli ultimi decenni, poche decine di migliaia di tentativi.',
            brute: (t, n, p) => '"' + t + '": ' + n + (n === 1 ? ' carattere' : ' caratteri') + ' senza uno schema riconoscibile. Qui ogni carattere è una scelta libera tra ' + p + ' simboli: è questo che rende forte una password.',
            sep: null,
        },
        short: 'Meno di 12 caratteri: la lunghezza conta più dei simboli strani.', oneclass: 'Un solo tipo di carattere: allungala, oppure usa parole a caso.',
    } : {
        privacy: 'Your password stays in this page: it is not sent anywhere, not saved (no cookies, no browser storage) and it is gone when you close the tab. You can even go offline: it still works.',
        pwIn: 'Type a password', show: 'Show', gen: 'Generate a strong passphrase', words: (n, w, b) => n + ' random words from a list of ' + w.toLocaleString('en-GB') + ': exactly ' + Math.round(b) + ' bits. More options in the ',
        genLink: 'password generator', empty: 'Type something to see how long it would hold. The timeline below is already waiting.',
        lab: { veryWeak: 'Very weak', weak: 'Weak', fair: 'Fair', strong: 'Strong', veryStrong: 'Very strong' },
        guesses: (g, b) => 'About ' + g + ' guesses (' + b + ' bits)', len: (n) => n + (n === 1 ? ' character' : ' characters'),
        cls: { lower: 'lowercase', upper: 'uppercase', digits: 'digits', symbols: 'symbols', other: 'other characters' },
        why: 'How an attacker sees it', scen: 'How long it takes', rate: (r) => sci(Math.log10(r), 'en') + ' guesses/s',
        sc: { online: ['Online, rate limited', 'a login form that slows down after a few errors'], bcrypt: ['Offline, slow hash (bcrypt)', 'a stolen database, one graphics card'], fast: ['Offline, fast hash (MD5, NTLM)', 'a stolen database, a rig of big GPUs'], state: ['A nation-state', 'a data centre full of accelerators'] },
        quantum: (b) => 'What about a quantum computer? Grover\'s algorithm turns a search of N guesses into about √N steps: in practice it halves the bits, so this password would be worth about ' + b + ' bits. No real machine is anywhere near that yet, and Shor\'s algorithm (the one that breaks RSA) does not help against passwords and hashes.',
        line: 'The cosmic timeline', lineHint: 'Log scale: each tick is ten times further than the one before.', top: 'instantly', beyond: 'past the end of black holes',
        ms: { second: '1 second', day: '1 day', life: 'a human life (80 years)', history: 'recorded history (5,000 years)', sun: 'the Sun becomes a red giant (5 billion years)', universe: 'the age of the universe (13.8 billion years)', stars: 'the last stars go out (10¹⁴ years)', proton: 'protons may decay (≥ 10³⁴ years, a hypothesis)', blackholes: 'black holes evaporate (10¹⁰⁰ years)' },
        energy: 'The physical limit', landauer: (e, ref) => 'By Landauer\'s principle, erasing one bit costs at least kT·ln2 of energy: at 2.7 K, the temperature of deep space, about 2.6 × 10⁻²³ joules. Even a perfect computer, just counting up to this password\'s number of guesses, would use at least ' + e + ' J' + ref + '.',
        ref: { kettle: 'to heat a litre of water', kwh: 'one kilowatt-hour', humanity: 'the energy humanity uses in a year', sunyear: 'all the energy the Sun puts out in a year', supernova: 'the energy of a supernova', universe: 'all the mass-energy of the observable universe' },
        refMore: (x, r) => ': more than ' + x + ' times ' + r, refLess: (r) => ': less than it takes ' + r,
        k256: 'For a 256-bit key (like AES-256) the sum comes to about 3 × 10⁵⁴ J: the energy of tens of billions of supernovae. People say it is more than the energy of the universe: it is not (the observable universe holds about 10⁷⁰ J), but no star or civilisation could supply it. It is an approximate bound, not a forecast.',
        tipsT: 'How to do better', tips: ['Use a passphrase of 4-6 randomly chosen words (from a generator, not from your head): long, easy to remember and hard to guess.', 'Use a password manager (Bitwarden, KeePassXC, your browser\'s): it makes and remembers a different password for every site.', 'Never reuse a password: when one site is breached, attackers try it everywhere.', 'Turn on two-step login where you can: a stolen password alone is no longer enough.'],
        p: {
            top: (t, r) => '"' + t + '" is on the list of the most used passwords (#' + r.toLocaleString('en-GB') + '): it is among the very first guesses.',
            ita: (t) => '"' + t + '" is an Italian name or word that is very common in passwords.',
            en: (t) => '"' + t + '" is a common English word: it counts as one pick out of a few thousand words, not as ' + t.length + ' random letters.',
            it: (t) => '"' + t + '" is a common Italian word: it counts as one pick out of a few thousand words, not as ' + t.length + ' random letters.',
            site: (t) => '"' + t + '" is the name of this site: someone attacking it here tries that straight away.',
            leet: ' Swapping letters for look-alike symbols (@ for a, 0 for o, 1 for i) is a rule every cracking tool knows.',
            reversed: ' Written backwards: that barely doubles the work.', caps: ' Capitals in predictable places (the first letter, or all of them) add very little.',
            spatial: (t) => '"' + t + '" is a walk over neighbouring keys on the keyboard: it is tried early.',
            sequence: (t) => '"' + t + '" is a sequence (each character follows the one before): a handful of guesses.',
            repeat: (t, b, n) => '"' + t + '" repeats "' + b + '" ' + n + ' times: the copies add almost nothing.',
            year: (t) => '"' + t + '" looks like a year: recent years are tried first.',
            date: (t) => '"' + t + '" looks like a date: every day of the last few decades is a few tens of thousands of guesses.',
            brute: (t, n, p) => '"' + t + '": ' + n + (n === 1 ? ' character' : ' characters') + ' with no pattern found. Here each character is a free pick out of ' + p + ' symbols, and that is what makes a password strong.',
            sep: null,
        },
        short: 'Fewer than 12 characters: length matters more than odd symbols.', oneclass: 'Only one kind of character: make it longer, or use random words.',
    };
    const el = (tag, props, kids) => { const n = Object.assign(document.createElement(tag), props); if (kids) n.append(...kids); return n; };
    const SVGNS = 'http://www.w3.org/2000/svg';

    const pwIn = el('input', { type: 'password', className: 'input ck-in', id: 'ck-in', autocomplete: 'off', spellcheck: false });
    for (const [k, v] of [['autocapitalize', 'off'], ['autocorrect', 'off'], ['data-lpignore', 'true'], ['data-1p-ignore', 'true']]) pwIn.setAttribute(k, v);
    const cShow = el('input', { type: 'checkbox', id: 'ck-show' });
    const genB = el('button', { type: 'button', className: 'btn', textContent: T.gen });
    const genNote = el('p', { className: 'hint ck-gen-note' }); genNote.hidden = true;
    const summary = el('div', { className: 'ck-sum' }); summary.setAttribute('aria-live', 'polite');
    const why = el('div', { className: 'ck-why' });
    const scen = el('div', { className: 'ck-scen' });
    const lineBox = el('div', { className: 'ck-line' });
    const energy = el('div', { className: 'ck-energy' });
    const sections = [el('h3', { className: 'ck-h', textContent: T.why }), why, el('h3', { className: 'ck-h', textContent: T.scen }), scen];
    root.append(
        el('p', { className: 'ck-privacy', textContent: T.privacy }),
        el('label', { className: 'ck-label', htmlFor: 'ck-in', textContent: T.pwIn }),
        el('div', { className: 'ck-row' }, [pwIn, el('label', { className: 'ck-show', htmlFor: 'ck-show' }, [cShow, document.createTextNode(' ' + T.show)])]),
        el('div', { className: 'ck-row' }, [genB]), genNote,
        summary, ...sections,
        el('h3', { className: 'ck-h', textContent: T.line }), el('p', { className: 'hint', textContent: T.lineHint }), lineBox,
        el('h3', { className: 'ck-h', textContent: T.energy }), energy,
        el('h3', { className: 'ck-h', textContent: T.tipsT }), el('ul', { className: 'ck-tips' }, T.tips.map((t) => el('li', { textContent: t }))));

    // what the attacker sees, masked while the password is hidden (someone may be looking over your shoulder)
    const q = (t) => (cShow.checked ? t : '•'.repeat([...t].length));
    function explain(m) {
        const P = T.p, t = q(m.token);
        if (m.pattern === 'dict') {
            const w = cShow.checked ? m.word : q(m.word);
            let s = m.dict === 'top' ? P.top(w, m.rank) : P[m.dict](w);
            if (m.leet) s += P.leet; if (m.reversed) s += P.reversed; if (m.caps) s += P.caps;
            return s;
        }
        if (m.pattern === 'repeat') return P.repeat(t, q(m.base), m.count);
        if (m.pattern === 'brute') return P.brute(t, [...m.token].length, m.pool);
        return P[m.pattern] ? P[m.pattern](t) : null;
    }
    function render() {
        pwIn.type = cShow.checked ? 'text' : 'password';
        const pw = pwIn.value, r = estimate(pw);
        summary.textContent = ''; why.textContent = ''; scen.textContent = '';
        sections.forEach((s) => { s.hidden = !pw; });
        if (!pw) { summary.appendChild(el('p', { className: 'hint', textContent: T.empty })); drawLine(null); drawEnergy(null); return; }
        const chips = Object.keys(T.cls).filter((k) => r.classes[k]).map((k) => el('span', { className: 'chip', textContent: T.cls[k] }));
        summary.append(
            el('p', { className: 'ck-verdict ck-' + r.label, textContent: T.lab[r.label] }),
            el('p', { className: 'ck-guesses', textContent: T.guesses(sci(r.log10, lang), Math.round(r.bits)) }),
            el('p', { className: 'ck-chips' }, [el('span', { className: 'chip', textContent: T.len(r.length) }), ...chips]));
        // the pieces, in order, then one plain sentence for each
        const strip = el('p', { className: 'ck-strip' });
        for (const m of r.sequence) if (m.pattern !== 'sep') strip.appendChild(el('span', { className: 'ck-piece ck-p-' + m.pattern, textContent: q(m.token) }));
        why.appendChild(strip);
        const ul = el('ul', { className: 'ck-list' });
        for (const m of r.sequence) { const s = explain(m); if (s) ul.appendChild(el('li', { className: 'ck-p-' + m.pattern, textContent: s })); }
        if (r.length < 12) ul.appendChild(el('li', { textContent: T.short }));
        if (Object.values(r.classes).filter(Boolean).length === 1 && r.length < 20 && r.sequence.some((m) => m.pattern === 'brute')) ul.appendChild(el('li', { textContent: T.oneclass }));
        why.appendChild(ul);
        const tbl = el('div', { className: 'ck-table', role: 'table' });
        for (const [id, rate] of SCENARIOS) {
            const lg = crackLog10(r.log10, rate);
            tbl.appendChild(el('div', { className: 'ck-trow ck-s-' + id, role: 'row' }, [
                el('div', { role: 'cell' }, [el('strong', { textContent: T.sc[id][0] }), el('span', { className: 'hint', textContent: T.sc[id][1] + ' · ' + T.rate(rate) })]),
                el('div', { className: 'ck-time', role: 'cell', textContent: duration(lg, lang) })]));
        }
        scen.append(tbl, el('p', { className: 'hint ck-quantum', textContent: T.quantum(Math.round(r.bits / 2)) }));
        drawLine(r); drawEnergy(r);
    }

    // ---- the vertical timeline: milestones on the left, the four attackers on the right; labels pushed apart so they never overlap
    function drawLine(r) {
        lineBox.textContent = '';
        const H = 760;
        lineBox.style.height = H + 'px';
        const y = (lg) => 14 + timelinePos(lg) * (H - 28);
        const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'ck-svg'); svg.setAttribute('aria-hidden', 'true');
        lineBox.appendChild(svg);
        const left = MILESTONES.map(([id, lg]) => ({ y: y(lg), text: T.ms[id], cls: 'ck-ms' + (id === 'proton' ? ' ck-hyp' : '') }));
        left.unshift({ y: y(T_MIN), text: T.top, cls: 'ck-ms ck-edge' });
        const right = r ? SCENARIOS.map(([id, rate]) => { const lg = crackLog10(r.log10, rate); return { y: y(lg), text: T.sc[id][0] + ': ' + (lg > T_MAX ? T.beyond : duration(lg, lang)), cls: 'ck-at ck-s-' + id }; }) : [];
        const place = (items, side) => {
            items = [...items].sort((u, v) => u.y - v.y);   // the push-apart below needs them top to bottom
            const nodes = items.map((it) => { const n = el('div', { className: 'ck-lab ck-' + side + ' ' + it.cls, textContent: it.text }); lineBox.appendChild(n); return n; });
            const hs = nodes.map((n) => n.offsetHeight);
            const ys = items.map((it, k) => it.y - hs[k] / 2);
            for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + hs[k - 1] + 4);
            if (ys.length && ys[ys.length - 1] + hs[hs.length - 1] > H) ys[ys.length - 1] = H - hs[hs.length - 1];
            for (let k = ys.length - 2; k >= 0; k--) ys[k] = Math.min(ys[k], ys[k + 1] - hs[k] - 4);
            for (let k = 0; k < ys.length; k++) ys[k] = Math.max(ys[k], k ? ys[k - 1] + hs[k - 1] + 4 : 0);
            nodes.forEach((n, k) => { n.style.top = ys[k] + 'px'; });
            return items.map((it, k) => [it.y, ys[k] + hs[k] / 2, it.cls]);
        };
        const W = lineBox.clientWidth, mid = Math.round(W * 0.5);
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
        const path = (d, cls) => { const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); svg.appendChild(p); };
        path('M' + mid + ' 6V' + (H - 6), 'ck-axis');
        for (let d = T_MIN; d <= T_MAX; d += 10) path('M' + (mid - 3) + ' ' + y(d) + 'h6', 'ck-tick');
        const gap = 14;
        for (const [ty, ly, cls] of place(left, 'l')) { path('M' + mid + ' ' + ty + 'h-8L' + (mid - gap - 2) + ' ' + ly, 'ck-lead'); path('M' + (mid - 6) + ' ' + ty + 'h12', 'ck-mtick' + (cls.includes('ck-hyp') ? ' ck-hyp' : '')); }
        for (const [ty, ly, cls] of place(right, 'r')) {
            path('M' + mid + ' ' + ty + 'h8L' + (mid + gap + 2) + ' ' + ly, 'ck-lead');
            const c = document.createElementNS(SVGNS, 'circle'); c.setAttribute('cx', mid); c.setAttribute('cy', ty); c.setAttribute('r', 6); c.setAttribute('class', 'ck-dot ' + cls); svg.appendChild(c);
        }
    }
    function drawEnergy(r) {
        energy.textContent = '';
        if (r) {
            const e = landauerLog10(r.log10);
            let ref = '';
            const below = ENERGY_REFS.filter(([, v]) => v <= e).pop();
            if (below) { const x = e - below[1]; ref = x < 0.3 ? ' (≈ ' + T.ref[below[0]] + ')' : T.refMore(x < 3 ? String(Math.floor(Math.pow(10, x))) : sci(x, lang).replace(/^1 × /, ''), T.ref[below[0]]); }
            else ref = T.refLess(T.ref.kettle);
            energy.appendChild(el('p', { textContent: T.landauer(sci(e, lang), ref) }));
        }
        energy.appendChild(el('p', { className: 'hint', textContent: T.k256 }));
    }

    let lastW = 0;
    pwIn.addEventListener('input', () => { genNote.hidden = true; render(); });
    cShow.addEventListener('input', render);
    genB.addEventListener('click', () => {
        const words = it ? PW.WORDS_IT : PW.WORDS_EN, n = 5;
        if (!PW.passphrase || !words.length) return;
        pwIn.value = PW.passphrase({ words: n, sep: '-' }, null, words);
        cShow.checked = true;
        genNote.textContent = T.words(n, words.length, n * Math.log2(words.length));
        genNote.appendChild(el('a', { href: '?tool=password', textContent: T.genLink }));
        genNote.appendChild(document.createTextNode('.'));
        genNote.hidden = false;
        render();
    });
    // the timeline measures its labels, so redraw it when the card becomes visible or changes width
    new ResizeObserver(() => { const w = lineBox.clientWidth; if (w && w !== lastW) { lastW = w; render(); } }).observe(lineBox);
    render();
})();
