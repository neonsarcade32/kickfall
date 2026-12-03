import { COL_BG, COL_RED, COL_WALL_SHADE, COL_WHITE, TILE, TileType } from './constants';
import type { Enemy, UpgradePod } from './constants';

export function drawTile(ctx: CanvasRenderingContext2D, type: TileType, x: number, y: number, isWallCol: boolean): void {
  const px = Math.round(x);
  const py = Math.round(y);
  if (type === TileType.Solid) {
    ctx.fillStyle = isWallCol ? COL_WALL_SHADE : COL_WHITE;
    ctx.fillRect(px, py, TILE, TILE);
    if (isWallCol) {
      // Crisp stone brick inner border facing shaft
      ctx.fillStyle = COL_WHITE;
      if (px === 0) {
        ctx.fillRect(px + TILE - 2, py, 2, TILE);
      } else {
        ctx.fillRect(px, py, 2, TILE);
      }
      ctx.fillStyle = COL_BG;
      ctx.fillRect(px + 2, py + 7, TILE - 4, 1);
      ctx.fillRect(px + 7, py, 1, 7);
      ctx.fillRect(px + 4, py + 8, 1, 8);
    } else {
      // Interior solid block: stark white with crisp dark brick detail
      ctx.fillStyle = COL_BG;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.fillStyle = COL_WHITE;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = COL_BG;
      ctx.fillRect(px + 2, py + 8, TILE - 4, 1);
      ctx.fillRect(px + 8, py + 2, 1, 6);
      ctx.fillRect(px + 5, py + 9, 1, 5);
    }
  } else if (type === TileType.Destructible) {
    // Crimson cracked block — clearly shootable!
    ctx.fillStyle = COL_RED;
    ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = COL_BG;
    ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = COL_RED;
    // Cracked X pattern
    ctx.fillRect(px + 4, py + 4, 3, 3);
    ctx.fillRect(px + 9, py + 4, 3, 3);
    ctx.fillRect(px + 6, py + 7, 4, 2);
    ctx.fillRect(px + 4, py + 9, 3, 3);
    ctx.fillRect(px + 9, py + 9, 3, 3);
  } else if (type === TileType.Platform) {
    // Thin white one-way catwalk
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px, py, TILE, 3);
    ctx.fillStyle = COL_WALL_SHADE;
    ctx.fillRect(px + 2, py + 3, 2, 2);
    ctx.fillRect(px + TILE - 4, py + 3, 2, 2);
  } else if (type === TileType.Spike) {
    // 3 razor-sharp crimson spikes
    ctx.fillStyle = COL_RED;
    for (let i = 0; i < 3; i++) {
      const sx = px + 1 + i * 5;
      ctx.fillRect(sx + 1, py + 8, 2, 8);
      ctx.fillRect(sx, py + 12, 4, 4);
      ctx.fillRect(sx + 1, py + 6, 1, 2);
    }
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  facing: number,
  grounded: boolean,
  vy: number,
  shootFlash: number,
  invulnTimer: number,
  time: number
): void {
  if (invulnTimer > 0 && Math.floor(invulnTimer * 24) % 2 === 0) return;

  const px = Math.round(x);
  const py = Math.round(y);

  // Fluttering crimson scarf behind player
  ctx.fillStyle = COL_RED;
  const wave = Math.round(Math.sin(time * 22) * 1.5);
  const scarfX = facing >= 0 ? px - 3 : px + w;
  const scarfLift = grounded ? 0 : Math.min(4, Math.max(-2, Math.round(vy * 0.025)));
  ctx.fillRect(scarfX, py + 4 - scarfLift, 3, 2);
  ctx.fillRect(scarfX + (facing >= 0 ? -2 : 2), py + 3 - scarfLift + wave, 2, 2);

  // Head + torso (bone white)
  ctx.fillStyle = COL_WHITE;
  ctx.fillRect(px + 1, py, w - 2, 5); // head
  ctx.fillRect(px, py + 5, w, 5); // body

  // Eyes (ink black)
  ctx.fillStyle = COL_BG;
  if (facing >= 0) {
    ctx.fillRect(px + 5, py + 2, 1, 2);
    ctx.fillRect(px + 7, py + 2, 1, 2);
  } else {
    ctx.fillRect(px + 2, py + 2, 1, 2);
    ctx.fillRect(px + 4, py + 2, 1, 2);
  }

  // Gunboots!
  ctx.fillStyle = shootFlash > 0 ? COL_RED : COL_WHITE;
  ctx.fillRect(px + 1, py + h - 3, 3, 3);
  ctx.fillRect(px + w - 4, py + h - 3, 3, 3);

  // Muzzle blast cone under boots when firing
  if (shootFlash > 0) {
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px + 1, py + h, w - 2, 4);
    ctx.fillStyle = COL_RED;
    ctx.fillRect(px + 2, py + h + 4, w - 4, 3);
  }
}

export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const px = Math.round(e.x);
  const py = Math.round(e.y);
  const flash = e.hurtTimer > 0;

  if (e.kind === 'slime') {
    // WHITE top = STOMPABLE
    const squash = Math.round(Math.sin(time * 10 + e.id) * 1);
    ctx.fillStyle = flash ? COL_RED : COL_WHITE;
    ctx.fillRect(px + 1, py + 2 - squash, e.w - 2, e.h - 2 + squash);
    ctx.fillRect(px, py + 5, e.w, e.h - 5);
    // Eyes
    ctx.fillStyle = COL_BG;
    ctx.fillRect(px + 3, py + 5, 2, 2);
    ctx.fillRect(px + e.w - 5, py + 5, 2, 2);
  } else if (e.kind === 'bat') {
    // WHITE top = STOMPABLE
    const flap = Math.floor(time * 14 + e.id) % 2 === 0;
    ctx.fillStyle = flash ? COL_RED : COL_WHITE;
    // Body
    ctx.fillRect(px + 4, py + 2, 6, 7);
    // Wings
    const wy = flap ? py + 1 : py + 5;
    ctx.fillRect(px, wy, 4, 3);
    ctx.fillRect(px + e.w - 4, wy, 4, 3);
    // Red eyes
    ctx.fillStyle = COL_RED;
    ctx.fillRect(px + 5, py + 4, 1, 2);
    ctx.fillRect(px + 8, py + 4, 1, 2);
  } else if (e.kind === 'spiker') {
    // RED spikes on top = CANNOT STOMP, MUST SHOOT
    ctx.fillStyle = flash ? COL_WHITE : COL_RED;
    // Top spikes
    ctx.fillRect(px + 2, py, 2, 3);
    ctx.fillRect(px + 6, py - 1, 2, 4);
    ctx.fillRect(px + 10, py, 2, 3);
    // Shell
    ctx.fillRect(px, py + 3, e.w, e.h - 4);
    // Angry white eyes
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px + 3, py + 6, 2, 2);
    ctx.fillRect(px + e.w - 5, py + 6, 2, 2);
  } else if (e.kind === 'floater') {
    // RED horned eye = CANNOT STOMP, MUST SHOOT
    const bob = Math.round(Math.sin(time * 6 + e.id) * 1.5);
    ctx.fillStyle = flash ? COL_WHITE : COL_RED;
    ctx.fillRect(px + 2, py + 1 + bob, e.w - 4, e.h - 2);
    ctx.fillRect(px, py + 3 + bob, e.w, e.h - 6);
    // Top horns
    ctx.fillRect(px + 1, py - 1 + bob, 2, 3);
    ctx.fillRect(px + e.w - 3, py - 1 + bob, 2, 3);
    // Big stark white eye + dark pupil
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px + 4, py + 4 + bob, 6, 5);
    ctx.fillStyle = COL_BG;
    ctx.fillRect(px + 6, py + 5 + bob, 2, 3);
  }
}

export function drawUpgradePod(ctx: CanvasRenderingContext2D, pod: UpgradePod, time: number): void {
  if (pod.taken) return;
  const px = Math.round(pod.x);
  const py = Math.round(pod.y + Math.sin(time * 5) * 2);

  // Pedestal frame
  ctx.fillStyle = COL_WHITE;
  ctx.fillRect(px - 10, py - 10, 20, 20);
  ctx.fillStyle = COL_BG;
  ctx.fillRect(px - 8, py - 8, 16, 16);

  // Inner icon in crimson
  ctx.fillStyle = COL_RED;
  if (pod.kind === 'hp') {
    ctx.fillRect(px - 2, py - 5, 4, 10);
    ctx.fillRect(px - 5, py - 2, 10, 4);
  } else if (pod.kind === 'ammo') {
    ctx.fillRect(px - 4, py - 5, 3, 10);
    ctx.fillRect(px + 1, py - 5, 3, 10);
  } else if (pod.kind === 'triple') {
    ctx.fillRect(px - 5, py - 4, 2, 8);
    ctx.fillRect(px - 1, py - 5, 2, 10);
    ctx.fillRect(px + 3, py - 4, 2, 8);
  } else if (pod.kind === 'laser') {
    ctx.fillRect(px - 2, py - 6, 4, 12);
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px - 1, py - 6, 2, 12);
  } else {
    // shotgun
    ctx.fillRect(px - 5, py - 3, 10, 6);
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(px - 3, py - 1, 2, 2);
    ctx.fillRect(px + 1, py - 1, 2, 2);
  }

  // Crisp label above pod
  ctx.fillStyle = COL_WHITE;
  ctx.font = 'bold 7px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(pod.label, px, py - 14);
}
