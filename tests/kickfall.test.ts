import { describe, expect, it } from 'vitest';
import { TileType } from '../src/constants';
import { evaluateComboReward } from '../src/game';
import { isRowPassable, ShaftWorld } from '../src/world';

describe('KICKFALL core logic', () => {
  it('generates 150 rows with every single row passable (no softlocks)', () => {
    const world = new ShaftWorld();
    world.reset();
    world.ensureRows(150);
    expect(world.rows.length).toBeGreaterThanOrEqual(150);
    for (let r = 0; r < world.rows.length; r++) {
      expect(isRowPassable(world.rows[r])).toBe(true);
      expect(world.rows[r][0]).toBe(TileType.Solid);
      expect(world.rows[r][world.rows[r].length - 1]).toBe(TileType.Solid);
    }
  });

  it('spawns both stompable (white) and non-stompable (red) enemies', () => {
    const world = new ShaftWorld();
    world.reset();
    world.ensureRows(120);
    const stompable = world.enemies.filter((e) => e.stompable);
    const nonStompable = world.enemies.filter((e) => !e.stompable);
    expect(stompable.length).toBeGreaterThan(0);
    expect(nonStompable.length).toBeGreaterThan(0);
  });

  it('awards combo milestones at 8x, 15x, and 20x+', () => {
    expect(evaluateComboReward(7).label).toBeNull();
    expect(evaluateComboReward(8)).toEqual({ gemsBonus: 100, healHp: 0, label: '8x +100' });
    expect(evaluateComboReward(15)).toEqual({ gemsBonus: 200, healHp: 1, label: '15x +1 HP!' });
    expect(evaluateComboReward(20).healHp).toBe(1);
  });
});
