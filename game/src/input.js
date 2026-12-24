// Keyboard and mouse input state, with edge-triggered presses and wheel zoom.

const KEY_BINDINGS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'],
  sword: ['Space'],
  interact: ['KeyE'],
  map: ['KeyM'],
  help: ['KeyH', 'Slash', 'Shift'],
  pause: ['Escape', 'KeyP'],
  sound: ['KeyN'],
  confirm: ['Enter'],
};

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let clickQueued = false;
  let wheelDelta = 0;
  let firstGesture = false;
  const gestureListeners = [];

  function fireGesture() {
    if (firstGesture) return;
    firstGesture = true;
    for (const fn of gestureListeners) {
      try { fn(); } catch { /* ignore */ }
    }
  }

  function onKeyDown(e) {
    fireGesture();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  }

  function onKeyUp(e) {
    down.delete(e.code);
  }

  function onMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onMouseDown(e) {
    fireGesture();
    if (e.button === 0) {
      mouseDown = true;
      clickQueued = true;
    }
  }

  function onMouseUp(e) {
    if (e.button === 0) mouseDown = false;
  }

  function onWheel(e) {
    e.preventDefault();
    fireGesture();
    wheelDelta += Math.sign(e.deltaY);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { down.clear(); mouseDown = false; });
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    isDown(action) {
      const codes = KEY_BINDINGS[action];
      if (!codes) return false;
      for (const c of codes) if (down.has(c)) return true;
      return false;
    },
    // '?' uses Shift+Slash, so help is handled separately from sprint.
    isHelpPressed() {
      return pressed.has('KeyH') || pressed.has('Slash') || (pressed.has('ShiftLeft') && down.has('Slash'));
    },
    wasPressed(action) {
      const codes = KEY_BINDINGS[action];
      if (!codes) return false;
      for (const c of codes) if (pressed.has(c)) return true;
      return false;
    },
    consumeClick() {
      const v = clickQueued;
      clickQueued = false;
      return v;
    },
    consumeWheel() {
      const v = wheelDelta;
      wheelDelta = 0;
      return v;
    },
    get mouse() { return { x: mouseX, y: mouseY, down: mouseDown }; },
    onFirstGesture(fn) { gestureListeners.push(fn); if (firstGesture) fireGesture(); },
    endFrame() { pressed.clear(); },
    clear() { down.clear(); pressed.clear(); clickQueued = false; wheelDelta = 0; },
  };
}
