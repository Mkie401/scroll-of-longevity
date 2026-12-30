import { needsRoot } from './arts';
import { boonFactor } from './boons';
import { bodyAllowsSkill } from './crippled';
import { byId, commons, enemies, facilities, ranks, sects, skills, type Facility, type FacilityOption, type Skill } from './data';
import { wornItem } from './gear';
import { addChronicle, addCultivation, addLog, clampAttribute, isFull, isRootless, monthlyGain, remainingMonths } from './life';
import { MASTERY_MAX, gainMastery, masteryLevel } from './mastery';
import { gainCultivation, inflict, learnSkill, scaleStones } from './rewards';
import type { Rng } from './rng';
import { addMerit, rivalsOf, sectOf } from './sect';
import { requireHall } from './sect-hall';
import { realmIndex } from './stages';
import { advanceMonth } from './time';
import { customOf, growBody, isHome, swordInsights } from './training';
import type { Encounter, Life, LivingSave } from './types';
import { percent, whole } from './numbers';

/** 自家宗門的專屬設施；還沒定下來的宗門為 null */
export const facilityOf = (life: Life): Facility | null => facilities.find(({ sect }) => sect === life.sect?.id) ?? null;

const usesKey = (life: Life, { id, limit }: FacilityOption): string =>
  (limit?.per === 'realm' ? `${id}:${realmIndex(life.stage)}` : id);

/** 還能再做幾次，沒有限制時為 null */
export const usesLeft = (life: Life, option: FacilityOption): number | null =>
  (option.limit ? Math.max(0, option.limit.count - (life.training.uses[usesKey(life, option)] ?? 0)) : null);

/** 這名對手使得出、而自己可以奪來的異屬性技法 */
function seizable(life: Life, sectId: string): Skill[] {
  return byId(sects, sectId).skills.slice(0, Math.max(1, realmIndex(life.stage))).map((id) => byId(skills, id))
    .filter((skill) => !(isRootless(life) && needsRoot(skill)))
    .filter(({ id, element }) => !life.roots.includes(element) && !life.knownSkills.includes(id) && bodyAllowsSkill(life, byId(skills, id)));
}

const captives = (life: Life) => {
  const own = sectOf(life);
  return own ? rivalsOf(own).filter(({ id }) => seizable(life, id).length > 0) : [];
};

/** 這個大境界要花的月數與貢獻 */
export const costOf = (life: Life, { months, merit = 0, byRealm }: FacilityOption): { months: number; merit: number } =>
  (byRealm ? { months: byRealm.months[realmIndex(life.stage)]!, merit: byRealm.merit[realmIndex(life.stage)]! } : { months, merit });

/** 只給修為的設施，對無靈根沒有用處 */
const ROOTLESS = '沒有靈根，修為只能從對戰得來';

/** 現在不能這麼做的原因，可以時為 null */
export function whyCannotUse(life: Life, option: FacilityOption): string | null {
  const facility = facilityOf(life);
  if (!isHome(life)) return '須回到自家山門';
  if (facility?.options.includes(option) && life.sect!.rank < facility.minRank) return `須為${ranks[facility.minRank]!.name}`;
  if (life.sect!.rank < (option.minRank ?? 0)) return `須為${ranks[option.minRank!]!.name}`;
  if (usesLeft(life, option) === 0) return option.limit!.per === 'realm' ? '此境界已不能再用' : '已至極限';
  if (scaleStones(life, option.stones) > life.stones) return '靈石不足';
  if (costOf(life, option).merit > life.sect!.merit) return '貢獻不足';
  const { effect } = option;
  const { training } = life;
  switch (effect.type) {
    case 'temper': return wornItem(life, effect.slot) ? null : effect.slot === 'sword' ? '身上沒有劍' : '身上沒有衣甲';
    case 'antidote': return training.antidotes >= effect.max ? `最多收著 ${effect.max} 份` : null;
    case 'mastery': return life.loadout.skills.some((id) => masteryLevel(life, id) < MASTERY_MAX) ? null : '裝備的技法都已練至極致';
    case 'fire':
      if (isRootless(life)) return ROOTLESS;
      if (isFull(life)) return '修為已滿';
      return life.afflictions.some(({ id }) => id === 'meridian') ? '經脈未癒' : null;
    case 'vein':
      if (isRootless(life)) return '沒有靈根，引不動靈脈';
      return isFull(life) ? '修為已滿' : null;
    case 'lecture':
      if (isRootless(life)) return ROOTLESS;
      return isFull(life) ? '修為已滿' : null;
    case 'burden': return isFull(life) ? '修為已滿' : null;
    case 'comprehend': return clampAttribute(life.attributes.insight + 1) === life.attributes.insight ? '悟性已至極致' : null;
    case 'swordInsight':
      return training.insights.length === effect.talents.length && training.pursuit >= effect.maxPursuit ? '殘劍已盡數悟透' : null;
    case 'prison': return captives(life).length ? null : '牢中已無可奪之技';
    case 'sacrifice':
      return effect.years && remainingMonths(life) <= (effect.years + 1) * 12 ? '壽元已不足以獻祭' : null;
    case 'retreat': return isRootless(life) ? ROOTLESS : null;
    case 'herb': return null;
  }
}

/** 在劍塚悟出東西的機率 */
export function insightChance(life: Life, { effect }: FacilityOption): number | null {
  if (effect.type !== 'swordInsight') return null;
  return Math.min(1, Math.max(0.05, effect.base + (life.attributes.insight - 5) * effect.perInsight));
}

/** 使用共用設施、專屬設施或血祭，回傳壽元是否在途中耗盡 */
export function applyFacility(save: LivingSave, rng: Rng, id: string): boolean {
  const { life } = save;
  requireHall(life);
  const option = [...commons, ...(facilityOf(life)?.options ?? []), ...(customOf(life)?.sacrifices ?? [])].find((o) => o.id === id);
  if (!option) throw new Error('宗門裡沒有這件事');
  const reason = whyCannotUse(life, option);
  if (reason) throw new Error(reason);
  const { effect, text, failText = '' } = option;
  const { months, merit } = costOf(life, option);
  const { training } = life;
  const key = usesKey(life, option);
  life.stones -= scaleStones(life, option.stones);
  life.sect!.merit -= merit;
  const before = life.cultivation;
  for (let i = 0; i < months; i++) {
    // 祖地閉關只求修為，坐滿便出關
    if (effect.type === 'retreat' && isFull(life)) break;
    if (effect.type === 'burden' || effect.type === 'retreat' || effect.type === 'vein' ? advanceMonth(save, rng, 'burden', effect.sitFactor) : advanceMonth(save, rng, 'travel')) return true;
  }

  const notes: (string | undefined)[] = [];
  let failed = false;
  switch (effect.type) {
    case 'temper': {
      const item = wornItem(life, effect.slot)!;
      training.tempered = [...training.tempered.filter((t) => t.id !== item.id), { id: item.id, monthsLeft: effect.months }];
      notes.push(`${item.name}在${effect.months}個月內效果為 ${percent(effect.factor)}`);
      break;
    }
    case 'herb': {
      const years = effect.years[realmIndex(life.stage)]!;
      life.lifespanMonths += years * 12;
      notes.push(`壽元 +${years} 年`, addMerit(life, effect.merit));
      break;
    }
    case 'antidote':
      training.antidotes += 1;
      notes.push('得到清毒散一份', addMerit(life, effect.merit));
      break;
    case 'mastery':
      notes.push(`裝備中的技法熟練度 +${Math.round(effect.points * boonFactor(life, 'masteryFactor'))}`, ...life.loadout.skills.flatMap((skill) => gainMastery(life, skill, effect.points)));
      break;
    case 'fire': {
      const gained = gainCultivation(life, effect.gainMonths);
      notes.push(`修為增加 ${whole(gained)}`);
      failed = rng.chance(effect.burnChance);
      if (failed) notes.push(inflict(save, rng, 'meridian'));
      break;
    }
    case 'burden':
      notes.push(...growBody(life, key, { ...effect, max: option.limit!.count }));
      break;
    case 'vein':
      notes.push(`修為增加 ${whole(life.cultivation - before)}`, `貢獻 -${option.merit}`);
      break;
    case 'retreat':
      notes.push(whole(life.cultivation - before) > 0 ? `修為增加 ${whole(life.cultivation - before)}` : undefined, `此大境界的沉澱上限 +${percent(effect.settle)}`, `貢獻 -${merit}`);
      break;
    case 'lecture':
      // 講的是基礎，不像遊歷所得那樣隨大境界放大
      addCultivation(life, monthlyGain(life) * effect.gainMonths);
      notes.push(`修為增加 ${whole(life.cultivation - before)}`);
      break;
    case 'comprehend':
      failed = !rng.chance(effect.chance);
      if (failed) break;
      life.attributes.insight = clampAttribute(life.attributes.insight + 1);
      notes.push('悟性 +1');
      break;
    case 'swordInsight': {
      failed = !rng.chance(insightChance(life, option)!);
      if (failed) break;
      const fresh = swordInsights.filter((talent) => !training.insights.includes(talent.id));
      if (fresh.length && (training.pursuit >= effect.maxPursuit || rng.chance(effect.talentChance))) {
        const talent = rng.pick(fresh);
        training.insights.push(talent.id);
        notes.push(`頓悟天賦「${talent.name}」`);
        addChronicle(life, `於古劍塚頓悟「${talent.name}」。`, 'good');
      } else {
        training.pursuit += 1;
        notes.push(`御劍追擊的機率 +${Math.round(effect.pursuit * 100)}%`);
      }
      break;
    }
    case 'prison':
      life.encounter = {
        enemyId: rng.pick(captives(life)).disciple, stage: life.stage, strength: effect.strength, deadly: true, kind: 'prison',
      };
      break;
    case 'sacrifice':
      if (effect.hp) {
        training.body.hp -= effect.hp;
        notes.push(`氣血上限 -${Math.round(effect.hp * 100)}%`);
      }
      if (effect.years) {
        life.lifespanMonths -= effect.years * 12;
        notes.push(`壽元 -${effect.years} 年`);
      }
      notes.push(addMerit(life, effect.merit));
      break;
  }
  // 石陣的次數在 growBody 裡已經記過
  if (option.limit && effect.type !== 'burden') training.uses[key] = (training.uses[key] ?? 0) + 1;
  const gains = notes.filter(Boolean).join('，');
  // 地火灼傷仍有修為入帳，先說淬鍊再說受傷
  const story = !failed ? text : effect.type === 'fire' ? `${text}${failText}` : failText;
  addLog(life, `${story}${gains && `${gains}。`}`, failed ? 'bad' : effect.type === 'prison' ? 'normal' : 'good');
  return false;
}

/** 勝過俘虜，奪走他一門異屬性技法 */
export function seizeSkill(life: Life, rng: Rng, { enemyId }: Encounter): string[] {
  const { sect } = byId(enemies, enemyId);
  const pool = sect ? seizable(life, sect) : [];
  if (!pool.length) return [];
  const skill = rng.pick(pool);
  addChronicle(life, `在萬法牢獄奪得「${skill.name}」。`, 'good');
  return [learnSkill(life, skill)];
}
