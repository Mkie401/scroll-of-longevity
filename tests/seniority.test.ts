import { describe, expect, it } from 'vitest';
import { foeName } from '../src/core/circle';
import { byId, enemies, factionRules, sects } from '../src/core/data';
import { act } from '../src/core/game';
import { addressed } from '../src/core/seniority';
import { enemyFighter } from '../src/core/travel';
import type { Encounter } from '../src/core/types';
import { born, living } from './helpers';

const SOUL = 12;
const foe = (stage: number, change: Partial<Encounter> = {}): Encounter => ({ enemyId: 'taibaiDisciple', stage, strength: 1, deadly: false, ...change });
const shown = (encounter: Encounter) => foeName(born(1).life, encounter, byId(enemies, encounter.enemyId).name);

describe('化神以上的宗門中人稱長老', () => {
  it('十八宗到化神才改稱，戰報與敵人名牌一致', () => {
    for (const { disciple, name } of sects) {
      for (const [stage, title] of [[SOUL - 1, '弟子'], [SOUL, '長老'], [23, '長老']] as const) {
        const encounter = foe(stage, { enemyId: disciple });
        expect(shown(encounter)).toBe(name + title);
        expect(enemyFighter(encounter).name).toBe(name + title);
      }
    }
  });

  it('有職稱的一併改，有名字的不受影響', () => {
    expect(shown(foe(SOUL, { name: factionRules.tithe.enforcer.name }))).toBe('執法長老');
    expect(shown(foe(SOUL, { name: '沈青' }))).toBe('沈青');
    expect(addressed('獵殺正派弟子', SOUL)).toBe('獵殺正派長老');
  });

  it('打完之後，結果也稱長老', () => {
    const save = born(1, { stage: SOUL, maxStage: SOUL });
    save.life.encounter = foe(SOUL, { strength: 0.01 });
    const { save: next, battle } = act(save, { type: 'fight' }) as ReturnType<typeof act> & { battle?: { enemyName?: string } };
    expect(battle?.enemyName).toBe('太白劍宮長老');
    expect(living(next).life.encounter).toBeNull();
  });
});
