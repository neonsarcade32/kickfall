import { COLS, TILE, TileType } from './constants';
import type { Enemy, EnemyKind, GunMod, UpgradePod } from './constants';

export class ShaftWorld {
  rows: TileType[][] = [];
  enemies: Enemy[] = [];
  upgrades: UpgradePod[] = [];
  private nextEnemyId = 1;
  private lastGapCenter = Math.floor(COLS / 2);
  private nextUpgradeRow = 70; // ~200m mark (1 row = ~3m)

  reset(): void {
    this.rows = [];
    this.enemies = [];
    this.upgrades = [];
    this.nextEnemyId = 1;
    this.lastGapCenter = Math.floor(COLS / 2);
    this.nextUpgradeRow = 70;

    // Starting entry chamber (rows 0..14): clean drop-in with safe ledges & first 2 stompable slimes
    for (let r = 0; r < 15; r++) {
      const row = this.blankRow();
      if (r === 6) {
        // Starting platform on left-center, wide open drop on right
        for (let c = 4; c <= 10; c++) row[c] = TileType.Platform;
      }
      if (r === 11) {
        // Destructible crimson bridge to teach shooting right away!
        for (let c = 5; c <= 9; c++) row[c] = TileType.Destructible;
      }
      if (r === 14) {
        for (let c = 1; c <= 4; c++) row[c] = TileType.Solid;
        for (let c = 10; c <= 13; c++) row[c] = TileType.Solid;
      }
      this.rows.push(row);
    }

    // Spawn 2 welcoming stompable white slimes below the destructible bridge
    this.spawnEnemy('slime', 2.5 * TILE, 13 * TILE);
    this.spawnEnemy('slime', 11.5 * TILE, 13 * TILE);
    this.ensureRows(50);
  }

  private blankRow(): TileType[] {
    const row = new Array<TileType>(COLS).fill(TileType.Empty);
    row[0] = TileType.Solid;
    row[COLS - 1] = TileType.Solid;
    return row;
  }

  getTile(col: number, row: number): TileType {
    if (col < 0 || col >= COLS) return TileType.Solid;
    if (row < 0) return TileType.Empty;
    if (row >= this.rows.length) return TileType.Empty;
    return this.rows[row][col];
  }

  setTile(col: number, row: number, type: TileType): void {
    if (col <= 0 || col >= COLS - 1 || row < 0 || row >= this.rows.length) return;
    this.rows[row][col] = type;
  }

  ensureRows(targetRow: number): void {
    while (this.rows.length <= targetRow) {
      const r = this.rows.length;
      if (r === this.nextUpgradeRow) {
        this.generateUpgradeChamber();
        this.nextUpgradeRow += 75;
      } else {
        this.generateChunk();
      }
    }
  }

  private generateUpgradeChamber(): void {
    // 2 empty approach rows
    this.rows.push(this.blankRow());
    this.rows.push(this.blankRow());

    const podRow = this.rows.length + 1;
    this.rows.push(this.blankRow());
    this.rows.push(this.blankRow());

    // Safe floor with destructible center exit!
    const floor = this.blankRow();
    for (let c = 1; c <= 5; c++) floor[c] = TileType.Solid;
    for (let c = 6; c <= 8; c++) floor[c] = TileType.Destructible;
    for (let c = 9; c <= 13; c++) floor[c] = TileType.Solid;
    this.rows.push(floor);
    this.rows.push(this.blankRow());
    this.rows.push(this.blankRow());

    // Pick 2 distinct upgrades (1 weapon mod + 1 stat boost or another mod)
    const mods: Array<{ kind: GunMod; label: string }> = [
      { kind: 'triple', label: 'TRIPLE' },
      { kind: 'shotgun', label: 'SHOTGUN' },
      { kind: 'laser', label: 'LASER' },
    ];
    const mod = mods[Math.floor(Math.random() * mods.length)];
    const stat = Math.random() < 0.5 ? { kind: 'hp' as const, label: '+1 HP' } : { kind: 'ammo' as const, label: '+2 AMMO' };

    this.upgrades.push(
      { x: 3.5 * TILE, y: (podRow + 0.3) * TILE, kind: mod.kind, label: mod.label, taken: false, row: podRow },
      { x: 11.5 * TILE, y: (podRow + 0.3) * TILE, kind: stat.kind, label: stat.label, taken: false, row: podRow }
    );
  }

  private generateChunk(): void {
    const startRow = this.rows.length;
    const depthFactor = Math.min(1, startRow / 260); // 0 -> 1 difficulty ramp
    const chunkHeight = 6 + Math.floor(Math.random() * 4);

    // Drift guaranteed passable gap center smoothly so player always has a clean vertical flow
    const drift = Math.floor(Math.random() * 5) - 2;
    this.lastGapCenter = Math.max(3, Math.min(COLS - 4, this.lastGapCenter + drift));
    const gapHalf = 2; // 5-tile-wide guaranteed passable corridor (may contain destructibles or platforms)

    const shelfRowOffset = 2 + Math.floor(Math.random() * 2);

    for (let i = 0; i < chunkHeight; i++) {
      const row = this.blankRow();
      const absRow = startRow + i;

      if (i === shelfRowOffset) {
        const useBridge = Math.random() < 0.55;
        for (let c = 1; c < COLS - 1; c++) {
          const inGap = Math.abs(c - this.lastGapCenter) <= gapHalf;
          if (!inGap) {
            row[c] = TileType.Solid;
          } else if (useBridge && Math.abs(c - this.lastGapCenter) <= 1) {
            row[c] = Math.random() < 0.65 ? TileType.Destructible : TileType.Platform;
          }
        }
      } else if (i === shelfRowOffset - 1) {
        // Optional spikes or enemies standing on top of the solid ledge we're about to place?
        // Wait: spikes go on i === shelfRowOffset - 1 ONLY when row below is solid!
        // We'll place spikes and enemies right after pushing the chunk so we can inspect rows cleanly.
      } else if (i === chunkHeight - 1 && Math.random() < 0.45) {
        // Small floating island or one-way platform for bounce rhythm
        const islandCol = 2 + Math.floor(Math.random() * (COLS - 5));
        const islandLen = 2 + Math.floor(Math.random() * 2);
        const tileType = Math.random() < 0.5 ? TileType.Platform : TileType.Destructible;
        for (let k = 0; k < islandLen; k++) {
          if (islandCol + k < COLS - 1) row[islandCol + k] = tileType;
        }
      }

      // Occasional wall protrusion
      if (i !== shelfRowOffset && Math.random() < 0.16) {
        if (Math.random() < 0.5 && this.lastGapCenter > 4) row[1] = TileType.Solid;
        else if (this.lastGapCenter < COLS - 5) row[COLS - 2] = TileType.Solid;
      }

      this.rows.push(row);
      void absRow;
    }

    // Populate hazards & enemies inside this chunk
    const ledgeRow = startRow + shelfRowOffset;
    const aboveLedge = ledgeRow - 1;
    let enemiesInChunk = 0;
    const maxEnemies = 2 + (Math.random() < 0.45 + depthFactor * 0.45 ? 1 : 0);

    // 1. Spikes or ground enemies on top of solid ledges
    for (let c = 1; c < COLS - 1; c++) {
      if (this.rows[ledgeRow][c] === TileType.Solid && this.rows[aboveLedge][c] === TileType.Empty) {
        const roll = Math.random();
        if (roll < 0.14 + depthFactor * 0.14) {
          this.rows[aboveLedge][c] = TileType.Spike;
        } else if (enemiesInChunk < maxEnemies && roll < 0.34 + depthFactor * 0.15) {
          const kind: EnemyKind = Math.random() < 0.58 - depthFactor * 0.2 ? 'slime' : 'spiker';
          this.spawnEnemy(kind, c * TILE + 1, aboveLedge * TILE + 2);
          enemiesInChunk++;
        }
      }
    }

    // 2. Airborne enemies (Bats = white stompable, Floaters = red shootable) in open shaft
    if (enemiesInChunk < maxEnemies) {
      const airRow = startRow + Math.min(chunkHeight - 1, shelfRowOffset + 2);
      const airCol = Math.max(2, Math.min(COLS - 3, this.lastGapCenter + (Math.random() < 0.5 ? -1 : 1)));
      if (this.rows[airRow] && this.rows[airRow][airCol] === TileType.Empty) {
        const kind: EnemyKind = Math.random() < 0.62 - depthFactor * 0.22 ? 'bat' : 'floater';
        this.spawnEnemy(kind, airCol * TILE + 1, airRow * TILE + 2);
      }
    }
  }

  spawnEnemy(kind: EnemyKind, x: number, y: number): Enemy {
    const stompable = kind === 'slime' || kind === 'bat';
    const hp = kind === 'spiker' ? 2 : kind === 'floater' ? 2 : 1;
    const enemy: Enemy = {
      id: this.nextEnemyId++,
      kind,
      x,
      y,
      vx: kind === 'slime' || kind === 'spiker' ? (Math.random() < 0.5 ? -26 : 26) : 0,
      vy: 0,
      w: 14,
      h: 12,
      hp,
      stompable,
      hurtTimer: 0,
      aiTimer: Math.random() * 1.5,
      dir: Math.random() < 0.5 ? -1 : 1,
      alive: true,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  pruneAbove(minRow: number): void {
    const minY = minRow * TILE;
    this.enemies = this.enemies.filter((e) => e.alive && e.y > minY);
    this.upgrades = this.upgrades.filter((u) => !u.taken && u.y > minY);
  }
}

export function isRowPassable(row: TileType[]): boolean {
  for (let c = 1; c < row.length - 1; c++) {
    if (row[c] !== TileType.Solid) return true;
  }
  return false;
}
