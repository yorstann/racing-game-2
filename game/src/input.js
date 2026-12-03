// Teluk Senja Grand Prix — keyboard and mouse: arrows/WASD to drive, Space
// to brake, P pause, R restart, M mute, 1/2/3 pick a car, Enter confirm.
// Clicks are matched against the buttons the renderer registers each frame.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  let click = null;
  let buttons = [];

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    click = {
      x: (e.clientX - r.left) * (canvas.width / r.width),
      y: (e.clientY - r.top) * (canvas.height / r.height),
    };
  });

  const action = () => ({
    up: held.has('ArrowUp') || held.has('KeyW'),
    down: held.has('ArrowDown') || held.has('KeyS') || held.has('Space'),
    left: held.has('ArrowLeft') || held.has('KeyA'),
    right: held.has('ArrowRight') || held.has('KeyD'),
  });

  return {
    action,
    consume(code) {
      if (pressed.has(code)) { pressed.delete(code); return true; }
      return false;
    },
    consumeClick() {
      const c = click;
      click = null;
      if (!c) return null;
      for (const b of buttons) {
        if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) return b.id;
      }
      return null;
    },
    setButtons(list) { buttons = list; },
    endFrame() { pressed.clear(); },
  };
}
