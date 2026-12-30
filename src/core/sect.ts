import { arts, byId, gearItems, map, ranks, sectRules, sects, skills, tribulation, vaultRules, type Adventure, type Rank, type Sect } from './data';
import { addChronicle, addLog, isRootless, rootDrawback, traitsOf } from './life';
import { artLayer, canUseSkill } from './arts';
import { boonFactor, boonSum } from './boons';
import { circleOf, dissolveCircle, formCircle, isAround, mentorBookOf, SEAT } from './circle';
import { gainGear } from './gear';
import { isOpenTo, locationOf } from './map';
import { masterCopied } from './relic-effects';
import { customOf } from './training';
import type { Rng } from './rng';
import { LAST_STAGE, stageName } from './stages';
import type { Life, Membership, Meta } from './types';

/** 叛出魔宗後留下的線頭，活到壽終可得「叛門者」結局 */
export const BETRAYER = 'betrayer';
/** 在某個宗門的大比奪過魁 */
export const championFlag = (sect: string): string => `champion:${sect}`;
/** 上一世在這個宗門終老，這一世又回來了 */
export const lineageFlag = (sect: string): string => `lineage:${sect}`;
const NOTICED = 'sectNoticed';
const TAINTED = 'demon';

export const sectOf = (life: Life): Sect | null => (life.sect ? byId(sects, life.sect.id) : null);

export const rankOf = (life: Life): Rank | null => (life.sect ? ranks[life.sect.rank]! : null);

export const sectAt = (location: string): Sect | undefined => sects.find((sect) => sect.location === location);

/** 敵對關係：正派與魔道互為敵手 */
export const rivalsOf = (sect: Sect): Sect[] => sects.filter((other) => other.faction !== sect.faction);

/** 入門或晉升須有的修為；正派對異類另眼相看 */
export const rankStage = (life: Life, { faction }: Sect, { minStage }: Rank): number =>
  Math.min(LAST_STAGE, minStage + (faction === 'righteous' ? boonSum(life, 'righteousStages') : 0));

/** 晉升所需的累計貢獻 */
export const rankMerit = (life: Life, { faction }: Sect, { merit }: Rank): number =>
  Math.round(merit * (faction === 'righteous' ? boonFactor(life, 'righteousMeritFactor') : 1));

export function whyCannotJoin(life: Life, sect: Sect): string | null {
  if (boonSum(life, 'hermit')) return '這一世避世清修，不入宗門';
  if (life.sect) return life.sect.id === sect.id ? '你已是門下弟子' : '須先離開原本的宗門';
  if (life.formerSects.includes(sect.id)) return '離開過的宗門不再收留';
  if (life.stage < ranks[0]!.minStage) return '築基後才能拜入宗門';
  if (sect.element && !life.roots.includes(sect.element)) return isRootless(life) ? '須有靈根' : '靈根不合';
  if (life.stage < rankStage(life, sect, ranks[0]!)) return `正派對你有所戒備，須達${stageName(rankStage(life, sect, ranks[0]!))}`;
  if (sect.faction === 'righteous' && life.flags.includes(TAINTED)) return '你身帶魔氣，正派不收';
  return null;
}

/** 靈根相合、願意收留的正派 */
export const matchingSects = (life: Life): Sect[] =>
  sects.filter((sect) => sect.element && sect.faction === 'righteous' && whyCannotJoin(life, sect) === null);

/** 這一宗已有自己的內容，不再遇到這則各宗共用的劇情 */
const isRetired = (sectId: string, storyId: string): boolean =>
  sectRules.sharedStories.some(({ stories, retiredBy }) => retiredBy.includes(sectId) && stories.includes(storyId));

/** 奇遇對宗門身份的要求 */
export function fitsSect(life: Life, { id, sect: need, minRank = 0, maxRank = Infinity, bonds, only, except }: Adventure): boolean {
  if (only && !only.includes(life.sect?.id ?? '')) return false;
  if (life.sect && (except?.includes(life.sect.id) || isRetired(life.sect.id, id))) return false;
  if (!need) return true;
  if (need === 'none') return !life.sect;
  // 練氣時就能被看中，因此只看靈根，不看境界
  if (need === 'recruitable') return !life.sect && matchingSects({ ...life, stage: life.stage < ranks[0]!.minStage ? LAST_STAGE : life.stage }).length > 0;
  const own = sectOf(life);
  return own !== null && life.sect!.rank >= minRank && life.sect!.rank <= maxRank && (bonds ?? []).every(({ who, min = -Infinity, max = Infinity }) => {
    const bond = circleOf(life)?.bond[who];
    return bond !== undefined && bond >= min && bond <= max;
  }) && (need === 'member' || own.faction === need);
}

/** 剛入門的弟子還沒有的東西 */
export const freshStanding = (): Pick<Membership, 'circle' | 'renown' | 'duty' | 'quota' | 'lastQuota' | 'pass' | 'lastTrial' | 'marks' | 'writ' | 'lastDuel' | 'lastUsurped' | 'lastStipend' | 'arena' | 'lastTithe' | 'titheNoted' | 'vault' | 'regalia' | 'bequest' | 'inherited'> =>
  ({ circle: null, renown: 0, duty: null, quota: null, lastQuota: -1, pass: false, lastTrial: -1, marks: 0, writ: null, lastDuel: -1, lastUsurped: -1, lastStipend: -1, arena: null, lastTithe: -1, titheNoted: -1, vault: null, regalia: null, bequest: null, inherited: null });

/** 入門：傳授鎮派功法之外的外門技法，功法須以貢獻兌換 */
export function enterSect(life: Life, meta: Meta, sect: Sect, rng: Rng): string[] {
  const notes = [`拜入${sect.name}`];
  // 前世在這裡刻下的功勞，這一世取回，只認一次
  const past = meta.bequest?.sect === sect.id ? meta.bequest : null;
  const left = past ? Math.round(past.merit * vaultRules.elder.bequest.share) : 0;
  const merit = (life.flags.includes(NOTICED) ? sectRules.noticedMerit : 0) + boonSum(life, 'joinMerit') + left;
  life.flags = life.flags.filter((flag) => flag !== NOTICED);
  life.sect = { id: sect.id, rank: 0, merit, totalMerit: merit, joinedAge: life.ageMonths, ...freshStanding() };
  if (past) {
    meta.bequest = null;
    life.sect.inherited = past.gear;
    addLog(life, vaultRules.elder.bequest.heirText, 'good');
  }
  if (meta.lineage === sect.id && boonSum(life, 'lineageMerit')) {
    life.flags.push(lineageFlag(sect.id));
    notes.push('門中還有人記得你的名號');
  }
  if (!meta.sectsJoined.includes(sect.id)) meta.sectsJoined.push(sect.id);
  const first = byId(skills, sect.skills[0]!);
  masterCopied(life, first.id);
  if (!life.knownSkills.includes(first.id)) {
    life.knownSkills.push(first.id);
    notes.push(`習得技法「${first.name}」`);
  }
  if (sect.joinGear && !life.gear.owned.includes(sect.joinGear)) notes.push(gainGear(life, byId(gearItems, sect.joinGear)));
  notes.push(...learnFromRivals(life, sect, rng));
  if (merit) notes.push(`貢獻 +${merit}`);
  addChronicle(life, `拜入${sect.name}，成為${ranks[0]!.name}。`, 'milestone');
  return notes;
}

/** 正魔雙修：暗中習得敵對陣營的一門外門或內門技法，一世只有一次 */
function learnFromRivals(life: Life, sect: Sect, rng: Rng): string[] {
  if (!boonSum(life, 'crossSkills') || life.crossSkill) return [];
  const pool = rivalsOf(sect).flatMap((rival) => rival.skills.slice(0, 2))
    .filter((id) => !life.knownSkills.includes(id) && canUseSkill(life, byId(skills, id)));
  if (pool.length === 0) return [];
  const id = rng.pick(pool);
  life.crossSkill = id;
  life.knownSkills.push(id);
  return [`暗中習得敵對陣營的技法「${byId(skills, id).name}」`];
}

/** 這一次會派出幾批追兵 */
export const huntersFor = (life: Life): number => Math.max(1, sectRules.pursuit.hunters - boonSum(life, 'fewerHunters'));

/** 裝著敵對陣營的技法行走，可能遭人識破而被追殺 */
export function expose(life: Life, rng: Rng): string[] {
  if (!life.crossSkill || traitsOf(life).ignoreAlignmentSkillLimit || !life.loadout.skills.includes(life.crossSkill) || life.pursuit || !rng.chance(boonSum(life, 'exposure') * boonFactor(life, 'exposureFactor'))) return [];
  const source = sects.find(({ skills: taught }) => taught.includes(life.crossSkill!))!;
  const hunters = rng.pick(rivalsOf(source).filter(({ id }) => id !== life.sect?.id));
  life.pursuit = { sect: hunters.id, huntersLeft: huntersFor(life) };
  const text = `有人認出你的${byId(skills, life.crossSkill).name}，${hunters.name}派出了追兵`;
  addLog(life, `${text}。`, 'bad');
  addChronicle(life, `正魔雙修遭識破，被${hunters.name}追殺。`, 'bad');
  return [text];
}

export function joinSect(life: Life, meta: Meta, id: string, rng: Rng): void {
  const sect = byId(sects, id);
  if (life.location !== sect.location) throw new Error('須親自到山門');
  const reason = whyCannotJoin(life, sect);
  if (reason) throw new Error(reason);
  const notes = enterSect(life, meta, sect, rng);
  addLog(life, `${sect.joinText}${notes.join('，')}。`, 'good');
}

export function addMerit(life: Life, value: number): string | undefined {
  if (!life.sect) return undefined;
  const { meritFactor = 1, exceptSect } = rootDrawback(life) ?? {};
  // 正派對毒修有所忌憚，只有自家不會
  const wary = value > 0 && sectOf(life)!.faction === 'righteous' && life.sect.id !== exceptSect;
  const change = Math.max(-life.sect.merit, wary ? Math.round(value * meritFactor) : value);
  life.sect.merit += change;
  if (change > 0) life.sect.totalMerit += change;
  return change ? `貢獻 ${change > 0 ? '+' : '-'}${Math.abs(change)}` : undefined;
}

/** 下一階；已是長老時為 null。宗主須大乘，尚未開放 */
export const nextRank = (life: Life): Rank | null => (life.sect ? ranks[life.sect.rank + 1] ?? null : null);

/** 有些宗門晉升另看大比名次，回傳須勝過的場數 */
export const boutsNeeded = (life: Life): number => (life.sect && customOf(life)?.promotionBouts?.[life.sect.rank + 1]) || 0;
export const boutsWon = (life: Life): number => (life.sect && life.training.bouts[life.sect.id]) || 0;

export interface PromotionNeed {
  text: string;
  met: boolean;
}

/** 正派晉升下一階的條件：內門可憑宗門大比奪魁，真傳則須有人舉薦。魔道的位子要自己去奪，見 demonic.ts */
export function promotionNeeds(life: Life): PromotionNeed[] {
  const next = nextRank(life);
  if (!next) return [];
  const { totalMerit, rank } = life.sect!;
  const sect = sectOf(life)!;
  if (sect.faction === 'demonic') return [];
  const [stage, merit] = [rankStage(life, sect, next), rankMerit(life, sect, next)];
  const { mentorBond, bouts } = sectRules.promotion;
  const champion = rank === 0;
  const needs = [
    { text: `達到${stageName(stage)}`, met: life.stage >= stage },
    {
      text: `累計貢獻 ${merit}（現有 ${totalMerit}）${champion ? '，或在宗門大比奪魁' : ''}`,
      met: totalMerit >= merit || (champion && life.flags.includes(championFlag(sect.id))),
    },
  ];
  if (rank === 1) {
    const bond = circleOf(life)?.bond.mentor ?? 0;
    const book = mentorBookOf(life);
    needs.push({
      text: `${book ? `憑${book}獲薦（領會` : '師父舉薦（情誼'} ${mentorBond}，現為 ${bond}），或單屆大比勝 ${bouts} 場（最多曾勝 ${boutsWon(life)} 場），或贏得推舉名額`,
      met: (isAround(life, 'mentor') && bond >= mentorBond) || boutsWon(life) >= bouts || life.flags.includes(SEAT),
    });
  }
  const required = boutsNeeded(life);
  if (required) needs.push({ text: `宗風所定，單屆大比勝 ${required} 場（最多曾勝 ${boutsWon(life)} 場）`, met: boutsWon(life) >= required });
  return needs;
}

export const canPromote = (life: Life): boolean => {
  const needs = promotionNeeds(life);
  return needs.length > 0 && needs.every(({ met }) => met);
};

export function promote(life: Life, rng: Rng): void {
  if (!canPromote(life)) throw new Error('還不能晉升');
  raise(life, rng);
}

/** 升上一階；進內門時定下三人組，降階後再升上來仍是同一批人 */
export function raise(life: Life, rng: Rng): void {
  const next = nextRank(life)!;
  const { name, leader } = sectOf(life)!;
  life.sect!.rank += 1;
  if (!life.sect!.circle) formCircle(life, rng, boonSum(life, 'circleBond'));
  addLog(life, `鐘聲三響，你自今日起是${name}的${next.name}。`, 'good');
  const rank = String(life.sect!.rank);
  const known = leader?.acquainted;
  const remark = (known && life.adventures.includes(known.story) ? known.promotionLines[rank] : undefined) ?? leader?.promotionLines[rank];
  if (remark) addLog(life, remark);
  addChronicle(life, `晉升${name}${next.name}。`, 'milestone');
}

/** 離開宗門：學過的都留著，鎮派功法不再往下傳授 */
export function departSect(life: Life, betrayed: boolean): void {
  const sect = sectOf(life);
  if (!sect) throw new Error('你不在任何宗門');
  const art = byId(arts, sect.art);
  if (life.knownArts.includes(art.id)) life.artLimits[art.id] = Math.max(1, artLayer(life, art));
  life.formerSects.push(sect.id);
  life.sect = null;
  // 護道大陣是全宗合力立下的，人走了陣也就散了
  life.flags = life.flags.filter((flag) => flag !== tribulation.guards.ways.find(({ id }) => id === 'sect')!.flag);
  dissolveCircle(life);
  life.tournament = null;
  // 修為不足以在中洲行走的人，離開後只能回到飛舟停靠的地方
  if (!isOpenTo(life, locationOf(life))) life.location = map.ferry.from;
  if (!betrayed) {
    addLog(life, `你在山門前行了最後一禮。從此與${sect.name}兩不相欠。`);
    if (sect.leader) addLog(life, sect.leader.leaveLine);
    addChronicle(life, `離開${sect.name}。`, 'milestone');
    return;
  }
  life.pursuit = { sect: sect.id, huntersLeft: huntersFor(life) };
  if (sect.faction === 'demonic') life.flags.push(BETRAYER);
  addLog(life, `你趁夜離開。身後的山門燈火大作，追殺令已傳遍各地。`, 'bad');
  if (sect.leader) addLog(life, sect.leader.leaveLine);
  addChronicle(life, `叛出${sect.name}，從此被追殺。`, 'milestone');
}
