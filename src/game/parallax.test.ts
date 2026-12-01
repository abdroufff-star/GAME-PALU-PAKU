import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCoopFocus,
  computeParallaxLayers,
  PARALLAX_BOUNDS,
} from './parallax';

test('Centered players produce zero parallax offset on all workshop layers', () => {
  const layers = computeParallaxLayers(640, 360, 1280, 720);
  assert.equal(layers.farWall.x, 0);
  assert.equal(layers.farWall.y, 0);
  assert.equal(layers.pegboard.x, 0);
  assert.equal(layers.tools.x, 0);
  assert.equal(layers.lamps.x, 0);
});

test('Moving right shifts all background layers left with strictly increasing depth speed', () => {
  const focus = computeCoopFocus(1080, 220, 1140, 240, 1280, 720);
  const layers = computeParallaxLayers(focus.focusX, focus.focusY, 1280, 720);

  // Moving right => negative X scroll; moving up => positive Y scroll
  assert.ok(layers.farWall.x < 0);
  assert.ok(layers.pegboard.x < layers.farWall.x);
  assert.ok(layers.tools.x < layers.pegboard.x);
  assert.ok(layers.lamps.x < layers.tools.x);

  assert.ok(layers.farWall.y > 0);
  assert.ok(layers.pegboard.y > layers.farWall.y);
  assert.ok(layers.tools.y > layers.pegboard.y);
  assert.ok(layers.lamps.y > layers.tools.y);
});

test('Parallax offsets remain clamped within safe offscreen padding bounds', () => {
  const layers = computeParallaxLayers(4000, -2000, 1280, 720);
  assert.ok(Math.abs(layers.farWall.x) <= PARALLAX_BOUNDS.farWallX);
  assert.ok(Math.abs(layers.farWall.y) <= PARALLAX_BOUNDS.farWallY);
  assert.ok(Math.abs(layers.pegboard.x) <= PARALLAX_BOUNDS.pegboardX);
  assert.ok(Math.abs(layers.tools.x) <= PARALLAX_BOUNDS.toolsX);
  assert.ok(Math.abs(layers.lamps.x) <= PARALLAX_BOUNDS.lampsX);
});
