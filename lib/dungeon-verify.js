// lib/dungeon-verify.js — plays a run of the Dungeon's Daily challenge again and prints what really happened. Started by api/dungeon_lib.php, never from the web:
//   stdin {"seed":123,"rules":1,"moves":"8845d…","quit":false}  ->  stdout {"status":"ok","won":0,"depth":7,…} | {"status":"bad","why":"…"} | {"status":"old"}
// The moves are only data for the rules of the game (js/rogue/replay.js). Time and memory limits are given by the caller.
'use strict';
const G = require('../public/js/rogue/game.js'), RP = require('../public/js/rogue/replay.js');
process.stdout.write(JSON.stringify(RP.verify(G, JSON.parse(require('fs').readFileSync(0, 'utf8')))));
