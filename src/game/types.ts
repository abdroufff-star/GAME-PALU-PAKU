export type GamePhase = 'title' | 'playing' | 'paused' | 'levelclear' | 'victory';

export type PlayerId = 'cody' | 'may';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Platform extends Rect {
  id: string;
  kind: 'solid' | 'wood_wall';
}

export interface CrackedBlock extends Rect {
  id: string;
  broken: boolean;
  breakTimer: number;
  hitFlash: number;
}

export interface ButtonDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  mode: 'toggle' | 'hold';
  targetBridgeId: string;
  label?: string;
}

export interface ButtonState extends ButtonDef {
  pressed: boolean;
  latched: boolean;
  pressAnim: number; // 0..1
}

export interface BridgeDef extends Rect {
  id: string;
  /** Direction the bridge slides in from ('left' | 'right' | 'up') */
  expandFrom: 'left' | 'right' | 'center';
  linkedButtonIds: string[];
}

export interface BridgeState extends BridgeDef {
  openAmount: number; // 0..1
  active: boolean;
}

export interface Hazard extends Rect {
  id: string;
  kind: 'spike';
  orientation?: 'up' | 'down';
}

export interface CheckpointDef {
  id: string;
  x: number;
  y: number; // Ground surface Y
}

export interface CheckpointState extends CheckpointDef {
  activated: boolean;
  glow: number;
}

export interface ExitDoor {
  x: number;
  y: number; // Ground surface Y
  w: number;
  h: number;
}

export interface LevelHint {
  x: number;
  y: number;
  text: string;
  accent: 'cody' | 'may' | 'coop';
}

export interface LevelDefinition {
  index: number;
  name: string;
  subtitle: string;
  codySpawn: { x: number; y: number };
  maySpawn: { x: number; y: number };
  platforms: Platform[];
  crackedBlocks: Array<Omit<CrackedBlock, 'broken' | 'breakTimer' | 'hitFlash'>>;
  buttons: ButtonDef[];
  bridges: BridgeDef[];
  hazards: Hazard[];
  checkpoints: CheckpointDef[];
  exit: ExitDoor;
  hints: LevelHint[];
}

export interface Nail {
  id: number;
  x: number;
  y: number;
  vx: number;
  dir: 1 | -1;
  state: 'flying' | 'stuck';
  /** Tip / head position protruding from wall */
  length: number;
  /** Anchor point where May's hammer latches */
  anchorX: number;
  anchorY: number;
  /** Platform surface rect for May to stand on when stuck */
  platformRect: Rect;
  life: number;
  embedFlash: number;
}

export interface PlayerState {
  id: PlayerId;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBuffer: number;
  actionCooldown: number;
  /** Squash & stretch visual state */
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  blinkTimer: number;
  /** May-specific hammer animation */
  hammerPhase: 'idle' | 'windup' | 'active' | 'recovery';
  hammerTimer: number;
  hammerHitApplied: boolean;
  /** May-specific pendulum swing on Cody's nail */
  swingNailId: number | null;
  swingAngle: number;
  swingAngVel: number;
  swingLength: number;
  swingLatchTimer: number;
  /** Cody-specific nail shoot recoil */
  shootAnimTimer: number;
  /** Workshop floor dust & landing impact trackers */
  dustStepAccum: number;
  justLandedSpeed: number;
  isSkidding: boolean;
  /** In exit door zone */
  atExit: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  rotation: number;
  vRot: number;
  shape: 'square' | 'circle' | 'spark' | 'splinter' | 'dust';
}

export type SoundEvent =
  | 'jump'
  | 'land'
  | 'nail_shoot'
  | 'nail_stick'
  | 'nail_bounce'
  | 'hammer_swing'
  | 'crate_smash'
  | 'grapple_latch'
  | 'grapple_release'
  | 'button_press'
  | 'bridge_open'
  | 'checkpoint'
  | 'respawn'
  | 'level_clear'
  | 'victory';

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  actionHeld: boolean;
  actionJustPressed: boolean;
  actionJustReleased: boolean;
}

export interface CoOpInput {
  cody: PlayerInput;
  may: PlayerInput;
}

export interface PlayerNames {
  cody: string;
  may: string;
}

export interface RunStats {
  elapsedTime: number;
  levelElapsedTime: number;
  respawns: number;
  nailsFired: number;
  cratesSmashed: number;
  swingsPerformed: number;
}

export interface WorldState {
  levelIndex: number;
  levelName: string;
  levelSubtitle: string;
  playerNames: PlayerNames;
  width: number;
  height: number;
  cody: PlayerState;
  may: PlayerState;
  platforms: Platform[];
  crackedBlocks: CrackedBlock[];
  buttons: ButtonState[];
  bridges: BridgeState[];
  hazards: Hazard[];
  checkpoints: CheckpointState[];
  exit: ExitDoor;
  hints: LevelHint[];
  nails: Nail[];
  nextNailId: number;
  maxNails: number;
  /** Current respawn coordinates for both players */
  spawnCody: { x: number; y: number };
  spawnMay: { x: number; y: number };
  /** Juice & simulation timers */
  hitstop: number;
  shakeTrauma: number;
  shakeTime: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  shakeKickX: number;
  shakeKickY: number;
  characterBumpCooldown: number;
  respawnTimer: number;
  exitHoldTimer: number;
  levelCompleted: boolean;
  /** Pooled particle ring buffer */
  particles: Particle[];
  particleCursor: number;
  /** Queued audio events consumed by the shell */
  soundEvents: SoundEvent[];
  /** Nearest grappleable nail id for May (for HUD/world affordance) */
  mayTargetNailId: number | null;
  stats: RunStats;
}
