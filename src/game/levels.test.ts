import assert from 'node:assert/strict';
import test from 'node:test';
import { CHAPTERS, LEVELS, TOTAL_LEVELS, WORLD_HEIGHT, WORLD_WIDTH } from './levels.ts';
import { createEmptyInput, createWorld, stepWorld } from './physics.ts';

test('Game contains exactly 100 valid co-op levels across 10 chapters with sound geometry and links', () => {
  assert.equal(TOTAL_LEVELS, 100);
  assert.equal(LEVELS.length, 100);
  assert.equal(CHAPTERS.length, 10);

  for (let i = 0; i < LEVELS.length; i++) {
    const lv = LEVELS[i];
    assert.equal(lv.index, i, `Level ${i + 1} index mismatch`);
    assert.ok(lv.name.length > 0, `Level ${i + 1} missing name`);
    assert.ok(lv.subtitle.length > 0, `Level ${i + 1} missing subtitle`);

    const woodWalls = lv.platforms.filter((p) => p.kind === 'wood_wall');
    assert.ok(woodWalls.length >= 1, `Level ${i + 1} needs at least one wood_wall`);
    assert.ok(lv.crackedBlocks.length >= 1, `Level ${i + 1} needs at least one cracked block`);
    assert.ok(lv.buttons.length >= 1, `Level ${i + 1} needs at least one button`);
    assert.ok(lv.bridges.length >= 1, `Level ${i + 1} needs at least one bridge`);

    const buttonIds = new Set(lv.buttons.map((b) => b.id));
    for (const br of lv.bridges) {
      assert.ok(br.linkedButtonIds.length >= 1, `Level ${i + 1} bridge ${br.id} has no linked buttons`);
      for (const bid of br.linkedButtonIds) {
        assert.ok(buttonIds.has(bid), `Level ${i + 1} bridge ${br.id} references unknown button ${bid}`);
      }
    }

    assert.ok(lv.exit.x >= 0 && lv.exit.x + lv.exit.w <= WORLD_WIDTH, `Level ${i + 1} exit out of X bounds`);
    assert.ok(lv.exit.y - lv.exit.h >= 0 && lv.exit.y <= WORLD_HEIGHT, `Level ${i + 1} exit out of Y bounds`);
  }
});

test('All 100 levels survive 2 seconds idle physics cleanly with zero respawns and both players grounded', () => {
  const idle = createEmptyInput();
  for (let i = 0; i < LEVELS.length; i++) {
    const world = createWorld(i, undefined, { cody: 'Rafi', may: 'Nadia' });
    assert.equal(world.playerNames.cody, 'Rafi');
    assert.equal(world.playerNames.may, 'Nadia');

    for (let tick = 0; tick < 120; tick++) {
      stepWorld(world, idle, 1 / 60);
    }

    assert.equal(world.stats.respawns, 0, `Level ${i + 1} (${world.levelName}) caused idle respawn!`);
    assert.equal(world.cody.onGround, true, `Level ${i + 1} Cody not grounded on spawn`);
    assert.equal(world.may.onGround, true, `Level ${i + 1} May not grounded on spawn`);
    assert.equal(world.levelCompleted, false, `Level ${i + 1} auto-completed on spawn`);
  }
});
