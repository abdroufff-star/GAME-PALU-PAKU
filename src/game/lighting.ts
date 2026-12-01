import type { Rect } from './types';

export interface Point2D {
  x: number;
  y: number;
}

export interface SpotlightSource {
  x: number;
  y: number;
  radius: number;
  maxOpacity: number;
}

export interface CastShadowPolygon {
  /** Core umbra quad: [nearA, nearB, farB, farA] */
  umbra: [Point2D, Point2D, Point2D, Point2D];
  /** Slightly widened soft penumbra quad: [nearA, nearB, farPenB, farPenA] */
  penumbra: [Point2D, Point2D, Point2D, Point2D];
  /** Distance-attenuated shadow opacity (0..1) */
  opacity: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rotateUnit(ux: number, uy: number, angleRad: number): Point2D {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: ux * c - uy * s,
    y: ux * s + uy * c,
  };
}

/**
 * Computes a soft 2D shadow polygon (umbra + slightly widened penumbra) cast
 * behind an axis-aligned rectangular occluder away from a point spotlight.
 * Returns null if the occluder is outside the spotlight radius or contains the light.
 */
export function computeCastShadow(
  light: SpotlightSource,
  occluder: Rect,
  shadowReach = 155
): CastShadowPolygon | null {
  // Skip if light is strictly inside the occluder
  if (
    light.x >= occluder.x &&
    light.x <= occluder.x + occluder.w &&
    light.y >= occluder.y &&
    light.y <= occluder.y + occluder.h
  ) {
    return null;
  }

  // Distance from light to nearest point on occluder
  const nearestX = clamp(light.x, occluder.x, occluder.x + occluder.w);
  const nearestY = clamp(light.y, occluder.y, occluder.y + occluder.h);
  const dist = Math.hypot(nearestX - light.x, nearestY - light.y);

  if (dist >= light.radius) {
    return null;
  }

  const corners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: occluder.x, y: occluder.y },
    { x: occluder.x + occluder.w, y: occluder.y },
    { x: occluder.x + occluder.w, y: occluder.y + occluder.h },
    { x: occluder.x, y: occluder.y + occluder.h },
  ];

  // Find the pair of corners with maximum angular span as viewed from the light
  const centerX = occluder.x + occluder.w * 0.5;
  const centerY = occluder.y + occluder.h * 0.5;
  const baseAngle = Math.atan2(centerY - light.y, centerX - light.x);

  let minDelta = Infinity;
  let maxDelta = -Infinity;
  let minCorner = corners[0];
  let maxCorner = corners[1];

  for (let i = 0; i < 4; i++) {
    const c = corners[i];
    let delta = Math.atan2(c.y - light.y, c.x - light.x) - baseAngle;
    // Normalize to (-PI, PI]
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta <= -Math.PI) delta += Math.PI * 2;

    if (delta < minDelta) {
      minDelta = delta;
      minCorner = c;
    }
    if (delta > maxDelta) {
      maxDelta = delta;
      maxCorner = c;
    }
  }

  if (maxDelta - minDelta < 0.02) {
    return null;
  }

  const falloff = Math.pow(1 - dist / light.radius, 1.25);
  const opacity = light.maxOpacity * falloff;
  if (opacity <= 0.015) {
    return null;
  }

  const reach = shadowReach * (0.45 + 0.55 * falloff);

  const dMinX = minCorner.x - light.x;
  const dMinY = minCorner.y - light.y;
  const lenMin = Math.max(1, Math.hypot(dMinX, dMinY));
  const uMinX = dMinX / lenMin;
  const uMinY = dMinY / lenMin;

  const dMaxX = maxCorner.x - light.x;
  const dMaxY = maxCorner.y - light.y;
  const lenMax = Math.max(1, Math.hypot(dMaxX, dMaxY));
  const uMaxX = dMaxX / lenMax;
  const uMaxY = dMaxY / lenMax;

  const farMin: Point2D = {
    x: minCorner.x + uMinX * reach,
    y: minCorner.y + uMinY * reach,
  };
  const farMax: Point2D = {
    x: maxCorner.x + uMaxX * reach,
    y: maxCorner.y + uMaxY * reach,
  };

  // Slightly flare outer edges by +/- 0.07 rad for soft penumbra feathering
  const penDirMin = rotateUnit(uMinX, uMinY, -0.075);
  const penDirMax = rotateUnit(uMaxX, uMaxY, 0.075);
  const penReach = reach * 1.14;

  const farPenMin: Point2D = {
    x: minCorner.x + penDirMin.x * penReach,
    y: minCorner.y + penDirMin.y * penReach,
  };
  const farPenMax: Point2D = {
    x: maxCorner.x + penDirMax.x * penReach,
    y: maxCorner.y + penDirMax.y * penReach,
  };

  return {
    umbra: [minCorner, maxCorner, farMax, farMin],
    penumbra: [minCorner, maxCorner, farPenMax, farPenMin],
    opacity,
  };
}

export function collectSpotlightShadows(
  lights: SpotlightSource[],
  occluders: Rect[],
  shadowReach = 155
): CastShadowPolygon[] {
  const shadows: CastShadowPolygon[] = [];
  for (let l = 0; l < lights.length; l++) {
    const light = lights[l];
    for (let o = 0; o < occluders.length; o++) {
      const poly = computeCastShadow(light, occluders[o], shadowReach);
      if (poly) shadows.push(poly);
    }
  }
  return shadows;
}
