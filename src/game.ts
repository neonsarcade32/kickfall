import { ArcadeAudio } from './audio';
import {
  COL_BG,
  COL_RED,
  COL_WALL_SHADE,
  COL_WHITE,
  COLS,
  COYOTE_TIME,
  GAME_H,
  GAME_W,
  GRAVITY,
  GUN_SPECS,
  JUMP_BUFFER,
  JUMP_VEL,
  MAX_FALL_SPEED,
  MAX_RUN_SPEED,
  MOVE_ACCEL,
  MOVE_FRICTION,
  STOMP_BOUNCE_VEL,
  TILE,
  TileType,
} from './constants';
import type { Bullet, Enemy, FloatingText, Gem, GunMod, Particle } from './constants';
import { drawEnemy, drawPlayer, drawTile, drawUpgradePod } from './sprites';
import { ShaftWorld } from './world';

export type GamePhase = 'title' | 'playing' | 'dead';

export interface ComboReward {
  gemsBonus: number;
  healHp: number;
  label: string | null;
}

export function evaluateComboReward(combo: number): ComboReward {
  if (combo === 8) return { gemsBonus: 100, healHp: 0, label: '8x +100' };
  if (combo === 15) return { gemsBonus: 200, healHp: 1, label: '15x +1 HP!' };
  if (combo > 15 && combo % 10 === 0) return { gemsBonus: 250, healHp: 1, label: `${combo}x +1 HP!` };
  return { gemsBonus: 0, healHp: 0, label: null };
}

export class KickfallGame {
  private ctx: CanvasRenderingContext2D;
  private audio = new ArcadeAudio();
  private world = new ShaftWorld();

  phase: GamePhase = 'title';
  time = 0;

  // Player state
  px = GAME_W / 2 - 5;
  py = 4 * TILE;
  pw = 10;
  ph = 12;
  vx = 0;
  vy = 0;
  facing = 1;
  grounded = false;
  coyoteTimer = 0;
  jumpBuffer = 0;

  hp = 4;
  maxHp = 4;
  ammo = 8;
  maxAmmo = 8;
  gunMod: GunMod = 'machine';
  fireCooldown = 0;
  shootFlash = 0;
  invulnTimer = 0;

  // Score & Flow
  combo = 0;
  bestRunCombo = 0;
  gems = 0;
  depthMeters = 0;
  bestDepth = 0;
  bestScore = 0;
  deadTimer = 0;

  // Camera & Juice
  camY = 0;
  hitstop = 0;
  shakeTimer = 0;
  shakeMag = 0;
  kickY = 0;
  flashAlpha = 0;

  // Entities
  bullets: Bullet[] = [];
  particles: Particle[] = [];
  gemDrops: Gem[] = [];
  texts: FloatingText[] = [];

  // Input
  keys = new Set<string>();
  private fireHeld = false;
  private rafId = 0;
  private lastTs = 0;
  private acc = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = GAME_W;
    canvas.height = GAME_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    this.loadRecords();
    this.resetWorldOnly();
    this.bindInput();
  }

  private loadRecords(): void {
    try {
      this.bestDepth = Number(localStorage.getItem('kickfall_best_depth') || '0') || 0;
      this.bestScore = Number(localStorage.getItem('kickfall_best_score') || '0') || 0;
    } catch {
      // ignore storage errors
    }
  }

  private saveRecords(): void {
    const score = this.getScore();
    if (this.depthMeters > this.bestDepth) this.bestDepth = this.depthMeters;
    if (score > this.bestScore) this.bestScore = score;
    try {
      localStorage.setItem('kickfall_best_depth', String(this.bestDepth));
      localStorage.setItem('kickfall_best_score', String(this.bestScore));
    } catch {
      // ignore storage errors
    }
  }

  getScore(): number {
    return this.depthMeters * 10 + this.gems;
  }

  private resetWorldOnly(): void {
    this.world.reset();
    this.px = GAME_W / 2 - this.pw / 2;
    this.py = 4 * TILE;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.coyoteTimer = 0;
    this.jumpBuffer = 0;
    this.hp = 4;
    this.maxHp = 4;
    this.maxAmmo = 8;
    this.ammo = this.maxAmmo;
    this.gunMod = 'machine';
    this.fireCooldown = 0;
    this.shootFlash = 0;
    this.invulnTimer = 0;
    this.combo = 0;
    this.bestRunCombo = 0;
    this.gems = 0;
    this.depthMeters = 0;
    this.deadTimer = 0;
    this.camY = 0;
    this.hitstop = 0;
    this.shakeTimer = 0;
    this.kickY = 0;
    this.flashAlpha = 0;
    this.bullets = [];
    this.particles = [];
    this.gemDrops = [];
    this.texts = [];
  }

  startRun(): void {
    this.audio.unlock();
    this.resetWorldOnly();
    this.phase = 'playing';
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyM') {
        this.audio.toggleMute();
        return;
      }
      if (e.code === 'KeyR' && this.phase !== 'title') {
        this.startRun();
        return;
      }
      const isAction = e.code === 'Space' || e.code === 'KeyZ' || e.code === 'ArrowUp' || e.code === 'KeyW';
      if (this.phase === 'title' && isAction) {
        this.startRun();
        return;
      }
      if (this.phase === 'dead' && this.deadTimer > 0.22 && isAction) {
        this.startRun();
        return;
      }
      if (!this.keys.has(e.code) && isAction) {
        this.jumpBuffer = JUMP_BUFFER;
        this.fireHeld = true;
      }
      this.keys.add(e.code);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.fireHeld = false;
      }
    });

    window.addEventListener('pointerdown', () => {
      this.audio.unlock();
      if (this.phase === 'title' || (this.phase === 'dead' && this.deadTimer > 0.22)) {
        this.startRun();
      }
    });
  }

  start(): void {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.acc += dt;
      const fixed = 1 / 60;
      while (this.acc >= fixed) {
        this.update(fixed);
        this.acc -= fixed;
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
  }

  private addShake(mag: number, dur: number): void {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeTimer = Math.max(this.shakeTimer, dur);
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed: number, gravity = 320): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 25,
        size: Math.random() < 0.5 ? 2 : 3,
        color,
        life: 0.22 + Math.random() * 0.28,
        maxLife: 0.5,
        gravity,
      });
    }
  }

  private spawnShell(): void {
    this.particles.push({
      x: this.px + this.pw / 2,
      y: this.py + this.ph - 2,
      vx: -this.facing * (45 + Math.random() * 45) + (Math.random() - 0.5) * 20,
      vy: -55 - Math.random() * 35,
      size: 2,
      color: COL_WHITE,
      life: 0.55,
      maxLife: 0.55,
      gravity: 420,
      isShell: true,
    });
  }

  private spawnText(x: number, y: number, text: string, color = COL_WHITE): void {
    this.texts.push({ x, y, text, color, life: 0.72, maxLife: 0.72 });
  }

  private registerComboHit(x: number, y: number): void {
    this.combo++;
    if (this.combo > this.bestRunCombo) this.bestRunCombo = this.combo;
    if (this.combo >= 2) {
      this.spawnText(x, y - 6, `${this.combo}x`, this.combo >= 8 ? COL_RED : COL_WHITE);
    }
    const reward = evaluateComboReward(this.combo);
    if (reward.label) {
      this.gems += reward.gemsBonus;
      if (reward.healHp > 0) this.hp = Math.min(this.maxHp, this.hp + reward.healHp);
      this.audio.playComboReward();
      this.spawnText(this.px + this.pw / 2, this.py - 12, reward.label, COL_RED);
      this.flashAlpha = 0.25;
    }
  }

  private fireGunboots(): void {
    const spec = GUN_SPECS[this.gunMod];
    if (this.ammo < spec.ammoCost || this.fireCooldown > 0) return;

    this.ammo = Math.max(0, this.ammo - spec.ammoCost);
    this.fireCooldown = spec.cooldown;
    this.shootFlash = 0.06;
    this.vy = Math.min(this.vy, 0) + spec.recoilVel;
    this.vy = Math.max(this.vy, -145);
    this.kickY = -2.2;
    this.addShake(this.gunMod === 'shotgun' || this.gunMod === 'laser' ? 2.4 : 1.1, 0.06);
    this.audio.playShoot(this.gunMod);
    this.spawnShell();

    const cx = this.px + this.pw / 2;
    const by = this.py + this.ph;

    if (this.gunMod === 'machine') {
      this.bullets.push({
        x: cx + (Math.random() - 0.5) * 3,
        y: by,
        vx: (Math.random() - 0.5) * 18,
        vy: 380,
        life: 0.42,
        damage: spec.damage,
        fromEnemy: false,
      });
    } else if (this.gunMod === 'triple') {
      for (const vx of [-75, 0, 75]) {
        this.bullets.push({ x: cx, y: by, vx, vy: 360, life: 0.38, damage: 1, fromEnemy: false });
      }
    } else if (this.gunMod === 'shotgun') {
      for (let i = 0; i < 6; i++) {
        this.bullets.push({
          x: cx + (Math.random() - 0.5) * 6,
          y: by,
          vx: (Math.random() - 0.5) * 130,
          vy: 320 + Math.random() * 80,
          life: 0.22,
          damage: 1,
          fromEnemy: false,
        });
      }
    } else if (this.gunMod === 'laser') {
      // Piercing instant beam down the shaft up to 170px
      const maxLen = 170;
      let beamLen = maxLen;
      const col = Math.floor(cx / TILE);
      const startRow = Math.floor(by / TILE);
      const endRow = Math.floor((by + maxLen) / TILE);
      for (let r = startRow; r <= endRow; r++) {
        const t = this.world.getTile(col, r);
        if (t === TileType.Solid) {
          beamLen = Math.max(8, r * TILE - by);
          break;
        }
        if (t === TileType.Destructible) {
          this.breakTile(col, r);
        }
      }
      // Damage every enemy touched by the laser column
      for (const e of this.world.enemies) {
        if (!e.alive) continue;
        if (cx >= e.x - 5 && cx <= e.x + e.w + 5 && e.y + e.h >= by && e.y <= by + beamLen) {
          this.damageEnemy(e, spec.damage);
        }
      }
      this.bullets.push({
        x: cx,
        y: by,
        vx: 0,
        vy: 0,
        life: 0.11,
        damage: 0,
        fromEnemy: false,
        isLaser: true,
        laserLen: beamLen,
      });
    }
  }

  private breakTile(col: number, row: number): void {
    this.world.setTile(col, row, TileType.Empty);
    this.audio.playBlockBreak();
    this.spawnParticles(col * TILE + TILE / 2, row * TILE + TILE / 2, COL_RED, 7, 90);
    if (Math.random() < 0.35) {
      this.spawnGems(col * TILE + TILE / 2, row * TILE + TILE / 2, 1);
    }
  }

  private spawnGems(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.gemDrops.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -55 - Math.random() * 55,
        life: 5.0,
        value: 10,
      });
    }
  }

  private damageEnemy(e: Enemy, dmg: number): void {
    if (!e.alive) return;
    e.hp -= dmg;
    e.hurtTimer = 0.08;
    if (e.hp <= 0) {
      e.alive = false;
      this.hitstop = Math.max(this.hitstop, 0.032);
      this.addShake(2.2, 0.08);
      this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, e.stompable ? COL_WHITE : COL_RED, 10, 120);
      this.spawnGems(e.x + e.w / 2, e.y + e.h / 2, e.stompable ? 2 : 3);
      this.registerComboHit(e.x + e.w / 2, e.y);
      this.audio.playEnemyKill(this.combo);
    } else {
      this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, COL_WHITE, 4, 70);
    }
  }

  private damagePlayer(): void {
    if (this.invulnTimer > 0 || this.phase !== 'playing') return;
    this.hp -= 1;
    this.combo = 0;
    this.invulnTimer = 1.15;
    this.hitstop = 0.075;
    this.addShake(5.5, 0.22);
    this.flashAlpha = 0.55;
    this.vy = -135;
    this.audio.playHurt();
    this.spawnParticles(this.px + this.pw / 2, this.py + this.ph / 2, COL_RED, 14, 140);

    if (this.hp <= 0) {
      this.phase = 'dead';
      this.deadTimer = 0;
      this.saveRecords();
    }
  }

  private update(dt: number): void {
    this.time += dt;
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    this.kickY *= Math.pow(0.001, dt);
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeMag = 0;
    }

    if (this.phase === 'title') return;
    if (this.phase === 'dead') {
      this.deadTimer += dt;
      this.updateParticles(dt);
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.shootFlash = Math.max(0, this.shootFlash - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    // Horizontal control
    const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const right = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    const dir = (right ? 1 : 0) - (left ? 1 : 0);

    if (dir !== 0) {
      this.facing = dir;
      this.vx += dir * MOVE_ACCEL * dt;
      if (Math.abs(this.vx) > MAX_RUN_SPEED) this.vx = Math.sign(this.vx) * MAX_RUN_SPEED;
    } else {
      const decel = MOVE_FRICTION * dt;
      if (Math.abs(this.vx) <= decel) this.vx = 0;
      else this.vx -= Math.sign(this.vx) * decel;
    }

    // Coyote time
    if (this.grounded) this.coyoteTimer = COYOTE_TIME;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    // Jump vs. Gunboots!
    if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
      this.vy = JUMP_VEL;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBuffer = 0;
      this.audio.playJump();
      this.spawnParticles(this.px + this.pw / 2, this.py + this.ph, COL_WHITE, 4, 45, 120);
    } else if (!this.grounded && this.fireHeld && this.jumpBuffer === 0) {
      this.fireGunboots();
    } else if (!this.grounded && this.jumpBuffer > 0 && this.coyoteTimer <= 0) {
      // Pressed space while airborne -> fire immediately!
      this.jumpBuffer = 0;
      this.fireGunboots();
    }

    // Gravity
    this.vy = Math.min(MAX_FALL_SPEED, this.vy + GRAVITY * dt);

    // Move & collide X
    this.px += this.vx * dt;
    this.resolveHorizontal();

    // Move & collide Y
    const wasGrounded = this.grounded;
    const prevBottom = this.py + this.ph;
    this.py += this.vy * dt;
    this.grounded = false;
    this.resolveVertical(prevBottom);

    if (this.grounded && !wasGrounded) {
      if (this.ammo < this.maxAmmo) {
        this.ammo = this.maxAmmo;
        this.audio.playReload();
      }
      if (this.combo > 0) {
        this.combo = 0;
      }
    }

    // Track depth (1 tile = ~2.5m)
    const curDepth = Math.max(0, Math.floor((this.py - 4 * TILE) / 6.4));
    if (curDepth > this.depthMeters) this.depthMeters = curDepth;

    // Camera smoothly tracks player slightly below top third so you see plenty ahead!
    const targetCamY = Math.max(0, this.py - GAME_H * 0.34);
    this.camY += (targetCamY - this.camY) * Math.min(1, dt * 12);

    // Stream shaft ahead & prune far above
    const bottomVisibleRow = Math.floor((this.camY + GAME_H) / TILE) + 18;
    this.world.ensureRows(bottomVisibleRow);
    const pruneRow = Math.floor(this.camY / TILE) - 10;
    if (pruneRow > 0) this.world.pruneAbove(pruneRow);

    this.updateUpgrades();
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateGems(dt);
    this.updateParticles(dt);
    this.updateTexts(dt);
  }

  private resolveHorizontal(): void {
    const topRow = Math.floor((this.py + 1) / TILE);
    const botRow = Math.floor((this.py + this.ph - 1) / TILE);
    if (this.vx > 0) {
      const col = Math.floor((this.px + this.pw) / TILE);
      for (let r = topRow; r <= botRow; r++) {
        const t = this.world.getTile(col, r);
        if (t === TileType.Solid || t === TileType.Destructible) {
          this.px = col * TILE - this.pw;
          this.vx = 0;
          return;
        }
      }
    } else if (this.vx < 0) {
      const col = Math.floor(this.px / TILE);
      for (let r = topRow; r <= botRow; r++) {
        const t = this.world.getTile(col, r);
        if (t === TileType.Solid || t === TileType.Destructible) {
          this.px = (col + 1) * TILE;
          this.vx = 0;
          return;
        }
      }
    }
  }

  private resolveVertical(prevBottom: number): void {
    const leftCol = Math.floor((this.px + 1) / TILE);
    const rightCol = Math.floor((this.px + this.pw - 1) / TILE);

    // Check spikes overlap first
    const spikeTop = Math.floor((this.py + 4) / TILE);
    const spikeBot = Math.floor((this.py + this.ph - 1) / TILE);
    for (let r = spikeTop; r <= spikeBot; r++) {
      for (let c = leftCol; c <= rightCol; c++) {
        if (this.world.getTile(c, r) === TileType.Spike) {
          this.damagePlayer();
          return;
        }
      }
    }

    if (this.vy >= 0) {
      const row = Math.floor((this.py + this.ph) / TILE);
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.world.getTile(c, row);
        const isSolid = t === TileType.Solid || t === TileType.Destructible;
        const isPlatform = t === TileType.Platform && prevBottom <= row * TILE + 4;
        if (isSolid || isPlatform) {
          this.py = row * TILE - this.ph;
          this.vy = 0;
          this.grounded = true;
          return;
        }
      }
    } else {
      const row = Math.floor(this.py / TILE);
      for (let c = leftCol; c <= rightCol; c++) {
        const t = this.world.getTile(c, row);
        if (t === TileType.Solid || t === TileType.Destructible) {
          this.py = (row + 1) * TILE;
          this.vy = 0;
          return;
        }
      }
    }
  }

  private updateUpgrades(): void {
    const pcx = this.px + this.pw / 2;
    const pcy = this.py + this.ph / 2;
    for (const pod of this.world.upgrades) {
      if (pod.taken) continue;
      if (Math.abs(pcx - pod.x) < 14 && Math.abs(pcy - pod.y) < 14) {
        // Take this pod and lock out the sibling pod on the same row
        for (const other of this.world.upgrades) {
          if (other.row === pod.row) other.taken = true;
        }
        if (pod.kind === 'hp') {
          this.maxHp = Math.min(8, this.maxHp + 1);
          this.hp = Math.min(this.maxHp, this.hp + 2);
        } else if (pod.kind === 'ammo') {
          this.maxAmmo = Math.min(16, this.maxAmmo + 2);
          this.ammo = this.maxAmmo;
        } else {
          this.gunMod = pod.kind;
          this.ammo = this.maxAmmo;
        }
        this.audio.playUpgrade();
        this.flashAlpha = 0.3;
        this.spawnParticles(pod.x, pod.y, COL_WHITE, 14, 120);
        this.spawnText(pod.x, pod.y - 12, pod.label, COL_RED);
      }
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bullets.splice(i, 1);
        continue;
      }
      if (b.isLaser) continue;

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const col = Math.floor(b.x / TILE);
      const row = Math.floor(b.y / TILE);
      const t = this.world.getTile(col, row);
      if (t === TileType.Solid) {
        this.spawnParticles(b.x, b.y, COL_WHITE, 3, 55);
        this.bullets.splice(i, 1);
        continue;
      }
      if (!b.fromEnemy && t === TileType.Destructible) {
        this.breakTile(col, row);
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.fromEnemy) {
        if (b.x >= this.px && b.x <= this.px + this.pw && b.y >= this.py && b.y <= this.py + this.ph) {
          this.bullets.splice(i, 1);
          this.damagePlayer();
        }
      } else {
        let hit = false;
        for (const e of this.world.enemies) {
          if (!e.alive) continue;
          if (b.x >= e.x - 2 && b.x <= e.x + e.w + 2 && b.y >= e.y - 2 && b.y <= e.y + e.h + 2) {
            this.damageEnemy(e, b.damage);
            hit = true;
            break;
          }
        }
        if (hit) this.bullets.splice(i, 1);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const activeTop = this.camY - 60;
    const activeBot = this.camY + GAME_H + 80;

    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      if (e.y < activeTop || e.y > activeBot) continue;

      e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      e.aiTimer += dt;

      if (e.kind === 'slime' || e.kind === 'spiker') {
        // Patrol along ledge without walking off edges or into walls
        const nextX = e.x + e.vx * dt;
        const edgeCol = Math.floor((e.vx > 0 ? nextX + e.w : nextX) / TILE);
        const bodyRow = Math.floor((e.y + e.h / 2) / TILE);
        const floorRow = Math.floor((e.y + e.h + 2) / TILE);
        const hitWall = this.world.getTile(edgeCol, bodyRow) !== TileType.Empty;
        const hasFloor = this.world.getTile(edgeCol, floorRow) !== TileType.Empty;
        if (hitWall || !hasFloor) {
          e.vx = -e.vx;
        } else {
          e.x = nextX;
        }
      } else if (e.kind === 'bat') {
        // Swoop horizontally back and forth across shaft
        const speed = 52;
        const nextX = e.x + e.dir * speed * dt;
        const col = Math.floor((e.dir > 0 ? nextX + e.w : nextX) / TILE);
        const row = Math.floor((e.y + e.h / 2) / TILE);
        if (this.world.getTile(col, row) === TileType.Solid) {
          e.dir = -e.dir;
        } else {
          e.x = nextX;
        }
        e.y += Math.sin(this.time * 5 + e.id) * 14 * dt;
      } else if (e.kind === 'floater') {
        // Gentle drift + fires slow readable red orb toward player every 2.2s
        e.x += Math.sin(this.time * 2.2 + e.id) * 18 * dt;
        if (e.aiTimer > 2.2 && Math.abs(e.y - this.py) < 150) {
          e.aiTimer = 0;
          const dx = this.px + this.pw / 2 - (e.x + e.w / 2);
          const dy = this.py + this.ph / 2 - (e.y + e.h / 2);
          const len = Math.hypot(dx, dy) || 1;
          this.bullets.push({
            x: e.x + e.w / 2,
            y: e.y + e.h / 2,
            vx: (dx / len) * 92,
            vy: (dy / len) * 92,
            life: 2.2,
            damage: 1,
            fromEnemy: true,
          });
        }
      }

      // Player <-> Enemy collision (Stomp check vs Damage!)
      const overlap =
        this.px < e.x + e.w &&
        this.px + this.pw > e.x &&
        this.py < e.y + e.h &&
        this.py + this.ph > e.y;

      if (overlap) {
        const fallingOntoTop = this.vy > 0 && this.py + this.ph - this.vy * dt <= e.y + 7;
        if (fallingOntoTop && e.stompable) {
          // STOMP! Bounce up, refill ammo, increment air combo!
          e.alive = false;
          this.vy = STOMP_BOUNCE_VEL;
          this.ammo = this.maxAmmo;
          this.hitstop = 0.048;
          this.kickY = 3.5;
          this.addShake(2.8, 0.09);
          this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, COL_WHITE, 12, 130);
          this.spawnGems(e.x + e.w / 2, e.y + e.h / 2, 3);
          this.registerComboHit(e.x + e.w / 2, e.y);
          this.audio.playStomp(this.combo);
        } else {
          this.damagePlayer();
        }
      }
    }
  }

  private updateGems(dt: number): void {
    const pcx = this.px + this.pw / 2;
    const pcy = this.py + this.ph / 2;
    for (let i = this.gemDrops.length - 1; i >= 0; i--) {
      const g = this.gemDrops[i];
      g.life -= dt;
      if (g.life <= 0) {
        this.gemDrops.splice(i, 1);
        continue;
      }
      // Subtle magnet toward player when close
      const dx = pcx - g.x;
      const dy = pcy - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 42) {
        g.vx += (dx / (dist || 1)) * 600 * dt;
        g.vy += (dy / (dist || 1)) * 600 * dt;
      } else {
        g.vy = Math.min(180, g.vy + 260 * dt);
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (dist < 11) {
        this.gems += g.value;
        this.audio.playGem();
        this.gemDrops.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private updateTexts(dt: number): void {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 26 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = COL_BG;
    ctx.fillRect(0, 0, GAME_W, GAME_H);

    // Camera shake + vertical kick
    const sx = this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0;
    const sy =
      (this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeMag) : 0) +
      Math.round(this.kickY);

    ctx.save();
    ctx.translate(sx, sy - Math.round(this.camY));

    // Subtle dark background shaft depth lines
    const startRow = Math.max(0, Math.floor(this.camY / TILE) - 1);
    const endRow = Math.min(this.world.rows.length - 1, Math.ceil((this.camY + GAME_H) / TILE) + 1);

    ctx.fillStyle = COL_WALL_SHADE;
    for (let r = startRow; r <= endRow; r++) {
      if (r % 4 === 0) {
        ctx.fillRect(TILE, r * TILE, GAME_W - TILE * 2, 1);
      }
    }

    // Tiles
    for (let r = startRow; r <= endRow; r++) {
      const row = this.world.rows[r];
      for (let c = 0; c < COLS; c++) {
        const t = row[c];
        if (t !== TileType.Empty) {
          drawTile(ctx, t, c * TILE, r * TILE, c === 0 || c === COLS - 1);
        }
      }
    }

    // Upgrade pods
    for (const pod of this.world.upgrades) {
      drawUpgradePod(ctx, pod, this.time);
    }

    // Gems
    for (const g of this.gemDrops) {
      ctx.fillStyle = COL_RED;
      ctx.fillRect(Math.round(g.x) - 2, Math.round(g.y) - 2, 4, 4);
      ctx.fillStyle = COL_WHITE;
      ctx.fillRect(Math.round(g.x) - 1, Math.round(g.y) - 1, 2, 2);
    }

    // Enemies
    for (const e of this.world.enemies) {
      if (!e.alive) continue;
      if (e.y < this.camY - 24 || e.y > this.camY + GAME_H + 24) continue;
      drawEnemy(ctx, e, this.time);
    }

    // Bullets & Lasers
    for (const b of this.bullets) {
      if (b.isLaser && b.laserLen) {
        ctx.fillStyle = COL_RED;
        ctx.fillRect(Math.round(b.x) - 4, Math.round(b.y), 8, b.laserLen);
        ctx.fillStyle = COL_WHITE;
        ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y), 4, b.laserLen);
      } else if (b.fromEnemy) {
        ctx.fillStyle = COL_RED;
        ctx.fillRect(Math.round(b.x) - 3, Math.round(b.y) - 3, 6, 6);
        ctx.fillStyle = COL_WHITE;
        ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);
      } else {
        ctx.fillStyle = COL_WHITE;
        ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 3, 4, 7);
        ctx.fillStyle = COL_RED;
        ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 3);
      }
    }

    // Player
    if (this.phase !== 'dead') {
      drawPlayer(
        ctx,
        this.px,
        this.py,
        this.pw,
        this.ph,
        this.facing,
        this.grounded,
        this.vy,
        this.shootFlash,
        this.invulnTimer,
        this.time
      );
    }

    // Particles & shells
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }

    // Floating combo/reward texts
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, Math.round(t.x), Math.round(t.y));
    }

    ctx.restore();

    // Screen flash
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(230, 46, 61, ${this.flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, GAME_W, GAME_H);
    }

    this.renderHud();
  }

  private renderHud(): void {
    const ctx = this.ctx;

    // Minimal crisp top bar (no cluttered boxes!)
    ctx.fillStyle = 'rgba(13, 13, 17, 0.82)';
    ctx.fillRect(0, 0, GAME_W, 20);

    // HP pips (top-left)
    for (let i = 0; i < this.maxHp; i++) {
      ctx.fillStyle = i < this.hp ? COL_RED : COL_WALL_SHADE;
      ctx.fillRect(6 + i * 9, 6, 7, 8);
    }

    // Depth & Score (top-right)
    ctx.fillStyle = COL_WHITE;
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${this.depthMeters}m`, GAME_W - 6, 13);

    // Combo badge (top-center when active)
    if (this.combo >= 2 && this.phase === 'playing') {
      ctx.fillStyle = this.combo >= 8 ? COL_RED : COL_WHITE;
      ctx.textAlign = 'center';
      ctx.fillText(`COMBO ${this.combo}x`, GAME_W / 2, 13);
    } else if (this.phase === 'playing') {
      ctx.fillStyle = COL_WHITE;
      ctx.textAlign = 'center';
      ctx.fillText(GUN_SPECS[this.gunMod].label, GAME_W / 2, 13);
    }

    // Vertical Charge Bar on right wall edge (Downwell signature!)
    if (this.phase === 'playing') {
      const barX = GAME_W - 11;
      const barTop = 36;
      const pipH = 7;
      for (let i = 0; i < this.maxAmmo; i++) {
        const filled = i < this.ammo;
        ctx.fillStyle = filled ? COL_WHITE : COL_WALL_SHADE;
        ctx.fillRect(barX, barTop + (this.maxAmmo - 1 - i) * (pipH + 2), 6, pipH);
        if (filled && i === this.ammo - 1) {
          ctx.fillStyle = COL_RED;
          ctx.fillRect(barX, barTop + (this.maxAmmo - 1 - i) * (pipH + 2), 6, 2);
        }
      }
    }

    if (this.phase === 'title') {
      ctx.fillStyle = 'rgba(13, 13, 17, 0.78)';
      ctx.fillRect(16, 76, GAME_W - 32, 198);
      ctx.strokeStyle = COL_WHITE;
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 76, GAME_W - 32, 198);

      ctx.textAlign = 'center';
      ctx.fillStyle = COL_WHITE;
      ctx.font = 'bold 26px monospace';
      ctx.fillText('KICKFALL', GAME_W / 2, 118);

      ctx.fillStyle = COL_RED;
      ctx.font = 'bold 8px monospace';
      ctx.fillText('WHITE = STOMP   RED = SHOOT', GAME_W / 2, 138);

      ctx.fillStyle = COL_WHITE;
      ctx.font = '8px monospace';
      ctx.fillText('A / D or ARROWS : MOVE', GAME_W / 2, 166);
      ctx.fillText('SPACE (GROUND)  : JUMP', GAME_W / 2, 180);
      ctx.fillText('SPACE (IN AIR)  : GUNBOOTS', GAME_W / 2, 194);
      ctx.fillText('STOMP TO RELOAD & CHAIN COMBO', GAME_W / 2, 212);

      if (Math.floor(this.time * 2.5) % 2 === 0) {
        ctx.fillStyle = COL_RED;
        ctx.font = 'bold 10px monospace';
        ctx.fillText('[ PRESS SPACE TO DROP ]', GAME_W / 2, 250);
      }
    } else if (this.phase === 'dead') {
      ctx.fillStyle = 'rgba(13, 13, 17, 0.86)';
      ctx.fillRect(24, 108, GAME_W - 48, 136);
      ctx.strokeStyle = COL_RED;
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 108, GAME_W - 48, 136);

      ctx.textAlign = 'center';
      ctx.fillStyle = COL_RED;
      ctx.font = 'bold 18px monospace';
      ctx.fillText('SHATTERED', GAME_W / 2, 138);

      ctx.fillStyle = COL_WHITE;
      ctx.font = '9px monospace';
      ctx.fillText(`DEPTH  ${this.depthMeters}m   BEST ${this.bestDepth}m`, GAME_W / 2, 164);
      ctx.fillText(`SCORE  ${this.getScore()}   BEST ${this.bestScore}`, GAME_W / 2, 180);
      ctx.fillText(`MAX COMBO  ${this.bestRunCombo}x`, GAME_W / 2, 196);

      if (this.deadTimer > 0.22) {
        ctx.fillStyle = COL_RED;
        ctx.font = 'bold 9px monospace';
        ctx.fillText('SPACE / R — INSTANT RETRY', GAME_W / 2, 226);
      }
    }
  }
}
