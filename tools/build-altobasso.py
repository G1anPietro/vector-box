#!/usr/bin/env python3
"""tools/build-altobasso.py — builds public/js/altobasso-dati.js, the numbers of "Higher or Lower" (pages/altobasso.html).

Which things are in the game is decided here by hand (the lists below: English Wikipedia titles); names in five languages, numbers and
their year come from Wikidata (CC0). FIX holds the names and numbers Wikidata gets wrong or has old, each with its source. Weights and
speeds of animals are not on Wikidata: they are written here from the Wikipedia article next to them (WEIGHTS, SPEEDS). People of the
countries come from the World Bank (CC BY 4.0).
Usage:  python3 tools/build-altobasso.py [--print]     (--print: the whole list by category, to read it before publishing)
Answers are kept in --cache DIR (default /tmp/altobasso-cache): delete it to ask Wikidata again.
"""
import hashlib, json, os, re, sys, time, urllib.parse, urllib.request

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'js', 'altobasso-dati.js')
CACHE = sys.argv[sys.argv.index('--cache') + 1] if '--cache' in sys.argv else '/tmp/altobasso-cache'
LANGS = ['it', 'en', 'es', 'fr', 'de']

def names(text):
    return [x.strip() for x in text.replace('\n', '|').split('|') if x.strip()]

COUNTRIES = names("""
China|India|United States|Indonesia|Pakistan|Nigeria|Brazil|Bangladesh|Russia|Mexico|Japan|Ethiopia|Philippines|Egypt|Democratic Republic of the Congo
Vietnam|Iran|Turkey|Germany|Thailand|United Kingdom|France|Italy|South Africa|Tanzania|Kenya|South Korea|Spain|Colombia|Argentina|Algeria|Ukraine|Iraq
Poland|Canada|Morocco|Saudi Arabia|Afghanistan|Peru|Malaysia|Venezuela|Ghana|Nepal|Madagascar|Australia|North Korea|Taiwan|Syria|Mali|Sri Lanka|Romania
Chile|Kazakhstan|Ecuador|Netherlands|Senegal|Cambodia|Somalia|Zimbabwe|Belgium|Bolivia|Tunisia|Haiti|Cuba|Dominican Republic|Czech Republic|Greece
Sweden|Portugal|Hungary|Israel|Austria|Belarus|Switzerland|Serbia|Bulgaria|Paraguay|Libya|Denmark|Finland|Singapore|Norway|Slovakia|Lebanon
Republic of Ireland|New Zealand|Costa Rica|Croatia|Uruguay|Mongolia|Jamaica|Albania|Lithuania|Slovenia|Latvia|Estonia|Cyprus|Luxembourg|Iceland|Malta
Maldives|Qatar|United Arab Emirates|Namibia|Greenland
""")
CITIES = names("""
Rome|Milan|Naples|Turin|Palermo|Genoa|Bologna|Florence|Bari|Catania|Verona|Venice|Messina|Padua|Trieste|Brescia|Parma|Taranto|Prato|Modena
Reggio Calabria|Reggio Emilia|Perugia|Ravenna|Livorno|Rimini|Cagliari|Foggia|Ferrara|Salerno|Sassari|Latina, Lazio|Monza|Bergamo|Trento|Pescara
Syracuse, Sicily|Vicenza|Bolzano|Piacenza|Ancona|Udine|Arezzo|Cesena|Lecce|Pesaro|La Spezia|Pisa|Lucca|Brindisi|Treviso|Como|Varese|Caserta|Asti
Cremona|Ragusa, Sicily|L'Aquila|Cosenza|Potenza|Viareggio|Matera|Trapani|Agrigento|Siena|Mantua|Benevento|Olbia|Aosta|Cuneo|Sanremo
""")
MOUNTAINS = names("""
Mount Everest|K2|Nanga Parbat|Annapurna|Aconcagua|Denali|Mount Kilimanjaro|Mount Elbrus|Mont Blanc|Monte Rosa|Matterhorn|Gran Paradiso|Monte Viso|Marmolada
Mount Etna|Mount Vesuvius|Stromboli|Corno Grande|Ortler|Mount Fuji|Popocatépetl|Mount Olympus|Teide|Mauna Kea|Zugspitze|Ben Nevis
Grossglockner|Table Mountain|Mount Ararat|Mount Sinai|Eiger|Jungfrau|Mount Rainier|Mount St. Helens|Vinson Massif|Sugarloaf Mountain|Snowdon|Cotopaxi
Chimborazo|Uluru|Mount Rushmore|Tre Cime di Lavaredo|Monte Resegone|Rock of Gibraltar
""")
RIVERS = names("""
Nile|Amazon River|Yangtze|Mississippi River|Yellow River|Congo River|Mekong|Niger River|Volga|Danube|Ganges|Indus River|Euphrates|Tigris|Rhine|Rhône|Seine
Loire|River Thames|Elbe|Vistula|Dnieper|Don (river)|Ebro|Tagus|Guadalquivir|Po (river)|Adige|Tiber|Arno|Ticino (river)|Adda (river)|Piave (river)|Zambezi|Orinoco
Colorado River|Rio Grande|Yukon River|Jordan River|Douro|Moselle|Hudson River|Missouri River
""")
BUILDINGS = names("""
Burj Khalifa|Shanghai Tower|Merdeka 118|Taipei 101|One World Trade Center|Empire State Building|Chrysler Building|Eiffel Tower|Petronas Towers|Willis Tower
CN Tower|Tokyo Skytree|Tokyo Tower|Space Needle|Statue of Liberty|Big Ben|Leaning Tower of Pisa|Mole Antonelliana|Colosseum|St. Peter's Basilica|Milan Cathedral
Cologne Cathedral|Notre-Dame de Paris|The Shard|The Gherkin|UniCredit Tower|Torre Velasca|Two Towers, Bologna|Giotto's Campanile|Great Pyramid of Giza
Fernsehturm Berlin|Arc de Triomphe|Brandenburg Gate|Washington Monument|Taj Mahal|Burj Al Arab|Christ the Redeemer (statue)|Florence Cathedral|London Eye
Millau Viaduct|Golden Gate Bridge|Atomium|Tour Montparnasse|Sydney Opera House|Pirelli Tower|St Mark's Campanile|Giralda|Ulm Minster|Sagrada Família|Tower Bridge
Ostankino Tower|Palazzo Lombardia|Flatiron Building|Hagia Sophia|Torre del Mangia|Lighthouse of Genoa|Brooklyn Bridge|Gateway Arch|Lotte World Tower|Canton Tower|Angkor Wat
""")
FILMS = names("""
Q134430|The Wizard of Oz|Gone with the Wind (film)|Casablanca (film)|Bicycle Thieves|Roman Holiday|Psycho (1960 film)|La Dolce Vita
Mary Poppins (film)|The Good, the Bad and the Ugly|2001: A Space Odyssey|The Godfather|The Exorcist|Jaws (film)|Rocky|Star Wars (film)|Grease (film)|Alien (film)
The Shining (film)|E.T. the Extra-Terrestrial|Blade Runner|Scarface (1983 film)|Ghostbusters|Back to the Future|Top Gun|Dirty Dancing|Die Hard|Cinema Paradiso|Home Alone
The Silence of the Lambs (film)|Q167726|Schindler's List|The Lion King|Pulp Fiction|Forrest Gump|Toy Story|Titanic (1997 film)|Life Is Beautiful
The Matrix|Fight Club|Gladiator (2000 film)|Shrek|The Lord of the Rings: The Fellowship of the Ring|Finding Nemo|The Incredibles|The Dark Knight|Avatar (2009 film)|Inception
Frozen (2013 film)|Interstellar (film)|Q6144664|Parasite (2019 film)|Joker (2019 film)|Top Gun: Maverick|Barbie (film)|Oppenheimer (film)|Modern Times (film)
King Kong (1933 film)|Bambi|Cinderella (1950 film)|The Jungle Book (1967 film)|Some Like It Hot|Taxi Driver|Apocalypse Now|Raiders of the Lost Ark|The Karate Kid|Pretty Woman
The Little Mermaid (1989 film)|Independence Day (1996 film)|Harry Potter and the Philosopher's Stone (film)|Pirates of the Caribbean: The Curse of the Black Pearl
Spider-Man (2002 film)|Cars (film)|Ratatouille (film)|Up (2009 film)|The Wolf of Wall Street (2013 film)|La La Land|Coco (2017 film)|Avengers: Endgame|The Hunger Games (film)
Twilight (2008 film)|The Great Beauty|Amélie|The Intouchables|Kill Bill: Volume 1|There's Still Tomorrow|Inside Out 2
""")
GAMES = names("""
Pong|Space Invaders|Pac-Man|Donkey Kong (1981 video game)|Tetris|Super Mario Bros.|Street Fighter II|Doom (1993 video game)|Pokémon Red, Blue, and Yellow|Tomb Raider (1996 video game)
Final Fantasy VII|The Legend of Zelda: Ocarina of Time|Half-Life (video game)|The Sims (video game)|Grand Theft Auto III|Grand Theft Auto: San Andreas
World of Warcraft|Wii Sports|Portal (video game)|Angry Birds (video game)|Minecraft|League of Legends|The Elder Scrolls V: Skyrim|Candy Crush Saga|The Last of Us|Grand Theft Auto V
Flappy Bird|The Witcher 3: Wild Hunt|Pokémon Go|Overwatch (2016 video game)|Fortnite Battle Royale|Among Us|Red Dead Redemption 2|Animal Crossing: New Horizons|Elden Ring|Wordle|Fall Guys|Cyberpunk 2077
Super Mario 64|Crash Bandicoot (video game)|Sonic the Hedgehog (1991 video game)|Counter-Strike (video game)|Halo: Combat Evolved|Resident Evil (1996 video game)|Assassin's Creed (video game)
Rocket League|Clash Royale|Clash of Clans|Fruit Ninja|Temple Run|Subway Surfers|The Legend of Zelda: Breath of the Wild|Baldur's Gate 3|Mortal Kombat (1992 video game)|Bubble Bobble|Frogger|Prince of Persia (1989 video game)
""")
# category: titles, Wikidata property, True = the number is a year
CATS = {
    'people': (COUNTRIES, 'P1082'), 'area': (COUNTRIES, 'P2046'), 'cities': (CITIES, 'P1082'), 'peaks': (MOUNTAINS, 'P2044'),
    'rivers': (RIVERS, 'P2043'), 'towers': (BUILDINGS, 'P2048'), 'films': (FILMS, 'P577'), 'games': (GAMES, 'P577'),
}
# (category, title): names (it en es fr de, or one for all) and/or 'v' (number, from the English Wikipedia article of that title) and 'y' (its year)
FIX = {
    ('people', 'China'): {'n': 'Cina|China|China|Chine|China'}, ('people', 'United States'): {'n': 'Stati Uniti|United States|Estados Unidos|États-Unis|USA'},
    ('people', 'Democratic Republic of the Congo'): {'n': 'Repubblica Democratica del Congo|DR Congo|República Democrática del Congo|République démocratique du Congo|DR Kongo'},
    ('people', 'United Kingdom'): {'n': 'Regno Unito|United Kingdom|Reino Unido|Royaume-Uni|Großbritannien'},
    ('people', 'Taiwan'): {'n': 'Taiwan|Taiwan|Taiwán|Taïwan|Taiwan'}, ('people', 'Republic of Ireland'): {'n': 'Irlanda|Ireland|Irlanda|Irlande|Irland'},
    ('area', 'Netherlands'): {'v': 41865},
    ('area', 'France'): {'n': "Francia (con l'oltremare)|France (with overseas)|Francia (con ultramar)|France (avec l'outre-mer)|Frankreich (mit Überseegebieten)"},
    ('films', 'The Matrix'): {'n': 'Matrix|The Matrix|Matrix|Matrix|Matrix'},
    ('peaks', 'Annapurna'): {'n': 'Annapurna'}, ('peaks', 'Denali'): {'n': 'Denali (McKinley)'}, ('peaks', 'Monte Rosa'): {'n': 'Monte Rosa|Monte Rosa|Monte Rosa|Mont Rose|Monte Rosa'},
    ('peaks', 'Monte Viso'): {'n': 'Monviso|Monte Viso|Monviso|Mont Viso|Monviso'}, ('peaks', 'Mount Vesuvius'): {'n': 'Vesuvio|Mount Vesuvius|Vesubio|Vésuve|Vesuv'},
    ('peaks', 'Stromboli'): {'n': 'Stromboli'}, ('peaks', 'Corno Grande'): {'n': 'Gran Sasso|Gran Sasso|Gran Sasso|Gran Sasso|Gran Sasso'},
    ('peaks', 'Mount Olympus'): {'n': 'Monte Olimpo|Mount Olympus|Monte Olimpo|Mont Olympe|Olymp'}, ('peaks', 'Mount Fuji'): {'n': 'Monte Fuji|Mount Fuji|Monte Fuji|Mont Fuji|Fuji'},
    ('peaks', 'Mount Kilimanjaro'): {'n': 'Kilimangiaro|Kilimanjaro|Kilimanjaro|Kilimandjaro|Kilimandscharo'}, ('peaks', 'Mount St. Helens'): {'n': 'Monte Saint Helens|Mount St. Helens|Monte Santa Helena|Mont Saint Helens|Mount St. Helens'},
    ('peaks', 'Mount Elbrus'): {'n': 'Elbrus|Mount Elbrus|Elbrús|Elbrouz|Elbrus'}, ('peaks', 'Vinson Massif'): {'n': 'Monte Vinson|Mount Vinson|Monte Vinson|Mont Vinson|Mount Vinson'},
    ('peaks', 'Cotopaxi'): {'n': 'Cotopaxi'}, ('peaks', 'Chimborazo'): {'n': 'Chimborazo'}, ('peaks', 'Uluru'): {'n': 'Uluru (Ayers Rock)'},
    ('peaks', 'Monte Resegone'): {'n': 'Resegone'}, ('peaks', 'Matterhorn'): {'n': 'Cervino|Matterhorn|Cervino|Cervin|Matterhorn'}, ('peaks', 'Grossglockner'): {'n': 'Großglockner|Grossglockner|Grossglockner|Grossglockner|Großglockner'},
    ('peaks', 'Mount Ararat'): {'n': 'Monte Ararat|Mount Ararat|Monte Ararat|Mont Ararat|Ararat'}, ('peaks', 'Mount Sinai'): {'v': 2285, 'n': 'Monte Sinai|Mount Sinai|Monte Sinaí|Mont Sinaï|Sinai'},
    ('peaks', 'Marmolada'): {'n': 'Marmolada|Marmolada|Marmolada|Marmolada|Marmolata'}, ('peaks', 'Tre Cime di Lavaredo'): {'n': 'Tre Cime di Lavaredo|Tre Cime di Lavaredo|Tres Cimas de Lavaredo|Tre Cime di Lavaredo|Drei Zinnen'},
    ('peaks', 'Table Mountain'): {'n': 'Table Mountain|Table Mountain|Montaña de la Mesa|Montagne de la Table|Tafelberg'},
    ('peaks', 'Sugarloaf Mountain'): {'n': 'Pan di Zucchero (Rio)|Sugarloaf (Rio)|Pan de Azúcar (Río)|Pain de Sucre (Rio)|Zuckerhut (Rio)'},
    ('rivers', 'Yangtze'): {'n': 'Fiume Azzurro (Yangtze)|Yangtze|Yangtsé|Yangtsé|Jangtsekiang'}, ('rivers', 'Yellow River'): {'n': 'Fiume Giallo|Yellow River|Río Amarillo|Fleuve Jaune|Gelber Fluss'},
    ('rivers', 'Mekong'): {'v': 4350}, ('rivers', 'Tigris'): {'v': 1900}, ('rivers', 'River Thames'): {'v': 346, 'n': 'Tamigi|Thames|Támesis|Tamise|Themse'}, ('rivers', 'Dnieper'): {'v': 2201},
    ('rivers', 'Ebro'): {'v': 930}, ('rivers', 'Rio Grande'): {'n': 'Rio Grande|Rio Grande|Río Bravo|Rio Grande|Rio Grande'}, ('rivers', 'Hudson River'): {'v': 507, 'n': 'Hudson'},
    ('rivers', 'Zambezi'): {'n': 'Zambesi|Zambezi|Zambeze|Zambèze|Sambesi'}, ('rivers', 'Colorado River'): {'n': 'Colorado'}, ('rivers', 'Yukon River'): {'n': 'Yukon|Yukon|Yukón|Yukon|Yukon'},
    ('rivers', 'Douro'): {'n': 'Duero|Douro|Duero|Douro|Douro'}, ('rivers', 'Amazon River'): {'n': 'Rio delle Amazzoni|Amazon|Amazonas|Amazone|Amazonas'},
    ('towers', 'Burj Khalifa'): {'n': 'Burj Khalifa (Dubai)'}, ('towers', 'Shanghai Tower'): {'n': 'Shanghai Tower|Shanghai Tower|Torre de Shanghái|Tour Shanghai|Shanghai Tower'}, ('towers', 'Merdeka 118'): {'v': 678.9, 'n': 'Merdeka 118 (Kuala Lumpur)'},
    ('towers', 'Taipei 101'): {'v': 508}, ('towers', 'Empire State Building'): {'v': 443.2}, ('towers', 'Chrysler Building'): {'v': 318.9},
    ('towers', 'Petronas Towers'): {'n': 'Torri Petronas|Petronas Towers|Torres Petronas|Tours Petronas|Petronas Towers'}, ('towers', 'Willis Tower'): {'v': 527, 'n': 'Willis Tower (Chicago)'},
    ('towers', 'CN Tower'): {'v': 553.3, 'n': 'CN Tower (Toronto)|CN Tower (Toronto)|Torre CN (Toronto)|Tour CN (Toronto)|CN Tower (Toronto)'},
    ('towers', 'Tokyo Tower'): {'v': 332.9, 'n': 'Torre di Tokyo|Tokyo Tower|Torre de Tokio|Tour de Tokyo|Tokyo Tower'}, ('towers', 'Space Needle'): {'n': 'Space Needle (Seattle)'},
    ('towers', 'Statue of Liberty'): {'v': 93}, ('towers', 'Leaning Tower of Pisa'): {'v': 55.9, 'n': 'Torre di Pisa|Leaning Tower of Pisa|Torre de Pisa|Tour de Pise|Schiefer Turm von Pisa'},
    ('towers', 'Mole Antonelliana'): {'v': 167.5, 'n': 'Mole Antonelliana (Torino)|Mole Antonelliana (Turin)|Mole Antonelliana (Turín)|Mole Antonelliana (Turin)|Mole Antonelliana (Turin)'},
    ('towers', "St. Peter's Basilica"): {'n': "San Pietro in Vaticano|St. Peter's Basilica|Basílica de San Pedro|Basilique Saint-Pierre|Petersdom"}, ('towers', 'Milan Cathedral'): {'n': 'Duomo di Milano|Milan Cathedral|Catedral de Milán|Dôme de Milan|Mailänder Dom'},
    ('towers', 'Cologne Cathedral'): {'v': 157.4}, ('towers', 'Notre-Dame de Paris'): {'v': 96, 'n': 'Notre-Dame di Parigi|Notre-Dame de Paris|Notre-Dame de París|Notre-Dame de Paris|Notre-Dame de Paris'},
    ('towers', 'The Shard'): {'v': 309.6, 'n': 'The Shard (Londra)|The Shard (London)|The Shard (Londres)|The Shard (Londres)|The Shard (London)'},
    ('towers', 'The Gherkin'): {'n': 'The Gherkin (Londra)|The Gherkin (London)|The Gherkin (Londres)|The Gherkin (Londres)|The Gherkin (London)'},
    ('towers', 'UniCredit Tower'): {'v': 238, 'n': 'Torre UniCredit (Milano)|UniCredit Tower (Milan)|Torre UniCredit (Milán)|Tour UniCredit (Milan)|UniCredit-Turm (Mailand)'},
    ('towers', 'Torre Velasca'): {'n': 'Torre Velasca (Milano)|Torre Velasca (Milan)|Torre Velasca (Milán)|Torre Velasca (Milan)|Torre Velasca (Mailand)'},
    ('towers', 'Two Towers, Bologna'): {'v': 97.2, 'n': 'Torre degli Asinelli (Bologna)|Asinelli Tower (Bologna)|Torre Asinelli (Bolonia)|Tour Asinelli (Bologne)|Asinelli-Turm (Bologna)'},
    ('towers', "Giotto's Campanile"): {'n': "Campanile di Giotto (Firenze)|Giotto's Campanile (Florence)|Campanario de Giotto (Florencia)|Campanile de Giotto (Florence)|Campanile di Giotto (Florenz)"},
    ('towers', 'Great Pyramid of Giza'): {'v': 138.5, 'n': 'Piramide di Cheope|Great Pyramid of Giza|Gran Pirámide de Guiza|Pyramide de Khéops|Cheops-Pyramide'},
    ('towers', 'Fernsehturm Berlin'): {'n': 'Torre della TV di Berlino|Berlin TV Tower|Torre de TV de Berlín|Tour de télévision de Berlin|Berliner Fernsehturm'},
    ('towers', 'Arc de Triomphe'): {'n': 'Arco di Trionfo (Parigi)|Arc de Triomphe|Arco de Triunfo (París)|Arc de Triomphe|Triumphbogen (Paris)'}, ('towers', 'Washington Monument'): {'n': 'Obelisco di Washington|Washington Monument|Obelisco de Washington|Obélisque de Washington|Washington Monument'},
    ('towers', 'Burj Al Arab'): {'n': 'Burj al-Arab (Dubai)'}, ('towers', 'Christ the Redeemer (statue)'): {'v': 38, 'n': 'Cristo Redentore (Rio)|Christ the Redeemer (Rio)|Cristo Redentor (Río)|Christ Rédempteur (Rio)|Cristo Redentor (Rio)'},
    ('towers', 'Florence Cathedral'): {'n': 'Duomo di Firenze|Florence Cathedral|Catedral de Florencia|Cathédrale de Florence|Dom von Florenz'},
    ('towers', 'Millau Viaduct'): {'n': 'Viadotto di Millau|Millau Viaduct|Viaducto de Millau|Viaduc de Millau|Viadukt von Millau'}, ('towers', 'Golden Gate Bridge'): {'n': 'Golden Gate|Golden Gate Bridge|Golden Gate|Golden Gate|Golden Gate Bridge'},
    ('towers', 'Atomium'): {'n': 'Atomium (Bruxelles)|Atomium (Brussels)|Atomium (Bruselas)|Atomium (Bruxelles)|Atomium (Brüssel)'}, ('towers', 'Tour Montparnasse'): {'n': 'Tour Montparnasse (Parigi)|Tour Montparnasse (Paris)|Torre Montparnasse (París)|Tour Montparnasse|Tour Montparnasse (Paris)'},
    ('towers', 'Sydney Opera House'): {'v': 65, 'n': 'Opera di Sydney|Sydney Opera House|Ópera de Sídney|Opéra de Sydney|Opernhaus Sydney'}, ('towers', 'Pirelli Tower'): {'v': 127, 'n': 'Pirellone (Milano)|Pirelli Tower (Milan)|Torre Pirelli (Milán)|Tour Pirelli (Milan)|Pirelli-Hochhaus (Mailand)'},
    ('towers', "St Mark's Campanile"): {'n': "Campanile di San Marco (Venezia)|St Mark's Campanile (Venice)|Campanario de San Marcos (Venecia)|Campanile de Saint-Marc (Venise)|Markusturm (Venedig)"},
    ('towers', 'Giralda'): {'n': 'Giralda (Siviglia)|Giralda (Seville)|Giralda (Sevilla)|Giralda (Séville)|Giralda (Sevilla)'}, ('towers', 'Ulm Minster'): {'v': 161.5, 'n': 'Duomo di Ulma|Ulm Minster|Catedral de Ulm|Cathédrale d’Ulm|Ulmer Münster'},
    ('towers', 'Sagrada Família'): {'y': 2026, 'n': 'Sagrada Família'}, ('towers', 'Tower Bridge'): {'n': 'Tower Bridge (Londra)|Tower Bridge (London)|Puente de la Torre (Londres)|Tower Bridge (Londres)|Tower Bridge (London)'},
    ('towers', 'Ostankino Tower'): {'n': 'Torre di Ostankino (Mosca)|Ostankino Tower (Moscow)|Torre Ostankino (Moscú)|Tour Ostankino (Moscou)|Ostankino-Turm (Moskau)'},
    ('towers', 'Palazzo Lombardia'): {'n': 'Palazzo Lombardia (Milano)|Palazzo Lombardia (Milan)|Palazzo Lombardia (Milán)|Palazzo Lombardia (Milan)|Palazzo Lombardia (Mailand)'},
    ('towers', 'Flatiron Building'): {'n': 'Flatiron Building (New York)|Flatiron Building (New York)|Flatiron Building (Nueva York)|Flatiron Building (New York)|Flatiron Building (New York)'},
    ('towers', 'Hagia Sophia'): {'n': 'Santa Sofia (Istanbul)|Hagia Sophia (Istanbul)|Santa Sofía (Estambul)|Sainte-Sophie (Istanbul)|Hagia Sophia (Istanbul)'},
    ('towers', 'Torre del Mangia'): {'n': 'Torre del Mangia (Siena)|Torre del Mangia (Siena)|Torre del Mangia (Siena)|Torre del Mangia (Sienne)|Torre del Mangia (Siena)'},
    ('towers', 'Lighthouse of Genoa'): {'n': 'Lanterna di Genova|Lighthouse of Genoa|Faro de Génova|Phare de Gênes|Leuchtturm von Genua'}, ('towers', 'Gateway Arch'): {'n': 'Gateway Arch (Saint Louis)|Gateway Arch (St. Louis)|Arco Gateway (San Luis)|Gateway Arch (Saint-Louis)|Gateway Arch (St. Louis)'},
    ('towers', 'Lotte World Tower'): {'v': 555, 'n': 'Lotte World Tower (Seul)|Lotte World Tower (Seoul)|Lotte World Tower (Seúl)|Lotte World Tower (Séoul)|Lotte World Tower (Seoul)'},
    ('towers', 'Canton Tower'): {'v': 604, 'n': 'Torre di Canton|Canton Tower|Torre de Cantón|Tour de Canton|Canton Tower'}, ('towers', 'Angkor Wat'): {'v': 65, 'n': 'Angkor Wat|Angkor Wat|Angkor Wat|Angkor Vat|Angkor Wat'},
    ('films', 'Q134430'): {'n': 'Biancaneve e i sette nani|Snow White and the Seven Dwarfs|Blancanieves y los siete enanitos|Blanche-Neige et les Sept Nains|Schneewittchen und die sieben Zwerge'},
    ('films', 'Bicycle Thieves'): {'n': 'Ladri di biciclette|Bicycle Thieves|Ladrón de bicicletas|Le Voleur de bicyclette|Fahrraddiebe'},
    ('films', 'The Good, the Bad and the Ugly'): {'n': 'Il buono, il brutto, il cattivo|The Good, the Bad and the Ugly|El bueno, el feo y el malo|Le Bon, la Brute et le Truand|Zwei glorreiche Halunken'},
    ('films', '2001: A Space Odyssey'): {'n': "2001: Odissea nello spazio|2001: A Space Odyssey|2001: Una odisea del espacio|2001, l'Odyssée de l'espace|2001: Odyssee im Weltraum"},
    ('films', 'Star Wars (film)'): {'n': 'Guerre stellari|Star Wars|La guerra de las galaxias|La Guerre des étoiles|Krieg der Sterne'}, ('films', 'Alien (film)'): {'n': 'Alien'}, ('films', 'Back to the Future'): {'n': 'Ritorno al futuro|Back to the Future|Regreso al futuro|Retour vers le futur|Zurück in die Zukunft'},
    ('films', 'Dirty Dancing'): {'n': 'Dirty Dancing'}, ('films', 'Die Hard'): {'n': 'Trappola di cristallo (Die Hard)|Die Hard|Jungla de cristal|Piège de cristal|Stirb langsam'}, ('films', 'Home Alone'): {'n': "Mamma, ho perso l'aereo|Home Alone|Solo en casa|Maman, j'ai raté l'avion !|Kevin – Allein zu Haus"},
    ('films', 'The Silence of the Lambs (film)'): {'n': 'Il silenzio degli innocenti|The Silence of the Lambs|El silencio de los corderos|Le Silence des agneaux|Das Schweigen der Lämmer'}, ('films', 'Titanic (1997 film)'): {'n': 'Titanic'},
    ('films', 'The Lord of the Rings: The Fellowship of the Ring'): {'n': "La Compagnia dell'Anello|The Fellowship of the Ring|La Comunidad del Anillo|La Communauté de l'anneau|Der Herr der Ringe: Die Gefährten"},
    ('films', 'The Dark Knight'): {'n': 'Il cavaliere oscuro|The Dark Knight|El caballero oscuro|The Dark Knight|The Dark Knight'}, ('films', 'King Kong (1933 film)'): {'n': 'King Kong (il primo film)|King Kong (the first film)|King Kong (la primera película)|King Kong (le premier film)|King Kong (der erste Film)'},
    ('films', 'The Karate Kid'): {'n': 'Karate Kid|The Karate Kid|Karate Kid|Karaté Kid|Karate Kid'}, ('films', 'Some Like It Hot'): {'n': "A qualcuno piace caldo|Some Like It Hot|Con faldas y a lo loco|Certains l'aiment chaud|Manche mögen’s heiß"},
    ('films', 'Raiders of the Lost Ark'): {'n': "I predatori dell'arca perduta|Raiders of the Lost Ark|En busca del arca perdida|Les Aventuriers de l'arche perdue|Jäger des verlorenen Schatzes"}, ('films', 'Independence Day (1996 film)'): {'n': 'Independence Day'},
    ('films', "Harry Potter and the Philosopher's Stone (film)"): {'n': "Harry Potter e la pietra filosofale|Harry Potter and the Philosopher's Stone|Harry Potter y la piedra filosofal|Harry Potter à l'école des sorciers|Harry Potter und der Stein der Weisen"},
    ('films', 'Pirates of the Caribbean: The Curse of the Black Pearl'): {'n': 'La maledizione della prima luna|Pirates of the Caribbean|Piratas del Caribe|Pirates des Caraïbes|Fluch der Karibik'}, ('films', 'Twilight (2008 film)'): {'n': 'Twilight|Twilight|Crepúsculo|Twilight|Twilight'},
    ('films', 'Kill Bill: Volume 1'): {'n': 'Kill Bill'}, ('films', "There's Still Tomorrow"): {'n': "C'è ancora domani|There's Still Tomorrow|Siempre nos quedará mañana|Il reste encore demain|Morgen ist auch noch ein Tag"},
    ('films', 'Inside Out 2'): {'n': 'Inside Out 2|Inside Out 2|Del revés 2|Vice-versa 2|Alles steht Kopf 2'}, ('films', 'Q6144664'): {'n': 'Inside Out|Inside Out|Del revés|Vice-versa|Alles steht Kopf'}, ('films', 'Q167726'): {'n': 'Jurassic Park'},
    ('films', 'The Intouchables'): {'n': 'Quasi amici|The Intouchables|Intocable|Intouchables|Ziemlich beste Freunde'}, ('films', 'Avengers: Endgame'): {'n': 'Avengers: Endgame|Avengers: Endgame|Vengadores: Endgame|Avengers: Endgame|Avengers: Endgame'},
    ('games', 'Pong'): {'n': 'Pong'}, ('games', 'Street Fighter II'): {'n': 'Street Fighter II'}, ('games', 'Pokémon Red, Blue, and Yellow'): {'v': 1996, 'n': 'Pokémon Rosso e Blu|Pokémon Red and Blue|Pokémon Rojo y Azul|Pokémon Rouge et Bleu|Pokémon Rot und Blau'},
    ('games', 'Minecraft'): {'v': 2011}, ("games", "Baldur's Gate 3"): {'v': 2023}, ('games', 'Counter-Strike (video game)'): {'v': 2000}, ('games', 'Fortnite Battle Royale'): {'n': 'Fortnite Battle Royale'},
    ('games', 'Bubble Bobble'): {'v': 1986, 'n': 'Bubble Bobble'}, ('games', 'The Legend of Zelda: Ocarina of Time'): {'n': 'Zelda: Ocarina of Time'}, ('games', 'The Legend of Zelda: Breath of the Wild'): {'n': 'Zelda: Breath of the Wild'},
    ('games', 'The Elder Scrolls V: Skyrim'): {'n': 'Skyrim'}, ('games', 'The Witcher 3: Wild Hunt'): {'n': 'The Witcher 3'}, ('games', 'Halo: Combat Evolved'): {'n': 'Halo'}, ('games', 'Grand Theft Auto III'): {'n': 'GTA III'},
    ('games', 'Grand Theft Auto: San Andreas'): {'n': 'GTA: San Andreas'}, ('games', 'Grand Theft Auto V'): {'n': 'GTA V'},
}
# Weight in kg of an adult (a male when they differ) and top speed in km/h: number | names | English Wikipedia article. A range there is its middle here.
WEIGHTS = """
100000|Balenottera azzurra|Blue whale|Ballena azul|Baleine bleue|Blauwal|Blue whale
6000|Orca|Orca|Orca|Orque|Schwertwal|Orca
300|Delfino tursiope|Bottlenose dolphin|Delfín mular|Grand dauphin|Großer Tümmler|Bottlenose dolphin
6050|Elefante africano|African elephant|Elefante africano|Éléphant d'Afrique|Afrikanischer Elefant|African bush elephant
4000|Elefante asiatico|Asian elephant|Elefante asiático|Éléphant d'Asie|Asiatischer Elefant|Asian elephant
2150|Rinoceronte bianco|White rhino|Rinoceronte blanco|Rhinocéros blanc|Breitmaulnashorn|White rhinoceros
1480|Ippopotamo|Hippo|Hipopótamo|Hippopotame|Flusspferd|Hippopotamus
1192|Giraffa|Giraffe|Jirafa|Girafe|Giraffe|Giraffe
190|Leone|Lion|León|Lion|Löwe|Lion
230|Tigre del Bengala|Bengal tiger|Tigre de Bengala|Tigre du Bengale|Königstiger|Tiger
51|Leopardo|Leopard|Leopardo|Léopard|Leopard|Leopard
43|Ghepardo|Cheetah|Guepardo|Guépard|Gepard|Cheetah
550|Orso polare|Polar bear|Oso polar|Ours polaire|Eisbär|Polar bear
217|Orso bruno|Brown bear|Oso pardo|Ours brun|Braunbär|Brown bear
108|Panda gigante|Giant panda|Panda gigante|Panda géant|Großer Panda|Giant panda
168|Gorilla|Gorilla|Gorila|Gorille|Gorilla|Western gorilla
40|Scimpanzé|Chimpanzee|Chimpancé|Chimpanzé|Schimpanse|Chimpanzee
75|Orango|Orangutan|Orangután|Orang-outan|Orang-Utan|Bornean orangutan
465|Cavallo da sella|Riding horse|Caballo de silla|Cheval de selle|Reitpferd|Horse
1350|Toro di razza Chianina|Chianina bull|Toro de raza Chianina|Taureau de race Chianina|Chianina-Stier|Chianina
220|Maiale|Pig|Cerdo|Cochon|Schwein|Pig
88|Cinghiale|Wild boar|Jabalí|Sanglier|Wildschwein|Wild boar
40|Lupo|Wolf|Lobo|Loup|Wolf|Wolf
7.5|Volpe rossa|Red fox|Zorro rojo|Renard roux|Rotfuchs|Red fox
0.8|Riccio|Hedgehog|Erizo|Hérisson|Igel|European hedgehog
0.295|Scoiattolo rosso|Red squirrel|Ardilla roja|Écureuil roux|Eichhörnchen|Red squirrel
0.02|Topolino di casa|House mouse|Ratón doméstico|Souris grise|Hausmaus|House mouse
0.32|Ratto di fogna|Brown rat|Rata parda|Rat brun|Wanderratte|Brown rat
0.125|Criceto dorato|Golden hamster|Hámster dorado|Hamster doré|Goldhamster|Golden hamster
0.95|Porcellino d'India|Guinea pig|Cobaya|Cochon d'Inde|Meerschweinchen|Guinea pig
2.25|Coniglio selvatico|Wild rabbit|Conejo silvestre|Lapin de garenne|Wildkaninchen|European rabbit
4.25|Lepre|Hare|Liebre|Lièvre|Feldhase|European hare
72.5|Canguro rosso|Red kangaroo|Canguro rojo|Kangourou roux|Rotes Riesenkänguru|Red kangaroo
9.5|Koala|Koala|Koala|Koala|Koala|Koala
8|Diavolo della Tasmania|Tasmanian devil|Demonio de Tasmania|Diable de Tasmanie|Tasmanischer Teufel|Tasmanian devil
115|Struzzo|Ostrich|Avestruz|Autruche|Strauß|Common ostrich
33.5|Pinguino imperatore|Emperor penguin|Pingüino emperador|Manchot empereur|Kaiserpinguin|Emperor penguin
3.7|Aquila reale|Golden eagle|Águila real|Aigle royal|Steinadler|Golden eagle
12.5|Condor delle Ande|Andean condor|Cóndor de los Andes|Condor des Andes|Andenkondor|Andean condor
0.309|Piccione|Pigeon|Paloma|Pigeon|Taube|Rock dove
0.03|Passero|Sparrow|Gorrión|Moineau|Spatz|House sparrow
11.2|Cigno|Swan|Cisne|Cygne|Schwan|Mute swan
840|Grande squalo bianco|Great white shark|Gran tiburón blanco|Grand requin blanc|Weißer Hai|Great white shark
650|Coccodrillo marino|Saltwater crocodile|Cocodrilo marino|Crocodile marin|Leistenkrokodil|Saltwater crocodile
70|Drago di Komodo|Komodo dragon|Dragón de Komodo|Dragon de Komodo|Komodowaran|Komodo dragon
475|Tartaruga liuto|Leatherback turtle|Tortuga laúd|Tortue luth|Lederschildkröte|Leatherback sea turtle
295|Tartaruga delle Galápagos|Galápagos tortoise|Tortuga de las Galápagos|Tortue géante des Galápagos|Galápagos-Riesenschildkröte|Galápagos tortoise
545|Dromedario|Dromedary|Dromedario|Dromadaire|Dromedar|Dromedary
540|Alce|Moose|Alce|Élan|Elch|Moose
200|Cervo|Red deer|Ciervo|Cerf|Rothirsch|Red deer
10|Tasso|Badger|Tejón|Blaireau|Dachs|European badger
9.5|Lontra|Otter|Nutria|Loutre|Fischotter|Eurasian otter
20.5|Castoro|Beaver|Castor|Castor|Biber|Eurasian beaver
48.9|Capibara|Capybara|Capibara|Capybara|Capybara|Capybara
8.5|Procione|Raccoon|Mapache|Raton laveur|Waschbär|Raccoon
1250|Tricheco|Walrus|Morsa|Morse|Walross|Walrus
0.00195|Colibrì di Elena|Bee hummingbird|Colibrí zunzuncito|Colibri d'Elena|Bienenelfe|Bee hummingbird
271|Zebra|Zebra|Cebra|Zèbre|Zebra|Plains zebra
105|Facocero|Warthog|Facóquero|Phacochère|Warzenschwein|Common warthog
0.8|Suricato|Meerkat|Suricata|Suricate|Erdmännchen|Meerkat
760|Bisonte americano|American bison|Bisonte americano|Bison d'Amérique|Amerikanischer Bison|American bison
5|Marmotta|Marmot|Marmota|Marmotte|Murmeltier|Alpine marmot
92|Stambecco|Alpine ibex|Íbice de los Alpes|Bouquetin des Alpes|Alpensteinbock|Alpine ibex
0.102|Merlo|Blackbird|Mirlo|Merle|Amsel|Common blackbird
0.019|Pettirosso|Robin|Petirrojo|Rouge-gorge|Rotkehlchen|European robin
2|Chihuahua|Chihuahua|Chihuahua|Chihuahua|Chihuahua|Chihuahua (dog breed)
33|Labrador|Labrador|Labrador|Labrador|Labrador|Labrador Retriever
73|San Bernardo|St. Bernard|San Bernardo|Saint-bernard|Bernhardiner|St. Bernard (dog breed)
4.5|Gatto|Cat|Gato|Chat|Katze|Cat
1.7|Ornitorinco|Platypus|Ornitorrinco|Ornithorynque|Schnabeltier|Platypus
1.15|Germano reale|Mallard duck|Ánade real|Canard colvert|Stockente|Mallard
200|Lama|Llama|Llama|Lama|Lama|Llama
"""
SPEEDS = """
320|Falco pellegrino (in picchiata)|Peregrine falcon (diving)|Halcón peregrino (en picado)|Faucon pèlerin (en piqué)|Wanderfalke (im Sturzflug)|Peregrine falcon
111.6|Rondone|Swift|Vencejo|Martinet|Mauersegler|Common swift
104|Ghepardo|Cheetah|Guepardo|Guépard|Gepard|Cheetah
88|Antilope saltante|Springbok|Gacela saltarina|Springbok|Springbock|Springbok
80|Gnu|Wildebeest|Ñu|Gnou|Gnu|Blue wildebeest
70.8|Cavallo da corsa|Racehorse|Caballo de carreras|Cheval de course|Rennpferd|Horse
69|Levriero|Greyhound|Galgo|Lévrier|Windhund|Greyhound
74.1|Leone|Lion|León|Lion|Löwe|Lion
56|Tigre|Tiger|Tigre|Tigre|Tiger|Tiger
58|Leopardo|Leopard|Leopardo|Léopard|Leopard|Leopard
70|Lepre|Hare|Liebre|Lièvre|Feldhase|European hare
70|Struzzo|Ostrich|Avestruz|Autruche|Strauß|Common ostrich
48|Emù|Emu|Emú|Émeu|Emu|Emu
60|Giraffa|Giraffe|Jirafa|Girafe|Giraffe|Giraffe
65|Zebra|Zebra|Cebra|Zèbre|Zebra|Plains zebra
30|Ippopotamo|Hippo|Hipopótamo|Hippopotame|Flusspferd|Hippopotamus
55|Rinoceronte nero|Black rhino|Rinoceronte negro|Rhinocéros noir|Spitzmaulnashorn|Black rhinoceros
40|Orso polare|Polar bear|Oso polar|Ours polaire|Eisbär|Polar bear
60|Lupo|Wolf|Lobo|Loup|Wolf|Wolf
50|Volpe rossa|Red fox|Zorro rojo|Renard roux|Rotfuchs|Red fox
40|Cinghiale|Wild boar|Jabalí|Sanglier|Wildschwein|Wild boar
60|Canguro rosso|Red kangaroo|Canguro rojo|Kangourou roux|Rotes Riesenkänguru|Red kangaroo
44.7|Essere umano (Usain Bolt)|Human (Usain Bolt)|Ser humano (Usain Bolt)|Être humain (Usain Bolt)|Mensch (Usain Bolt)|Footspeed
48|Gatto di casa|House cat|Gato doméstico|Chat domestique|Hauskatze|Footspeed
16|Mamba nero|Black mamba|Mamba negra|Mamba noir|Schwarze Mamba|Black mamba
20|Drago di Komodo|Komodo dragon|Dragón de Komodo|Dragon de Komodo|Komodowaran|Komodo dragon
14|Coccodrillo del Nilo (a terra)|Nile crocodile (on land)|Cocodrilo del Nilo (en tierra)|Crocodile du Nil (à terre)|Nilkrokodil (an Land)|Nile crocodile
0.3|Tartaruga delle Galápagos|Galápagos tortoise|Tortuga de las Galápagos|Tortue géante des Galápagos|Galápagos-Riesenschildkröte|Galápagos tortoise
0.24|Bradipo|Sloth|Perezoso|Paresseux|Faultier|Three-toed sloth
0.05|Chiocciola|Garden snail|Caracol|Escargot|Schnecke|Cornu aspersum
56|Orca|Orca|Orca|Orque|Schwertwal|Orca
35|Delfino tursiope|Bottlenose dolphin|Delfín mular|Grand dauphin|Großer Tümmler|Bottlenose dolphin
36|Pinguino papua (in acqua)|Gentoo penguin (swimming)|Pingüino juanito (nadando)|Manchot papou (à la nage)|Eselspinguin (im Wasser)|Gentoo penguin
24.1|Grande squalo bianco|Great white shark|Gran tiburón blanco|Grand requin blanc|Weißer Hai|Great white shark
9|Lontra marina|Sea otter|Nutria marina|Loutre de mer|Seeotter|Sea otter
24|Procione|Raccoon|Mapache|Raton laveur|Waschbär|Raccoon
65|Bisonte americano|American bison|Bisonte americano|Bison d'Amérique|Amerikanischer Bison|American bison
66|Licaone|African wild dog|Licaón|Lycaon|Afrikanischer Wildhund|African wild dog
60|Iena|Spotted hyena|Hiena|Hyène|Hyäne|Spotted hyena
32|Roadrunner (Beep Beep)|Roadrunner|Correcaminos|Grand géocoucou (Bip Bip)|Rennkuckuck (Roadrunner)|Greater roadrunner
54|Colibrì|Hummingbird|Colibrí|Colibri|Kolibri|Hummingbird
2|Zanzara|Mosquito|Mosquito|Moustique|Stechmücke|Mosquito
"""

def ask(query):
    """One query to Wikidata, kept on disk; one every two seconds at most."""
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, hashlib.sha1(query.encode()).hexdigest() + '.json')
    if not os.path.exists(f):
        time.sleep(2)
        req = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': query}).encode(),
                                     headers={'User-Agent': 'Mozilla/5.0 (compatible; dataset-builder/1.0)', 'Accept': 'application/sparql-results+json'})
        with urllib.request.urlopen(req, timeout=90) as r, open(f, 'wb') as out:
            out.write(r.read())
    with open(f, encoding='utf-8') as h:
        return [{k: v['value'] for k, v in row.items()} for row in json.load(h)['results']['bindings']]

def articles(titles):
    """title (or Q id) -> (Q id, { language: name })"""
    ids = ' '.join('wd:' + t for t in titles if re.fullmatch(r'Q\d+', t))
    vals = ' '.join(json.dumps(t, ensure_ascii=False) + '@en' for t in titles if not re.fullmatch(r'Q\d+', t))
    out = {}
    for r in ask('SELECT ?t ?q ?l (LANG(?l) AS ?g) { { VALUES ?t { ' + vals + ' } ?a schema:name ?t; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?q } '
                 'UNION { VALUES ?q { ' + ids + ' } } ?q rdfs:label ?l. FILTER(LANG(?l) IN ("it","en","es","fr","de","mul")) }'):
        q = r['q'].rsplit('/', 1)[1]
        out.setdefault(r.get('t', q), (q, {}))[1][r['g']] = r['l']
    return out

def numbers(ids, prop):
    """Q id -> (number, year of the number or 0) from the statements of the best rank: people, km², metres (km for rivers) or a year"""
    vals = ' '.join('wd:' + q for q in ids)
    if prop == 'P577':   # the first release anywhere
        out = {}
        for r in ask('SELECT ?q ?v { VALUES ?q { ' + vals + ' } ?q p:P577/ps:P577 ?v }'):
            if r['v'][:4].isdigit():
                q = r['q'].rsplit('/', 1)[1]
                out[q] = (min(int(r['v'][:4]), out.get(q, (9999, 0))[0]), 0)
        return out
    value = 'ps:P1082 ?v' if prop == 'P1082' else 'psn:%s/wikibase:quantityAmount ?v' % prop
    unit = {'P2046': 1e6, 'P2043': 1e3}.get(prop, 1)
    out = {}
    for r in ask('SELECT ?q ?v ?d { VALUES ?q { ' + vals + ' } ?q p:' + prop + ' ?s. ?s a wikibase:BestRank; ' + value + '. OPTIONAL { ?s pq:P585 ?d } }'):
        q, year = r['q'].rsplit('/', 1)[1], int(r['d'][:4]) if 'd' in r else 0
        if q not in out or year > out[q][1]:   # the newest
            out[q] = (float(r['v']) / unit, year)
    return out

def world_bank(ids):
    """Q id -> (people in 2025, 2025, 'wb:<country>'): one source and one year for every country. Wikidata mixes years from 2011 to 2026."""
    code = {r['q'].rsplit('/', 1)[1]: r['i'] for r in ask('SELECT ?q ?i { VALUES ?q { ' + ' '.join('wd:' + q for q in ids) + ' } ?q wdt:P297 ?i }')}
    code['Q55'] = 'NL'   # on Wikidata the code is on the Kingdom of the Netherlands
    f = os.path.join(CACHE, 'worldbank.json')
    if not os.path.exists(f):
        urllib.request.urlretrieve('https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?date=2025&format=json&per_page=400', f)
    with open(f, encoding='utf-8') as h:
        rows = {r['country']['id']: r['value'] for r in json.load(h)[1]}
    return {q: (rows[i], 2025, 'wb:' + i) for q, i in code.items() if rows.get(i)}

RIVER = re.compile(r'^(río|rio|fleuve|rivière) (?!delle|grande)| river$', re.I)

def row(cat, title, art, num, wb):
    """[names (one text, or five: it en es fr de), number, year of the number or 0, where it comes from: Q id of Wikidata, wb:<country>, or article of Wikipedia]"""
    q, label = art[title]
    fix = {**FIX.get(('people', title), {}), **FIX.get((cat, title), {})}
    v, y, src = wb.get(q) or (*num.get(q, (None, 0)), q)
    if 'v' in fix:
        v, y, src = fix['v'], 0, title
    if 'n' in fix:
        n = fix['n'].split('|')
    else:
        n = [label.get(l) or label.get('mul') or label['en'] for l in LANGS]
        if cat == 'rivers':
            n = [RIVER.sub('', x) for x in n]
        if cat == 'films':   # without the subtitle
            n = [re.split(r' [-–] ', x)[0] for x in n]
        n = [x[0].upper() + x[1:] for x in n]
    if v is None:
        sys.exit('no number: ' + cat + ' ' + title)
    v = round(v, 1 if cat == 'towers' else 0)
    return [n[0] if len(set(n)) == 1 else n, int(v) if v == int(v) else v, fix.get('y', y), src]

def animals(text):
    out = []
    for line in text.strip().split('\n'):
        v, *n, title = line.split('|')
        out.append([n[0] if len(set(n)) == 1 else n, float(v) if '.' in v else int(v), 0, title])
    return out

if __name__ == '__main__':
    data = {}
    for cat, (titles, prop) in CATS.items():
        art = articles(titles)
        if len(art) < len(titles):
            sys.exit(cat + ': not on Wikidata: ' + ', '.join(t for t in titles if t not in art))
        ids = [q for q, _ in art.values()]
        num, wb = numbers(ids, prop), world_bank(ids) if cat == 'people' else {}
        data[cat] = [row(cat, t, art, num, wb) for t in titles]
    data['weight'], data['speed'] = animals(WEIGHTS), animals(SPEEDS)
    for rows in data.values():
        rows.sort(key=lambda r: (r[1], r[3]))
    if '--print' in sys.argv:
        for cat, rows in data.items():
            print('=====', cat, len(rows))
            for r in rows:
                print(r[1], '|', r[0] if isinstance(r[0], str) else ' / '.join(r[0]), '|', r[2] or '', '|', r[3])
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// js/altobasso-dati.js — the numbers of "Higher or Lower" (js/altobasso.js). Written by tools/build-altobasso.py: change that, not this file.\n'
                '// One row: [names (one, or it en es fr de), number, year of the number or 0, source: Q id = Wikidata (CC0), wb:<country> = World Bank (CC BY 4.0),\n'
                '// anything else = article of the English Wikipedia].\n'
                "(function (root) {\n    'use strict';\n    const data = {\n")
        for cat, rows in data.items():
            f.write(cat + ': [\n' + ''.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + ',\n' for r in rows) + '],\n')
        f.write("    };\n    if (typeof module !== 'undefined' && module.exports) module.exports = data; else root.AltoBassoDati = data;\n})(typeof window !== 'undefined' ? window : globalThis);\n")
    print('written:', {c: len(r) for c, r in data.items()}, sum(map(len, data.values())))
