import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWorldSnapshot,
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
  serializeWorldSnapshot,
} from './netProtocol';
import { createWorld } from './physics';
import { getRoomPresence, RoomManager } from './roomManager';

test('Room creation, friend joining, reconnect token reclaim, and capacity guard work cleanly', () => {
  const mgr = new RoomManager();

  const hostRes = mgr.createRoom('phone-a', 0, 1000);
  assert.equal(hostRes.ok, true);
  if (!hostRes.ok) return;

  assert.equal(hostRes.role, 'cody');
  assert.equal(isValidRoomCode(hostRes.room.code), true);
  assert.deepEqual(hostRes.players, { cody: true, may: false });

  // Friend joins with lowercase / spaced code -> normalized and assigned May
  const friendRes = mgr.joinRoom('phone-b', ` ${hostRes.room.code.toLowerCase()} `, undefined, 1100);
  assert.equal(friendRes.ok, true);
  if (!friendRes.ok) return;
  assert.equal(friendRes.role, 'may');
  assert.deepEqual(friendRes.players, { cody: true, may: true });

  // Third phone rejected when room is full
  const thirdRes = mgr.joinRoom('phone-c', hostRes.room.code, undefined, 1200);
  assert.equal(thirdRes.ok, false);
  if (!thirdRes.ok) {
    assert.equal(thirdRes.errorCode, 'ROOM_FULL');
  }

  // Friend disconnects and reconnects with reconnectToken -> reclaims May seat
  mgr.detachClient('phone-b', 1300);
  assert.deepEqual(getRoomPresence(hostRes.room), { cody: true, may: false });

  const reclaim = mgr.joinRoom('phone-b-reconnected', hostRes.room.code, friendRes.reconnectToken, 1400);
  assert.equal(reclaim.ok, true);
  if (!reclaim.ok) return;
  assert.equal(reclaim.role, 'may');
  assert.deepEqual(reclaim.players, { cody: true, may: true });
});

test('Server-authoritative room simulation steps Cody and May independently from two phones and syncs snapshot cleanly', () => {
  const mgr = new RoomManager();
  const host = mgr.createRoom('cody-phone', 0, 1000);
  assert.equal(host.ok, true);
  if (!host.ok) return;
  const friend = mgr.joinRoom('may-phone', host.room.code, undefined, 1050);
  assert.equal(friend.ok, true);

  // Start match
  const started = mgr.handleControl('cody-phone', 'start', 1100);
  assert.ok(started);
  assert.equal(started.phase, 'playing');

  const initialCodyX = started.world.cody.x;
  const initialMayX = started.world.may.x;

  // Cody fires a nail while May runs right
  mgr.setClientInput('cody-phone', { left: false, right: false, jump: false, action: true }, 1120);
  mgr.setClientInput('may-phone', { left: false, right: true, jump: false, action: false }, 1120);

  const collectedSounds: string[] = [];
  let sawActiveNail = false;
  for (let i = 0; i < 20; i++) {
    const { sounds } = mgr.tickRoom(started, 1 / 60);
    collectedSounds.push(...sounds);
    if (started.world.nails.length >= 1) {
      sawActiveNail = true;
    }
    if (i === 1) {
      // Release Cody's tap button after 1 tick
      mgr.setClientInput('cody-phone', { left: false, right: false, jump: false, action: false }, 1150);
    }
  }

  assert.equal(started.world.cody.x, initialCodyX, 'Cody should stay stationary while firing');
  assert.ok(started.world.may.x > initialMayX + 40, 'May should advance rightward from phone-b input');
  assert.equal(sawActiveNail, true, 'Cody phone tap should spawn an authoritative nail');
  assert.equal(started.world.stats.nailsFired, 1, 'Authoritative stats should record nail fired');
  assert.ok(collectedSounds.includes('nail_shoot'), 'Sound events should broadcast to clients');

  // Verify snapshot serialization & client application round-trips state accurately
  const snap = serializeWorldSnapshot(started.world);
  const clientWorld = createWorld(0);
  const synced = applyWorldSnapshot(clientWorld, snap);
  assert.equal(synced.may.x, started.world.may.x);
  assert.equal(synced.nails.length, started.world.nails.length);
  assert.equal(synced.stats.nailsFired, started.world.stats.nailsFired);
});

test('Client message parser strictly validates untrusted WebSocket payloads', () => {
  assert.equal(parseClientMessage(null), null);
  assert.equal(parseClientMessage({ type: 'unknown' }), null);
  assert.equal(parseClientMessage({ type: 'join_room', code: '!' }), null);
  assert.equal(parseClientMessage({ type: 'control', action: 'drop_table' }), null);

  const validJoin = parseClientMessage({ type: 'join_room', code: 'k7m4p' });
  assert.deepEqual(validJoin, {
    type: 'join_room',
    code: 'K7M4P',
    reconnectToken: undefined,
    name: undefined,
  });
  assert.equal(normalizeRoomCode(' ab-39z! '), 'AB39Z');

  const validCtrl = parseClientMessage({ type: 'control', action: 'restart' });
  assert.deepEqual(validCtrl, { type: 'control', action: 'restart' });

  const validLevel100 = parseClientMessage({ type: 'select_level', levelIndex: 99 });
  assert.deepEqual(validLevel100, { type: 'select_level', levelIndex: 99 });
  assert.equal(parseClientMessage({ type: 'select_level', levelIndex: 100 }), null);
  assert.equal(parseClientMessage({ type: 'select_level', levelIndex: -1 }), null);
});

test('Custom player names and 100-level selection sync cleanly across both online phones', () => {
  const mgr = new RoomManager();
  const host = mgr.createRoom('hp-1', 99, 1000, '  Raka\u0007   Pro  ');
  assert.equal(host.ok, true);
  if (!host.ok) return;

  assert.equal(host.room.world.levelIndex, 99);
  assert.equal(host.playerNames.cody, 'Raka Pro');

  const friend = mgr.joinRoom('hp-2', host.room.code, undefined, 1050, 'Siti Cantik Banget Sekali');
  assert.equal(friend.ok, true);
  if (!friend.ok) return;

  // Name capped at 16 characters
  assert.equal(friend.playerNames.may.length, 16);
  assert.equal(friend.room.world.playerNames.cody, 'Raka Pro');
  assert.equal(friend.room.world.playerNames.may, 'Siti Cantik Bang');

  // Live rename inside lobby + switching to level 45 (index 44)
  const renamed = mgr.setClientName('hp-2', 'Dina', 1100);
  assert.ok(renamed);
  assert.equal(renamed.world.playerNames.may, 'Dina');

  const switched = mgr.selectLevel('hp-1', 44, 1150);
  assert.ok(switched);
  assert.equal(switched.world.levelIndex, 44);
  assert.equal(switched.world.playerNames.cody, 'Raka Pro');
  assert.equal(switched.world.playerNames.may, 'Dina');

  // Snapshot round-trip preserves custom names and level 45
  const snap = serializeWorldSnapshot(switched.world);
  const clientWorld = createWorld(0);
  const synced = applyWorldSnapshot(clientWorld, snap);
  assert.equal(synced.levelIndex, 44);
  assert.deepEqual(synced.playerNames, { cody: 'Raka Pro', may: 'Dina' });
});

