import { computeCastShadow, type SpotlightSource } from './lighting';
import {
  computeCoopFocus,
  computeParallaxLayers,
  PARALLAX_BOUNDS,
  type WorkshopParallaxLayers,
} from './parallax';
import { getBridgeCurrentRect } from './physics';
import type {
  BridgeState,
  ButtonState,
  CheckpointState,
  CrackedBlock,
  Hazard,
  Nail,
  Platform,
  PlayerState,
  Rect,
  WorldState,
} from './types';

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

const SAWDUST_MOTES: DustMote[] = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 197.3) % 1280,
  y: (i * 131.7) % 720,
  r: 1.3 + (i % 3) * 0.85,
  vx: 6 + (i % 5) * 2.5,
  vy: -3 + (i % 4) * 2.2,
  alpha: 0.14 + (i % 4) * 0.06,
  phase: i * 0.9,
}));

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

interface WorkshopBgLayersCache {
  width: number;
  height: number;
  farWall: HTMLCanvasElement;
  pegboard: HTMLCanvasElement;
  pegOriginX: number;
  pegOriginY: number;
  tools: HTMLCanvasElement;
  toolsOriginX: number;
  toolsOriginY: number;
}

let cachedBgLayers: WorkshopBgLayersCache | null = null;
const FAR_PAD_X = PARALLAX_BOUNDS.farWallX + 16;
const FAR_PAD_Y = PARALLAX_BOUNDS.farWallY + 12;

let smoothParallaxFocusX: number | null = null;
let smoothParallaxFocusY: number | null = null;
let lastParallaxLevelIndex = -1;

let cachedCodySpotCanvas: HTMLCanvasElement | null = null;
let cachedMaySpotCanvas: HTMLCanvasElement | null = null;

function createSpotlightSprite(
  innerColor: string,
  midColor: string,
  outerColor: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const half = size * 0.5;
  const grad = octx.createRadialGradient(half, half, 8, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(0.75, outerColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

function getCharacterSpotlightSprite(id: 'cody' | 'may'): HTMLCanvasElement | null {
  if (id === 'cody') {
    if (!cachedCodySpotCanvas) {
      cachedCodySpotCanvas = createSpotlightSprite(
        'rgba(255, 240, 206, 0.23)',
        'rgba(147, 197, 253, 0.13)',
        'rgba(96, 165, 250, 0.04)'
      );
    }
    return cachedCodySpotCanvas;
  }
  if (!cachedMaySpotCanvas) {
    cachedMaySpotCanvas = createSpotlightSprite(
      'rgba(255, 236, 198, 0.23)',
      'rgba(252, 165, 165, 0.13)',
      'rgba(248, 113, 113, 0.04)'
    );
  }
  return cachedMaySpotCanvas;
}

function getCharacterSpotlights(world: WorldState, time: number): Array<SpotlightSource & { id: 'cody' | 'may' }> {
  if (world.respawnTimer > 0) return [];
  const codyPulse = 1 + Math.sin(time * 2.4) * 0.035;
  const mayPulse = 1 + Math.sin(time * 2.4 + 1.4) * 0.035;

  return [
    {
      id: 'cody',
      x: world.cody.x + world.cody.w * 0.5 + world.cody.facing * 12,
      y: world.cody.y + world.cody.h * 0.36,
      radius: 265 * codyPulse,
      maxOpacity: 0.44,
    },
    {
      id: 'may',
      x: world.may.x + world.may.w * 0.5 + world.may.facing * 12,
      y: world.may.y + world.may.h * 0.36,
      radius: 265 * mayPulse,
      maxOpacity: 0.44,
    },
  ];
}

function drawQuad(ctx: CanvasRenderingContext2D, pts: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  ctx.fill();
}

function drawDynamicCastShadows(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  lights: Array<SpotlightSource & { id: 'cody' | 'may' }>
): void {
  if (lights.length === 0) return;

  // Gather workshop occluders: intact cracked crates, wood walls, elevated/block platforms, and active bridges
  const occluders: Rect[] = [];
  for (let i = 0; i < world.crackedBlocks.length; i++) {
    const b = world.crackedBlocks[i];
    if (!b.broken) occluders.push(b);
  }
  for (let i = 0; i < world.platforms.length; i++) {
    const p = world.platforms[i];
    // Cast shadows behind wood walls, suspended blocks, toolboxes, and shelves (skip wide floor slabs touching screen bottom)
    if (p.kind === 'wood_wall' || p.y + p.h < world.height - 6 || p.w <= 120) {
      occluders.push(p);
    }
  }
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (br.openAmount > 0.2) {
      occluders.push(getBridgeCurrentRect(br));
    }
  }

  ctx.save();
  for (let l = 0; l < lights.length; l++) {
    const light = lights[l];
    for (let o = 0; o < occluders.length; o++) {
      const shadow = computeCastShadow(light, occluders[o], 155);
      if (!shadow) continue;

      // Soft outer penumbra
      ctx.fillStyle = `rgba(11, 5, 2, ${(shadow.opacity * 0.42).toFixed(3)})`;
      drawQuad(ctx, shadow.penumbra);

      // Deeper inner umbra
      ctx.fillStyle = `rgba(8, 4, 1, ${(shadow.opacity * 0.52).toFixed(3)})`;
      drawQuad(ctx, shadow.umbra);
    }
  }
  ctx.restore();
}

function drawCharacterSpotlights(
  ctx: CanvasRenderingContext2D,
  lights: Array<SpotlightSource & { id: 'cody' | 'may' }>,
  alphaScale: number
): void {
  if (lights.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alphaScale;
  for (let i = 0; i < lights.length; i++) {
    const light = lights[i];
    const sprite = getCharacterSpotlightSprite(light.id);
    if (!sprite) continue;
    const r = light.radius;
    ctx.drawImage(sprite, Math.round(light.x - r), Math.round(light.y - r), Math.round(r * 2), Math.round(r * 2));
  }
  ctx.restore();
}

function getWorkshopBgLayersCache(w: number, h: number): WorkshopBgLayersCache | null {
  if (typeof document === 'undefined') return null;
  if (cachedBgLayers && cachedBgLayers.width === w && cachedBgLayers.height === h) {
    return cachedBgLayers;
  }

  // --- LAYER 0: Far Walnut Wood Wall & Sunlit Workshop Window Beams (opaque buffer) ---
  const farWall = document.createElement('canvas');
  farWall.width = w + FAR_PAD_X * 2;
  farWall.height = h + FAR_PAD_Y * 2;
  const fctx = farWall.getContext('2d', { alpha: false });
  if (!fctx) return null;

  const wallGrad = fctx.createLinearGradient(0, 0, 0, farWall.height);
  wallGrad.addColorStop(0, '#26180f');
  wallGrad.addColorStop(0.55, '#332116');
  wallGrad.addColorStop(1, '#1b100a');
  fctx.fillStyle = wallGrad;
  fctx.fillRect(0, 0, farWall.width, farWall.height);

  // Subtle vertical wood paneling boards
  fctx.strokeStyle = 'rgba(15, 8, 4, 0.36)';
  fctx.lineWidth = 2;
  for (let x = 0; x < farWall.width; x += 92) {
    fctx.beginPath();
    fctx.moveTo(x, 0);
    fctx.lineTo(x, farWall.height);
    fctx.stroke();
  }

  // Subtle horizontal wainscot molding rail in the far distance
  fctx.fillStyle = 'rgba(18, 10, 5, 0.42)';
  fctx.fillRect(0, FAR_PAD_Y + 468, farWall.width, 10);
  fctx.fillStyle = 'rgba(130, 88, 54, 0.16)';
  fctx.fillRect(0, FAR_PAD_Y + 466, farWall.width, 2);

  // Diagonal golden window sunbeam from upper-left window
  const beamGrad = fctx.createLinearGradient(FAR_PAD_X, 0, FAR_PAD_X + 600, farWall.height);
  beamGrad.addColorStop(0, 'rgba(255, 224, 152, 0.11)');
  beamGrad.addColorStop(1, 'rgba(255, 224, 152, 0)');
  fctx.fillStyle = beamGrad;
  fctx.beginPath();
  fctx.moveTo(FAR_PAD_X - 20, 0);
  fctx.lineTo(FAR_PAD_X + 340, 0);
  fctx.lineTo(FAR_PAD_X + 760, farWall.height);
  fctx.lineTo(FAR_PAD_X + 180, farWall.height);
  fctx.closePath();
  fctx.fill();

  // --- LAYER 1: Mid-Far Workshop Pegboard & Pinned Blueprint (tightly cropped) ---
  const pegOriginX = 104;
  const pegOriginY = 70;
  const pegW = 1060;
  const pegH = 382;
  const pegboard = document.createElement('canvas');
  pegboard.width = pegW + 24;
  pegboard.height = pegH + 24;
  const pctx = pegboard.getContext('2d');
  if (!pctx) return null;

  const pegX = 6;
  const pegY = 6;

  // Soft depth drop shadow behind pegboard onto far wall
  pctx.fillStyle = 'rgba(10, 5, 2, 0.42)';
  drawRoundedRect(pctx, pegX + 8, pegY + 10, pegW, pegH, 10);
  pctx.fill();

  pctx.fillStyle = '#3c271a';
  drawRoundedRect(pctx, pegX, pegY, pegW, pegH, 10);
  pctx.fill();
  pctx.strokeStyle = '#5c3d28';
  pctx.lineWidth = 3;
  pctx.stroke();

  // Pegboard hole grid (rendered once!)
  pctx.fillStyle = 'rgba(20, 11, 6, 0.44)';
  for (let px = pegX + 26; px < pegX + pegW - 18; px += 28) {
    for (let py = pegY + 24; py < pegY + pegH - 18; py += 28) {
      pctx.fillRect(px - 2, py - 2, 4, 4);
    }
  }

  // Subtle pinned workshop blueprint card on center-left pegboard
  const bpX = pegX + 412;
  const bpY = pegY + 204;
  pctx.fillStyle = 'rgba(30, 58, 95, 0.34)';
  drawRoundedRect(pctx, bpX, bpY, 178, 114, 4);
  pctx.fill();
  pctx.strokeStyle = 'rgba(147, 197, 253, 0.24)';
  pctx.lineWidth = 1.5;
  pctx.stroke();
  pctx.strokeStyle = 'rgba(191, 219, 254, 0.16)';
  pctx.strokeRect(bpX + 12, bpY + 12, 154, 90);
  pctx.beginPath();
  pctx.arc(bpX + 89, bpY + 57, 26, 0, Math.PI * 2);
  pctx.stroke();

  // --- LAYER 2: Mid-Near Hanging Tools & Overhead Tool Shelf (tightly cropped) ---
  const toolsOriginX = 144;
  const toolsOriginY = 26;
  const tools = document.createElement('canvas');
  tools.width = 996;
  tools.height = 256;
  const tctx = tools.getContext('2d');
  if (!tctx) return null;

  tctx.save();
  tctx.translate(-toolsOriginX, -toolsOriginY);

  // Upper wooden storage shelf hovering slightly proud of the pegboard
  const shelfY = 66;
  tctx.fillStyle = 'rgba(12, 6, 3, 0.45)';
  tctx.fillRect(158, shelfY + 14, 964, 10);
  tctx.fillStyle = '#4f311d';
  drawRoundedRect(tctx, 150, shelfY, 980, 14, 3);
  tctx.fill();
  tctx.fillStyle = '#7c4f2d';
  tctx.fillRect(154, shelfY + 1, 972, 3);

  // Shelf silhouettes: varnish cans & wooden mallet
  tctx.fillStyle = 'rgba(26, 15, 9, 0.56)';
  tctx.fillRect(210, shelfY - 34, 28, 34);
  tctx.fillRect(246, shelfY - 24, 22, 24);
  tctx.fillRect(980, shelfY - 32, 32, 32);
  tctx.fillRect(1022, shelfY - 22, 20, 22);

  // Hanging Tool Silhouettes (move faster than the pegboard behind them for clear depth!)
  tctx.fillStyle = 'rgba(20, 11, 6, 0.58)';
  tctx.strokeStyle = 'rgba(146, 102, 66, 0.28)';
  tctx.lineWidth = 2;

  // Handsaw (left)
  const sawX = 230;
  const sawY = 128;
  tctx.beginPath();
  tctx.moveTo(sawX, sawY);
  tctx.lineTo(sawX + 188, sawY + 20);
  tctx.lineTo(sawX + 182, sawY + 62);
  tctx.lineTo(sawX - 10, sawY + 70);
  tctx.closePath();
  tctx.fill();
  tctx.stroke();
  tctx.clearRect(sawX + 2, sawY + 24, 20, 24);

  // Carpenter T-Square (center-left)
  const sqX = 538;
  const sqY = 120;
  tctx.fillRect(sqX, sqY, 154, 22);
  tctx.fillRect(sqX, sqY, 24, 146);

  // C-clamp (center-right)
  tctx.strokeStyle = 'rgba(24, 14, 8, 0.56)';
  tctx.lineWidth = 10;
  tctx.beginPath();
  tctx.arc(765, 195, 28, -Math.PI * 0.72, Math.PI * 0.72);
  tctx.stroke();
  tctx.fillRect(758, 165, 8, 68);

  // Pair of wrenches (right-center)
  for (let idx = 0; idx < 2; idx++) {
    const wx = 852 + idx * 54;
    const wy = 132 + idx * 14;
    tctx.fillRect(wx, wy, 14, 112 - idx * 14);
    tctx.beginPath();
    tctx.arc(wx + 7, wy, 15, 0.4, Math.PI * 2 - 0.4);
    tctx.fill();
  }

  // Hanging coil of workshop rope/wire (far right)
  tctx.strokeStyle = 'rgba(162, 110, 66, 0.3)';
  tctx.lineWidth = 5;
  tctx.beginPath();
  tctx.ellipse(1054, 206, 32, 54, 0, 0, Math.PI * 2);
  tctx.stroke();

  tctx.restore();

  cachedBgLayers = {
    width: w,
    height: h,
    farWall,
    pegboard,
    pegOriginX,
    pegOriginY,
    tools,
    toolsOriginX,
    toolsOriginY,
  };
  return cachedBgLayers;
}

function drawWorkshopBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  layers: WorkshopParallaxLayers
): void {
  const cache = getWorkshopBgLayersCache(w, h);
  if (cache) {
    // Layer 0: Far walnut wall & sunbeams
    ctx.drawImage(
      cache.farWall,
      Math.round(-FAR_PAD_X + layers.farWall.x),
      Math.round(-FAR_PAD_Y + layers.farWall.y)
    );

    // Layer 1: Mid-far pegboard & blueprint
    ctx.drawImage(
      cache.pegboard,
      Math.round(cache.pegOriginX + layers.pegboard.x),
      Math.round(cache.pegOriginY + layers.pegboard.y)
    );

    // Layer 2: Mid-near hanging tools & shelf
    ctx.drawImage(
      cache.tools,
      Math.round(cache.toolsOriginX + layers.tools.x),
      Math.round(cache.toolsOriginY + layers.tools.y)
    );
  } else {
    ctx.fillStyle = '#2c1c12';
    ctx.fillRect(0, 0, w, h);
  }

  // Layer 3: Near overhead brass workshop lamps (strongest parallax depth)
  const lampPositions = [290, 640, 990];
  for (let i = 0; i < lampPositions.length; i++) {
    const lx = lampPositions[i] + layers.lamps.x;
    const lyOffset = layers.lamps.y * 0.45;
    const sway = Math.sin(time * 0.9 + i * 1.7) * 2.2;
    // Cord anchored above top edge so upward/downward vertical parallax stays seamless
    ctx.strokeStyle = '#180e08';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(lx, -24);
    ctx.lineTo(lx + sway, 44 + lyOffset);
    ctx.stroke();

    // Soft warm layered light cone
    ctx.fillStyle = 'rgba(255, 214, 130, 0.065)';
    ctx.beginPath();
    ctx.moveTo(lx + sway - 24, 48 + lyOffset);
    ctx.lineTo(lx + sway + 24, 48 + lyOffset);
    ctx.lineTo(lx + sway + 200, 440 + lyOffset);
    ctx.lineTo(lx + sway - 200, 440 + lyOffset);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 224, 150, 0.055)';
    ctx.beginPath();
    ctx.moveTo(lx + sway - 16, 48 + lyOffset);
    ctx.lineTo(lx + sway + 16, 48 + lyOffset);
    ctx.lineTo(lx + sway + 115, 310 + lyOffset);
    ctx.lineTo(lx + sway - 115, 310 + lyOffset);
    ctx.closePath();
    ctx.fill();

    // Brass shade
    ctx.fillStyle = '#a3662c';
    ctx.beginPath();
    ctx.moveTo(lx + sway - 28, 52 + lyOffset);
    ctx.lineTo(lx + sway + 28, 52 + lyOffset);
    ctx.lineTo(lx + sway + 14, 34 + lyOffset);
    ctx.lineTo(lx + sway - 14, 34 + lyOffset);
    ctx.closePath();
    ctx.fill();
    // Bulb glow
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(lx + sway, 54 + lyOffset, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Depth-stratified floating sawdust motes (near motes parallax faster than far motes)
  for (let i = 0; i < SAWDUST_MOTES.length; i++) {
    const m = SAWDUST_MOTES[i];
    const isNear = i % 3 === 0;
    const px = isNear ? layers.lamps.x * 1.15 : layers.pegboard.x;
    const py = isNear ? layers.lamps.y * 1.15 : layers.pegboard.y;
    const mx = (((m.x + time * m.vx + px) % w) + w) % w;
    const my = (((m.y + Math.sin(time * 0.8 + m.phase) * 14 + time * m.vy + py) % h) + h) % h;
    ctx.fillStyle = isNear ? 'rgba(254, 234, 180, 0.28)' : 'rgba(253, 224, 165, 0.16)';
    const sz = m.r * (isNear ? 1.8 : 1.2);
    ctx.fillRect(mx, my, sz, sz);
  }
}

function drawPlatform(ctx: CanvasRenderingContext2D, p: Platform): void {
  if (p.kind === 'wood_wall') {
    // Distinct Honey-Pine Nail-able Wood Wall!
    ctx.fillStyle = '#e0a55a';
    drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 5);
    ctx.fill();

    // Warm inner highlight plank band
    ctx.fillStyle = '#ecc082';
    ctx.fillRect(p.x + 4, p.y + 4, Math.max(0, p.w * 0.42), Math.max(0, p.h - 8));

    // Vertical wood grain stripes (bounded directly — zero ctx.clip!)
    ctx.strokeStyle = 'rgba(116, 61, 20, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let gx = p.x + 12; gx < p.x + p.w - 6; gx += 12) {
      ctx.moveTo(gx, p.y + 4);
      ctx.lineTo(gx, p.y + p.h - 4);
    }
    ctx.stroke();

    // Crisp nail-target ticks along left/right edges
    ctx.fillStyle = 'rgba(255, 250, 235, 0.65)';
    for (let ty = p.y + 22; ty < p.y + p.h - 14; ty += 26) {
      ctx.fillRect(p.x + 3, ty, 6, 3);
      ctx.fillRect(p.x + p.w - 9, ty, 6, 3);
    }

    // Crisp outer frame so players immediately read nail-able walls
    ctx.strokeStyle = '#fef0c7';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 5);
    ctx.stroke();

    // Brass corner rivets
    ctx.fillStyle = '#78350f';
    const rivets = [
      [p.x + 8, p.y + 8],
      [p.x + p.w - 8, p.y + 8],
      [p.x + 8, p.y + p.h - 8],
      [p.x + p.w - 8, p.y + p.h - 8],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillRect(rx - 2.5, ry - 2.5, 5, 5);
    }
    return;
  }

  // Standard Solid Workbench Timber Platform (zero per-frame gradient or clip overhead)
  ctx.fillStyle = '#5c351c';
  drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 4);
  ctx.fill();

  // Mid plank warm tone
  if (p.h > 20) {
    ctx.fillStyle = '#734526';
    ctx.fillRect(p.x + 2, p.y + 8, Math.max(0, p.w - 4), Math.min(28, p.h - 10));
  }

  // Top varnished oak rim highlight
  ctx.fillStyle = '#cf955e';
  ctx.fillRect(p.x + 2, p.y + 1, Math.max(0, p.w - 4), Math.min(7, p.h - 2));

  // Subtle horizontal wood grain lines (direct bounds — zero ctx.clip!)
  ctx.strokeStyle = 'rgba(28, 13, 6, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let gy = p.y + 20; gy < p.y + p.h - 4; gy += 18) {
    ctx.moveTo(p.x + 4, gy);
    ctx.lineTo(p.x + p.w - 4, gy);
  }
  ctx.stroke();

  // Crisp dark border
  ctx.strokeStyle = '#251309';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, p.x, p.y, p.w, p.h, 4);
  ctx.stroke();
}

function drawCrackedBlock(ctx: CanvasRenderingContext2D, b: CrackedBlock, time: number): void {
  if (b.broken) return;

  const pulse = 0.5 + 0.5 * Math.sin(time * 3.5);
  ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : '#b55630';
  drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 5);
  ctx.fill();

  // Crate inner recessed slats
  ctx.strokeStyle = '#5c2410';
  ctx.lineWidth = 3;
  ctx.strokeRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);

  // Diagonal wooden brace
  ctx.strokeStyle = 'rgba(245, 178, 108, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(b.x + 7, b.y + 7);
  ctx.lineTo(b.x + b.w - 7, b.y + b.h - 7);
  ctx.stroke();

  // Jagged dark fracture cracks + subtle warm glow (signals May's Hammer target!)
  ctx.strokeStyle = `rgba(254, 215, 130, ${0.48 + pulse * 0.42})`;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(b.x + b.w * 0.25, b.y + 4);
  ctx.lineTo(b.x + b.w * 0.52, b.y + b.h * 0.36);
  ctx.lineTo(b.x + b.w * 0.36, b.y + b.h * 0.58);
  ctx.lineTo(b.x + b.w * 0.72, b.y + b.h - 5);
  ctx.moveTo(b.x + b.w * 0.52, b.y + b.h * 0.36);
  ctx.lineTo(b.x + b.w - 5, b.y + b.h * 0.44);
  ctx.stroke();

  ctx.strokeStyle = '#290d05';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Crisp outer outline
  ctx.strokeStyle = '#3b1508';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, b.x, b.y, b.w, b.h, 5);
  ctx.stroke();
}

function drawButtonConduits(ctx: CanvasRenderingContext2D, world: WorldState): void {
  // Draw clean brass wiring linking every button to its bridge so puzzles read at a glance
  for (let i = 0; i < world.buttons.length; i++) {
    const btn = world.buttons[i];
    const br = world.bridges.find((b) => b.id === btn.targetBridgeId);
    if (!br) continue;

    const startX = btn.x + btn.w * 0.5;
    const startY = btn.y + btn.h;
    const endX = br.x + br.w * 0.5;
    const endY = br.y + br.h * 0.5;
    const midY = Math.max(startY, endY) + 18;

    ctx.save();
    ctx.strokeStyle = btn.pressed ? 'rgba(52, 211, 153, 0.78)' : 'rgba(196, 144, 88, 0.38)';
    ctx.lineWidth = btn.pressed ? 3 : 2;
    ctx.setLineDash(btn.pressed ? [] : [6, 6]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX, midY);
    ctx.lineTo(endX, midY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }
}

function drawButton(ctx: CanvasRenderingContext2D, btn: ButtonState): void {
  const depressed = btn.pressAnim * 7;
  // Base brass socket
  ctx.fillStyle = '#473222';
  drawRoundedRect(ctx, btn.x - 4, btn.y + btn.h - 6, btn.w + 8, 8, 2);
  ctx.fill();
  ctx.strokeStyle = '#1c110a';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Plunger cap (emerald when active, amber-gold for hold, crimson-amber for toggle)
  const capColor = btn.pressed
    ? '#10b981'
    : btn.mode === 'hold'
      ? '#f59e0b'
      : '#ef4444';

  ctx.fillStyle = capColor;
  drawRoundedRect(ctx, btn.x, btn.y + depressed, btn.w, Math.max(5, btn.h - depressed), 4);
  ctx.fill();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Small icon indicator above button
  ctx.fillStyle = btn.pressed ? '#6ee7b7' : '#fde68a';
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(btn.mode === 'hold' ? 'TAHAN' : 'KUNCI', btn.x + btn.w * 0.5, btn.y - 6);
}

function drawBridge(ctx: CanvasRenderingContext2D, br: BridgeState): void {
  // Retracted ghost rail outline so players see where the bridge will extend
  ctx.save();
  ctx.strokeStyle = 'rgba(217, 169, 108, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2);
  ctx.restore();

  if (br.openAmount <= 0.02) return;

  const rect = getBridgeCurrentRect(br);
  ctx.fillStyle = '#b45309';
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 4);
  ctx.fill();

  // Top brass highlight bar
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(rect.x + 2, rect.y + 1, Math.max(0, rect.w - 4), 5);

  // Brass plank segments
  ctx.strokeStyle = '#3b1b0a';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 4);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let px = rect.x + 24; px < rect.x + rect.w - 8; px += 28) {
    ctx.moveTo(px, rect.y + 3);
    ctx.lineTo(px, rect.y + rect.h - 3);
  }
  ctx.stroke();
}

function drawHazard(ctx: CanvasRenderingContext2D, hz: Hazard): void {
  const toothW = 18;
  const count = Math.max(1, Math.floor(hz.w / toothW));
  const actualW = hz.w / count;

  // Base iron strip
  ctx.fillStyle = '#27272a';
  ctx.fillRect(hz.x, hz.y + hz.h - 6, hz.w, 6);

  // Batch all metallic saw teeth in 2 fast path calls (zero per-tooth gradients!)
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const sx = hz.x + i * actualW;
    ctx.moveTo(sx + 1, hz.y + hz.h - 4);
    ctx.lineTo(sx + actualW * 0.5, hz.y);
    ctx.lineTo(sx + actualW - 1, hz.y + hz.h - 4);
    ctx.closePath();
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fill();
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crimson danger tips
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const sx = hz.x + i * actualW;
    const tipX = sx + actualW * 0.5;
    ctx.moveTo(tipX - 3.5, hz.y + 8);
    ctx.lineTo(tipX, hz.y + 1);
    ctx.lineTo(tipX + 3.5, hz.y + 8);
    ctx.closePath();
  }
  ctx.fillStyle = '#ef4444';
  ctx.fill();
}

function drawCheckpoint(ctx: CanvasRenderingContext2D, cp: CheckpointState, time: number): void {
  const postX = cp.x;
  const baseY = cp.y;

  // Wooden post
  ctx.fillStyle = '#5c371f';
  ctx.fillRect(postX - 4, baseY - 46, 8, 46);
  ctx.strokeStyle = '#241208';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(postX - 4, baseY - 46, 8, 46);

  // Brass lantern housing
  const glow = cp.activated ? 0.75 + 0.25 * Math.sin(time * 5) : 0;
  if (glow > 0) {
    const rad = ctx.createRadialGradient(postX, baseY - 48, 3, postX, baseY - 48, 46);
    rad.addColorStop(0, `rgba(253, 224, 71, ${0.55 * glow})`);
    rad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(postX, baseY - 48, 46, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = cp.activated ? '#fef08a' : '#4b5563';
  drawRoundedRect(ctx, postX - 9, baseY - 58, 18, 18, 4);
  ctx.fill();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lantern cap
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.moveTo(postX - 12, baseY - 58);
  ctx.lineTo(postX + 12, baseY - 58);
  ctx.lineTo(postX, baseY - 67);
  ctx.closePath();
  ctx.fill();
}

function drawExitDoor(ctx: CanvasRenderingContext2D, world: WorldState, time: number): void {
  const { x, y, w, h } = world.exit;
  const topY = y - h;
  const bothReady = world.cody.atExit && world.may.atExit;

  // Warm portal glow behind door
  if (bothReady || world.cody.atExit || world.may.atExit) {
    const rad = ctx.createRadialGradient(x + w * 0.5, topY + h * 0.5, 10, x + w * 0.5, topY + h * 0.5, 76);
    rad.addColorStop(0, bothReady ? 'rgba(253, 224, 71, 0.5)' : 'rgba(251, 191, 36, 0.24)');
    rad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(x + w * 0.5, topY + h * 0.5, 76, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arched wooden frame
  ctx.fillStyle = '#4a2b17';
  drawRoundedRect(ctx, x - 6, topY - 8, w + 12, h + 8, 14);
  ctx.fill();
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Door interior
  const doorGrad = ctx.createLinearGradient(x, topY, x, y);
  if (bothReady) {
    doorGrad.addColorStop(0, '#fef08a');
    doorGrad.addColorStop(1, '#f59e0b');
  } else {
    doorGrad.addColorStop(0, '#2c190e');
    doorGrad.addColorStop(1, '#1a0f08');
  }
  ctx.fillStyle = doorGrad;
  drawRoundedRect(ctx, x, topY, w, h, 10);
  ctx.fill();

  // Twin Co-op Indicator Lamps above the door (Blue for Cody, Red for May)
  const codyLampX = x + w * 0.3;
  const mayLampX = x + w * 0.7;
  const lampY = topY - 18;

  // Cody Blue Lamp
  ctx.fillStyle = world.cody.atExit ? '#3b82f6' : '#1e293b';
  ctx.beginPath();
  ctx.arc(codyLampX, lampY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = world.cody.atExit ? '#bfdbfe' : '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // May Red Lamp
  ctx.fillStyle = world.may.atExit ? '#ef4444' : '#1e293b';
  ctx.beginPath();
  ctx.arc(mayLampX, lampY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = world.may.atExit ? '#fecaca' : '#64748b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Label
  const bob = Math.sin(time * 3) * 2;
  ctx.fillStyle = bothReady ? '#fef08a' : '#f5deb3';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PINTU KELUAR', x + w * 0.5, topY - 32 + bob);
}

function drawNail(ctx: CanvasRenderingContext2D, nail: Nail, isTargetForMay: boolean, time: number): void {
  ctx.save();
  if (nail.state === 'flying') {
    // Streaking metallic carpentry nail
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(nail.x, nail.y - 3, 20, 6);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(nail.dir === 1 ? nail.x : nail.x + 15, nail.y - 5, 5, 10);
    ctx.restore();
    return;
  }

  // Stuck nail protruding horizontally from wall
  const { x, y, w, h } = nail.platformRect;
  const shaftGrad = ctx.createLinearGradient(x, y, x, y + h);
  shaftGrad.addColorStop(0, '#f8fafc');
  shaftGrad.addColorStop(0.5, '#94a3b8');
  shaftGrad.addColorStop(1, '#475569');

  ctx.fillStyle = nail.embedFlash > 0 ? '#ffffff' : shaftGrad;
  drawRoundedRect(ctx, x, y + 2, w, h - 4, 3);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Prominent brass-blue nail head ring (acts as May's grapple point!)
  const headX = nail.dir === 1 ? x + 5 : x + w - 5;
  ctx.fillStyle = '#2563eb';
  drawRoundedRect(ctx, headX - 5, y - 4, 10, h + 8, 3);
  ctx.fill();
  ctx.strokeStyle = '#dbeafe';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Top stepping surface shimmer hint
  ctx.fillStyle = 'rgba(191, 219, 254, 0.7)';
  ctx.fillRect(x + 8, y + 2, w - 16, 2);

  // Grapple-ready pulsing targeting ring when May is within range!
  if (isTargetForMay) {
    const pulse = 1 + 0.16 * Math.sin(time * 9);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(nail.anchorX, nail.anchorY, 15 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(248, 113, 113, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(nail.anchorX, nail.anchorY, 21 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  world: WorldState,
  time: number
): void {
  if (world.respawnTimer > 0) return;

  const isCody = p.id === 'cody';
  const cx = p.x + p.w * 0.5;
  const bottomY = p.y + p.h;

  // If May is grappling/swinging, draw hammer handle tether to nail first
  if (!isCody && p.swingNailId !== null) {
    const nail = world.nails.find((n) => n.id === p.swingNailId);
    if (nail) {
      ctx.save();
      // Wooden hammer shaft extending to hook the nail
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx, p.y + p.h * 0.36);
      ctx.lineTo(nail.anchorX, nail.anchorY);
      ctx.stroke();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Steel claw head latched onto the nail
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, nail.anchorX - 9, nail.anchorY - 7, 18, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (!isCody && world.mayTargetNailId !== null) {
    // Dotted golden grapple readiness sightline when May is in range
    const targetNail = world.nails.find((n) => n.id === world.mayTargetNailId);
    if (targetNail) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cx, p.y + p.h * 0.4);
      ctx.lineTo(targetNail.anchorX, targetNail.anchorY);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.save();
  ctx.translate(cx, bottomY);

  // Tilt slightly during pendulum swing
  if (!isCody && p.swingNailId !== null) {
    ctx.rotate(-p.swingAngle * 0.45);
  }

  ctx.scale(p.scaleX, p.scaleY);

  const bob = p.onGround && Math.abs(p.vx) > 15 ? Math.abs(Math.sin(p.walkCycle)) * 3.5 : Math.sin(time * 3 + (isCody ? 0 : 1.5)) * 1.2;
  const footSwing = p.onGround && Math.abs(p.vx) > 15 ? Math.sin(p.walkCycle) * 5.5 : 0;

  // Ground shadow
  if (p.onGround) {
    ctx.fillStyle = 'rgba(14, 7, 3, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boots / Legs
  ctx.fillStyle = isCody ? '#1e3a8a' : '#7f1d1d';
  drawRoundedRect(ctx, -10 + footSwing, -9, 8, 9, 3);
  ctx.fill();
  drawRoundedRect(ctx, 2 - footSwing, -9, 8, 9, 3);
  ctx.fill();

  // Body (Workshop Overalls / Tunic — high contrast against dark timber)
  ctx.fillStyle = isCody ? '#2563eb' : '#dc2626';
  drawRoundedRect(ctx, -12, -31 - bob, 24, 24, 7);
  ctx.fill();
  // Crisp sunlit top-chest highlight
  ctx.fillStyle = isCody ? '#60a5fa' : '#f87171';
  drawRoundedRect(ctx, -9, -29 - bob, 18, 9, 4);
  ctx.fill();
  ctx.strokeStyle = '#170d07';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, -12, -31 - bob, 24, 24, 7);
  ctx.stroke();

  // Leather utility belt
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-11, -15 - bob, 22, 4);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-3, -15.5 - bob, 6, 5);

  // Head
  ctx.fillStyle = isCody ? '#fde1c2' : '#fce3c8';
  ctx.beginPath();
  ctx.arc(0, -36 - bob, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#170d07';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Hair / Cap silhouette (distinguishes Cody & May even without color!)
  if (isCody) {
    // Cody's workshop blue flat cap
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(0, -39 - bob, 11.5, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(p.facing === 1 ? 0 : -15, -41 - bob, 15, 4);
    ctx.strokeStyle = '#170d07';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    // May's expressive red headband & twin hair puffs
    ctx.fillStyle = '#7c2d12';
    ctx.beginPath();
    ctx.arc(-10, -40 - bob, 5.5, 0, Math.PI * 2);
    ctx.arc(10, -40 - bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-11, -43 - bob, 22, 4);
  }

  // Expressive Eyes
  const eyeX = p.facing * 4;
  const blink = p.blinkTimer < 0;
  ctx.fillStyle = '#1c1917';
  if (blink) {
    ctx.fillRect(eyeX - 4, -36 - bob, 3, 1.5);
    ctx.fillRect(eyeX + 2, -36 - bob, 3, 1.5);
  } else {
    ctx.beginPath();
    ctx.arc(eyeX - 2.5, -36 - bob, 1.8, 0, Math.PI * 2);
    ctx.arc(eyeX + 3.5, -36 - bob, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Signature Tools!
  if (isCody) {
    // Cody's Brass-Blue Nail Launcher held on facing side
    const recoil = p.shootAnimTimer > 0 ? -4 * (p.shootAnimTimer / 0.18) : 0;
    const gx = p.facing * (10 + recoil);
    ctx.fillStyle = '#93c5fd';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.8;
    drawRoundedRect(ctx, p.facing === 1 ? gx : gx - 14, -24 - bob, 14, 7, 2);
    ctx.fill();
    ctx.stroke();
    // Glowing tip
    ctx.fillStyle = '#fde047';
    ctx.fillRect(p.facing === 1 ? gx + 12 : gx - 16, -22.5 - bob, 3, 4);
  } else if (p.swingNailId === null) {
    // May's Oversized Carpenter Hammer (with animated swing arc!)
    ctx.save();
    ctx.translate(p.facing * 6, -22 - bob);

    let hammerAngle = p.facing === 1 ? -0.45 : Math.PI + 0.45;
    if (p.hammerPhase === 'windup') {
      hammerAngle = p.facing === 1 ? -2.2 : Math.PI + 2.2;
    } else if (p.hammerPhase === 'active') {
      const t = 1 - p.hammerTimer / 0.14;
      hammerAngle = p.facing === 1 ? -1.8 + t * 2.5 : Math.PI + 1.8 - t * 2.5;

      // Sweeping golden-red motion arc during active smash frames!
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      if (p.facing === 1) {
        ctx.arc(0, 0, 34, -1.6, 0.65);
      } else {
        ctx.arc(0, 0, 34, Math.PI - 0.65, Math.PI + 1.6);
      }
      ctx.stroke();
      ctx.restore();
    } else if (p.hammerPhase === 'recovery') {
      hammerAngle = p.facing === 1 ? 0.55 : Math.PI - 0.55;
    }

    ctx.rotate(hammerAngle);
    // Wooden handle
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#291408';
    ctx.lineWidth = 1.6;
    drawRoundedRect(ctx, 0, -2.5, 24, 5, 2);
    ctx.fill();
    ctx.stroke();
    // Heavy metallic hammer head
    ctx.fillStyle = '#e2e8f0';
    drawRoundedRect(ctx, 20, -10, 11, 20, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(22, -9, 3, 18);
    ctx.restore();
  }

  // Clean custom player name marker above head
  const displayName = (isCody ? world.playerNames.cody : world.playerNames.may).toUpperCase();
  ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(18, 10, 5, 0.85)';
  ctx.strokeText(displayName, 0, -54 - bob);
  ctx.fillStyle = isCody ? '#93c5fd' : '#fca5a5';
  ctx.fillText(displayName, 0, -54 - bob);

  ctx.restore();
}

function drawHints(ctx: CanvasRenderingContext2D, world: WorldState): void {
  ctx.save();
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < world.hints.length; i++) {
    const h = world.hints[i];
    const color =
      h.accent === 'cody'
        ? '#93c5fd'
        : h.accent === 'may'
          ? '#fca5a5'
          : '#fde68a';
    ctx.fillStyle = 'rgba(20, 11, 6, 0.72)';
    const tw = ctx.measureText(h.text).width + 18;
    drawRoundedRect(ctx, h.x - tw * 0.5, h.y - 14, tw, 22, 5);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(h.text, h.x, h.y + 1);
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, world: WorldState): void {
  for (let i = 0; i < world.particles.length; i++) {
    const p = world.particles[i];
    if (!p.active) continue;
    ctx.save();
    ctx.globalAlpha = p.shape === 'dust' ? p.alpha * 0.72 : p.alpha;
    ctx.translate(p.x, p.y);
    ctx.fillStyle = p.color;

    if (p.shape === 'dust') {
      const puffRadius = p.size * (0.48 + (1 - p.alpha) * 0.42);
      ctx.beginPath();
      ctx.arc(0, 0, puffRadius, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'splinter') {
      ctx.rotate(p.rotation);
      ctx.fillRect(-p.size * 0.8, -p.size * 0.28, p.size * 1.6, p.size * 0.56);
    } else if (p.shape === 'spark') {
      ctx.rotate(p.rotation);
      ctx.fillRect(-p.size * 0.65, -1.2, p.size * 1.3, 2.4);
      ctx.fillRect(-1.2, -p.size * 0.65, 2.4, p.size * 1.3);
    } else {
      ctx.rotate(p.rotation);
      ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
    }
    ctx.restore();
  }
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  time: number,
  showHints: boolean
): void {
  const { width, height } = world;
  ctx.save();

  // Apply physics-computed screen shake offset
  if (world.shakeOffsetX !== 0 || world.shakeOffsetY !== 0) {
    ctx.translate(world.shakeOffsetX, world.shakeOffsetY);
  }

  // Compute smooth multi-plane parallax focus tracking Cody and May
  const targetFocus = computeCoopFocus(
    world.cody.x + world.cody.w * 0.5,
    world.cody.y + world.cody.h * 0.5,
    world.may.x + world.may.w * 0.5,
    world.may.y + world.may.h * 0.5,
    width,
    height
  );
  if (
    smoothParallaxFocusX === null ||
    smoothParallaxFocusY === null ||
    lastParallaxLevelIndex !== world.levelIndex
  ) {
    smoothParallaxFocusX = targetFocus.focusX;
    smoothParallaxFocusY = targetFocus.focusY;
    lastParallaxLevelIndex = world.levelIndex;
  } else {
    smoothParallaxFocusX += (targetFocus.focusX - smoothParallaxFocusX) * 0.1;
    smoothParallaxFocusY += (targetFocus.focusY - smoothParallaxFocusY) * 0.1;
  }

  const parallaxLayers = computeParallaxLayers(
    smoothParallaxFocusX,
    smoothParallaxFocusY,
    width,
    height
  );
  drawWorkshopBackground(ctx, width, height, time, parallaxLayers);

  // Subtle floor depth vignette
  const floorShadow = ctx.createLinearGradient(0, height - 110, 0, height);
  floorShadow.addColorStop(0, 'rgba(16, 9, 5, 0)');
  floorShadow.addColorStop(1, 'rgba(10, 5, 2, 0.45)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, height - 110, width, 110);

  // Dynamic character spotlights illuminating the workshop backdrop & casting soft shadows behind crates/obstacles
  const spotlights = getCharacterSpotlights(world, time);
  drawCharacterSpotlights(ctx, spotlights, 0.9);
  drawDynamicCastShadows(ctx, world, spotlights);

  // Conduit wires behind platforms/bridges
  drawButtonConduits(ctx, world);

  // Platforms & nail-able wood walls
  for (let i = 0; i < world.platforms.length; i++) {
    drawPlatform(ctx, world.platforms[i]);
  }

  // Bridges
  for (let i = 0; i < world.bridges.length; i++) {
    drawBridge(ctx, world.bridges[i]);
  }

  // Cracked blocks
  for (let i = 0; i < world.crackedBlocks.length; i++) {
    drawCrackedBlock(ctx, world.crackedBlocks[i], time);
  }

  // Buttons
  for (let i = 0; i < world.buttons.length; i++) {
    drawButton(ctx, world.buttons[i]);
  }

  // Hazards
  for (let i = 0; i < world.hazards.length; i++) {
    drawHazard(ctx, world.hazards[i]);
  }

  // Checkpoints
  for (let i = 0; i < world.checkpoints.length; i++) {
    drawCheckpoint(ctx, world.checkpoints[i], time);
  }

  // Exit Door
  drawExitDoor(ctx, world, time);

  // Embedded & flying nails
  for (let i = 0; i < world.nails.length; i++) {
    const n = world.nails[i];
    drawNail(ctx, n, world.mayTargetNailId === n.id, time);
  }

  // Subtle world hints during active play
  if (showHints) {
    drawHints(ctx, world);
  }

  // Characters
  drawPlayer(ctx, world.cody, world, time);
  drawPlayer(ctx, world.may, world, time);

  // Soft foreground rim glow from Cody & May spotlights (subtle atmospheric bloom)
  drawCharacterSpotlights(ctx, spotlights, 0.32);

  // Pooled particles
  drawParticles(ctx, world);

  ctx.restore();
}
