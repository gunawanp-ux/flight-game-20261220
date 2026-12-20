// input.js — keyboard and mouse, translated into stick + throttle.
// One clear job: report what the pilot is asking for this frame.
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };
  const pressed = new Set();

  addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  canvas.addEventListener("mousemove", (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener("mousedown", () => { mouse.down = true; });
  addEventListener("mouseup", () => { mouse.down = false; });
  canvas.addEventListener("mouseleave", () => { mouse.active = false; });

  const has = (...codes) => codes.some((c) => keys.has(c));
  return {
    mouse,
    takePressed() { const p = new Set(pressed); pressed.clear(); return p; },
    controls() {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (has("ArrowUp", "KeyW")) pitch += 1;          // pull: climb
      if (has("ArrowDown", "KeyS")) pitch -= 1;        // push: descend
      if (has("ArrowLeft", "KeyA")) roll -= 1;
      if (has("ArrowRight", "KeyD")) roll += 1;
      if (has("ShiftLeft", "ShiftRight", "KeyE", "Equal")) throttleDelta += 1;
      if (has("ControlLeft", "ControlRight", "KeyQ", "Minus")) throttleDelta -= 1;
      // Mouse steers like a stick held toward the pointer while the button is down,
      // or gently whenever it moves — keyboard always wins when touched.
      if (mouse.active && pitch === 0 && roll === 0) {
        roll = Math.max(-1, Math.min(1, mouse.x * 1.25));
        pitch = Math.max(-1, Math.min(1, -mouse.y * 1.1));
        if (!mouse.down) { roll *= 0.55; pitch *= 0.55; }
      }
      return { pitch, roll, throttleDelta, brake: has("Space", "KeyB") };
    },
  };
}
