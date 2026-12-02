import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyWorldSnapshot,
  isValidHexToken,
  isValidRoomCode,
  normalizeRoomCode,
  parseClientMessage,
  serializeWorldSnapshot,
} from './netProtocol';
import { createWorld } from './physics';
import { getRoomPresence, RoomManager } from './roomManager';

test('Room creation, friend joining, reconnect token reclaim, and capacity guard work cleanly', () => {
  const mgr = new RoomManager();

  const hostRes = mgr.createRoom('phone-a', 1000);
  assert.equal(hostRes.ok, true);
  if (!hostRes.ok) return;

  assert.equal(hostRes.role, 'cody');
  assert.equal(hostRes.room.world.levelIndex, 0, 'Every room must start sequentially at Level 1');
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
  const host = mgr.createRoom('cody-phone', 1000);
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

test('Client message parser strictly validates untrusted payloads and rejects level skipping', () => {
  assert.equal(parseClientMessage(null), null);
  assert.equal(parseClientMessage({ type: 'unknown' }), null);
  assert.equal(parseClientMessage({ type: 'join_room', code: '!' }), null);
  assert.equal(parseClientMessage({ type: 'control', action: 'drop_table' }), null);
  assert.equal(parseClientMessage({ type: 'select_level', levelIndex: 10 }), null);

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

  assert.equal(isValidHexToken('0123456789abcdef0123456789abcdef'), true);
  assert.equal(isValidHexToken('not-valid!'), false);
});

test('Custom player names persist across sequential level progression and WhatsApp-switch grace window', () => {
  const mgr = new RoomManager();
  const host = mgr.createRoom('hp-1', 1000, '  Raka\u0007   Pro  ');
  assert.equal(host.ok, true);
  if (!host.ok) return;

  assert.equal(host.room.world.levelIndex, 0);
  assert.equal(host.playerNames.cody, 'Raka Pro');

  const friend = mgr.joinRoom('hp-2', host.room.code, undefined, 1050, 'Siti Cantik Banget Sekali');
  assert.equal(friend.ok, true);
  if (!friend.ok) return;

  // Name capped at 16 characters
  assert.equal(friend.playerNames.may.length, 16);
  assert.equal(friend.room.world.playerNames.cody, 'Raka Pro');
  assert.equal(friend.room.world.playerNames.may, 'Siti Cantik Bang');

  // Live rename inside lobby
  const renamed = mgr.setClientName('hp-2', 'Dina', 1100);
  assert.ok(renamed);
  assert.equal(renamed.world.playerNames.may, 'Dina');

  // Start -> complete Level 1 -> advance sequentially to Level 2
  mgr.handleControl('hp-1', 'start', 1200);
  host.room.phase = 'levelclear';
  const next = mgr.handleControl('hp-1', 'next_level', 1300);
  assert.ok(next);
  assert.equal(next.world.levelIndex, 1, 'next_level advances sequentially from Level 1 to Level 2');
  assert.equal(next.phase, 'playing');
  assert.deepEqual(next.world.playerNames, { cody: 'Raka Pro', may: 'Dina' });

  // Snapshot round-trip preserves custom names and Level 2
  const snap = serializeWorldSnapshot(next.world);
  const clientWorld = createWorld(0);
  const synced = applyWorldSnapshot(clientWorld, snap);
  assert.equal(synced.levelIndex, 1);
  assert.deepEqual(synced.playerNames, { cody: 'Raka Pro', may: 'Dina' });

  // Both phones switch to WhatsApp for 5 minutes -> room must stay alive for reclaim!
  mgr.detachClient('hp-1', 2000);
  mgr.detachClient('hp-2', 2000);
  mgr.pruneStaleRooms(2000 + 5 * 60 * 1000);
  const hostReclaim = mgr.joinRoom('hp-1-back', host.room.code, host.reconnectToken, 2000 + 5 * 60 * 1000 + 10);
  assert.equal(hostReclaim.ok, true, 'Room should survive 5-minute mobile background pause');

  // After 11 minutes empty, room is cleaned up
  mgr.detachClient('hp-1-back', 400_000);
  mgr.pruneStaleRooms(400_000 + 11 * 60 * 1000);
  const expiredJoin = mgr.joinRoom('hp-late', host.room.code, undefined, 400_000 + 11 * 60 * 1000 + 10);
  assert.equal(expiredJoin.ok, false);
});

test('listWaitingRooms exposes newly created room codes for HP 2 automatically and hides full rooms', () => {
  const mgr = new RoomManager();
  assert.deepEqual(mgr.listWaitingRooms(), []);

  const room1 = mgr.createRoom('hp1-a', 1000, 'Andi');
  const room2 = mgr.createRoom('hp1-b', 2000, 'Budi');
  assert.equal(room1.ok, true);
  assert.equal(room2.ok, true);
  if (!room1.ok || !room2.ok) return;

  const openBeforeJoin = mgr.listWaitingRooms();
  assert.equal(openBeforeJoin.length, 2);
  assert.equal(openBeforeJoin[0].code, room2.room.code, 'Newest waiting room should appear first for HP 2');
  assert.equal(openBeforeJoin[0].hostName, 'Budi');
  assert.equal(openBeforeJoin[1].code, room1.room.code);
  assert.equal('reconnectToken' in openBeforeJoin[0], false, 'Public lobby list must never expose tokens');

  // Once HP 2 joins room2, room2 disappears from open waiting list
  const joined = mgr.joinRoom('hp2-b', room2.room.code, undefined, 2500, 'Sari');
  assert.equal(joined.ok, true);

  const openAfterJoin = mgr.listWaitingRooms();
  assert.equal(openAfterJoin.length, 1);
  assert.equal(openAfterJoin[0].code, room1.room.code);
});

