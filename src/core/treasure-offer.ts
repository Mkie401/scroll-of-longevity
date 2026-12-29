import { canUseSkill } from './arts';
import type { Story } from './adventure';
import { byId, elements, laws, skills, treasureRules, treasures, type LawId, type Treasure } from './data';
import { addChronicle, addLog, isRootless, naturalRoots, rootName } from './life';
import { locationOf } from './map';
import { learnSkill } from './rewards';
import type { Rng } from './rng';
import type { Life, LivingSave, Meta } from './types';

const { chance } = treasureRules;

/** 下一次走到秘境最深處，遇上異寶的機率 */
export const treasureChance = ({ treasureMisses }: Pick<Meta, 'treasureMisses'>): number => Math.min(1, chance.base + chance.step * treasureMisses);

/** 本命就是同一種靈根：兩相融合，淬成天靈根 */
export const canRefine = (life: Life, { graft }: Treasure): boolean =>
  graft !== undefined && !life.heavenly && naturalRoots(life).includes(graft);

/** 能不能附生；已經附生過、沒有靈根或同種已是天靈根的人，煉入肉身 */
export const canGraft = (life: Life, { graft }: Treasure): boolean =>
  graft !== undefined && !life.graft && !isRootless(life) && !life.roots.includes(graft);

/** 收下這件異寶時還要挑的東西；不必挑的為 null，挑不出來的為空 */
export function treasureOptions(life: Life, treasure: Treasure): { id: string; name: string }[] | null {
  if (treasure.imprint) return laws;
  if (!treasure.wash) return null;
  const roots = naturalRoots(life);
  return roots.length === 1 && life.heavenly ? [] : roots.map((id) => byId(elements, id));
}

/** 現在收下它會怎樣；與寫在寶物上的說明不同時才有 */
export function treasureNote(life: Life, treasure: Treasure): string | null {
  if (treasure.graft && !canGraft(life, treasure)) {
    if (canRefine(life, treasure)) return '與你的本命靈根同源，兩相融合會淬成天靈根';
    const reason = isRootless(life) ? '你沒有靈根可以依附' : life.roots.includes(treasure.graft) ? '你的靈根已無雜質' : '一副身子容不下第二種附生的靈根';
    const { name, description } = treasure.body!;
    return `${reason}，改為煉入肉身，化作「${name}」：${description}`;
  }
  if (!treasure.wash) return null;
  if (isRootless(life)) return '你沒有靈根可洗';
  if (naturalRoots(life).length > 1) return '洗去的屬性，靠那種靈根施展的技法這一世就用不了';
  return life.heavenly ? '你的靈根已無雜質' : '你只有一種靈根，會淬成天靈根';
}

/** 走到秘境最深處：有機會遇上這座秘境的異寶，留待玩家取捨。沒遇上的，下次機率更高 */
export function offerTreasure({ life, meta }: LivingSave, rng: Rng): string[] {
  const { realm } = locationOf(life);
  const pool = treasures.filter((treasure) => treasure.realm === realm && !life.treasures.includes(treasure.id));
  if (pool.length === 0) return [];
  if (!rng.chance(treasureChance(meta))) {
    meta.treasureMisses += 1;
    return [];
  }
  meta.treasureMisses = 0;
  life.treasureOffer = pool.map(({ id }) => id);
  return ['深處另有異寶，等你取捨'];
}

/** 收下其中一件；id 為 null 是都不取 */
export function claimTreasure({ life }: LivingSave, id: string | null, option?: string): Story | undefined {
  if (!life.treasureOffer) throw new Error('眼前沒有異寶');
  if (id === null) {
    life.treasureOffer = null;
    addLog(life, '你看了很久，最後空著手離開。');
    return undefined;
  }
  if (!life.treasureOffer.includes(id)) throw new Error('眼前沒有這件異寶');
  const treasure = byId(treasures, id);
  const options = treasureOptions(life, treasure);
  if (options && !options.some((entry) => entry.id === option)) throw new Error('這件異寶現在用不上');
  life.treasureOffer = null;
  life.treasures.push(id);
  const notes = [`得到秘境異寶「${treasure.name}」`, ...apply(life, treasure, option)];
  addLog(life, `${treasure.gainText}${notes.join('，')}。`, 'good');
  addChronicle(life, `在${locationOf(life).name}深處得到${treasure.name}。`, 'milestone');
  return { name: treasure.name, text: treasure.gainText, notes };
}

function apply(life: Life, treasure: Treasure, option?: string): string[] {
  const { graft } = treasure;
  if (canRefine(life, treasure)) {
    life.heavenly = true;
    return [`同源相融，靈根成為${rootName(life)}`];
  }
  if (graft && !canGraft(life, treasure)) {
    life.embodied.push(treasure.id);
    return [`煉入肉身，化作「${treasure.body!.name}」`, treasure.body!.description];
  }
  if (graft) {
    life.graft = graft;
    life.roots.push(graft);
    const basic = skills.find(({ starter, element }) => starter && element === graft)!;
    return [`靈根成為${rootName(life)}`, ...(life.knownSkills.includes(basic.id) ? [] : [learnSkill(life, basic)])];
  }
  if (treasure.wash) return wash(life, option!);
  if (treasure.imprint) {
    life.imprint = option as LawId;
    return [`刻入「${byId<{ id: string; name: string }>(laws, option!).name}」，只對敵人生效`];
  }
  return [treasure.description];
}

/** 洗去一種靈根；只有一種時淬成天靈根。用不了的技法一併卸下 */
function wash(life: Life, root: string): string[] {
  if (naturalRoots(life).length === 1) life.heavenly = true;
  else life.roots = life.roots.filter((id) => id !== root);
  const idle = life.loadout.skills.filter((id) => !canUseSkill(life, byId(skills, id)));
  life.loadout.skills = life.loadout.skills.filter((id) => !idle.includes(id));
  return [`靈根成為${rootName(life)}`, ...(idle.length ? [`卸下再也施展不了的${idle.map((id) => `「${byId(skills, id).name}」`).join('')}`] : [])];
}
