// The game world: builds Matter.js bodies from a level description (level.js), runs a
// fixed-step physics loop, and draws everything on a canvas. How the player moves
// (side scroller or top-down driving) comes from modes.js.
// Matter.js 0.20.0 is loaded as a global by index.html (vendor/matter.min.js, MIT).
import { BY_ID } from './legend.js';
import { MODES } from './modes.js';
import { GRID } from './sheet-spec.js';

const CELL = 32; // world pixels per grid square
// The screen shows at most one sheet's worth of squares each way, so a joined map
// scrolls with the player instead of shrinking to fit. A single sheet fits whole, as before.
const VIEW = { w: GRID.cols * CELL, h: GRID.rows * CELL };
const CAM_EASE = 0.2; // share of the gap to the player the camera closes each frame

export function startGame(canvas, level, input, { onWin, mode: modeId = 'side' } = {}) {
  const { Engine, Bodies, Body, Composite, Constraint } = window.Matter;
  const mode = MODES[modeId];
  const size = { w: mode.player.w * CELL, h: mode.player.h * CELL };
  const engine = Engine.create();
  engine.gravity.y = mode.gravity;
  const world = engine.world;
  const W = level.cols * CELL, H = level.rows * CELL;

  const rectBody = (r, opts) =>
    Bodies.rectangle((r.c + r.w / 2) * CELL, (r.r + r.h / 2) * CELL, r.w * CELL, r.h * CELL, opts);

  const walls = level.walls.map((r) => rectBody(r, { isStatic: true, label: 'wall', friction: 0.6 }));
  // Invisible edges. A side scroller leaves the bottom open (falling off = respawn) and
  // puts the ceiling high so jumps near the top aren't clipped; top-down closes all four.
  const top = mode.openBottom ? -H - CELL / 2 : -CELL / 2;
  walls.push(
    Bodies.rectangle(-CELL / 2, H / 2, CELL, H * 3, { isStatic: true, label: 'edge' }),
    Bodies.rectangle(W + CELL / 2, H / 2, CELL, H * 3, { isStatic: true, label: 'edge' }),
    Bodies.rectangle(W / 2, top, W + 2 * CELL, CELL, { isStatic: true, label: 'edge' }),
  );
  if (!mode.openBottom) walls.push(Bodies.rectangle(W / 2, H + CELL / 2, W + 2 * CELL, CELL, { isStatic: true, label: 'edge' }));
  const hazards = level.hazards.map((r) => rectBody(r, { isStatic: true, isSensor: true, label: 'hazard' }));
  const goals = level.goals.map((r) => rectBody(r, { isStatic: true, isSensor: true, label: 'goal' }));

  const swings = level.swings.map((s) => {
    const parts = s.rects.map((r) => rectBody(r, { friction: 0.6 }));
    const body = parts.length === 1 ? parts[0] : Body.create({ parts });
    Body.setInertia(body, Infinity); // never rotates
    body.friction = 0.6; // Matter takes friction from the parent body, not its parts
    body.frictionAir = mode.pieceAirFriction;
    body.label = 'swing';
    let rod = null;
    if (s.pivot) {
      const pivot = { x: s.pivot.x * CELL, y: s.pivot.y * CELL };
      const length = Math.hypot(pivot.x - body.position.x, pivot.y - body.position.y);
      if (length < CELL * 0.5) {
        Body.setStatic(body, true); // pivot drawn inside the piece: it is pinned in place
      } else {
        rod = Constraint.create({ pointA: pivot, bodyB: body, pointB: { x: 0, y: 0 }, length, stiffness: 1, damping: 0 });
      }
    }
    return { body, rod };
  });

  const start = { x: level.player.x * CELL, y: level.player.y * CELL };
  const player = Bodies.rectangle(start.x, start.y, size.w, size.h, {
    label: 'player', friction: 0, frictionStatic: 0, frictionAir: 0, chamfer: { radius: 5 },
  });
  Body.setInertia(player, Infinity);

  Composite.add(world, [...walls, ...hazards, ...goals, ...swings.map((s) => s.body), player]);
  Composite.add(world, swings.filter((s) => s.rod).map((s) => s.rod));

  const state = { won: false, ground: null, coyote: 0, facing: 1, heading: 0, deaths: 0, steps: 0, color: BY_ID.player.display };
  // Open index.html?debug to inspect the running game from the console (used for playtests).
  if (new URLSearchParams(location.search).has('debug')) window.ppDebug = { player, engine, state, CELL, camera: () => cam };

  function respawn() {
    Body.setPosition(player, start);
    Body.setVelocity(player, { x: 0, y: 0 });
    Body.setAngle(player, 0);
    state.heading = 0;
    state.ground = null;
    state.deaths++;
  }

  // Look at this step's contacts: what is the player standing on, and did it touch
  // a hazard or the goal?
  function contacts() {
    let ground = null;
    let hazard = false, goal = false;
    for (const pair of engine.pairs.list) {
      if (!pair.isActive) continue;
      const a = pair.bodyA.parent, b = pair.bodyB.parent;
      if (a !== player && b !== player) continue;
      const other = a === player ? b : a;
      if (other.label === 'hazard') { hazard = true; continue; }
      if (other.label === 'goal') { goal = true; continue; }
      const col = pair.collision;
      for (let i = 0; i < col.supportCount; i++) {
        if (col.supports[i].y > player.position.y + size.h * 0.35) ground = other;
      }
    }
    return { ground, hazard, goal };
  }

  // Contacts are read right after the physics update, never before: a respawn or restart
  // moves the player outside the update, and the contact list from before the move would
  // still show the old goal or hazard (that made "Play again" win instantly).
  function step() {
    mode.step({ Body, player, input, state, ground: state.ground, CELL });
    input.jumpQueued = false;
    Engine.update(engine, 1000 / 60);
    state.steps++;
    const { ground, hazard, goal } = contacts();
    state.ground = ground;
    if (hazard) respawn();
    else if (goal && !state.won) {
      state.won = true;
      onWin?.(state);
    }
    if (mode.openBottom && player.position.y > H + CELL * 4) respawn();
  }

  // Fixed 60 Hz physics, drawn every animation frame.
  let raf = 0, last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    let n = 0;
    while (acc >= 1000 / 60 && n < 5) {
      step();
      acc -= 1000 / 60;
      n++;
    }
    if (n === 5) acc = 0; // too slow to keep up: run slower rather than fast-forward later
    draw();
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // Camera: the world point at the centre of the screen. Along each axis it follows the
  // player but stops at the map's edges; where the whole map fits, it stays centred.
  let cam = null;
  const follow = (p, visible, size) => (visible >= size ? size / 2 : Math.max(visible / 2, Math.min(size - visible / 2, p)));

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const ctx = canvas.getContext('2d');
    const s = Math.min(cw / Math.min(W, VIEW.w), ch / Math.min(H, VIEW.h));
    const target = { x: follow(player.position.x, cw / s, W), y: follow(player.position.y, ch / s, H) };
    // Jump straight there at the start and after a respawn far away; glide otherwise.
    if (!cam || Math.hypot(target.x - cam.x, target.y - cam.y) > VIEW.w / 2) cam = target;
    else { cam.x += (target.x - cam.x) * CAM_EASE; cam.y += (target.y - cam.y) * CAM_EASE; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#d9d4c7';
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(s, 0, 0, s, cw / 2 - cam.x * s, ch / 2 - cam.y * s);

    ctx.fillStyle = '#fbf8ef';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e6e1d3';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < level.cols; c++) { ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, H); }
    for (let r = 1; r < level.rows; r++) { ctx.moveTo(0, r * CELL); ctx.lineTo(W, r * CELL); }
    ctx.stroke();

    const fillRects = (rects, color) => {
      ctx.fillStyle = color;
      for (const r of rects) ctx.fillRect(r.c * CELL, r.r * CELL, r.w * CELL, r.h * CELL);
    };
    fillRects(level.walls, BY_ID.wall.display);
    fillRects(level.goals, BY_ID.goal.display);
    fillRects(level.hazards, BY_ID.hazard.display);
    // Spikes on hazards, so red reads as "ouch" from above or from the side.
    ctx.fillStyle = '#ffffffaa';
    for (const r of level.hazards) {
      for (let k = 0; k < r.w * 2; k++) {
        const x = r.c * CELL + k * (CELL / 2);
        ctx.beginPath();
        ctx.moveTo(x + 3, (r.r + r.h) * CELL - 3);
        ctx.lineTo(x + CELL / 4, r.r * CELL + 5);
        ctx.lineTo(x + CELL / 2 - 3, (r.r + r.h) * CELL - 3);
        ctx.fill();
      }
    }

    for (const sw of swings) {
      if (sw.rod) {
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(sw.rod.pointA.x, sw.rod.pointA.y);
        ctx.lineTo(sw.body.position.x, sw.body.position.y);
        ctx.stroke();
      }
      ctx.fillStyle = BY_ID.swing.display;
      const parts = sw.body.parts.length > 1 ? sw.body.parts.slice(1) : [sw.body];
      for (const p of parts) {
        ctx.beginPath();
        p.vertices.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.fillStyle = BY_ID.pivot.display;
    for (const p of level.pivots) {
      ctx.beginPath();
      ctx.arc(p.x * CELL, p.y * CELL, CELL * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    mode.drawPlayer(ctx, player, state, size);
  }

  return {
    stop() { cancelAnimationFrame(raf); Engine.clear(engine); },
    state,
  };
}
