import { applyConsequence } from './breakthrough';
import { arts, balance, byId, consequences, skills, spoils, type Art, type Effect, type Skill } from './data';
import { clampAttribute, monthlyGain } from './life';
import type { Rng } from './rng';
import { LAST_STAGE, realmIndex, requiredCultivation } from './stages';
import { advanceMonth } from './time';
import type { AttributeId, Life, LivingSave } from './types';

const ATTRIBUTE_NAMES: Record<AttributeId, string> = { insight: '悟性', mood: '心境', luck: '運氣' };

/** 靈石的收入與價格都隨大境界放大 */
export function scaleStones(life: Life, value: number): number {
  return Math.round(value * (balance.stones.realmScale[realmIndex(life.stage)] ?? 1));
}

export function gainCultivation(life: Life, months: number): number {
  const before = life.cultivation;
  life.cultivation = Math.min(requiredCultivation(life.stage), before + monthlyGain(life) * months);
  return life.cultivation - before;
}

export function inflict(save: LivingSave, rng: Rng, id: string): string | undefined {
  if (save.life.afflictions.some((affliction) => affliction.id === id)) return undefined;
  const consequence = byId(consequences, id);
  applyConsequence(save.life, save.meta, rng, consequence);
  return `${consequence.name}：${consequence.effect}`;
}

export const learnableSkills = (life: Life, rank?: Skill['rank']): Skill[] =>
  skills.filter((s) => life.roots.includes(s.element) && !life.knownSkills.includes(s.id) && (!rank || s.rank === rank));

/** 秘境專屬的功法不會在其他地方出現 */
export const learnableArts = (life: Life): Art[] =>
  arts.filter((art) => !art.secret && !life.knownArts.includes(art.id));

export function learnSkill(life: Life, skill: Skill): string {
  life.knownSkills.push(skill.id);
  // 不自動裝上：輔助技法佔去出手機會，未必讓戰力提升，交給玩家在整備時決定
  return `習得技法「${skill.name}」，可在整備中裝上`;
}

export function learnArt(life: Life, art: Art): string {
  life.knownArts.push(art.id);
  life.loadout.art ??= art.id;
  return `習得功法「${art.name}」`;
}

export interface EffectResult {
  notes: string[];
  /** 等待期間壽元耗盡 */
  died: boolean;
}

/** 依序套用奇遇、商品與戰利品的效果，回傳給玩家看的收穫說明 */
export function applyEffects(save: LivingSave, rng: Rng, effects: Effect[]): EffectResult {
  const { life } = save;
  const notes: string[] = [];
  const cultivate = (months: number) => {
    const gained = gainCultivation(life, months);
    if (gained >= 0.05) notes.push(`修為增加 ${gained.toFixed(1)}`);
  };
  for (const effect of effects) {
    switch (effect.type) {
      case 'cultivation':
        cultivate(effect.months);
        break;
      case 'loseCultivation': {
        const lost = life.cultivation * effect.ratio;
        life.cultivation -= lost;
        if (lost >= 0.05) notes.push(`修為損失 ${lost.toFixed(1)}`);
        break;
      }
      case 'stones': {
        const gained = scaleStones(life, effect.value);
        life.stones += gained;
        notes.push(`靈石 +${gained}`);
        break;
      }
      case 'attribute': {
        const before = life.attributes[effect.id];
        life.attributes[effect.id] = clampAttribute(before + effect.value);
        const change = life.attributes[effect.id] - before;
        if (change) notes.push(`${ATTRIBUTE_NAMES[effect.id]} ${change > 0 ? '+' : '-'}${Math.abs(change)}`);
        break;
      }
      case 'skill': {
        // 指定的等級都學會時，退而求其次；全部學會則化為修為
        const ranked = learnableSkills(life, effect.rank);
        const pool = ranked.length ? ranked : learnableSkills(life);
        if (pool.length) notes.push(learnSkill(life, rng.pick(pool)));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'art': {
        const pool = effect.id ? arts.filter((a) => a.id === effect.id && !life.knownArts.includes(a.id)) : learnableArts(life);
        if (pool.length) notes.push(learnArt(life, rng.pick(pool)));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'affliction': {
        const note = inflict(save, rng, effect.id);
        if (note) notes.push(note);
        break;
      }
      case 'heal': {
        const healed = life.afflictions.filter((a) => a.id === 'meridian' || a.id === 'unsettled');
        life.afflictions = life.afflictions.filter((a) => !healed.includes(a));
        notes.push(...healed.map((a) => `${byId(consequences, a.id).name}痊癒`));
        break;
      }
      case 'lifespan':
        life.lifespanMonths += effect.years * 12;
        notes.push(`壽元 +${effect.years} 年`);
        break;
      case 'aid': {
        const before = life.breakthroughAid;
        life.breakthroughAid = Math.min(balance.breakthrough.aidMax, before + effect.value);
        const added = life.breakthroughAid - before;
        if (added > 1e-9) notes.push(`下次突破成功率 +${Math.round(added * 100)}%`);
        break;
      }
      case 'flag':
        if (!life.flags.includes(effect.id)) life.flags.push(effect.id);
        break;
      case 'clearFlag':
        life.flags = life.flags.filter((id) => id !== effect.id);
        break;
      case 'wait':
        for (let i = 0; i < effect.months; i++) {
          if (advanceMonth(save, rng, 'travel')) return { notes, died: true };
        }
        break;
      case 'fight':
        life.encounter = {
          enemyId: effect.enemyId,
          stage: Math.min(LAST_STAGE, Math.max(0, life.stage + effect.offset)),
          strength: effect.strength,
          deadly: effect.deadly,
          ...(effect.spoils && { spoils: effect.spoils }),
        };
        break;
    }
  }
  return { notes, died: false };
}

export const spoilEffects = (id: string): Effect[] => byId(spoils, id).effects;
