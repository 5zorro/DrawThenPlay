// Game types. game.js builds the world from the level and draws it; a mode decides
// gravity, the player's shape, how input moves the player, and how the player looks.
// Velocities are in pixels per 1/60 s step (Matter's unit); a square is CELL pixels.

// Side scroller. With Matter's default gravity (about 0.28 px/step²) a jump of 8 rises
// about 3.5 squares (measured: 3.48 squares, 57 steps in the air; predictions.md).
const SIDE = {
  runSpeed: 4,
  jumpSpeed: 8,
  jumpCut: 0.5,   // releasing jump early multiplies upward speed by this (short hops)
  coyoteSteps: 6, // can still jump this many steps after walking off a ledge
};

// Top-down driving: up = gas, down = brake then reverse, left/right = steer.
const CAR = {
  accel: 0.12,
  brake: 0.2,
  reverseAccel: 0.07,
  maxSpeed: 5,
  reverseMax: 2,
  coast: 0.985,   // speed kept per step with no pedal pressed
  turnRate: 0.06, // radians per step at full steering and speed ≥ 2
  grip: 0.85,     // share of sideways sliding removed each step (1 = on rails)
};

export const MODES = {
  side: {
    id: 'side',
    label: 'Side scroller',
    gravity: 1,
    openBottom: true,         // falling off the bottom = respawn
    player: { w: 0.7, h: 0.9 }, // squares; fits through a one-square gap
    pieceAirFriction: 0.002,  // green pieces swing a long time
    step: stepSide,
    drawPlayer: drawBlob,
  },
  topdown: {
    id: 'topdown',
    label: 'Top-down driving',
    gravity: 0,
    openBottom: false,
    player: { w: 0.85, h: 0.5 }, // a car pointing right: length x width
    pieceAirFriction: 0.06,      // green pieces slide to a stop when bumped
    step: stepTopDown,
    drawPlayer: drawCar,
  },
};

// g: { Body, player, input, state, ground, CELL }. ground is what the player stands on.
function stepSide({ Body, player, input, state, ground }) {
  state.coyote = ground ? SIDE.coyoteSteps : Math.max(0, state.coyote - 1);
  const dir = state.won ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) state.facing = dir;
  // Ride moving platforms: add the platform's sideways speed.
  const moving = ground && !ground.isStatic;
  const carry = moving ? ground.velocity.x : 0;
  let vy = player.velocity.y;
  if (input.jumpQueued && state.coyote > 0 && !state.won) {
    vy = -SIDE.jumpSpeed + Math.min(0, moving ? ground.velocity.y : 0);
    state.coyote = 0;
  }
  if (!input.jump && vy < -SIDE.jumpSpeed * 0.4) vy *= SIDE.jumpCut;
  Body.setVelocity(player, { x: dir * SIDE.runSpeed + carry, y: vy });
}

function stepTopDown({ Body, player, input, state }) {
  const v = player.velocity;
  const fx = Math.cos(state.heading), fy = Math.sin(state.heading);
  // Start from the car's actual motion, so hitting a wall really slows it down.
  let speed = v.x * fx + v.y * fy;
  const slide = -v.x * fy + v.y * fx;
  const gas = !state.won && input.jump, brake = !state.won && input.down;
  if (gas) speed = Math.min(CAR.maxSpeed, speed + CAR.accel);
  else if (brake) speed = Math.max(-CAR.reverseMax, speed - (speed > 0 ? CAR.brake : CAR.reverseAccel));
  else speed *= state.won ? 0.9 : CAR.coast;
  // Steering works only while rolling, and turns the other way in reverse, like a car.
  const steer = state.won ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  state.heading += steer * CAR.turnRate * Math.max(-1, Math.min(1, speed / 2));
  const hx = Math.cos(state.heading), hy = Math.sin(state.heading);
  const keep = slide * (1 - CAR.grip);
  Body.setVelocity(player, { x: hx * speed - hy * keep, y: hy * speed + hx * keep });
  Body.setAngle(player, state.heading);
}

function drawBlob(ctx, player, state, size) {
  const { w, h } = size;
  const x = player.position.x - w / 2, y = player.position.y - h / 2;
  ctx.fillStyle = state.color;
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  const ex = player.position.x + state.facing * w * 0.12;
  for (const [fill, r, shift] of [['#fff', 3.5, 0], ['#222', 1.8, 1.5]]) {
    ctx.fillStyle = fill;
    for (const off of [-w * 0.18, w * 0.18]) {
      ctx.beginPath();
      ctx.arc(ex + off + state.facing * shift, y + h * 0.32, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCar(ctx, player, state, size) {
  const { w, h } = size;
  ctx.save();
  ctx.translate(player.position.x, player.position.y);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#222';
  for (const [x, y] of [[-w * 0.3, -h / 2], [w * 0.3, -h / 2], [-w * 0.3, h / 2], [w * 0.3, h / 2]]) {
    ctx.fillRect(x - 4, y - 2, 8, 4); // wheels
  }
  ctx.fillStyle = state.color;
  roundRect(ctx, -w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.fillStyle = '#bfe6ff';
  ctx.fillRect(w * 0.1, -h * 0.35, w * 0.16, h * 0.7); // windscreen at the front
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
