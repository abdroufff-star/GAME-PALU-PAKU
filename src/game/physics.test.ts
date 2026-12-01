import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyInput,
  createWorld,
  fireNail,
  spawnWorkshopDust,
  stepWorld,
  triggerMayAction,
} from './physics';
import { LEVELS } from './levels';

function stepFrames(world: ReturnType<typeof createWorld>, frames: number, input = createEmptyInput()): void {
  const dt = 1 / 60;
  for (let i = 0; i < frames; i++) {
    stepWorld(world, input, dt);
    spawnWorkshopDust(world, dt);
    // Clear one-shot edge triggers after first frame
    input.cody.jumpJustPressed = false;
    input.cody.jumpJustReleased = false;
    input.cody.actionJustPressed = false;
    input.cody.actionJustReleased = false;
    input.may.jumpJustPressed = false;
    input.may.jumpJustReleased = false;
    input.may.actionJustPressed = false;
    input.may.actionJustReleased = false;
  }
}

test('all 3 levels survive 3 seconds without input with zero respawns', () => {
  for (let idx = 0; idx < LEVELS.length; idx++) {
    const world = createWorld(idx);
    stepFrames(world, 180);
    assert.equal(world.stats.respawns, 0, `Level ${idx + 1} should not cause respawn while idle`);
    assert.equal(world.cody.onGround, true, `Cody should rest on ground in Level ${idx + 1}`);
    assert.equal(world.may.onGround, true, `May should rest on ground in Level ${idx + 1}`);
  }
});

test('Cody nail sticks into wood_wall and bounces off solid metal/oak platform', () => {
  const world = createWorld(0);
  // Place Cody on Level 1 toolbox facing the hanging wood_wall (x=425..479, y=345..500)
  world.cody.x = 240;
  world.cody.y = 461;
  world.cody.facing = 1;

  const nail = fireNail(world);
  assert.ok(nail, 'Cody should fire a nail');
  assert.equal(world.stats.nailsFired, 1);

  stepFrames(world, 30);
  assert.equal(world.nails.length, 1);
  assert.equal(world.nails[0].state, 'stuck');
  assert.equal(world.nails[0].platformRect.x + world.nails[0].platformRect.w, 425);

  // Now shoot left into solid wall or edge — should not stick
  world.cody.x = 120;
  world.cody.y = 536;
  world.cody.facing = 1; // Facing toolbox solid platform at x=205, y=505..580
  world.cody.actionCooldown = 0;
  fireNail(world);
  stepFrames(world, 30);
  // Only the first stuck nail remains; second bounced off solid toolbox
  assert.equal(world.nails.length, 1);
});

test('Stuck nail acts as a stepping platform for May (Player 2) and lets May grapple-swing', () => {
  const world = createWorld(0);
  world.cody.x = 240;
  world.cody.y = 461;
  world.cody.facing = 1;
  fireNail(world);
  stepFrames(world, 30);

  const stuckNail = world.nails[0];
  assert.equal(stuckNail.state, 'stuck');

  // Drop May directly onto Cody's stuck nail
  world.may.x = stuckNail.platformRect.x + 10;
  world.may.y = stuckNail.platformRect.y - world.may.h - 4;
  world.may.vy = 20;
  stepFrames(world, 15);
  assert.equal(world.may.onGround, true, 'May should stand solidly on Cody stuck nail');
  assert.equal(Math.round(world.may.y + world.may.h), Math.round(stuckNail.platformRect.y));

  // Position May airborne below & left of the nail within grapple range and trigger May action
  world.may.x = stuckNail.anchorX - 70;
  world.may.y = stuckNail.anchorY + 55;
  world.may.onGround = false;
  world.may.actionCooldown = 0;
  triggerMayAction(world);
  assert.equal(world.may.swingNailId, stuckNail.id, 'May should latch onto Cody nail to swing');

  // Pump right and jump off to gain forward/upward launch momentum
  const input = createEmptyInput();
  input.may.right = true;
  stepFrames(world, 15, input);
  input.may.jumpJustPressed = true;
  stepFrames(world, 1, input);
  assert.equal(world.may.swingNailId, null, 'Jumping should detach May from swing');
  assert.ok(world.may.vy < -250, 'Detaching with jump should give upward boost');
});

test('May hammer smashes cracked block and stepping on toggle button extends linked bridge', () => {
  const world = createWorld(0);
  const crate = world.crackedBlocks[0]; // x=695, y=460, w=50, h=80
  assert.equal(crate.broken, false);

  // Position May directly in front of the cracked block
  world.may.x = crate.x - world.may.w - 6;
  world.may.y = crate.y + crate.h - world.may.h;
  world.may.facing = 1;
  world.may.actionCooldown = 0;

  triggerMayAction(world);
  stepFrames(world, 25);
  assert.equal(crate.broken, true, 'May hammer should shatter cracked block');
  assert.equal(world.stats.cratesSmashed, 1);

  // Now move May onto Toggle Button A (x=780, y=526)
  const btn = world.buttons[0];
  const bridge = world.bridges[0];
  assert.equal(bridge.openAmount, 0);

  world.may.x = btn.x + 4;
  world.may.y = btn.y - world.may.h;
  stepFrames(world, 45);
  assert.equal(btn.latched, true, 'Toggle button should latch when stepped on');
  assert.ok(bridge.openAmount > 0.9, 'Linked bridge should extend after button press');
});

test('Touching spikes respawns BOTH players back to last activated checkpoint', () => {
  const world = createWorld(0);
  const cp = world.checkpoints[0]; // x=630, y=540

  // Activate checkpoint with May
  world.may.x = cp.x - 10;
  world.may.y = cp.y - world.may.h;
  stepFrames(world, 5);
  assert.equal(cp.activated, true, 'Checkpoint should activate when touched');

  // Drop Cody onto spike hazard 1 (x=300..575, y=636)
  world.cody.x = 380;
  world.cody.y = 610;
  stepFrames(world, 5);
  assert.ok(world.respawnTimer > 0, 'Touching hazard should trigger respawn timer');
  assert.equal(world.stats.respawns, 1);

  // Advance past respawn duration
  stepFrames(world, 40);
  assert.equal(world.respawnTimer, 0);
  assert.ok(Math.abs(world.cody.x - world.spawnCody.x) < 2, 'Cody should respawn at checkpoint');
  assert.ok(Math.abs(world.may.x - world.spawnMay.x) < 2, 'May should respawn at checkpoint too');
});

test('Level completes only when BOTH Cody and May stand at the Exit Door', () => {
  const world = createWorld(2); // Level 3
  // Put only Cody at exit
  world.cody.x = world.exit.x + 10;
  world.cody.y = world.exit.y - world.cody.h;
  stepFrames(world, 30);
  assert.equal(world.cody.atExit, true);
  assert.equal(world.may.atExit, false);
  assert.equal(world.levelCompleted, false, 'Single player at exit must NOT complete co-op level');

  // Now put May at exit too
  world.may.x = world.exit.x + 24;
  world.may.y = world.exit.y - world.may.h;
  stepFrames(world, 30);
  assert.equal(world.may.atExit, true);
  assert.equal(world.levelCompleted, true, 'Both players at exit must complete the level');
});

test('Moving across floor and landing after jumping spawns workshop dust particles for Cody and May', () => {
  const world = createWorld(0);
  // Settle players on ground and clear initial spawn landing particles
  stepFrames(world, 45);
  for (const p of world.particles) p.active = false;

  // Move Cody right across the floor
  const moveInput = createEmptyInput();
  moveInput.cody.right = true;
  stepFrames(world, 18, moveInput);
  const codyFloorDust = world.particles.filter((p) => p.active && p.shape === 'dust');
  assert.ok(codyFloorDust.length >= 2, 'Cody running across the floor should spawn dust particles');

  // Clear particles, then have May jump and land
  for (const p of world.particles) p.active = false;
  const jumpInput = createEmptyInput();
  jumpInput.may.jumpJustPressed = true;
  jumpInput.may.jumpHeld = true;
  stepFrames(world, 10, jumpInput);
  jumpInput.may.jumpHeld = false;
  // Let May fall back onto the wooden floor
  stepFrames(world, 45, createEmptyInput());
  assert.equal(world.may.onGround, true);
  assert.equal(world.may.justLandedSpeed, 0, 'justLandedSpeed should reset after emitting landing dust');
  const landingDust = world.particles.filter((p) => p.active && p.shape === 'dust');
  assert.ok(landingDust.length >= 6, 'May landing after jumping should spawn a bilateral burst of dust particles');
});

test('Physics loop triggers screen shake on crate smash and major character collisions, then decays cleanly', () => {
  // 1) Crate smash triggers strong shake + offsets in physics loop
  const wCrate = createWorld(0);
  const crate = wCrate.crackedBlocks[0];
  wCrate.may.x = crate.x - wCrate.may.w - 6;
  wCrate.may.y = crate.y + crate.h - wCrate.may.h;
  wCrate.may.facing = 1;
  wCrate.may.actionCooldown = 0;

  triggerMayAction(wCrate);
  stepFrames(wCrate, 6);
  assert.equal(crate.broken, true, 'Crate should be smashed');
  assert.ok(wCrate.shakeTrauma > 0.45, 'Smashing a crate must trigger strong screen shake trauma');
  assert.ok(
    Math.hypot(wCrate.shakeOffsetX, wCrate.shakeOffsetY) > 1,
    'Physics loop must compute non-zero shake offsets during crate smash'
  );

  // Decay back to 0 cleanly
  stepFrames(wCrate, 60);
  assert.equal(wCrate.shakeTrauma, 0, 'Screen shake trauma should decay to 0');
  assert.equal(wCrate.shakeOffsetX, 0, 'shakeOffsetX should settle to 0');
  assert.equal(wCrate.shakeOffsetY, 0, 'shakeOffsetY should settle to 0');

  // 2) Major wall collision triggers screen shake
  const wWall = createWorld(0);
  stepFrames(wWall, 20);
  wWall.cody.x = 172;
  wWall.cody.y = 536;
  wWall.cody.vx = 290;
  const runRight = createEmptyInput();
  runRight.cody.right = true;
  stepFrames(wWall, 3, runRight);
  assert.ok(wWall.shakeTrauma > 0.2, 'High-speed wall slam must trigger screen shake');
  assert.ok(Math.abs(wWall.shakeOffsetX) > 0.5, 'Wall slam must produce horizontal shake offset');

  // 3) Major heavy landing triggers screen shake
  const wFall = createWorld(0);
  wFall.cody.x = 80;
  wFall.cody.y = 320;
  wFall.cody.vy = 560;
  wFall.cody.onGround = false;
  stepFrames(wFall, 24);
  assert.equal(wFall.cody.onGround, true);
  assert.ok(wFall.shakeTrauma > 0.15, 'Heavy landing from height must trigger screen shake');

  // 4) High-speed character-to-character collision triggers screen shake
  const wBump = createWorld(0);
  stepFrames(wBump, 15);
  wBump.cody.x = 90;
  wBump.cody.y = 536;
  wBump.cody.vx = 240;
  wBump.may.x = 122;
  wBump.may.y = 536;
  wBump.may.vx = -240;
  const collideInput = createEmptyInput();
  collideInput.cody.right = true;
  collideInput.may.left = true;
  stepFrames(wBump, 4, collideInput);
  assert.ok(wBump.shakeTrauma > 0.2, 'High-speed Cody/May collision must trigger screen shake');
});


