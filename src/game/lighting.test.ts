import test from 'node:test';
import assert from 'node:assert/strict';
import { collectSpotlightShadows, computeCastShadow, type SpotlightSource } from './lighting';
import type { Rect } from './types';

test('Spotlight casts shadow strictly away from character behind a crate to the right', () => {
  const light: SpotlightSource = { x: 100, y: 500, radius: 260, maxOpacity: 0.4 };
  const crate: Rect = { x: 200, y: 460, w: 50, h: 80 };

  const shadow = computeCastShadow(light, crate, 150);
  assert.ok(shadow, 'Crate inside spotlight radius should cast a shadow');
  assert.ok(shadow.opacity > 0.1, 'Shadow opacity should be visible');

  // Projected far vertices must extend strictly to the right of the crate's left edge
  const farA = shadow.umbra[3];
  const farB = shadow.umbra[2];
  assert.ok(farA.x > crate.x + crate.w, 'Projected shadow vertex A should extend past crate to the right');
  assert.ok(farB.x > crate.x + crate.w, 'Projected shadow vertex B should extend past crate to the right');
});

test('Spotlight casts shadow to the left when character is to the right of an obstacle', () => {
  const light: SpotlightSource = { x: 320, y: 500, radius: 260, maxOpacity: 0.4 };
  const crate: Rect = { x: 200, y: 460, w: 50, h: 80 };

  const shadow = computeCastShadow(light, crate, 150);
  assert.ok(shadow, 'Crate on the left should cast a shadow');
  assert.ok(shadow.umbra[2].x < crate.x, 'Shadow should project leftward away from the character');
  assert.ok(shadow.umbra[3].x < crate.x, 'Shadow should project leftward away from the character');
});

test('Obstacles outside spotlight radius produce no shadows, and closer obstacles cast stronger shadows', () => {
  const light: SpotlightSource = { x: 100, y: 500, radius: 220, maxOpacity: 0.45 };
  const nearCrate: Rect = { x: 160, y: 470, w: 44, h: 70 };
  const midCrate: Rect = { x: 260, y: 470, w: 44, h: 70 };
  const farCrate: Rect = { x: 520, y: 470, w: 44, h: 70 };

  const nearShadow = computeCastShadow(light, nearCrate);
  const midShadow = computeCastShadow(light, midCrate);
  const farShadow = computeCastShadow(light, farCrate);

  assert.ok(nearShadow && midShadow);
  assert.equal(farShadow, null, 'Far obstacle outside radius must be culled');
  assert.ok(nearShadow.opacity > midShadow.opacity, 'Closer obstacle must cast stronger shadow than farther obstacle');

  const batch = collectSpotlightShadows([light], [nearCrate, midCrate, farCrate]);
  assert.equal(batch.length, 2);
});
