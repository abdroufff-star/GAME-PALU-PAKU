export interface ParallaxOffset {
  x: number;
  y: number;
}

export interface WorkshopParallaxLayers {
  /** Layer 0: Distant walnut wall paneling & sunlit window shafts */
  farWall: ParallaxOffset;
  /** Layer 1: Mid-far workshop pegboard & pinned blueprint */
  pegboard: ParallaxOffset;
  /** Layer 2: Mid-near hanging tools & overhead workshop shelf */
  tools: ParallaxOffset;
  /** Layer 3: Near overhead brass lamps & close sawdust motes */
  lamps: ParallaxOffset;
}

export const PARALLAX_BOUNDS = {
  farWallX: 28,
  farWallY: 12,
  pegboardX: 64,
  pegboardY: 24,
  toolsX: 108,
  toolsY: 36,
  lampsX: 144,
  lampsY: 42,
} as const;

function clamp(v: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, v));
  return clamped === 0 ? 0 : clamped;
}

/**
 * Computes normalized camera focus offsets in [-1, 1] from the midpoint
 * between Cody and May relative to the workshop canvas center.
 */
export function computeCoopFocus(
  codyCenterX: number,
  codyCenterY: number,
  mayCenterX: number,
  mayCenterY: number,
  worldWidth: number,
  worldHeight: number
): { focusX: number; focusY: number } {
  const midX = (codyCenterX + mayCenterX) * 0.5;
  const midY = (codyCenterY + mayCenterY) * 0.5;
  return {
    focusX: clamp(midX, 0, worldWidth),
    focusY: clamp(midY, 0, worldHeight),
  };
}

/**
 * Computes multi-plane parallax scroll offsets (in pixels) for the 4 workshop
 * background depth layers. Layers scroll opposite player travel so moving
 * right or jumping up produces authentic 3D depth separation.
 */
export function computeParallaxLayers(
  focusX: number,
  focusY: number,
  worldWidth: number,
  worldHeight: number
): WorkshopParallaxLayers {
  const halfW = Math.max(1, worldWidth * 0.5);
  const halfH = Math.max(1, worldHeight * 0.5);
  const deltaX = focusX - halfW;
  const deltaY = focusY - halfH;

  return {
    farWall: {
      x: clamp(-deltaX * 0.042, -PARALLAX_BOUNDS.farWallX, PARALLAX_BOUNDS.farWallX),
      y: clamp(-deltaY * 0.025, -PARALLAX_BOUNDS.farWallY, PARALLAX_BOUNDS.farWallY),
    },
    pegboard: {
      x: clamp(-deltaX * 0.105, -PARALLAX_BOUNDS.pegboardX, PARALLAX_BOUNDS.pegboardX),
      y: clamp(-deltaY * 0.055, -PARALLAX_BOUNDS.pegboardY, PARALLAX_BOUNDS.pegboardY),
    },
    tools: {
      x: clamp(-deltaX * 0.19, -PARALLAX_BOUNDS.toolsX, PARALLAX_BOUNDS.toolsX),
      y: clamp(-deltaY * 0.095, -PARALLAX_BOUNDS.toolsY, PARALLAX_BOUNDS.toolsY),
    },
    lamps: {
      x: clamp(-deltaX * 0.27, -PARALLAX_BOUNDS.lampsX, PARALLAX_BOUNDS.lampsX),
      y: clamp(-deltaY * 0.12, -PARALLAX_BOUNDS.lampsY, PARALLAX_BOUNDS.lampsY),
    },
  };
}
