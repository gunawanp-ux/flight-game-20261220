# Skyline Courier — Ring Run over the Emerald Valley

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/gunawanp-ux/flight-game-20261220/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/gunawanp-ux/flight-game-20261220/reward.svg)

Bounty: [https://make.fun/bounty/best-flight-game-20261219-1200](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete little flight game in plain canvas 2D — no libraries, no network,
no build step. You fly the valley post in a red-and-cream courier plane over
the Emerald Valley: the Sawtooth Range and snow-capped Bald Peak, an S-curve
river feeding a lake, a lit-window city, a cottage village, and runway 36
with edge lights, threshold keys, hangar and tower.

## The sorties

1. **Ring Run** — thread 10 gold courier rings over river, lake and city, then land.
2. **Canyon Post** — 8 low rings hugging the river under the Sawtooth wall, less fuel.
3. **Dawn Landing** — four rings around Bald Peak, then a gentle touchdown.

Rings must be flown in order; each pays for speed and for threading it dead
centre. Fuel burns fastest at full throttle, the wing stalls if you get slow
and greedy in a turn, and the sortie only counts when you put her down flat
and slow on the strip (a meadow arrival is survivable, and embarrassing).

## Controls

| Input | Action |
|---|---|
| ↑ / W, ↓ / S | pull up / push down |
| ← → / A D | bank to turn |
| Shift / E, Ctrl / Q | throttle up / down |
| Space / B | air-brake |
| G | landing gear |
| C | camera height |
| M | mute (synthesised engine, wind and ring chimes) |
| P / H / R | pause / help / restart |
| Mouse | move to steer gently, hold button for full stick |

The HUD is lit like a real panel: compass ribbon, speed and altitude tapes,
artificial horizon, throttle and fuel bars, AGL and vertical speed, a valley
minimap, and a guide diamond on the next ring with its distance.

## Run it

Serve `game/` with any static HTTP server and open `index.html`, e.g.
`python3 -m http.server -d game 8080`. Add `?demo=1` for the autopilot
(`&scene=cover|city|landing|menu` picks the vantage point).

## Layout

- `game/src/world.js` — heightfield valley, river, lake, city, runway, missions
- `game/src/flight.js` — thrust, lift, stall, fuel, landings and crashes
- `game/src/render.js` — chase camera, terrain/city/plane rendering, instrument HUD
- `game/src/input.js` — keyboard and mouse as stick + throttle
- `game/src/audio.js` — every sound synthesised with WebAudio
- `game/src/main.js` — mission flow, scoring, demo autopilot, game loop
- `main.ts` — copies `game/` + `screenshots/` out and writes `dossier.json`
