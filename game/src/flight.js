// flight.js — how the little courier plane flies: thrust, lift, stall, fuel.
// One clear job: advance the aircraft state. Rendering reads it, never writes it.
import { terrainHeight, WORLD } from "./world.js";

export function newPlane(start, fuel) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0, roll: 0,
    speed: 62, throttle: 0.62, fuel,
    vy: 0, stalled: false, onGround: false, crashed: false, landed: false,
    damage: 0, gear: true, brake: false, prop: 0,
  };
}
export function forwardOf(p) {
  return [Math.sin(p.heading) * Math.cos(p.pitch), Math.sin(p.pitch), Math.cos(p.heading) * Math.cos(p.pitch)];
}
export function compassDeg(p) {
  return ((180 - p.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// controls: {pitch:-1..1 (pull up positive), roll:-1..1, throttleDelta, brake}
export function stepFlight(p, c, dt) {
  if (p.crashed || p.landed) return [];
  const events = [];
  p.throttle = Math.max(0, Math.min(1, p.throttle + (c.throttleDelta || 0) * dt * 0.55));
  p.brake = !!c.brake;

  // Stick authority fades as the wing approaches the stall — controls answer
  // at every speed, but a slow wing answers lazily. That is the discipline.
  const authority = Math.max(0.25, Math.min(1, p.speed / 55));
  const targetRoll = (c.roll || 0) * 1.05;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.2 * authority);
  p.pitch += ((c.pitch || 0) * 0.52 - p.pitch) * Math.min(1, dt * 2.1 * authority);
  if (!c.pitch) p.pitch += (0 - p.pitch) * Math.min(1, dt * 0.7);

  // Coordinated turn: bank makes the turn, speed makes it wide.
  p.heading -= Math.tan(p.roll) * 9.81 / Math.max(24, p.speed) * dt;

  const engine = p.fuel > 0 ? p.throttle : 0;
  const thrust = engine * 26;
  const drag = 0.0042 * p.speed * p.speed + (p.brake ? 9 : 0) + (p.gear ? 1.1 : 0);
  const gravityAlong = -9.81 * Math.sin(p.pitch);
  p.speed += (thrust - drag + gravityAlong) * dt;
  p.speed = Math.max(0, Math.min(148, p.speed));

  // Fuel burn grows with throttle; an empty tank turns the sortie into a glide.
  if (p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - dt * (0.16 + engine * engine * 0.85));
    if (p.fuel === 0) events.push("fuel-empty");
  }

  const stallSpeed = 30 + Math.abs(p.roll) * 14;
  const wasStalled = p.stalled;
  p.stalled = p.speed < stallSpeed && !p.onGround;
  if (p.stalled && !wasStalled) events.push("stall");

  const f = forwardOf(p);
  let vy = f[1] * p.speed;
  if (p.stalled) vy -= (stallSpeed - p.speed) * 0.85;      // the nose drops, the valley rises
  p.vy += (vy - p.vy) * Math.min(1, dt * 2.4);
  p.x += f[0] * p.speed * dt;
  p.z += f[2] * p.speed * dt;
  p.y += p.vy * dt;
  p.prop += dt * (6 + engine * 46);

  // Soft world edge: a gentle headwind wall instead of an invisible crash.
  const lim = WORLD.size / 2 - 250;
  if (Math.abs(p.x) > lim || Math.abs(p.z) > lim) {
    p.x = Math.max(-lim, Math.min(lim, p.x));
    p.z = Math.max(-lim, Math.min(lim, p.z));
    events.push("edge");
  }

  const ground = terrainHeight(p.x, p.z);
  const agl = p.y - ground;
  if (agl <= 2.2) {
    const onRunway = Math.abs(p.x - WORLD.runway.x) < WORLD.runway.width / 2 + 14
      && Math.abs(p.z - WORLD.runway.z) < WORLD.runway.length / 2 + 30;
    const gentle = p.vy > -7.5 && Math.abs(p.roll) < 0.42 && p.speed < 78;
    if (onRunway && gentle && p.gear) {
      p.y = ground + 2.2; p.onGround = true;
      p.speed = Math.max(0, p.speed - dt * (p.brake ? 26 : 9));
      p.vy = 0; p.pitch *= 0.9; p.roll *= 0.9;
      if (p.speed < 3) { p.landed = true; events.push("landed"); }
    } else if (gentle && p.speed < 46 && Math.abs(p.roll) < 0.3) {
      // A meadow arrival: survivable, embarrassing, ends the sortie.
      p.y = ground + 2.2; p.onGround = true; p.damage += 35;
      p.speed = Math.max(0, p.speed - dt * 30); p.vy = 0;
      if (p.speed < 3) { p.landed = true; events.push("field-landing"); }
    } else {
      p.crashed = true; p.damage = 100; p.y = ground + 1.5;
      events.push(onRunway ? "crash-runway" : "crash-terrain");
    }
  } else {
    p.onGround = false;
  }
  return events;
}

// Distance from the plane to a ring centre, and whether it threaded the hoop.
export function ringCheck(p, ring, prev) {
  const dx = p.x - ring[0], dy = p.y - ring[1], dz = p.z - ring[2];
  const dist = Math.hypot(dx, dy, dz);
  // Hoop faces the incoming course roughly: crossing its plane near centre counts.
  const crossed = prev && Math.sign(prev) !== Math.sign(dz) && Math.abs(dx) < 46 && Math.abs(dy) < 46;
  return { dist, through: dist < 44 || crossed };
}
