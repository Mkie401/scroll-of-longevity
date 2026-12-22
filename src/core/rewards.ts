import { applyConsequence } from './breakthrough';
import { arts, balance, byId, consequences, gearRules, origins, sects, skills, spoils, type Art, type Effect, type Skill } from './data';
import { gainGear, rollGear } from './gear';
import { PILL, clampAttribute, isFull, monthlyGain } from './life';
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

export function inflict(save: LivingSave, rng: Rng, id: string): string | undefined {
  if (save.life.afflictions.some((affliction) => affliction.id === id)) return undefined;
  const consequence = byId(consequences, id);
  applyConsequence(save.life, save.meta, rng, consequence);
  return `${consequence.name}：${consequence.effect}`;
}

/**
 * 在宗門之外能學到的技法。七大宗門的內門與真傳技法只在門內傳授，
 * 外門技法與尚未開放的宗門（雷、冰、毒）則流傳在外。
 */
export function learnableSkills(life: Life): Skill[] {
  const everything = life.knownArts.some((id) => byId(arts, id).layers?.some((layer) => layer.passive.anyElement));
  return skills.filter((s) =>
    !life.knownSkills.includes(s.id) &&
    (s.rank === 'outer' || (s.rank === 'inner' && !sects.some((sect) => sect.skills.includes(s.id)))) &&
    (life.roots.includes(s.element) || (everything && s.element !== 'formless')));
}

/** 奇遇與秘境才有的機緣：內門技法，或不拘靈根的罕見技法 */
const rareSkills = (life: Life): Skill[] => [
  ...learnableSkills(life).filter((s) => s.rank === 'inner'),
  ...skills.filter((s) => s.rank === 'wander' && !life.knownSkills.includes(s.id)),
];

/** 秘境專屬與宗門的鎮派功法不會在其他地方出現 */
export const learnableArts = (life: Life): Art[] =>
  arts.filter((art) => !art.secret && !art.sect && !life.knownArts.includes(art.id));

/** 這些效果對現在的角色毫無作用時回傳原因，避免白花靈石或貢獻 */
export function whyUseless(life: Life, effects: Effect[]): string | null {
  const useless = effects.every((effect) => {
    switch (effect.type) {
      case 'cultivation': return isFull(life);
      case 'heal': return !life.afflictions.some((a) => a.id === 'meridian' || a.id === 'unsettled');
      case 'aid': return life.breakthroughAid >= balance.breakthrough.aidMax - 1e-9;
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

/** 記下這一世服過丹藥，影響「不假外物」 */
export function takePill(life: Life): void {
  if (!life.flags.includes(PILL)) life.flags.push(PILL);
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
        takePill(life);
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
