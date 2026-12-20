// main.js — Skyline Courier: mission flow, scoring, demo autopilot, game loop.
// One clear job: own the state and step the world; flight/render/audio do their parts.
import { MISSIONS, WORLD } from "./world.js";
import { newPlane, stepFlight, ringCheck } from "./flight.js";
import { createRenderer } from "./render.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";

const canvas = document.getElementById("game");
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const params = new URLSearchParams(location.search);
const demo = params.has("demo");
if (demo) { // full-bleed canvas for clean demo/screenshot framing
  document.getElementById("hint").style.display = "none";
  const wrap = document.getElementById("wrap");
  wrap.style.padding = "0"; wrap.style.gap = "0";
  canvas.style.width = "100vw"; canvas.style.height = "100vh";
  canvas.style.border = "none"; canvas.style.borderRadius = "0";
}
const scene = params.get("scene") || (demo ? "cover" : "");

const state = {
  mode: "menu", missions: MISSIONS, missionIndex: 0, mission: MISSIONS[0],
  plane: newPlane(MISSIONS[0].start, MISSIONS[0].fuel),
  ringIndex: 0, score: 0, best: 0, timeLeft: MISSIONS[0].time,
  message: "", messageUntil: 0, endTitle: "", endText: "", camLift: 11,
  prevRingDz: null, stallBeepAt: 0,
};
let clock = 0;

function say(text, seconds = 2.6) { state.message = text; state.messageUntil = clock + seconds; }
function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.plane = newPlane(state.mission.start, state.mission.fuel);
  state.ringIndex = 0; state.score = 0; state.timeLeft = state.mission.time;
  state.prevRingDz = null; state.mode = "fly";
  say(state.mission.name + " — follow the gold ring!", 3.2);
}
function endSortie(title, text, bonus = 0) {
  state.score += bonus;
  state.best = Math.max(state.best, state.score);
  state.endTitle = title; state.endText = text; state.mode = "over";
  audio.engine(0, 0, false);
  if (bonus > 0) audio.fanfare(); else audio.thud();
}

// Demo autopilot: flies the same physics a player does, aimed at the next ring
// (or the runway threshold), so screenshots show the real game being played.
function autopilotControls(target) {
  const p = state.plane;
  const dx = target[0] - p.x, dy = target[1] - p.y, dz = target[2] - p.z;
  const desired = Math.atan2(dx, dz);
  let rel = desired - p.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const horiz = Math.max(60, Math.hypot(dx, dz));
  const desiredPitch = Math.max(-0.34, Math.min(0.34, Math.atan2(dy, horiz)));
  return {
    roll: Math.max(-1, Math.min(1, -rel * 1.35)),
    pitch: Math.max(-1, Math.min(1, desiredPitch / 0.52)),
    throttleDelta: p.speed < 70 ? 1 : p.speed > 86 ? -1 : 0,
    brake: p.speed > 96,
  };
}
function demoSetup() {
  // Curated vantage points for screenshots; the autopilot then flies for real.
  const spots = {
    cover:   { mission: 0, ring: 3, pos: [-1320, 345, 90], speed: 74 },
    city:    { mission: 0, ring: 7, pos: [620, 430, 980], speed: 72 },
    landing: { mission: 2, ring: 4, pos: [60, 205, 2750], speed: 58 },
    menu:    { mission: 0, ring: 0, pos: [0, 320, 2850], speed: 68 },
  };
  const spot = spots[scene] || spots.cover;
  startMission(spot.mission);
  state.ringIndex = Math.min(spot.ring, state.mission.rings.length);
  state.score = spot.ring * 640;
  const p = state.plane;
  p.x = spot.pos[0]; p.y = spot.pos[1]; p.z = spot.pos[2]; p.speed = spot.speed; p.throttle = 0.72;
  const target = state.mission.rings[state.ringIndex] || [WORLD.runway.x, 90, WORLD.runway.z - 200];
  p.heading = Math.atan2(target[0] - p.x, target[2] - p.z);
  if (scene === "menu") state.mode = "menu";
  else say(state.mission.name + " — gold ring ahead!", 9);
}

function handleKeys() {
  const pressed = input.takePressed();
  if (pressed.size) audio.unlock();
  for (const code of pressed) {
    if (code === "KeyM") say(audio.toggleMute() ? "Sound off" : "Sound on", 1.4);
    if (code === "KeyC") { state.camLift = state.camLift === 11 ? 24 : state.camLift === 24 ? 4 : 11; say("Camera height changed", 1.2); }
    if (state.mode === "menu") {
      if (code === "Digit1") state.missionIndex = 0;
      if (code === "Digit2") state.missionIndex = 1;
      if (code === "Digit3") state.missionIndex = 2;
      if (code === "ArrowUp" || code === "KeyW") state.missionIndex = (state.missionIndex + 2) % 3;
      if (code === "ArrowDown" || code === "KeyS") state.missionIndex = (state.missionIndex + 1) % 3;
      if (code === "Enter" || code === "Space") startMission(state.missionIndex);
      if (code === "KeyH") state.mode = "help";
    } else if (state.mode === "fly") {
      if (code === "KeyP" || code === "Escape") state.mode = "pause";
      if (code === "KeyH") state.mode = "help";
      if (code === "KeyG") { state.plane.gear = !state.plane.gear; say(state.plane.gear ? "Gear down" : "Gear up — less drag, no landing!", 1.8); }
      if (code === "KeyR") startMission(state.missionIndex);
    } else if (state.mode === "pause" || state.mode === "help") {
      if (code === "KeyP" || code === "KeyH" || code === "Enter" || code === "Escape") state.mode = "fly";
    } else if (state.mode === "over") {
      if (code === "Enter" || code === "KeyR") startMission(state.missionIndex);
      if (code === "Escape") { state.mode = "menu"; state.plane = newPlane(state.mission.start, state.mission.fuel); }
    }
  }
}
canvas.addEventListener("mousedown", () => {
  audio.unlock();
  if (state.mode === "menu") startMission(state.missionIndex);
});

function step(dt) {
  clock += dt;
  handleKeys();
  const p = state.plane;
  if (state.mode === "menu") {
    // The valley is alive behind the mission board: she circles the airfield.
    const a = clock * 0.05;
    const controls = autopilotControls([Math.sin(a) * 1500, 380, 900 + Math.cos(a) * 1500]);
    stepFlight(p, controls, dt);
    if (p.crashed || p.landed) state.plane = newPlane(state.mission.start, state.mission.fuel);
    return;
  }
  if (state.mode !== "fly") { audio.engine(0, 0, false); return; }

  const ring = state.mission.rings[state.ringIndex];
  const controls = demo
    ? autopilotControls(ring || [WORLD.runway.x, 78, WORLD.runway.z - 160])
    : input.controls();
  const events = stepFlight(p, controls, dt);
  audio.engine(p.throttle, p.speed, !p.crashed);
  if (p.stalled && clock > state.stallBeepAt) { audio.stall(); state.stallBeepAt = clock + 0.9; }

  state.timeLeft -= dt;
  if (ring) {
    const check = ringCheck(p, ring, state.prevRingDz);
    state.prevRingDz = p.z - ring[2];
    if (check.through) {
      const centreBonus = Math.round(Math.max(0, 44 - check.dist) * 6);
      const gained = 500 + Math.round(p.speed * 2) + centreBonus;
      state.score += gained; state.ringIndex++; state.prevRingDz = null;
      audio.ring();
      say(state.ringIndex >= state.mission.rings.length
        ? `Last ring! +${gained} — now land on runway 36`
        : `Ring ${state.ringIndex} threaded! +${gained}`, 2.8);
    }
  }
  for (const ev of events) {
    if (ev === "fuel-empty") say("Fuel empty — glide her home!", 3.4);
    if (ev === "edge") say("Valley boundary — turn back", 1.6);
    if (ev === "landed") {
      const allRings = state.ringIndex >= state.mission.rings.length;
      const bonus = allRings ? 800 + Math.round(p.fuel * 9) + Math.round(Math.max(0, state.timeLeft) * 4) : 250;
      endSortie(allRings ? "DELIVERY COMPLETE!" : "SAFE ON THE STRIP",
        allRings ? "Every parcel delivered and a landing to write home about."
                 : "Down safely, but some parcels never left the valley.", bonus);
    }
    if (ev === "field-landing") endSortie("A MEADOW ARRIVAL", "She'll fly again after the farmer tows her out.", 120);
    if (ev === "crash-runway") endSortie("HARD ARRIVAL", "Too fast or too steep for the strip. The parcels are… mostly fine.");
    if (ev === "crash-terrain") endSortie("INTO THE VALLEY FLOOR", "The Emerald Valley keeps another courier. Fly the rings, respect the stall.");
  }
  if (state.mode === "fly" && state.timeLeft <= 0) {
    endSortie("OUT OF DAYLIGHT", "The post office closes at dusk. Thread the rings faster next sortie.");
  }
}

if (demo || scene) demoSetup();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  renderer.draw(state, clock);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
