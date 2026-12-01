import { LEVELS, WORLD_HEIGHT, WORLD_WIDTH } from './levels.ts';
import type {
  CoOpInput,
  Nail,
  Particle,
  PlayerInput,
  PlayerNames,
  PlayerState,
  Rect,
  RunStats,
  SoundEvent,
  WorldState,
} from './types.ts';

export const PLAYER_W = 30;
export const PLAYER_H = 44;
export const GRAVITY = 1550;
export const MOVE_SPEED = 290;
export const GROUND_ACCEL = 2500;
export const GROUND_FRICTION = 2300;
export const AIR_ACCEL = 1800;
export const AIR_DRAG = 520;
export const JUMP_VELOCITY = -605;
export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.12;
export const NAIL_SPEED = 800;
export const NAIL_PROTRUDE = 56;
export const NAIL_THICKNESS = 12;
export const MAX_ACTIVE_NAILS = 3;
export const GRAPPLE_RANGE = 185;
export const HAMMER_REACH = 54;
export const HAMMER_WINDUP = 0.05;
export const HAMMER_ACTIVE = 0.14;
export const HAMMER_RECOVERY = 0.13;
export const RESPAWN_DURATION = 0.45;
export const PARTICLE_POOL_SIZE = 240;

export function createEmptyInput(): CoOpInput {
  const empty = (): PlayerInput => ({
    left: false,
    right: false,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    actionHeld: false,
    actionJustPressed: false,
    actionJustReleased: false,
  });
  return { cody: empty(), may: empty() };
}

function createPlayer(id: 'cody' | 'may', x: number, y: number): PlayerState {
  return {
    id,
    x,
    y,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    actionCooldown: 0,
    scaleX: 1,
    scaleY: 1,
    walkCycle: 0,
    blinkTimer: id === 'cody' ? 2.4 : 3.1,
    hammerPhase: 'idle',
    hammerTimer: 0,
    hammerHitApplied: false,
    swingNailId: null,
    swingAngle: 0,
    swingAngVel: 0,
    swingLength: 85,
    swingLatchTimer: 0,
    shootAnimTimer: 0,
    dustStepAccum: 0,
    justLandedSpeed: 0,
    isSkidding: false,
    atExit: false,
  };
}

function createParticlePool(): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      color: '#f5d0a9',
      alpha: 1,
      life: 0,
      maxLife: 0.5,
      gravity: 500,
      rotation: 0,
      vRot: 0,
      shape: 'square',
    });
  }
  return pool;
}

export function createWorld(
  levelIndex: number,
  prevStats?: Partial<RunStats>,
  playerNames?: Partial<PlayerNames>
): WorldState {
  const safeIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
  const def = LEVELS[safeIndex];
  const codyName = (playerNames?.cody ?? 'Cody').trim().slice(0, 16) || 'Cody';
  const mayName = (playerNames?.may ?? 'May').trim().slice(0, 16) || 'May';
  return {
    levelIndex: safeIndex,
    levelName: def.name,
    levelSubtitle: def.subtitle,
    playerNames: { cody: codyName, may: mayName },
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    cody: createPlayer('cody', def.codySpawn.x, def.codySpawn.y),
    may: createPlayer('may', def.maySpawn.x, def.maySpawn.y),
    platforms: def.platforms.map((p) => ({ ...p })),
    crackedBlocks: def.crackedBlocks.map((b) => ({
      ...b,
      broken: false,
      breakTimer: 0,
      hitFlash: 0,
    })),
    buttons: def.buttons.map((b) => ({
      ...b,
      pressed: false,
      latched: false,
      pressAnim: 0,
    })),
    bridges: def.bridges.map((br) => ({
      ...br,
      openAmount: 0,
      active: false,
    })),
    hazards: def.hazards.map((h) => ({ ...h })),
    checkpoints: def.checkpoints.map((cp) => ({
      ...cp,
      activated: false,
      glow: 0,
    })),
    exit: { ...def.exit },
    hints: def.hints.map((h) => ({ ...h })),
    nails: [],
    nextNailId: 1,
    maxNails: MAX_ACTIVE_NAILS,
    spawnCody: { ...def.codySpawn },
    spawnMay: { ...def.maySpawn },
    hitstop: 0,
    shakeTrauma: 0,
    shakeTime: 0,
    shakeOffsetX: 0,
    shakeOffsetY: 0,
    shakeKickX: 0,
    shakeKickY: 0,
    characterBumpCooldown: 0,
    respawnTimer: 0,
    exitHoldTimer: 0,
    levelCompleted: false,
    particles: createParticlePool(),
    particleCursor: 0,
    soundEvents: [],
    mayTargetNailId: null,
    stats: {
      elapsedTime: prevStats?.elapsedTime ?? 0,
      levelElapsedTime: 0,
      respawns: prevStats?.respawns ?? 0,
      nailsFired: prevStats?.nailsFired ?? 0,
      cratesSmashed: prevStats?.cratesSmashed ?? 0,
      swingsPerformed: prevStats?.swingsPerformed ?? 0,
    },
  };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function spawnParticles(
  world: WorldState,
  x: number,
  y: number,
  count: number,
  opts: {
    colors: string[];
    speedMin?: number;
    speedMax?: number;
    angleMin?: number;
    angleMax?: number;
    sizeMin?: number;
    sizeMax?: number;
    lifeMin?: number;
    lifeMax?: number;
    gravity?: number;
    shape?: Particle['shape'];
  }
): void {
  const speedMin = opts.speedMin ?? 70;
  const speedMax = opts.speedMax ?? 220;
  const angleMin = opts.angleMin ?? 0;
  const angleMax = opts.angleMax ?? Math.PI * 2;
  const sizeMin = opts.sizeMin ?? 3;
  const sizeMax = opts.sizeMax ?? 7;
  const lifeMin = opts.lifeMin ?? 0.25;
  const lifeMax = opts.lifeMax ?? 0.65;
  const gravity = opts.gravity ?? 540;
  const shape = opts.shape ?? 'square';

  for (let i = 0; i < count; i++) {
    const p = world.particles[world.particleCursor];
    world.particleCursor = (world.particleCursor + 1) % world.particles.length;
    const angle = angleMin + Math.random() * (angleMax - angleMin);
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    p.active = true;
    p.x = x + (Math.random() - 0.5) * 8;
    p.y = y + (Math.random() - 0.5) * 8;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
    p.color = opts.colors[i % opts.colors.length];
    p.alpha = 1;
    p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
    p.life = p.maxLife;
    p.gravity = gravity;
    p.rotation = Math.random() * Math.PI * 2;
    p.vRot = (Math.random() - 0.5) * 14;
    p.shape = shape;
  }
}

function pushSound(world: WorldState, sound: SoundEvent): void {
  world.soundEvents.push(sound);
}

export function triggerScreenShake(
  world: WorldState,
  traumaDelta: number,
  kickX = 0,
  kickY = 0
): void {
  world.shakeTrauma = Math.min(1, world.shakeTrauma + Math.max(0, traumaDelta));
  world.shakeKickX = Math.max(-14, Math.min(14, world.shakeKickX + kickX));
  world.shakeKickY = Math.max(-14, Math.min(14, world.shakeKickY + kickY));
}

function updateScreenShake(world: WorldState, dt: number): void {
  world.shakeTime += dt;
  world.shakeTrauma = Math.max(0, world.shakeTrauma - dt * 2.15);

  const kickDecay = Math.exp(-dt * 18);
  world.shakeKickX *= kickDecay;
  world.shakeKickY *= kickDecay;

  const kickMag = Math.hypot(world.shakeKickX, world.shakeKickY);
  if (world.shakeTrauma <= 0.001 && kickMag <= 0.05) {
    world.shakeTrauma = 0;
    world.shakeKickX = 0;
    world.shakeKickY = 0;
    world.shakeOffsetX = 0;
    world.shakeOffsetY = 0;
    return;
  }

  const mag = world.shakeTrauma * world.shakeTrauma * 16;
  world.shakeOffsetX =
    (Math.sin(world.shakeTime * 68) * 0.65 + Math.cos(world.shakeTime * 113) * 0.35) * mag +
    world.shakeKickX;
  world.shakeOffsetY =
    (Math.cos(world.shakeTime * 74) * 0.65 + Math.sin(world.shakeTime * 97) * 0.35) * mag +
    world.shakeKickY;
}

export function getBridgeCurrentRect(bridge: WorldState['bridges'][number]): Rect {
  const openW = bridge.w * bridge.openAmount;
  if (bridge.expandFrom === 'right') {
    return {
      x: bridge.x + (bridge.w - openW),
      y: bridge.y,
      w: openW,
      h: bridge.h,
    };
  }
  if (bridge.expandFrom === 'center') {
    return {
      x: bridge.x + (bridge.w - openW) * 0.5,
      y: bridge.y,
      w: openW,
      h: bridge.h,
    };
  }
  return {
    x: bridge.x,
    y: bridge.y,
    w: openW,
    h: bridge.h,
  };
}

function getSolidRects(world: WorldState): Rect[] {
  const solids: Rect[] = [];
  for (let i = 0; i < world.platforms.length; i++) {
    solids.push(world.platforms[i]);
  }
  for (let i = 0; i < world.crackedBlocks.length; i++) {
    const b = world.crackedBlocks[i];
    if (!b.broken) solids.push(b);
  }
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (br.openAmount > 0.15) {
      solids.push(getBridgeCurrentRect(br));
    }
  }
  return solids;
}

export function fireNail(world: WorldState): Nail | null {
  const cody = world.cody;
  if (cody.actionCooldown > 0 || world.respawnTimer > 0) return null;

  // Recycle oldest stuck nail if at cap so Cody is never softlocked
  const stuckNails = world.nails.filter((n) => n.state === 'stuck');
  if (stuckNails.length >= world.maxNails) {
    const oldest = stuckNails[0];
    // If May is currently swinging on the recycled nail, detach her cleanly
    if (world.may.swingNailId === oldest.id) {
      world.may.swingNailId = null;
    }
    spawnParticles(world, oldest.anchorX, oldest.anchorY, 8, {
      colors: ['#93c5fd', '#e2e8f0', '#fbbf24'],
      speedMin: 40,
      speedMax: 120,
      lifeMin: 0.2,
      lifeMax: 0.4,
      gravity: 160,
      shape: 'spark',
    });
    world.nails = world.nails.filter((n) => n.id !== oldest.id);
  }

  const startX = cody.facing === 1 ? cody.x + cody.w + 2 : cody.x - 18;
  const startY = cody.y + cody.h * 0.44;
  const nail: Nail = {
    id: world.nextNailId++,
    x: startX,
    y: startY,
    vx: cody.facing * NAIL_SPEED,
    dir: cody.facing,
    state: 'flying',
    length: NAIL_PROTRUDE,
    anchorX: startX,
    anchorY: startY,
    platformRect: { x: startX, y: startY - 6, w: NAIL_PROTRUDE, h: NAIL_THICKNESS },
    life: 0,
    embedFlash: 0,
  };

  world.nails.push(nail);
  cody.actionCooldown = 0.24;
  cody.shootAnimTimer = 0.18;
  cody.scaleX = 0.88;
  cody.scaleY = 1.12;
  world.stats.nailsFired += 1;

  spawnParticles(world, startX + (cody.facing === 1 ? 4 : 12), startY, 6, {
    colors: ['#60a5fa', '#fef08a', '#f8fafc'],
    speedMin: 60,
    speedMax: 160,
    angleMin: cody.facing === 1 ? -0.55 : Math.PI - 0.55,
    angleMax: cody.facing === 1 ? 0.55 : Math.PI + 0.55,
    lifeMin: 0.12,
    lifeMax: 0.28,
    gravity: 120,
    shape: 'spark',
  });
  pushSound(world, 'nail_shoot');
  return nail;
}

export function findNearestGrappleNail(world: WorldState, may: PlayerState): Nail | null {
  const cx = may.x + may.w * 0.5;
  const cy = may.y + may.h * 0.42;
  let best: Nail | null = null;
  let bestDist = GRAPPLE_RANGE;

  for (let i = 0; i < world.nails.length; i++) {
    const n = world.nails[i];
    if (n.state !== 'stuck') continue;
    const dx = n.anchorX - cx;
    const dy = n.anchorY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = n;
    }
  }
  return best;
}

function getHammerHitbox(may: PlayerState): Rect {
  const reachX = may.facing === 1 ? may.x + may.w - 4 : may.x - HAMMER_REACH + 4;
  return {
    x: reachX,
    y: may.y - 6,
    w: HAMMER_REACH,
    h: may.h + 10,
  };
}

function hasCrackableBlockInReach(world: WorldState, may: PlayerState): boolean {
  const box = getHammerHitbox(may);
  for (let i = 0; i < world.crackedBlocks.length; i++) {
    const b = world.crackedBlocks[i];
    if (!b.broken && rectsOverlap(box, b)) {
      return true;
    }
  }
  return false;
}

export function detachMaySwing(world: WorldState, withJumpBoost: boolean): void {
  const may = world.may;
  if (may.swingNailId === null) return;
  may.swingNailId = null;

  // Apply generous exit impulse so swinging across chasms feels exhilarating
  if (withJumpBoost) {
    may.vx = may.vx * 1.18 + (Math.abs(may.vx) < 90 ? may.facing * 150 : 0);
    may.vy = Math.min(may.vy - 170, -495);
  } else {
    may.vx *= 1.1;
    may.vy = Math.min(may.vy, -180);
  }
  may.scaleX = 0.84;
  may.scaleY = 1.2;
  may.actionCooldown = 0.14;
  spawnParticles(world, may.x + may.w * 0.5, may.y + 8, 8, {
    colors: ['#f87171', '#fbbf24', '#fef3c7'],
    speedMin: 60,
    speedMax: 180,
    lifeMin: 0.18,
    lifeMax: 0.36,
    gravity: 220,
    shape: 'spark',
  });
  pushSound(world, 'grapple_release');
}

export function triggerMayAction(world: WorldState): void {
  const may = world.may;
  if (world.respawnTimer > 0) return;

  // If currently swinging, allow detaching after brief latch grace
  if (may.swingNailId !== null) {
    if (may.swingLatchTimer >= 0.14) {
      detachMaySwing(world, true);
    }
    return;
  }

  if (may.actionCooldown > 0 || may.hammerPhase !== 'idle') return;

  // Priority 1: Smash a cracked block directly in front of May
  const blockNearby = hasCrackableBlockInReach(world, may);
  const grappleNail = findNearestGrappleNail(world, may);

  // Priority 2: If no block right in front and a nail is in grapple range
  // (especially when airborne or reaching upward), latch & swing!
  if (!blockNearby && grappleNail) {
    const cx = may.x + may.w * 0.5;
    const cy = may.y + may.h * 0.45;
    const dx = cx - grappleNail.anchorX;
    const dy = cy - grappleNail.anchorY;
    const rawDist = Math.hypot(dx, dy);

    may.swingNailId = grappleNail.id;
    may.swingLength = Math.max(64, Math.min(110, rawDist));
    // Angle measured from straight down (0 = directly below nail, + = right, - = left)
    may.swingAngle = Math.atan2(dx, Math.max(12, dy));
    // Convert tangential linear velocity into initial angular velocity
    const tangentX = Math.cos(may.swingAngle);
    const tangentY = -Math.sin(may.swingAngle);
    const vTan = may.vx * tangentX + may.vy * tangentY;
    may.swingAngVel = (vTan / may.swingLength) + may.facing * 2.1;
    may.swingLatchTimer = 0;
    may.onGround = false;
    may.scaleX = 0.86;
    may.scaleY = 1.16;
    world.stats.swingsPerformed += 1;

    spawnParticles(world, grappleNail.anchorX, grappleNail.anchorY, 10, {
      colors: ['#fbbf24', '#f87171', '#ffffff'],
      speedMin: 60,
      speedMax: 180,
      lifeMin: 0.16,
      lifeMax: 0.34,
      gravity: 160,
      shape: 'spark',
    });
    pushSound(world, 'grapple_latch');
    return;
  }

  // Otherwise perform Hammer Smash swing
  may.hammerPhase = 'windup';
  may.hammerTimer = HAMMER_WINDUP;
  may.hammerHitApplied = false;
  may.actionCooldown = HAMMER_WINDUP + HAMMER_ACTIVE + HAMMER_RECOVERY + 0.05;
  pushSound(world, 'hammer_swing');
}

function applyHammerSmashHit(world: WorldState): void {
  const may = world.may;
  const hitbox = getHammerHitbox(may);
  let smashedAny = false;

  for (let i = 0; i < world.crackedBlocks.length; i++) {
    const b = world.crackedBlocks[i];
    if (b.broken) continue;
    if (rectsOverlap(hitbox, b)) {
      b.broken = true;
      b.breakTimer = 0.35;
      b.hitFlash = 0.08;
      smashedAny = true;
      world.stats.cratesSmashed += 1;

      spawnParticles(world, b.x + b.w * 0.5, b.y + b.h * 0.5, 22, {
        colors: ['#d97706', '#92400e', '#f59e0b', '#fef3c7', '#5c2d16'],
        speedMin: 110,
        speedMax: 340,
        angleMin: -Math.PI,
        angleMax: 0.4,
        sizeMin: 4,
        sizeMax: 11,
        lifeMin: 0.35,
        lifeMax: 0.78,
        gravity: 780,
        shape: 'splinter',
      });
    }
  }

  if (smashedAny) {
    world.hitstop = 0.055;
    triggerScreenShake(world, 0.65, may.facing * 7, 3.5);
    may.scaleX = 1.24;
    may.scaleY = 0.8;
    pushSound(world, 'crate_smash');
  }
}

export function triggerDualRespawn(world: WorldState): void {
  if (world.respawnTimer > 0) return;

  world.respawnTimer = RESPAWN_DURATION;
  world.hitstop = 0.05;
  triggerScreenShake(world, 0.68, 0, 5);
  world.stats.respawns += 1;

  // Burst particles at BOTH players' current locations
  spawnParticles(world, world.cody.x + world.cody.w * 0.5, world.cody.y + world.cody.h * 0.5, 18, {
    colors: ['#3b82f6', '#93c5fd', '#ffffff', '#fbbf24'],
    speedMin: 90,
    speedMax: 280,
    sizeMin: 4,
    sizeMax: 9,
    lifeMin: 0.32,
    lifeMax: 0.65,
    gravity: 340,
    shape: 'circle',
  });
  spawnParticles(world, world.may.x + world.may.w * 0.5, world.may.y + world.may.h * 0.5, 18, {
    colors: ['#ef4444', '#fca5a5', '#ffffff', '#fbbf24'],
    speedMin: 90,
    speedMax: 280,
    sizeMin: 4,
    sizeMax: 9,
    lifeMin: 0.32,
    lifeMax: 0.65,
    gravity: 340,
    shape: 'circle',
  });

  // Cancel any active swing or hammer state
  world.may.swingNailId = null;
  world.may.hammerPhase = 'idle';
  world.cody.vx = 0;
  world.cody.vy = 0;
  world.may.vx = 0;
  world.may.vy = 0;
  pushSound(world, 'respawn');
}

function finishRespawn(world: WorldState): void {
  world.cody.x = world.spawnCody.x;
  world.cody.y = world.spawnCody.y;
  world.cody.vx = 0;
  world.cody.vy = 0;
  world.cody.onGround = false;
  world.cody.scaleX = 0.8;
  world.cody.scaleY = 1.2;

  world.may.x = world.spawnMay.x;
  world.may.y = world.spawnMay.y;
  world.may.vx = 0;
  world.may.vy = 0;
  world.may.onGround = false;
  world.may.swingNailId = null;
  world.may.hammerPhase = 'idle';
  world.may.scaleX = 0.8;
  world.may.scaleY = 1.2;

  // Arrival sparkles at checkpoint
  spawnParticles(world, world.cody.x + world.cody.w * 0.5, world.cody.y + world.cody.h * 0.5, 12, {
    colors: ['#60a5fa', '#e0f2fe', '#fde68a'],
    speedMin: 50,
    speedMax: 160,
    lifeMin: 0.22,
    lifeMax: 0.45,
    gravity: -80,
    shape: 'spark',
  });
  spawnParticles(world, world.may.x + world.may.w * 0.5, world.may.y + world.may.h * 0.5, 12, {
    colors: ['#f87171', '#fee2e2', '#fde68a'],
    speedMin: 50,
    speedMax: 160,
    lifeMin: 0.22,
    lifeMax: 0.45,
    gravity: -80,
    shape: 'spark',
  });
}

function updatePlayerPhysics(
  world: WorldState,
  player: PlayerState,
  input: PlayerInput,
  solids: Rect[],
  dt: number
): void {
  const wasOnGround = player.onGround;
  const prevBottom = player.y + player.h;

  // Update timers & squash/stretch spring back
  player.actionCooldown = Math.max(0, player.actionCooldown - dt);
  player.shootAnimTimer = Math.max(0, player.shootAnimTimer - dt);
  player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
  player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);
  player.blinkTimer -= dt;
  if (player.blinkTimer < -0.13) {
    player.blinkTimer = 2.2 + Math.random() * 2.6;
  }

  // Pendulum swing physics for May
  if (player.id === 'may' && player.swingNailId !== null) {
    const nail = world.nails.find((n) => n.id === player.swingNailId && n.state === 'stuck');
    if (!nail) {
      player.swingNailId = null;
    } else {
      player.swingLatchTimer += dt;
      if (input.left) player.facing = -1;
      if (input.right) player.facing = 1;

      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const angGravity = -(GRAVITY * 0.82 / player.swingLength) * Math.sin(player.swingAngle);
      const angPump = moveDir * 19.5 * Math.cos(player.swingAngle * 0.55);
      player.swingAngVel += (angGravity + angPump) * dt;
      player.swingAngVel *= Math.pow(0.985, dt * 60);
      player.swingAngVel = Math.max(-7.5, Math.min(7.5, player.swingAngVel));
      player.swingAngle += player.swingAngVel * dt;

      // Clamp swing angle so May doesn't loop weirdly into ceiling
      const maxAngle = Math.PI * 0.48;
      if (player.swingAngle > maxAngle) {
        player.swingAngle = maxAngle;
        player.swingAngVel = Math.min(0, player.swingAngVel);
      } else if (player.swingAngle < -maxAngle) {
        player.swingAngle = -maxAngle;
        player.swingAngVel = Math.max(0, player.swingAngVel);
      }

      const targetCx = nail.anchorX + Math.sin(player.swingAngle) * player.swingLength;
      const targetCy = nail.anchorY + Math.cos(player.swingAngle) * player.swingLength;

      const tangentSpeed = player.swingAngVel * player.swingLength;
      player.vx = Math.cos(player.swingAngle) * tangentSpeed;
      player.vy = -Math.sin(player.swingAngle) * tangentSpeed;

      player.x = Math.max(4, Math.min(world.width - player.w - 4, targetCx - player.w * 0.5));
      player.y = Math.max(4, targetCy - player.h * 0.45);
      player.onGround = false;

      // Jump detaches with a crisp launch impulse!
      if (input.jumpJustPressed) {
        detachMaySwing(world, true);
      }
      return;
    }
  }

  // Horizontal movement
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  player.isSkidding =
    player.onGround && dir !== 0 && Math.sign(player.vx) === -dir && Math.abs(player.vx) > 125;
  if (dir !== 0) {
    player.facing = dir as 1 | -1;
    const accel = player.onGround ? GROUND_ACCEL : AIR_ACCEL;
    player.vx += dir * accel * dt;
    if (Math.abs(player.vx) > MOVE_SPEED) {
      player.vx = Math.sign(player.vx) * MOVE_SPEED;
    }
  } else {
    const decel = player.onGround ? GROUND_FRICTION : AIR_DRAG;
    if (Math.abs(player.vx) <= decel * dt) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * decel * dt;
    }
  }

  // Coyote time & jump buffer
  if (player.onGround) {
    player.coyoteTimer = COYOTE_TIME;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    player.jumpBuffer = JUMP_BUFFER_TIME;
  } else {
    player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  }

  if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
    player.vy = JUMP_VELOCITY;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBuffer = 0;
    player.scaleX = 0.84;
    player.scaleY = 1.2;
    spawnParticles(world, player.x + player.w * 0.5, player.y + player.h, 5, {
      colors: ['#e7c9a9', '#c49a6c', '#f8efe2'],
      speedMin: 35,
      speedMax: 110,
      angleMin: -Math.PI * 0.85,
      angleMax: -Math.PI * 0.15,
      sizeMin: 2.5,
      sizeMax: 5,
      lifeMin: 0.18,
      lifeMax: 0.34,
      gravity: 220,
      shape: 'circle',
    });
    pushSound(world, 'jump');
  }

  // Variable jump height cut
  if (input.jumpJustReleased && player.vy < -180) {
    player.vy *= 0.48;
  }

  // Gravity
  player.vy = Math.min(980, player.vy + GRAVITY * dt);

  // Move X & resolve solid horizontal collisions
  const preImpactVx = player.vx;
  let hitSolidWall = false;
  player.x += player.vx * dt;
  if (player.x < 4) {
    player.x = 4;
    if (player.vx < 0) hitSolidWall = true;
    player.vx = 0;
  } else if (player.x + player.w > world.width - 4) {
    player.x = world.width - 4 - player.w;
    if (player.vx > 0) hitSolidWall = true;
    player.vx = 0;
  }

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (rectsOverlap(player, s)) {
      if (player.vx > 0) {
        player.x = s.x - player.w;
        player.vx = 0;
        hitSolidWall = true;
      } else if (player.vx < 0) {
        player.x = s.x + s.w;
        player.vx = 0;
        hitSolidWall = true;
      }
    }
  }

  // Major horizontal wall collision triggers directional screen shake & impact dust
  if (hitSolidWall && Math.abs(preImpactVx) >= 250) {
    const wallIntensity = Math.min(1, (Math.abs(preImpactVx) - 220) / 360);
    const impactDir = Math.sign(preImpactVx);
    triggerScreenShake(world, 0.28 + wallIntensity * 0.22, impactDir * (3.5 + wallIntensity * 3.5), 0);
    player.scaleX = 0.82;
    player.scaleY = 1.16;
    spawnParticles(
      world,
      impactDir > 0 ? player.x + player.w : player.x,
      player.y + player.h * 0.5,
      6,
      {
        colors: FLOOR_DUST_COLORS,
        speedMin: 40,
        speedMax: 130,
        angleMin: impactDir > 0 ? Math.PI * 0.65 : -Math.PI * 0.35,
        angleMax: impactDir > 0 ? Math.PI * 1.35 : Math.PI * 0.35,
        sizeMin: 3,
        sizeMax: 6,
        lifeMin: 0.18,
        lifeMax: 0.36,
        gravity: 180,
        shape: 'dust',
      }
    );
  }

  // Move Y & resolve solid vertical collisions
  const preImpactVy = player.vy;
  let hitCeiling = false;
  player.y += player.vy * dt;
  player.onGround = false;

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    if (rectsOverlap(player, s)) {
      if (player.vy > 0) {
        player.y = s.y - player.h;
        player.vy = 0;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = s.y + s.h;
        player.vy = 0;
        hitCeiling = true;
      }
    }
  }

  // Major upward ceiling collision shake
  if (hitCeiling && preImpactVy <= -280) {
    const bonkIntensity = Math.min(1, (Math.abs(preImpactVy) - 250) / 400);
    triggerScreenShake(world, 0.24 + bonkIntensity * 0.18, 0, -(3 + bonkIntensity * 3));
    player.scaleX = 1.18;
    player.scaleY = 0.84;
  }

  // One-way Nail Platform landing — SPECIFICALLY FOR MAY (Player 2)
  // Enforces genuine It Takes Two co-op: Cody shoots nails, May steps/swings on them!
  if (player.id === 'may' && player.vy >= 0) {
    for (let i = 0; i < world.nails.length; i++) {
      const n = world.nails[i];
      if (n.state !== 'stuck') continue;
      const plat = n.platformRect;
      const horizOverlap = player.x + player.w - 4 > plat.x && player.x + 4 < plat.x + plat.w;
      if (horizOverlap && prevBottom <= plat.y + 8 && player.y + player.h >= plat.y) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.onGround = true;
      }
    }
  }

  // Landing squash, heavy impact shake & record impact speed so render loop spawns scaled workshop dust
  if (player.onGround && !wasOnGround) {
    const impactFactor = Math.min(1, Math.max(0.25, preImpactVy / 650));
    player.scaleX = 1.14 + impactFactor * 0.14;
    player.scaleY = 0.88 - impactFactor * 0.12;
    player.justLandedSpeed = Math.max(player.justLandedSpeed, Math.max(90, preImpactVy));
    if (preImpactVy >= 500) {
      const heavyRatio = Math.min(1, (preImpactVy - 480) / 420);
      triggerScreenShake(world, 0.24 + heavyRatio * 0.26, 0, 2.5 + heavyRatio * 4.5);
    }
    pushSound(world, 'land');
  }

  // Gait walk cycle synced to actual horizontal displacement
  if (player.onGround && Math.abs(player.vx) > 12) {
    player.walkCycle += Math.abs(player.vx) * dt * 0.048;
  }
}

const FLOOR_DUST_COLORS = ['#ead0b0', '#d4ab7e', '#f7ead9', '#c1905e'];

function emitPlayerWorkshopDust(world: WorldState, player: PlayerState, dt: number): void {
  const footX = player.x + player.w * 0.5;
  const footY = player.y + player.h - 2;

  // 1) Landing sawdust burst after jumping or falling
  if (player.justLandedSpeed > 0) {
    const intensity = Math.min(1, Math.max(0.25, player.justLandedSpeed / 640));
    const sideCount = Math.round(3 + intensity * 4);
    const maxSpeed = 75 + intensity * 115;

    // Leftward lateral sawdust puff
    spawnParticles(world, footX - 5, footY, sideCount, {
      colors: FLOOR_DUST_COLORS,
      speedMin: 35,
      speedMax: maxSpeed,
      angleMin: Math.PI * 0.92,
      angleMax: Math.PI * 1.28,
      sizeMin: 4,
      sizeMax: 7.5 + intensity * 2.5,
      lifeMin: 0.24,
      lifeMax: 0.48,
      gravity: 135,
      shape: 'dust',
    });

    // Rightward lateral sawdust puff
    spawnParticles(world, footX + 5, footY, sideCount, {
      colors: FLOOR_DUST_COLORS,
      speedMin: 35,
      speedMax: maxSpeed,
      angleMin: -0.28 * Math.PI,
      angleMax: 0.08 * Math.PI,
      sizeMin: 4,
      sizeMax: 7.5 + intensity * 2.5,
      lifeMin: 0.24,
      lifeMax: 0.48,
      gravity: 135,
      shape: 'dust',
    });

    // Subtle upward wood-dust specks on heavier drops
    if (intensity > 0.45) {
      spawnParticles(world, footX, footY - 1, 3, {
        colors: ['#f5d0a9', '#c48a54'],
        speedMin: 40,
        speedMax: 110,
        angleMin: -Math.PI * 0.8,
        angleMax: -Math.PI * 0.2,
        sizeMin: 2.5,
        sizeMax: 4.5,
        lifeMin: 0.2,
        lifeMax: 0.4,
        gravity: 380,
        shape: 'splinter',
      });
    }

    player.justLandedSpeed = 0;
  }

  // 2) Floor movement footstep & skid dust puffs
  if (player.onGround && Math.abs(player.vx) > 45) {
    const stepDistance = player.isSkidding ? 12 : 24;
    player.dustStepAccum += Math.abs(player.vx) * dt;

    if (player.dustStepAccum >= stepDistance) {
      player.dustStepAccum %= stepDistance;
      const moveDir = Math.sign(player.vx);
      const kickBackX = footX - moveDir * 7;
      // Angle puffs gently behind the character's stride
      const angleMin = moveDir > 0 ? Math.PI * 0.82 : -Math.PI * 0.26;
      const angleMax = moveDir > 0 ? Math.PI * 1.18 : Math.PI * 0.12;

      spawnParticles(world, kickBackX, footY, player.isSkidding ? 4 : 2, {
        colors: FLOOR_DUST_COLORS,
        speedMin: player.isSkidding ? 50 : 24,
        speedMax: player.isSkidding ? 125 : 68,
        angleMin,
        angleMax,
        sizeMin: player.isSkidding ? 4.5 : 3.5,
        sizeMax: player.isSkidding ? 8 : 6.2,
        lifeMin: 0.22,
        lifeMax: 0.42,
        gravity: 95,
        shape: 'dust',
      });
    }
  } else if (!player.onGround) {
    player.dustStepAccum = 0;
  }
}

export function spawnWorkshopDust(world: WorldState, dt: number): void {
  if (world.respawnTimer > 0 || world.hitstop > 0 || world.levelCompleted) return;
  emitPlayerWorkshopDust(world, world.cody, dt);
  emitPlayerWorkshopDust(world, world.may, dt);
}

function updateNails(world: WorldState, dt: number): void {
  for (let i = world.nails.length - 1; i >= 0; i--) {
    const n = world.nails[i];
    n.life += dt;
    n.embedFlash = Math.max(0, n.embedFlash - dt);

    if (n.state !== 'flying') continue;

    const prevX = n.x;
    n.x += n.vx * dt;

    // Out of bounds
    if (n.x < -30 || n.x > world.width + 30) {
      world.nails.splice(i, 1);
      continue;
    }

    const tipX = n.dir === 1 ? n.x + 16 : n.x;
    const sweepRect: Rect = {
      x: Math.min(prevX, n.x),
      y: n.y - 4,
      w: Math.abs(n.x - prevX) + 18,
      h: 8,
    };

    // Check cracked blocks first — intact cracked blocks block nails!
    let bounced = false;
    for (let j = 0; j < world.crackedBlocks.length; j++) {
      const b = world.crackedBlocks[j];
      if (!b.broken && rectsOverlap(sweepRect, b)) {
        b.hitFlash = 0.08;
        spawnParticles(world, tipX, n.y, 7, {
          colors: ['#fbbf24', '#fed7aa', '#cbd5e1'],
          speedMin: 60,
          speedMax: 160,
          lifeMin: 0.14,
          lifeMax: 0.3,
          gravity: 340,
          shape: 'spark',
        });
        pushSound(world, 'nail_bounce');
        world.nails.splice(i, 1);
        bounced = true;
        break;
      }
    }
    if (bounced) continue;

    // Check platforms (wood_wall sticks; solid bounces)
    for (let j = 0; j < world.platforms.length; j++) {
      const p = world.platforms[j];
      if (!rectsOverlap(sweepRect, p)) continue;

      if (p.kind === 'wood_wall') {
        n.state = 'stuck';
        n.vx = 0;
        n.embedFlash = 0.16;

        if (n.dir === 1) {
          // Embedded into the LEFT face of the wood wall, protruding LEFT
          const wallFaceX = p.x;
          n.x = wallFaceX - NAIL_PROTRUDE;
          n.anchorX = wallFaceX - NAIL_PROTRUDE + 10;
          n.anchorY = n.y;
          n.platformRect = {
            x: wallFaceX - NAIL_PROTRUDE,
            y: n.y - 6,
            w: NAIL_PROTRUDE,
            h: NAIL_THICKNESS,
          };
        } else {
          // Embedded into the RIGHT face of the wood wall, protruding RIGHT
          const wallFaceX = p.x + p.w;
          n.x = wallFaceX;
          n.anchorX = wallFaceX + NAIL_PROTRUDE - 10;
          n.anchorY = n.y;
          n.platformRect = {
            x: wallFaceX,
            y: n.y - 6,
            w: NAIL_PROTRUDE,
            h: NAIL_THICKNESS,
          };
        }

        const impactX = n.dir === 1 ? p.x : p.x + p.w;
        spawnParticles(world, impactX, n.y, 12, {
          colors: ['#f5d0a9', '#d97706', '#60a5fa', '#fef3c7'],
          speedMin: 70,
          speedMax: 210,
          angleMin: n.dir === 1 ? Math.PI * 0.65 : -Math.PI * 0.35,
          angleMax: n.dir === 1 ? Math.PI * 1.35 : Math.PI * 0.35,
          sizeMin: 3,
          sizeMax: 6.5,
          lifeMin: 0.2,
          lifeMax: 0.45,
          gravity: 520,
          shape: 'splinter',
        });
        world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.16);
        pushSound(world, 'nail_stick');
      } else {
        // Metallic ricochet off non-nailable solid surface
        const impactX = n.dir === 1 ? p.x : p.x + p.w;
        spawnParticles(world, impactX, n.y, 8, {
          colors: ['#e2e8f0', '#fbbf24', '#94a3b8'],
          speedMin: 80,
          speedMax: 200,
          lifeMin: 0.14,
          lifeMax: 0.3,
          gravity: 400,
          shape: 'spark',
        });
        pushSound(world, 'nail_bounce');
        world.nails.splice(i, 1);
      }
      break;
    }
  }
}

function updateButtonsAndBridges(world: WorldState, dt: number): void {
  const players = [world.cody, world.may];

  for (let i = 0; i < world.buttons.length; i++) {
    const btn = world.buttons[i];
    const wasPressed = btn.pressed;
    const triggerZone: Rect = {
      x: btn.x - 4,
      y: btn.y - 8,
      w: btn.w + 8,
      h: btn.h + 10,
    };

    let steppedOn = false;
    for (let pIdx = 0; pIdx < players.length; pIdx++) {
      if (rectsOverlap(players[pIdx], triggerZone)) {
        steppedOn = true;
        break;
      }
    }

    if (btn.mode === 'toggle') {
      if (steppedOn && !btn.latched) {
        btn.latched = true;
        pushSound(world, 'button_press');
        spawnParticles(world, btn.x + btn.w * 0.5, btn.y, 12, {
          colors: ['#34d399', '#fde047', '#ffffff'],
          speedMin: 60,
          speedMax: 180,
          angleMin: -Math.PI,
          angleMax: 0,
          lifeMin: 0.24,
          lifeMax: 0.5,
          gravity: 340,
          shape: 'spark',
        });
      }
      btn.pressed = btn.latched;
    } else {
      if (steppedOn && !wasPressed) {
        pushSound(world, 'button_press');
      }
      btn.pressed = steppedOn;
    }

    const targetAnim = btn.pressed ? 1 : 0;
    btn.pressAnim += (targetAnim - btn.pressAnim) * Math.min(1, dt * 16);
  }

  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    const wasActive = br.active;
    br.active = br.linkedButtonIds.some((id) => {
      const b = world.buttons.find((btn) => btn.id === id);
      return b ? b.pressed : false;
    });

    if (br.active && !wasActive) {
      pushSound(world, 'bridge_open');
      world.shakeTrauma = Math.min(1, world.shakeTrauma + 0.14);
    }

    const target = br.active ? 1 : 0;
    const speed = br.active ? 3.2 : 2.6;
    if (br.openAmount < target) {
      br.openAmount = Math.min(target, br.openAmount + speed * dt);
    } else if (br.openAmount > target) {
      br.openAmount = Math.max(target, br.openAmount - speed * dt);
    }
  }
}

function updateCheckpointsHazardsAndExit(world: WorldState, dt: number): void {
  const players = [world.cody, world.may];

  // Checkpoints
  for (let i = 0; i < world.checkpoints.length; i++) {
    const cp = world.checkpoints[i];
    const cpRect: Rect = { x: cp.x - 18, y: cp.y - 54, w: 36, h: 54 };
    if (!cp.activated) {
      for (let p = 0; p < players.length; p++) {
        if (rectsOverlap(players[p], cpRect)) {
          cp.activated = true;
          world.spawnCody = { x: cp.x - 26, y: cp.y - PLAYER_H - 2 };
          world.spawnMay = { x: cp.x + 8, y: cp.y - PLAYER_H - 2 };
          pushSound(world, 'checkpoint');
          spawnParticles(world, cp.x, cp.y - 36, 16, {
            colors: ['#fbbf24', '#fef08a', '#f97316', '#ffffff'],
            speedMin: 50,
            speedMax: 180,
            lifeMin: 0.3,
            lifeMax: 0.65,
            gravity: -60,
            shape: 'spark',
          });
          break;
        }
      }
    }
    if (cp.activated) {
      cp.glow = Math.min(1, cp.glow + dt * 3);
    }
  }

  // Hazards & bottom abyss
  for (let p = 0; p < players.length; p++) {
    const pl = players[p];
    if (pl.y > world.height + 24) {
      triggerDualRespawn(world);
      return;
    }
    // Slightly forgiving player hurtbox (inset 4px)
    const hurtbox: Rect = { x: pl.x + 4, y: pl.y + 4, w: pl.w - 8, h: pl.h - 6 };
    for (let h = 0; h < world.hazards.length; h++) {
      const hz = world.hazards[h];
      const hzBox: Rect = { x: hz.x + 4, y: hz.y + 6, w: hz.w - 8, h: hz.h - 6 };
      if (rectsOverlap(hurtbox, hzBox)) {
        triggerDualRespawn(world);
        return;
      }
    }
  }

  // Co-op Exit Door — requires BOTH Cody and May inside door zone!
  const exitRect: Rect = {
    x: world.exit.x - 12,
    y: world.exit.y - world.exit.h,
    w: world.exit.w + 24,
    h: world.exit.h,
  };
  world.cody.atExit = rectsOverlap(world.cody, exitRect);
  world.may.atExit = rectsOverlap(world.may, exitRect);

  if (world.cody.atExit && world.may.atExit && !world.levelCompleted) {
    world.exitHoldTimer += dt;
    if (world.exitHoldTimer >= 0.32) {
      world.levelCompleted = true;
      spawnParticles(
        world,
        world.exit.x + world.exit.w * 0.5,
        world.exit.y - world.exit.h * 0.5,
        36,
        {
          colors: ['#60a5fa', '#f87171', '#fbbf24', '#34d399', '#fef08a'],
          speedMin: 90,
          speedMax: 320,
          sizeMin: 4,
          sizeMax: 9,
          lifeMin: 0.45,
          lifeMax: 1.0,
          gravity: 240,
          shape: 'square',
        }
      );
      pushSound(world, world.levelIndex === LEVELS.length - 1 ? 'victory' : 'level_clear');
    }
  } else {
    world.exitHoldTimer = Math.max(0, world.exitHoldTimer - dt * 2);
  }
}

function updateParticles(world: WorldState, dt: number): void {
  for (let i = 0; i < world.particles.length; i++) {
    const p = world.particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.vRot * dt;
    p.alpha = Math.max(0, p.life / p.maxLife);
  }
}

function resolveMajorCharacterBump(world: WorldState, dt: number): void {
  world.characterBumpCooldown = Math.max(0, world.characterBumpCooldown - dt);
  if (world.characterBumpCooldown > 0) return;

  const cody = world.cody;
  const may = world.may;
  if (!rectsOverlap(cody, may)) return;

  const relVx = cody.vx - may.vx;
  const relVy = cody.vy - may.vy;
  const relSpeed = Math.hypot(relVx, relVy);
  if (relSpeed < 280) return;

  const intensity = Math.min(1, (relSpeed - 260) / 360);
  const dx = (may.x + may.w * 0.5) - (cody.x + cody.w * 0.5);
  const dir = dx >= 0 ? 1 : -1;

  triggerScreenShake(world, 0.28 + intensity * 0.22, dir * (3 + intensity * 3), 1.5);
  world.characterBumpCooldown = 0.35;

  // Playful tactile knockback recoil
  cody.vx -= dir * (95 + intensity * 70);
  may.vx += dir * (95 + intensity * 70);
  cody.scaleX = 0.84;
  cody.scaleY = 1.16;
  may.scaleX = 0.84;
  may.scaleY = 1.16;

  spawnParticles(
    world,
    (cody.x + may.x + cody.w) * 0.5,
    (cody.y + may.y + cody.h) * 0.5,
    8,
    {
      colors: ['#93c5fd', '#fca5a5', '#fef08a'],
      speedMin: 60,
      speedMax: 180,
      sizeMin: 3,
      sizeMax: 6,
      lifeMin: 0.18,
      lifeMax: 0.35,
      gravity: 220,
      shape: 'spark',
    }
  );
}

export function stepWorld(world: WorldState, input: CoOpInput, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  // Visual timers always tick in real dt (hit flashes, physics screen shake, particles)
  updateScreenShake(world, dt);
  for (let i = 0; i < world.crackedBlocks.length; i++) {
    const b = world.crackedBlocks[i];
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.broken && b.breakTimer > 0) {
      b.breakTimer = Math.max(0, b.breakTimer - dt);
    }
  }
  updateParticles(world, dt);

  // Hitstop freezes simulation physics briefly for meaty tactile impact
  if (world.hitstop > 0) {
    world.hitstop = Math.max(0, world.hitstop - dt);
    return;
  }

  if (world.levelCompleted) {
    return;
  }

  world.stats.elapsedTime += dt;
  world.stats.levelElapsedTime += dt;

  // Respawn dissolve beat
  if (world.respawnTimer > 0) {
    world.respawnTimer -= dt;
    if (world.respawnTimer <= 0) {
      world.respawnTimer = 0;
      finishRespawn(world);
    }
    return;
  }

  // Handle special ability triggers
  if (input.cody.actionJustPressed) {
    fireNail(world);
  }
  if (input.may.actionJustPressed) {
    triggerMayAction(world);
  }

  // Advance May's Hammer swing state machine (windup -> active -> recovery)
  const may = world.may;
  if (may.hammerPhase !== 'idle') {
    may.hammerTimer -= dt;
    if (may.hammerPhase === 'windup' && may.hammerTimer <= 0) {
      may.hammerPhase = 'active';
      may.hammerTimer = HAMMER_ACTIVE;
      if (!may.hammerHitApplied) {
        may.hammerHitApplied = true;
        applyHammerSmashHit(world);
      }
    } else if (may.hammerPhase === 'active' && may.hammerTimer <= 0) {
      may.hammerPhase = 'recovery';
      may.hammerTimer = HAMMER_RECOVERY;
    } else if (may.hammerPhase === 'recovery' && may.hammerTimer <= 0) {
      may.hammerPhase = 'idle';
      may.hammerTimer = 0;
    }
  }

  // Update Nails before player physics so freshly stuck nails can catch May
  updateNails(world, dt);

  // Gather active solid geometry
  const solids = getSolidRects(world);

  // Update both players
  updatePlayerPhysics(world, world.cody, input.cody, solids, dt);
  updatePlayerPhysics(world, world.may, input.may, solids, dt);

  // Resolve major high-speed character-to-character collisions
  resolveMajorCharacterBump(world, dt);

  // Update nearest grappleable nail affordance for May
  const nearest = may.swingNailId !== null
    ? world.nails.find((n) => n.id === may.swingNailId) ?? null
    : findNearestGrappleNail(world, may);
  world.mayTargetNailId = nearest ? nearest.id : null;

  // Update interactive mechanisms, checkpoints, hazards, and exit door
  updateButtonsAndBridges(world, dt);
  updateCheckpointsHazardsAndExit(world, dt);
}
