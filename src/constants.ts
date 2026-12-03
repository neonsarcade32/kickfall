export const GAME_W = 240;
export const GAME_H = 360;
export const TILE = 16;
export const COLS = 15; // 15 * 16 = 240px

// Strict 3-color palette (+ subtle dark brick shade for depth only)
export const COL_BG = '#0d0d11';
export const COL_WALL_SHADE = '#1a1921';
export const COL_WHITE = '#f2ede4';
export const COL_RED = '#e62e3d';

export const GRAVITY = 560;
export const MAX_FALL_SPEED = 235;
export const MOVE_ACCEL = 1100;
export const MOVE_FRICTION = 950;
export const MAX_RUN_SPEED = 112;
export const JUMP_VEL = -205;
export const STOMP_BOUNCE_VEL = -185;
export const COYOTE_TIME = 0.095;
export const JUMP_BUFFER = 0.095;

export type GunMod = 'machine' | 'triple' | 'shotgun' | 'laser';

export interface GunSpec {
  id: GunMod;
  label: string;
  cooldown: number;
  recoilVel: number;
  ammoCost: number;
  damage: number;
}

export const GUN_SPECS: Record<GunMod, GunSpec> = {
  machine: { id: 'machine', label: 'BOOT GUN', cooldown: 0.105, recoilVel: -78, ammoCost: 1, damage: 1 },
  triple: { id: 'triple', label: 'TRIPLE', cooldown: 0.16, recoilVel: -98, ammoCost: 1, damage: 1 },
  shotgun: { id: 'shotgun', label: 'SHOTGUN', cooldown: 0.24, recoilVel: -135, ammoCost: 2, damage: 1 },
  laser: { id: 'laser', label: 'LASER', cooldown: 0.22, recoilVel: -115, ammoCost: 2, damage: 3 },
};

export const enum TileType {
  Empty = 0,
  Solid = 1,
  Destructible = 2,
  Spike = 3,
  Platform = 4, // one-way ledge you can jump up through and land on
}

export type EnemyKind = 'slime' | 'bat' | 'spiker' | 'floater';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  stompable: boolean; // WHITE top = true, RED top = false
  hurtTimer: number;
  aiTimer: number;
  dir: number;
  alive: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  fromEnemy: boolean;
  isLaser?: boolean;
  laserLen?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  isShell?: boolean;
}

export interface Gem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  value: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface UpgradePod {
  x: number;
  y: number;
  kind: GunMod | 'hp' | 'ammo';
  label: string;
  taken: boolean;
  row: number;
}
