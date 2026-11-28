# tidebound — FOSSILCRAFT

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/liangye778/tidebound/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/liangye778/tidebound/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**FOSSILCRAFT** is a browser voxel sandbox where everything you build begins to turn to stone.
The Core Crystal at the heart of the vale is weathering away; mine buried fossils, craft amber
from their shards, and coat your works — and the crystal — before time takes them. Keep the
crystal intact until the dawn of the sixth day. Score is blocks placed + fossils found + days
survived. If the crystal weathers fully to sand, the run ends.

- Procedurally generated vale: hills, boulder outcrops, trees, and fossil clusters buried in the stone.
- Five hotbar blocks, each with its own aging chain: timber petrifies to stone, stone cracks to sand,
  loam dries and crumbles, canopy withers away. Placed blocks show colour shifts and fresh cracks at
  every stage, and a fossil trace in the HUD points to the nearest buried bone.
- Amber, crafted from two fossil shards, freezes a block's age when you coat it; amber wards near the
  crystal slow its decay, and pouring amber into the crystal restores integrity.
- Title screen, HUD with goal / score / aging warnings, pause, fail and win screens, restart.
- Original art, sounds and names: every texture is painted procedurally at load, and every sound is
  synthesised with WebAudio. Three.js is vendored locally; the game loads no network resources.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is plain static files under `game/`; `game/index.html` also opens directly in desktop Chrome
with no server. To produce the hand-in artifact:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
