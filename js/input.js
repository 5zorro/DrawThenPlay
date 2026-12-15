// Keyboard (arrows / WASD / space) and on-screen touch buttons, merged into one state.
// jump doubles as the gas pedal in top-down driving; down is the brake there.
// jumpQueued is set on each new press; the game clears it when it uses it.

export function attachInput({ left, right, jump, down }) {
  const state = { left: false, right: false, jump: false, down: false, jumpQueued: false };
  const keys = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    ArrowDown: 'down', KeyS: 'down',
  };
  const set = (name, pressed) => {
    if (name === 'jump' && pressed && !state.jump) state.jumpQueued = true;
    state[name] = pressed;
  };
  const onKey = (pressed) => (e) => {
    const name = keys[e.code];
    if (!name) return;
    e.preventDefault();
    set(name, pressed);
  };
  const keyDown = onKey(true), keyUp = onKey(false);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);

  const cleanups = [];
  for (const [name, btn] of Object.entries({ left, right, jump, down })) {
    if (!btn) continue;
    const press = (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); set(name, true); };
    const release = (e) => { e.preventDefault(); set(name, false); };
    btn.addEventListener('pointerdown', press);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, release);
    cleanups.push(() => {
      btn.removeEventListener('pointerdown', press);
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.removeEventListener(ev, release);
    });
  }

  state.detach = () => {
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', keyUp);
    cleanups.forEach((f) => f());
  };
  return state;
}
