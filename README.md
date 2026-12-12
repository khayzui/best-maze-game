# best-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/khayzui/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/khayzui/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lentera Terakhir (The Last Lantern)** — a complete seven-chamber maze game that plays offline in a desktop browser: **7 mazes (13×10 → 25×16) built by 3 generators (recursive backtracker, Prim, Kruskal — braided for loops), 14 keys, 60 coins, 19 spare lanterns and 20 shadow guardians, 21 medals (Cepat / Hemat Langkah / Tanpa Luka) in a persistent medal cabinet with best time, steps and score per chamber, and a map that fills as you explore — because Nara, the lighthouse keeper's daughter, must carry the last lit lantern through seven flooded gates and light the beacon before the dawn tide seals them forever.**

- A visible maze lit by Nara's lantern: explored corridors stay remembered dimly, the rest is dark — and the side **PETA** fills in cell by cell as she goes, with a "PETA TERISI %" bar
- A marked way out worth finding: the golden **Gerbang Keluar** gate with its KELUAR sign, keyholes for every missing key, a beacon glow once open, and a compass that always points to the nearest key or the gate
- Every run timed and counted: big **WAKTU** clock and **LANGKAH** step counter against honest pars derived from each maze's own solution, plus coins, keys, hearts and stamina
- Keyboard (WASD / arrows, Shift to sprint, P pause, R restart, M mute) and mouse (hover shows the dotted route, click and Nara walks it by A* pathfinding)
- Shadow guardians patrol and chase; a touch costs a heart and +5 seconds. Spare lanterns widen the light for 22 seconds
- 21 medals and per-chamber bests persist between visits; clear a chamber to unlock the next of the seven beacons
- Synthesised WebAudio sounds (coins, keys, gate, guardian touch, fanfare) — no audio files, no network requests
- Deterministic screenshot scenes: `?shot=play|exit|win|levels&seed=7`, and a headless play-test at `?autotest=1` that walks every chamber's solution

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser. `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json`:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=khayzu003&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
