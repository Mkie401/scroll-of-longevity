import { applyConsequence, settledBonus, settlingMonthsLeft } from './breakthrough';
import { arts, balance, byId, consequences, elements, gearRules, origins, pills, relicRules, sects, skills, spoils, type Art, type Effect, type Skill } from './data';
import { gainClue } from './clues';
import { meetEnemy } from './foes';
import { gainGear, rollGear } from './gear';
import { clampAttribute, isFull, monthlyGain } from './life';
import { gainPill, rollPill } from './pills';
import { describeBoons } from './boons';
import { claimRelic } from './relics';
import type { Rng } from './rng';
import { addMerit, enterSect, matchingSects, rivalsOf, sectOf, whyCannotJoin } from './sect';
import { LAST_STAGE, realmIndex, requiredCultivation } from './stages';
import { advanceMonth } from './time';
import type { AttributeId, Life, LivingSave } from './types';

const ATTRIBUTE_NAMES: Record<AttributeId, string> = { insight: '悟性', mood: '心境', luck: '運氣' };

/** 靈石的收入與價格都隨大境界放大 */
export function scaleStones(life: Life, value: number): number {
  return Math.round(value * (balance.stones.realmScale[realmIndex(life.stage)] ?? 1));
}

/** 坊市價格，商賈出身另有折扣 */
export const priceOf = (life: Life, value: number): number =>
  Math.round(scaleStones(life, value) * (byId(origins, life.originId).discount ?? 1));

/** 遊歷、差事與奇遇的修為以打坐月數計；境界愈高，一次際遇抵得上愈久的苦修 */
export function gainCultivation(life: Life, sittingMonths: number): number {
  const before = life.cultivation;
  const months = sittingMonths * balance.travel.gainByRealm[realmIndex(life.stage)]!;
  life.cultivation = Math.min(requiredCultivation(life.stage), before + monthlyGain(life) * months);
  return life.cultivation - before;
}

/** 帶著醫者的療傷丹，用掉後消失 */
export const MEDICINE = 'healerMedicine';
/** 丹藥治得好的傷 */
const CURABLE = ['meridian', 'unsettled'];

export function inflict(save: LivingSave, rng: Rng, id: string): string | undefined {
  const { life } = save;
  if (life.afflictions.some((affliction) => affliction.id === id)) return undefined;
  const consequence = byId(consequences, id);
  if (CURABLE.includes(id) && life.flags.includes(MEDICINE)) {
    life.flags = life.flags.filter((flag) => flag !== MEDICINE);
    return `服下醫者的療傷丹，免去${consequence.name}`;
  }
  applyConsequence(save.life, save.meta, rng, consequence);
  return `${consequence.name}：${consequence.effect}`;
}

/**
 * 在宗門之外能學到的技法。內門與真傳技法只在門內傳授，屬於靈根的外門技法則流傳在外；
 * 體修、神識等流派的技法須拜入宗門才學得到。
 */
export function learnableSkills(life: Life): Skill[] {
  const everything = life.knownArts.some((id) => byId(arts, id).layers?.some((layer) => layer.passive.anyElement));
  return skills.filter((s) =>
    !life.knownSkills.includes(s.id) &&
    s.rank === 'outer' && elements.some(({ id }) => id === s.element) && (everything || life.roots.includes(s.element)));
}

/** 奇遇與秘境才有的機緣：不拘靈根的罕見技法 */
const rareSkills = (life: Life): Skill[] => skills.filter((s) => s.rank === 'wander' && !life.knownSkills.includes(s.id));

/** 秘境專屬與宗門的鎮派功法不會在其他地方出現 */
export const learnableArts = (life: Life): Art[] =>
  arts.filter((art) => !art.secret && !art.sect && !life.knownArts.includes(art.id));

/** 這些效果對現在的角色毫無作用時回傳原因，避免白花靈石或貢獻 */
export function whyUseless(life: Life, effects: Effect[]): string | null {
  const useless = effects.every((effect) => {
    switch (effect.type) {
      case 'cultivation': return isFull(life);
      case 'heal': return !life.afflictions.some((a) => CURABLE.includes(a.id));
      case 'skill': return learnableSkills(life).length === 0;
      case 'art': return learnableArts(life).length === 0;
      default: return false;
    }
  });
  return useless ? '目前用不上' : null;
}

/** 把 @own、@rival 換成同門或敵宗弟子 */
function resolveEnemy(life: Life, rng: Rng, enemyId: string): string {
  if (!enemyId.startsWith('@')) return enemyId;
  const sect = sectOf(life);
  if (!sect) throw new Error('沒有宗門可對應');
  return enemyId === '@own' ? sect.disciple : rng.pick(rivalsOf(sect)).disciple;
}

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
        const ranked = effect.rank === 'inner' ? rareSkills(life) : [];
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
        const healed = life.afflictions.filter((a) => CURABLE.includes(a.id));
        life.afflictions = life.afflictions.filter((a) => !healed.includes(a));
        notes.push(...healed.map((a) => `${byId(consequences, a.id).name}痊癒`));
        break;
      }
      case 'lifespan':
        life.lifespanMonths += effect.years * 12;
        notes.push(`壽元 +${effect.years} 年`);
        break;
      case 'pill': {
        const pill = effect.id ? byId(pills, effect.id) : rollPill(life, rng, effect.major);
        if (pill) notes.push(gainPill(life, pill));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'settle': {
        const before = settledBonus(life);
        life.settledMonths += Math.min(effect.months, settlingMonthsLeft(life));
        const deepened = settledBonus(life) - before;
        if (deepened > 0) notes.push(`沉澱加深，突破成功率 +${+(deepened * 100).toFixed(1)}%`);
        break;
      }
      case 'page':
        if (!save.meta.pages.includes(effect.id)) save.meta.pages.push(effect.id);
        break;
      case 'clue': {
        const note = gainClue(save, effect.id);
        if (note) notes.push(note);
        break;
      }
      case 'flag':
        if (!life.flags.includes(effect.id)) life.flags.push(effect.id);
        break;
      case 'clearFlag':
        life.flags = life.flags.filter((id) => id !== effect.id);
        break;
      case 'merit': {
        const note = addMerit(life, effect.value);
        if (note) notes.push(note);
        break;
      }
      case 'gear': {
        const item = rollGear(life, rng, effect.slot, effect.better);
        if (item) notes.push(gainGear(life, item));
        else notes.push(...applyEffects(save, rng, [{ type: 'stones', value: gearRules.rules.spareStones }]).notes);
        break;
      }
      case 'relic': {
        const relic = claimRelic(save, rng);
        if (relic) notes.push(`得到飾品「${relic.name}」，${describeBoons(relic.effects)}，此後每一世都帶著`);
        else notes.push(...applyEffects(save, rng, relicRules.exhausted).notes);
        break;
      }
      case 'joinSect': {
        const options = effect.sect === 'match' ? matchingSects(life) : sects.filter((s) => s.id === effect.sect && !whyCannotJoin(life, s));
        if (options.length) notes.push(...enterSect(life, save.meta, rng.pick(options)));
        break;
      }
      case 'wait':
        for (let i = 0; i < effect.months; i++) {
          if (advanceMonth(save, rng, 'travel')) return { notes, died: true };
        }
        break;
      case 'fight':
        if (effect.enemyId === '@local') {
          meetEnemy(life, rng, effect.offset, effect.strength, effect.deadly);
          if (effect.spoils) life.encounter!.spoils = effect.spoils;
          break;
        }
        life.encounter = {
          enemyId: resolveEnemy(life, rng, effect.enemyId),
          stage: Math.min(LAST_STAGE, Math.max(0, life.stage + effect.offset)),
          strength: effect.strength,
          deadly: effect.deadly,
          ...(effect.spoils && { spoils: effect.spoils }),
          ...(effect.kind && { kind: effect.kind }),
        };
        break;
    }
  }
  return { notes, died: false };
}

export const spoilEffects = (id: string): Effect[] => byId(spoils, id).effects;
