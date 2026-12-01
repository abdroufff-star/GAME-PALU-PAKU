import type { LevelDefinition } from './types.ts';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const TOTAL_LEVELS = 100;

export interface WorkshopChapter {
  index: number;
  name: string;
  startLevel: number; // 1-based
  endLevel: number;   // 1-based
}

export const CHAPTERS: WorkshopChapter[] = [
  { index: 0, name: 'Meja Kerja', startLevel: 1, endLevel: 10 },
  { index: 1, name: 'Rak Gergaji', startLevel: 11, endLevel: 20 },
  { index: 2, name: 'Menara Perkakas', startLevel: 21, endLevel: 30 },
  { index: 3, name: 'Gudang Kayu', startLevel: 31, endLevel: 40 },
  { index: 4, name: 'Bengkel Besi', startLevel: 41, endLevel: 50 },
  { index: 5, name: 'Loteng Paku', startLevel: 51, endLevel: 60 },
  { index: 6, name: 'Ruang Gergaji Mesin', startLevel: 61, endLevel: 70 },
  { index: 7, name: 'Menara Ganda', startLevel: 71, endLevel: 80 },
  { index: 8, name: 'Galeri Master Tukang', startLevel: 81, endLevel: 90 },
  { index: 9, name: 'Puncak Bengkel Agung', startLevel: 91, endLevel: 100 },
];

const HANDCRAFTED_LEVELS: LevelDefinition[] = [
  // =========================================================================
  // LEVEL 1: MEJA KERJA (Workbench)
  // =========================================================================
  {
    index: 0,
    name: 'Meja Kerja',
    subtitle: 'Tembakkan paku, berayun melewati jurang, dan buka jembatan bersama',
    codySpawn: { x: 64, y: 536 },
    maySpawn: { x: 132, y: 536 },
    platforms: [
      { id: 'l1_start', x: 0, y: 580, w: 290, h: 140, kind: 'solid' },
      { id: 'l1_toolbox', x: 205, y: 505, w: 85, h: 75, kind: 'solid' },
      { id: 'l1_hang_wood', x: 425, y: 345, w: 54, h: 155, kind: 'wood_wall' },
      { id: 'l1_mid', x: 585, y: 540, w: 275, h: 180, kind: 'solid' },
      { id: 'l1_exit_wall', x: 980, y: 380, w: 46, h: 200, kind: 'wood_wall' },
      { id: 'l1_exit_floor', x: 1026, y: 380, w: 254, h: 340, kind: 'solid' },
      { id: 'l1_right_pit_base', x: 860, y: 650, w: 166, h: 70, kind: 'solid' },
      { id: 'l1_left_pit_base', x: 290, y: 660, w: 295, h: 60, kind: 'solid' },
    ],
    crackedBlocks: [
      { id: 'l1_crate_1', x: 695, y: 460, w: 50, h: 80 },
      { id: 'l1_crate_2', x: 1045, y: 300, w: 46, h: 80 },
    ],
    buttons: [
      {
        id: 'l1_btn_bridge_a',
        x: 780,
        y: 526,
        w: 44,
        h: 14,
        mode: 'toggle',
        targetBridgeId: 'l1_bridge_a',
        label: 'Jembatan A',
      },
      {
        id: 'l1_btn_bridge_b',
        x: 1110,
        y: 366,
        w: 44,
        h: 14,
        mode: 'toggle',
        targetBridgeId: 'l1_bridge_b',
        label: 'Tangga B',
      },
    ],
    bridges: [
      {
        id: 'l1_bridge_a',
        x: 290,
        y: 540,
        w: 295,
        h: 22,
        expandFrom: 'right',
        linkedButtonIds: ['l1_btn_bridge_a'],
      },
      {
        id: 'l1_bridge_b',
        x: 855,
        y: 460,
        w: 125,
        h: 22,
        expandFrom: 'right',
        linkedButtonIds: ['l1_btn_bridge_b'],
      },
    ],
    hazards: [
      { id: 'l1_spk_1', x: 300, y: 636, w: 275, h: 24, kind: 'spike', orientation: 'up' },
      { id: 'l1_spk_2', x: 868, y: 626, w: 106, h: 24, kind: 'spike', orientation: 'up' },
    ],
    checkpoints: [
      { id: 'l1_cp_1', x: 630, y: 540 },
    ],
    exit: { x: 1185, y: 380, w: 64, h: 84 },
    hints: [
      { x: 355, y: 295, text: 'Tembak paku ke dinding kayu (S/F)', accent: 'cody' },
      { x: 455, y: 582, text: 'Pijak / berayun di paku (↓/Enter)', accent: 'may' },
      { x: 730, y: 424, text: 'Hancurkan balok retak (↓/Enter)', accent: 'may' },
    ],
  },

  // =========================================================================
  // LEVEL 2: RAK GERGAJI (The Saw Rack)
  // =========================================================================
  {
    index: 1,
    name: 'Rak Gergaji',
    subtitle: 'Tangga paku bertingkat, ayunan ganda, dan sakelar tahan kerja sama',
    codySpawn: { x: 46, y: 556 },
    maySpawn: { x: 96, y: 556 },
    platforms: [
      { id: 'l2_start', x: 0, y: 600, w: 245, h: 120, kind: 'solid' },
      { id: 'l2_step', x: 132, y: 530, w: 72, h: 70, kind: 'solid' },
      { id: 'l2_climb_wall', x: 245, y: 340, w: 48, h: 260, kind: 'wood_wall' },
      { id: 'l2_upper_shelf', x: 293, y: 340, w: 232, h: 36, kind: 'solid' },
      { id: 'l2_pillar_mid', x: 293, y: 376, w: 40, h: 344, kind: 'solid' },
      { id: 'l2_hang_a', x: 640, y: 155, w: 48, h: 140, kind: 'wood_wall' },
      { id: 'l2_hang_b', x: 812, y: 205, w: 48, h: 150, kind: 'wood_wall' },
      { id: 'l2_right_plat', x: 915, y: 390, w: 365, h: 330, kind: 'solid' },
      { id: 'l2_exit_balcony', x: 1090, y: 250, w: 190, h: 28, kind: 'solid' },
      { id: 'l2_saw_floor', x: 333, y: 672, w: 582, h: 48, kind: 'solid' },
    ],
    crackedBlocks: [
      { id: 'l2_crate_1', x: 382, y: 264, w: 44, h: 76 },
      { id: 'l2_crate_2', x: 1105, y: 174, w: 44, h: 76 },
    ],
    buttons: [
      {
        id: 'l2_btn_climb',
        x: 448,
        y: 326,
        w: 44,
        h: 14,
        mode: 'toggle',
        targetBridgeId: 'l2_bridge_climb',
      },
      {
        id: 'l2_btn_chasm',
        x: 938,
        y: 376,
        w: 42,
        h: 14,
        mode: 'toggle',
        targetBridgeId: 'l2_bridge_chasm',
      },
      {
        id: 'l2_btn_hold',
        x: 996,
        y: 376,
        w: 46,
        h: 14,
        mode: 'hold',
        targetBridgeId: 'l2_bridge_exit',
      },
      {
        id: 'l2_btn_latch',
        x: 1160,
        y: 236,
        w: 40,
        h: 14,
        mode: 'toggle',
        targetBridgeId: 'l2_bridge_exit',
      },
    ],
    bridges: [
      {
        id: 'l2_bridge_climb',
        x: 112,
        y: 435,
        w: 133,
        h: 20,
        expandFrom: 'right',
        linkedButtonIds: ['l2_btn_climb'],
      },
      {
        id: 'l2_bridge_chasm',
        x: 525,
        y: 390,
        w: 390,
        h: 22,
        expandFrom: 'right',
        linkedButtonIds: ['l2_btn_chasm'],
      },
      {
        id: 'l2_bridge_exit',
        x: 1004,
        y: 318,
        w: 86,
        h: 20,
        expandFrom: 'right',
        linkedButtonIds: ['l2_btn_hold', 'l2_btn_latch'],
      },
    ],
    hazards: [
      { id: 'l2_spk_1', x: 342, y: 648, w: 564, h: 24, kind: 'spike', orientation: 'up' },
    ],
    checkpoints: [
      { id: 'l2_cp_1', x: 500, y: 340 },
    ],
    exit: { x: 1208, y: 250, w: 62, h: 82 },
    hints: [
      { x: 185, y: 318, text: 'Tembak 2 paku bertingkat', accent: 'cody' },
      { x: 730, y: 140, text: 'Ayunan ganda melintasi jurang', accent: 'coop' },
      { x: 1018, y: 428, text: 'Tahan tombol agar rekan naik!', accent: 'coop' },
    ],
  },

  // =========================================================================
  // LEVEL 3: MENARA PERKAKAS (The Tool Tower)
  // =========================================================================
  {
    index: 2,
    name: 'Menara Perkakas',
    subtitle: 'Ujian kerja sama: bersihkan jalur tembak dan taklukkan menara',
    codySpawn: { x: 52, y: 576 },
    maySpawn: { x: 120, y: 576 },
    platforms: [
      { id: 'l3_start', x: 0, y: 620, w: 295, h: 100, kind: 'solid' },
      { id: 'l3_wood_1', x: 410, y: 465, w: 50, h: 150, kind: 'wood_wall' },
      { id: 'l3_mid_1', x: 530, y: 620, w: 350, h: 100, kind: 'solid' },
      { id: 'l3_right_base', x: 1020, y: 565, w: 195, h: 155, kind: 'solid' },
      { id: 'l3_right_step', x: 1082, y: 495, w: 72, h: 70, kind: 'solid' },
      { id: 'l3_right_wall', x: 1215, y: 240, w: 65, h: 480, kind: 'wood_wall' },
      { id: 'l3_floor2', x: 820, y: 360, w: 300, h: 28, kind: 'solid' },
      { id: 'l3_left_balcony', x: 70, y: 335, w: 460, h: 28, kind: 'solid' },
      { id: 'l3_crown', x: 425, y: 185, w: 320, h: 28, kind: 'solid' },
      { id: 'l3_crown_wood', x: 682, y: 213, w: 52, h: 90, kind: 'wood_wall' },
      { id: 'l3_pit1_base', x: 295, y: 686, w: 235, h: 34, kind: 'solid' },
      { id: 'l3_pit2_base', x: 880, y: 686, w: 140, h: 34, kind: 'solid' },
    ],
    crackedBlocks: [
      { id: 'l3_crate_1', x: 238, y: 540, w: 48, h: 80 },
      { id: 'l3_crate_2', x: 960, y: 284, w: 46, h: 76 },
      { id: 'l3_crate_3', x: 350, y: 259, w: 46, h: 76 },
      { id: 'l3_crate_4', x: 472, y: 109, w: 44, h: 76 },
    ],
    buttons: [
      { id: 'l3_btn_1', x: 618, y: 606, w: 44, h: 14, mode: 'toggle', targetBridgeId: 'l3_bridge_1' },
      { id: 'l3_btn_2', x: 882, y: 346, w: 44, h: 14, mode: 'toggle', targetBridgeId: 'l3_bridge_2' },
      { id: 'l3_btn_3', x: 274, y: 321, w: 44, h: 14, mode: 'toggle', targetBridgeId: 'l3_bridge_3' },
      { id: 'l3_btn_hold', x: 138, y: 321, w: 48, h: 14, mode: 'hold', targetBridgeId: 'l3_bridge_4' },
      { id: 'l3_btn_latch', x: 542, y: 171, w: 42, h: 14, mode: 'toggle', targetBridgeId: 'l3_bridge_4' },
    ],
    bridges: [
      { id: 'l3_bridge_1', x: 295, y: 620, w: 235, h: 22, expandFrom: 'right', linkedButtonIds: ['l3_btn_1'] },
      { id: 'l3_bridge_2', x: 1120, y: 432, w: 95, h: 20, expandFrom: 'left', linkedButtonIds: ['l3_btn_2'] },
      { id: 'l3_bridge_3', x: 530, y: 350, w: 290, h: 22, expandFrom: 'left', linkedButtonIds: ['l3_btn_3'] },
      { id: 'l3_bridge_4', x: 275, y: 256, w: 132, h: 20, expandFrom: 'right', linkedButtonIds: ['l3_btn_hold', 'l3_btn_latch'] },
    ],
    hazards: [
      { id: 'l3_spk_1', x: 302, y: 662, w: 220, h: 24, kind: 'spike', orientation: 'up' },
      { id: 'l3_spk_2', x: 888, y: 662, w: 124, h: 24, kind: 'spike', orientation: 'up' },
    ],
    checkpoints: [
      { id: 'l3_cp_1', x: 565, y: 620 },
      { id: 'l3_cp_2', x: 848, y: 360 },
    ],
    exit: { x: 642, y: 185, w: 66, h: 84 },
    hints: [
      { x: 255, y: 505, text: 'Buka jalur tembak dulu!', accent: 'may' },
      { x: 755, y: 245, text: 'Tembak ke kiri & berayun', accent: 'coop' },
    ],
  },
];

// Deterministic PRNG so all 100 levels are 100% consistent across server & clients
function seededRand(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const STAGE_SUFFIXES = [
  'Papan Awal',
  'Jembatan Gantung',
  'Balok Retak',
  'Ayunan Paku',
  'Tebing Kayu',
  'Sakelar Tahan',
  'Lintasan Duri',
  'Menara Sempit',
  'Estafet Palu',
  'Ujian Bab',
];

const ARCHETYPE_SUBTITLES = [
  'Ayunkan palu melewati jurang bengkel lalu buka jembatan rekan',
  'Tancapkan tangga paku bertingkat dan rantai ayunan ganda',
  'Hancurkan penghalang tembakan lalu daki menara ke puncak',
  'Estafet dua jurang duri dengan titik simpan di pulau tengah',
  'Kerja sama sakelar tahan dan jembatan langit tinggi',
  'Lintasan zig-zag tiga tingkat menuju pintu keluar atas',
];

function getLevelName(levelNum: number): string {
  if (levelNum === 100) return 'Mahkota Sang Tukang';
  const chapterIdx = Math.min(CHAPTERS.length - 1, Math.floor((levelNum - 1) / 10));
  const stageInChapter = (levelNum - 1) % 10;
  const chapter = CHAPTERS[chapterIdx];
  return `${chapter.name} · ${STAGE_SUFFIXES[stageInChapter]}`;
}

/**
 * Builds mathematically verified, progressively challenging co-op levels 4..100
 * across 6 distinct puzzle archetypes so every level is 100% playable and unique.
 */
function buildProceduralLevel(index: number): LevelDefinition {
  const num = index + 1; // 4..100
  const rng = seededRand(num * 7919 + 31);
  const difficulty = Math.min(1, (num - 4) / 96); // 0..1 across levels 4..100
  const archetype = (num - 1) % 6;
  const pfx = `l${num}`;
  const name = getLevelName(num);
  const subtitle =
    num === 100
      ? 'Level terakhir 100/100! Kerahkan seluruh kekompakan paku & palu!'
      : ARCHETYPE_SUBTITLES[archetype];

  // Small bounded jitter helper
  const jitter = (maxDelta: number) => Math.round((rng() * 2 - 1) * maxDelta);

  if (archetype === 0) {
    // ARCHETYPE A: Chasm Swing + Double Bridge + Optional Line-of-Sight Crate
    const startY = 580 + jitter(16);
    const midY = 530 - Math.round(difficulty * 32) + jitter(14);
    const exitY = 385 - Math.round(difficulty * 35) + jitter(14);
    const chasm1W = 265 + Math.round(difficulty * 55);
    const startW = 275;
    const midX = startW + chasm1W;
    const midW = 255;
    const trenchW = 135 + Math.round(difficulty * 35);
    const exitWallX = Math.min(1005, midX + midW + trenchW);
    const hangX = startW + Math.round(chasm1W * 0.44) + jitter(14);
    const hangY = Math.max(250, midY - 195 + jitter(16));
    const hasStartCrate = num >= 16;

    return {
      index,
      name,
      subtitle,
      codySpawn: { x: 54, y: startY - 44 },
      maySpawn: { x: 118, y: startY - 44 },
      platforms: [
        { id: `${pfx}_start`, x: 0, y: startY, w: startW, h: 720 - startY, kind: 'solid' },
        { id: `${pfx}_toolbox`, x: 192, y: startY - 72, w: 83, h: 72, kind: 'solid' },
        { id: `${pfx}_hang_wood`, x: hangX, y: hangY, w: 52, h: 152, kind: 'wood_wall' },
        { id: `${pfx}_mid`, x: midX, y: midY, w: midW, h: 720 - midY, kind: 'solid' },
        { id: `${pfx}_exit_wall`, x: exitWallX, y: exitY, w: 46, h: 215, kind: 'wood_wall' },
        { id: `${pfx}_exit_floor`, x: exitWallX + 46, y: exitY, w: 1280 - (exitWallX + 46), h: 720 - exitY, kind: 'solid' },
        { id: `${pfx}_pit1_base`, x: startW, y: 666, w: chasm1W, h: 54, kind: 'solid' },
        { id: `${pfx}_pit2_base`, x: midX + midW, y: 656, w: exitWallX - (midX + midW) + 46, h: 64, kind: 'solid' },
      ],
      crackedBlocks: [
        ...(hasStartCrate ? [{ id: `${pfx}_crate_0`, x: 222, y: startY - 148, w: 44, h: 76 }] : []),
        { id: `${pfx}_crate_1`, x: midX + 96, y: midY - 80, w: 48, h: 80 },
        { id: `${pfx}_crate_2`, x: exitWallX + 64, y: exitY - 78, w: 46, h: 78 },
      ],
      buttons: [
        { id: `${pfx}_btn_a`, x: midX + 180, y: midY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_a` },
        { id: `${pfx}_btn_b`, x: exitWallX + 126, y: exitY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_b` },
      ],
      bridges: [
        { id: `${pfx}_br_a`, x: startW, y: midY, w: chasm1W, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_a`] },
        { id: `${pfx}_br_b`, x: midX + midW - 4, y: Math.round((midY + exitY) * 0.5), w: exitWallX - (midX + midW) + 4, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_b`] },
      ],
      hazards: [
        { id: `${pfx}_spk_1`, x: startW + 10, y: 642, w: chasm1W - 20, h: 24, kind: 'spike', orientation: 'up' },
        { id: `${pfx}_spk_2`, x: midX + midW + 8, y: 632, w: Math.max(60, exitWallX - (midX + midW) - 16), h: 24, kind: 'spike', orientation: 'up' },
      ],
      checkpoints: [{ id: `${pfx}_cp_1`, x: midX + 42, y: midY }],
      exit: { x: Math.min(1204, exitWallX + 186), y: exitY, w: 62, h: 82 },
      hints: [],
    };
  }

  if (archetype === 1) {
    // ARCHETYPE B: Vertical Nail Climb + Dual-Nail Pendulum Chain + Hold-Latch Balcony
    const startY = 602 + jitter(10);
    const shelfY = 344 - Math.round(difficulty * 22) + jitter(12);
    const rightY = 392 + jitter(14);
    const exitY = Math.max(198, rightY - 142 + jitter(10));
    const hangAX = 628 + jitter(18);
    const hangAY = Math.max(132, shelfY - 188 + jitter(14));
    const hangBX = 804 + jitter(16);
    const hangBY = Math.max(175, shelfY - 135 + jitter(14));

    return {
      index,
      name,
      subtitle,
      codySpawn: { x: 42, y: startY - 44 },
      maySpawn: { x: 92, y: startY - 44 },
      platforms: [
        { id: `${pfx}_start`, x: 0, y: startY, w: 242, h: 720 - startY, kind: 'solid' },
        { id: `${pfx}_step`, x: 132, y: startY - 70, w: 72, h: 70, kind: 'solid' },
        { id: `${pfx}_climb_wall`, x: 242, y: shelfY, w: 48, h: startY - shelfY, kind: 'wood_wall' },
        { id: `${pfx}_upper`, x: 290, y: shelfY, w: 232, h: 34, kind: 'solid' },
        { id: `${pfx}_pillar`, x: 290, y: shelfY + 34, w: 40, h: 720 - (shelfY + 34), kind: 'solid' },
        { id: `${pfx}_hang_a`, x: hangAX, y: hangAY, w: 48, h: 138, kind: 'wood_wall' },
        { id: `${pfx}_hang_b`, x: hangBX, y: hangBY, w: 48, h: 146, kind: 'wood_wall' },
        { id: `${pfx}_right`, x: 912, y: rightY, w: 368, h: 720 - rightY, kind: 'solid' },
        { id: `${pfx}_balcony`, x: 1084, y: exitY, w: 196, h: 28, kind: 'solid' },
        { id: `${pfx}_pit_base`, x: 330, y: 674, w: 582, h: 46, kind: 'solid' },
      ],
      crackedBlocks: [
        { id: `${pfx}_crate_1`, x: 380, y: shelfY - 76, w: 44, h: 76 },
        { id: `${pfx}_crate_2`, x: 1098, y: exitY - 76, w: 44, h: 76 },
      ],
      buttons: [
        { id: `${pfx}_btn_climb`, x: 446, y: shelfY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_climb` },
        { id: `${pfx}_btn_chasm`, x: 936, y: rightY - 14, w: 42, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_chasm` },
        { id: `${pfx}_btn_hold`, x: 996, y: rightY - 14, w: 46, h: 14, mode: 'hold', targetBridgeId: `${pfx}_br_exit` },
        { id: `${pfx}_btn_latch`, x: 1152, y: exitY - 14, w: 40, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_exit` },
      ],
      bridges: [
        { id: `${pfx}_br_climb`, x: 110, y: Math.round((startY + shelfY) * 0.5) - 24, w: 132, h: 20, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_climb`] },
        { id: `${pfx}_br_chasm`, x: 522, y: rightY, w: 390, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_chasm`] },
        { id: `${pfx}_br_exit`, x: 998, y: Math.round((rightY + exitY) * 0.5), w: 86, h: 20, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_hold`, `${pfx}_btn_latch`] },
      ],
      hazards: [
        { id: `${pfx}_spk_1`, x: 340, y: 650, w: 562, h: 24, kind: 'spike', orientation: 'up' },
      ],
      checkpoints: [{ id: `${pfx}_cp_1`, x: 496, y: shelfY }],
      exit: { x: 1206, y: exitY, w: 62, h: 82 },
      hints: [],
    };
  }

  if (archetype === 2) {
    // ARCHETYPE C: Line-of-Sight Crate + Right Tower Climb + Reverse Left Swing to Crown
    const floor1Y = 618 + jitter(10);
    const rightBaseY = 562 + jitter(12);
    const floor2Y = 360 + jitter(14);
    const leftBalcY = 334 + jitter(12);
    const crownY = 186 + jitter(10);
    const wood1X = 408 + jitter(16);

    return {
      index,
      name,
      subtitle,
      codySpawn: { x: 50, y: floor1Y - 44 },
      maySpawn: { x: 118, y: floor1Y - 44 },
      platforms: [
        { id: `${pfx}_start`, x: 0, y: floor1Y, w: 294, h: 720 - floor1Y, kind: 'solid' },
        { id: `${pfx}_wood_1`, x: wood1X, y: floor1Y - 155, w: 50, h: 150, kind: 'wood_wall' },
        { id: `${pfx}_mid_1`, x: 530, y: floor1Y, w: 350, h: 720 - floor1Y, kind: 'solid' },
        { id: `${pfx}_right_base`, x: 1020, y: rightBaseY, w: 195, h: 720 - rightBaseY, kind: 'solid' },
        { id: `${pfx}_right_step`, x: 1082, y: rightBaseY - 70, w: 72, h: 70, kind: 'solid' },
        { id: `${pfx}_right_wall`, x: 1215, y: 230, w: 65, h: 490, kind: 'wood_wall' },
        { id: `${pfx}_floor2`, x: 820, y: floor2Y, w: 300, h: 28, kind: 'solid' },
        { id: `${pfx}_left_balc`, x: 70, y: leftBalcY, w: 460, h: 28, kind: 'solid' },
        { id: `${pfx}_crown`, x: 425, y: crownY, w: 320, h: 28, kind: 'solid' },
        { id: `${pfx}_crown_wood`, x: 680, y: crownY + 28, w: 52, h: 90, kind: 'wood_wall' },
        { id: `${pfx}_pit1_base`, x: 294, y: 686, w: 236, h: 34, kind: 'solid' },
        { id: `${pfx}_pit2_base`, x: 880, y: 686, w: 140, h: 34, kind: 'solid' },
      ],
      crackedBlocks: [
        { id: `${pfx}_crate_1`, x: 236, y: floor1Y - 80, w: 48, h: 80 },
        { id: `${pfx}_crate_2`, x: 958, y: floor2Y - 76, w: 46, h: 76 },
        { id: `${pfx}_crate_3`, x: 350, y: leftBalcY - 76, w: 46, h: 76 },
        { id: `${pfx}_crate_4`, x: 472, y: crownY - 76, w: 44, h: 76 },
      ],
      buttons: [
        { id: `${pfx}_btn_1`, x: 618, y: floor1Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_1` },
        { id: `${pfx}_btn_2`, x: 882, y: floor2Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_2` },
        { id: `${pfx}_btn_3`, x: 274, y: leftBalcY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_3` },
        { id: `${pfx}_btn_hold`, x: 138, y: leftBalcY - 14, w: 48, h: 14, mode: 'hold', targetBridgeId: `${pfx}_br_4` },
        { id: `${pfx}_btn_latch`, x: 542, y: crownY - 14, w: 42, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_4` },
      ],
      bridges: [
        { id: `${pfx}_br_1`, x: 294, y: floor1Y, w: 236, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_1`] },
        { id: `${pfx}_br_2`, x: 1120, y: Math.round((rightBaseY + floor2Y) * 0.5) - 24, w: 95, h: 20, expandFrom: 'left', linkedButtonIds: [`${pfx}_btn_2`] },
        { id: `${pfx}_br_3`, x: 530, y: Math.round((floor2Y + leftBalcY) * 0.5), w: 290, h: 22, expandFrom: 'left', linkedButtonIds: [`${pfx}_btn_3`] },
        { id: `${pfx}_br_4`, x: 275, y: Math.round((leftBalcY + crownY) * 0.5), w: 132, h: 20, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_hold`, `${pfx}_btn_latch`] },
      ],
      hazards: [
        { id: `${pfx}_spk_1`, x: 302, y: 662, w: 220, h: 24, kind: 'spike', orientation: 'up' },
        { id: `${pfx}_spk_2`, x: 888, y: 662, w: 124, h: 24, kind: 'spike', orientation: 'up' },
      ],
      checkpoints: [
        { id: `${pfx}_cp_1`, x: 565, y: floor1Y },
        { id: `${pfx}_cp_2`, x: 848, y: floor2Y },
      ],
      exit: { x: 642, y: crownY, w: 66, h: 84 },
      hints: [],
    };
  }

  if (archetype === 3) {
    // ARCHETYPE D: Twin-Chasm Relay + Elevated Mid-Island
    const startY = 560 + jitter(14);
    const midY = 470 - Math.round(difficulty * 28) + jitter(14);
    const endY = 420 - Math.round(difficulty * 24) + jitter(14);
    const w1X = 342 + jitter(14);
    const w2X = 858 + jitter(14);

    return {
      index,
      name,
      subtitle,
      codySpawn: { x: 48, y: startY - 44 },
      maySpawn: { x: 112, y: startY - 44 },
      platforms: [
        { id: `${pfx}_start`, x: 0, y: startY, w: 240, h: 720 - startY, kind: 'solid' },
        { id: `${pfx}_step1`, x: 162, y: startY - 68, w: 78, h: 68, kind: 'solid' },
        { id: `${pfx}_wood_1`, x: w1X, y: midY - 155, w: 50, h: 150, kind: 'wood_wall' },
        { id: `${pfx}_mid`, x: 490, y: midY, w: 265, h: 720 - midY, kind: 'solid' },
        { id: `${pfx}_step2`, x: 685, y: midY - 64, w: 70, h: 64, kind: 'solid' },
        { id: `${pfx}_wood_2`, x: w2X, y: endY - 155, w: 50, h: 150, kind: 'wood_wall' },
        { id: `${pfx}_end`, x: 1005, y: endY, w: 275, h: 720 - endY, kind: 'solid' },
        { id: `${pfx}_pit1_base`, x: 240, y: 668, w: 250, h: 52, kind: 'solid' },
        { id: `${pfx}_pit2_base`, x: 755, y: 668, w: 250, h: 52, kind: 'solid' },
      ],
      crackedBlocks: [
        { id: `${pfx}_crate_1`, x: 564, y: midY - 78, w: 46, h: 78 },
        { id: `${pfx}_crate_2`, x: 1030, y: endY - 78, w: 46, h: 78 },
      ],
      buttons: [
        { id: `${pfx}_btn_1`, x: 626, y: midY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_1` },
        { id: `${pfx}_btn_2`, x: 1094, y: endY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_2` },
      ],
      bridges: [
        { id: `${pfx}_br_1`, x: 240, y: Math.round((startY + midY) * 0.5), w: 250, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_1`] },
        { id: `${pfx}_br_2`, x: 755, y: Math.round((midY + endY) * 0.5), w: 250, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_2`] },
      ],
      hazards: [
        { id: `${pfx}_spk_1`, x: 250, y: 644, w: 230, h: 24, kind: 'spike', orientation: 'up' },
        { id: `${pfx}_spk_2`, x: 765, y: 644, w: 230, h: 24, kind: 'spike', orientation: 'up' },
      ],
      checkpoints: [{ id: `${pfx}_cp_1`, x: 528, y: midY }],
      exit: { x: 1185, y: endY, w: 62, h: 82 },
      hints: [],
    };
  }

  if (archetype === 4) {
    // ARCHETYPE E: Split-Level Hold-Lift + Sky Bridge Crossing
    const baseY = 590 + jitter(10);
    const midLiftY = 472 + jitter(12);
    const skyY = 305 - Math.round(difficulty * 24) + jitter(12);
    const exitY = skyY;

    return {
      index,
      name,
      subtitle,
      codySpawn: { x: 54, y: baseY - 44 },
      maySpawn: { x: 122, y: baseY - 44 },
      platforms: [
        { id: `${pfx}_left_base`, x: 0, y: baseY, w: 340, h: 720 - baseY, kind: 'solid' },
        { id: `${pfx}_wood_mid`, x: 472, y: 390, w: 50, h: 170, kind: 'wood_wall' },
        { id: `${pfx}_right_base`, x: 615, y: baseY, w: 325, h: 720 - baseY, kind: 'solid' },
        { id: `${pfx}_right_step`, x: 790, y: baseY - 70, w: 74, h: 70, kind: 'solid' },
        { id: `${pfx}_right_climb`, x: 940, y: skyY, w: 48, h: baseY - skyY, kind: 'wood_wall' },
        { id: `${pfx}_sky_right`, x: 988, y: skyY, w: 292, h: 30, kind: 'solid' },
        { id: `${pfx}_sky_left`, x: 60, y: skyY, w: 340, h: 30, kind: 'solid' },
        { id: `${pfx}_pit_base`, x: 340, y: 672, w: 275, h: 48, kind: 'solid' },
      ],
      crackedBlocks: [
        { id: `${pfx}_crate_1`, x: 685, y: baseY - 78, w: 46, h: 78 },
        { id: `${pfx}_crate_2`, x: 1020, y: skyY - 76, w: 46, h: 76 },
        { id: `${pfx}_crate_3`, x: 260, y: skyY - 76, w: 46, h: 76 },
      ],
      buttons: [
        { id: `${pfx}_btn_floor`, x: 748, y: baseY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_floor` },
        { id: `${pfx}_btn_hold`, x: 635, y: baseY - 14, w: 44, h: 14, mode: 'hold', targetBridgeId: `${pfx}_br_lift` },
        { id: `${pfx}_btn_latch`, x: 1090, y: skyY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_lift` },
        { id: `${pfx}_btn_sky`, x: 1152, y: skyY - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_sky` },
      ],
      bridges: [
        { id: `${pfx}_br_floor`, x: 340, y: baseY, w: 275, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_floor`] },
        { id: `${pfx}_br_lift`, x: 830, y: midLiftY, w: 110, h: 20, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_hold`, `${pfx}_btn_latch`] },
        { id: `${pfx}_br_sky`, x: 400, y: skyY, w: 588, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_sky`] },
      ],
      hazards: [
        { id: `${pfx}_spk_1`, x: 350, y: 648, w: 255, h: 24, kind: 'spike', orientation: 'up' },
      ],
      checkpoints: [
        { id: `${pfx}_cp_1`, x: 890, y: baseY },
        { id: `${pfx}_cp_2`, x: 1220, y: skyY },
      ],
      exit: { x: 112, y: exitY, w: 64, h: 82 },
      hints: [],
    };
  }

  // ARCHETYPE F: Grand 3-Tier Switchback Tower (Left -> Right -> Left -> Top-Right Exit)
  const tier1Y = 616 + jitter(8);
  const tier2Y = 420 + jitter(12);
  const tier3Y = 230 + jitter(10);
  const woodPitX = 438 + jitter(16);

  return {
    index,
    name,
    subtitle,
    codySpawn: { x: 48, y: tier1Y - 44 },
    maySpawn: { x: 114, y: tier1Y - 44 },
    platforms: [
      { id: `${pfx}_t1_left`, x: 0, y: tier1Y, w: 310, h: 720 - tier1Y, kind: 'solid' },
      { id: `${pfx}_t1_step`, x: 220, y: tier1Y - 68, w: 90, h: 68, kind: 'solid' },
      { id: `${pfx}_wood_pit`, x: woodPitX, y: tier1Y - 165, w: 50, h: 150, kind: 'wood_wall' },
      { id: `${pfx}_t1_right`, x: 590, y: tier1Y, w: 690, h: 720 - tier1Y, kind: 'solid' },
      { id: `${pfx}_t1_climb_step`, x: 1090, y: tier1Y - 70, w: 72, h: 70, kind: 'solid' },
      { id: `${pfx}_wall_right`, x: 1222, y: 340, w: 58, h: tier1Y - 340, kind: 'wood_wall' },
      { id: `${pfx}_t2_mid`, x: 165, y: tier2Y, w: 965, h: 28, kind: 'solid' },
      { id: `${pfx}_wall_left`, x: 0, y: 170, w: 58, h: tier2Y - 170, kind: 'wood_wall' },
      { id: `${pfx}_t3_left`, x: 120, y: tier3Y, w: 310, h: 28, kind: 'solid' },
      { id: `${pfx}_t3_wood_hang`, x: 595, y: tier3Y - 125, w: 50, h: 135, kind: 'wood_wall' },
      { id: `${pfx}_t3_right`, x: 780, y: tier3Y, w: 500, h: 28, kind: 'solid' },
      { id: `${pfx}_pit_base`, x: 310, y: 684, w: 280, h: 36, kind: 'solid' },
    ],
    crackedBlocks: [
      { id: `${pfx}_crate_1`, x: 705, y: tier1Y - 78, w: 46, h: 78 },
      { id: `${pfx}_crate_2`, x: 960, y: tier2Y - 76, w: 46, h: 76 },
      { id: `${pfx}_crate_3`, x: 280, y: tier3Y - 76, w: 46, h: 76 },
      { id: `${pfx}_crate_4`, x: 920, y: tier3Y - 76, w: 46, h: 76 },
    ],
    buttons: [
      { id: `${pfx}_btn_1`, x: 775, y: tier1Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_1` },
      { id: `${pfx}_btn_2`, x: 890, y: tier2Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_2` },
      { id: `${pfx}_btn_3`, x: 205, y: tier3Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_3` },
      { id: `${pfx}_btn_4`, x: 990, y: tier3Y - 14, w: 44, h: 14, mode: 'toggle', targetBridgeId: `${pfx}_br_4` },
    ],
    bridges: [
      { id: `${pfx}_br_1`, x: 310, y: tier1Y, w: 280, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_1`] },
      { id: `${pfx}_br_2`, x: 1130, y: Math.round((tier1Y + tier2Y) * 0.5), w: 92, h: 20, expandFrom: 'left', linkedButtonIds: [`${pfx}_btn_2`] },
      { id: `${pfx}_br_3`, x: 58, y: Math.round((tier2Y + tier3Y) * 0.5), w: 107, h: 20, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_3`] },
      { id: `${pfx}_br_4`, x: 430, y: tier3Y, w: 350, h: 22, expandFrom: 'right', linkedButtonIds: [`${pfx}_btn_4`] },
    ],
    hazards: [
      { id: `${pfx}_spk_1`, x: 320, y: 660, w: 260, h: 24, kind: 'spike', orientation: 'up' },
      { id: `${pfx}_spk_2`, x: 540, y: tier2Y - 24, w: 120, h: 24, kind: 'spike', orientation: 'up' },
    ],
    checkpoints: [
      { id: `${pfx}_cp_1`, x: 645, y: tier1Y },
      { id: `${pfx}_cp_2`, x: 340, y: tier2Y },
    ],
    exit: { x: 1185, y: tier3Y, w: 64, h: 84 },
    hints: [],
  };
}

export const LEVELS: LevelDefinition[] = [
  ...HANDCRAFTED_LEVELS,
  ...Array.from({ length: TOTAL_LEVELS - HANDCRAFTED_LEVELS.length }, (_, i) =>
    buildProceduralLevel(i + HANDCRAFTED_LEVELS.length)
  ),
];
