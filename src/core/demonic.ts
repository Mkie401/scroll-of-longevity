import { begin } from './adventure';
import { canUseSkill } from './arts';
import { boonFactor, boonSum } from './boons';
import { addRenown } from './circle';
import { ELDER } from './duty';
import { adventures, balance, byId, factionRules, ranks, sects, skills, type Approach, type Effect, type Rank, type WritTask } from './data';
import { addChronicle, addLog } from './life';
import { newcomer } from './names';
import { applyEffects, learnSkill, scaleStones } from './rewards';
import type { Rng } from './rng';
import { addMerit, huntersFor, nextRank, raise, rivalsOf, sectOf } from './sect';
import { requireHall } from './sect-hall';
import { stageName } from './stages';
import { advanceMonth } from './time';
import { clearTithe, openLedger } from './tithe';
import { isHome } from './training';
import type { Encounter, Life, LivingSave, Writ } from './types';

const { infamy: fame, feuds: grudges, bloodDuel, usurpers, writs } = factionRules;
/** 放過的人還活著 */
const SPARED = 'spared';
/** 舊的魔令已經用掉 */
const WAIVED = 'writ:waived';

export const isDemonic = (life: Life): boolean => sectOf(life)?.faction === 'demonic';

export const infamyName = ({ infamy }: Life): string => fame.tiers.filter(({ at }) => infamy >= at).at(-1)!.name;

export function addInfamy(life: Life, value: number): string | undefined {
  const change = Math.min(fame.max - life.infamy, Math.round(value));
  if (change <= 0) return undefined;
  life.infamy += change;
  return `惡名 +${change}`;
}

/** 名號愈響，魔道差事的貢獻與靈石愈多 */
export const infamyReward = (life: Life): number => (isDemonic(life) ? 1 + life.infamy * fame.rewardPerPoint * boonFactor(life, 'infamyFactor') : 1);

export function addFeud(life: Life, rng: Rng, sect: string, known?: string): string | undefined {
  if (life.feuds.length >= grudges.max) return undefined;
  const name = known ?? newcomer(life, rng);
  life.feuds.push({ sect, name });
  return `${byId(sects, sect).name}的${name}記住了你`;
}

/** 記仇的人找上門來 */
export function rollFeud(life: Life, rng: Rng): Encounter | null {
  if (!life.feuds.length || !rng.chance(grudges.chance)) return null;
  const { sect, name } = rng.pick(life.feuds);
  return { enemyId: byId(sects, sect).disciple, stage: life.stage, strength: grudges.strength, deadly: true, kind: 'feud', name };
}

export const feudText = ({ name }: Encounter): string => grudges.text.replace('{name}', name!);

export function settleFeud(life: Life, name: string): string {
  life.feuds = life.feuds.filter((feud) => feud.name !== name);
  return grudges.settledText.replace('{name}', name);
}

/** 魔道的下一階；境界到了才談得上 */
function ascentOf(life: Life): Rank {
  const next = nextRank(life);
  if (!isDemonic(life) || !next) throw new Error('沒有可爭的位子');
  if (life.stage < next.minStage) throw new Error(`須達到${stageName(next.minStage)}`);
  return next;
}

/** 可以爭奪更高的位子，不論走哪一條路 */
export function canAscend(life: Life): boolean {
  const next = nextRank(life);
  return isDemonic(life) && next !== null && life.stage >= next.minStage;
}

/** 距離下次能發起血鬥的月數 */
export const duelWait = (life: Life): number =>
  (life.sect!.lastDuel < 0 ? 0 : Math.max(0, life.sect!.lastDuel + bloodDuel.cooldownMonths - life.ageMonths));

/** 對手的境界停在那個位子的門檻附近，肯多修幾年的人會愈來愈有把握 */
const seatStage = (life: Life): number => Math.min(life.stage, nextRank(life)!.minStage + 1);

/** 佔著位子的人，還沒有名字；供事前估算勝算 */
export const holderOf = (life: Life): Encounter => ({
  enemyId: sectOf(life)!.disciple, stage: seatStage(life), strength: bloodDuel.strengths[life.sect!.rank]!, deadly: true, kind: 'blood', spoils: bloodDuel.spoils,
});

/** 血鬥奪位：直接挑戰佔著位子的人，敗則身死 */
export function challenge(life: Life, rng: Rng): void {
  requireHall(life);
  ascentOf(life);
  if (duelWait(life)) throw new Error('血臺未乾，還不能再戰');
  life.sect!.lastDuel = life.ageMonths;
  const name = newcomer(life, rng);
  life.encounter = { ...holderOf(life), name };
  addLog(life, bloodDuel.texts[life.sect!.rank]!.replace('{name}', name), 'bad');
}

/** 升階之後，未了的魔令一筆勾銷，新人暫時不會被人盯上 */
function seize(life: Life, rng: Rng): void {
  life.sect!.writ = null;
  life.sect!.lastUsurped = life.ageMonths;
  raise(life, rng);
  if (life.sect!.rank === ELDER) openLedger(life);
}

export function winDuel(life: Life, rng: Rng): string[] {
  addLog(life, bloodDuel.winText, 'good');
  const renown = addRenown(life, bloodDuel.renown);
  seize(life, rng);
  return [`接下${ranks[life.sect!.rank]!.name}之位`, ...(renown ? [renown] : [])];
}

/** 在自家山門度過幾個月後，底下的人可能遞上戰帖 */
export function stirUsurper(life: Life, rng: Rng, months: number): boolean {
  const { sect } = life;
  if (!sect || !months || !isDemonic(life) || sect.rank < usurpers.minRank || !isHome(life)) return false;
  if (life.encounter || life.adventure || life.delve) return false;
  if (life.ageMonths - Math.max(sect.lastUsurped, sect.joinedAge) < usurpers.gapMonths) return false;
  if (!rng.chance(1 - (1 - usurpers.monthlyChance) ** months)) return false;
  sect.lastUsurped = life.ageMonths;
  const name = newcomer(life, rng);
  life.encounter = {
    enemyId: sectOf(life)!.disciple, stage: Math.max(0, life.stage + usurpers.offset), strength: usurpers.strength, deadly: true, kind: 'usurper', name,
  };
  addLog(life, usurpers.text.replace('{name}', name), 'bad');
  return true;
}

export const holdSeat = (life: Life): string[] =>
  [addMerit(life, usurpers.merit), addRenown(life, usurpers.renown)].filter((note): note is string => Boolean(note));

/** 讓出位子，降為下一階；執掌的堂口與爭到一半的名額都一併交出 */
export function loseSeat(life: Life): string {
  const { sect } = life;
  sect!.rank -= 1;
  sect!.quota = null;
  sect!.writ = null;
  if (sect!.rank < ELDER) sect!.duty = null;
  // 讓出長老之位，從此又輪到自己繳
  if (sect!.rank === ELDER - 1) clearTithe(life);
  addChronicle(life, `被人奪位，降為${sectOf(life)!.name}${ranks[sect!.rank]!.name}。`, 'bad');
  return `${usurpers.lostText}，降為${ranks[sect!.rank]!.name}`;
}

export function yieldSeat(life: Life): void {
  addLog(life, `${usurpers.yieldText}${loseSeat(life)}。`, 'bad');
}

export const writTask = (id: string): WritTask => byId(writs.tasks, id);
export const writTasks = (life: Life): WritTask[] => writs.tasks.filter(({ rank }) => rank === life.sect?.rank);

/** 舊令未銷：每世有幾次不看累計貢獻 */
export const canWaive = (life: Life): boolean => boonSum(life, 'writWaiver') > 0 && !life.flags.includes(WAIVED);

/** 不能領魔令的原因 */
export function whyNoWrit(life: Life): string | null {
  const next = nextRank(life);
  if (!isDemonic(life) || !next) return '沒有可爭的位子';
  if (life.stage < next.minStage) return `須達到${stageName(next.minStage)}`;
  return life.sect!.totalMerit < next.merit && !canWaive(life) ? `累計貢獻須達 ${next.merit}` : null;
}

/** 把目標的名字與宗門填進文案 */
const fillWrit = ({ name, sect }: Writ, text: string): string => text.replace('{target}', name).replace('{prey}', byId(sects, sect).name);

export function takeWrit(life: Life, rng: Rng, id: string): void {
  const sect = requireHall(life);
  const reason = whyNoWrit(life);
  if (reason) throw new Error(reason);
  if (life.sect!.writ) throw new Error('手上還有一道魔令');
  const task = writTask(id);
  if (task.rank !== life.sect!.rank) throw new Error('這道魔令不是給你的');
  if (life.sect!.totalMerit < nextRank(life)!.merit) life.flags.push(WAIVED);
  life.sect!.writ = { task: id, sect: rng.pick(rivalsOf(sect)).id, name: newcomer(life, rng), approach: null };
  addLog(life, fillWrit(life.sect!.writ, writs.takeText));
}

function requireWrit(life: Life): Writ {
  requireHall(life);
  if (!life.sect!.writ) throw new Error('手上沒有魔令');
  return life.sect!.writ;
}

/** 退還魔令，換一個目標要扣貢獻 */
export function dropWrit(life: Life): void {
  requireWrit(life);
  life.sect!.writ = null;
  const cost = addMerit(life, -writs.dropMerit);
  addLog(life, `${writs.dropText}${cost ? `${cost}。` : ''}`);
}

export const approachCost = (life: Life, { stones = 0 }: Approach): number => scaleStones(life, stones);

/** 這道魔令的目標，依手法調整強弱；spotted 為偷襲被察覺 */
export function preyOf(life: Life, writ: Writ, approach: Approach, spotted = false): Encounter {
  const { strength, deadly, spoils } = writTask(writ.task);
  return {
    enemyId: byId(sects, writ.sect).disciple, stage: seatStage(life), strength: strength * (approach.strength ?? 1), deadly, kind: 'writ', name: writ.name,
    ...(spoils && { spoils }),
    ...(spotted ? { ownHealth: approach.ownHealth! } : approach.foeHealth && { foeHealth: approach.foeHealth }),
  };
}

/** 依選定的手法動身，回傳壽元是否在途中耗盡 */
export function pursueWrit(save: LivingSave, rng: Rng, id: string): boolean {
  const { life } = save;
  const writ = requireWrit(life);
  ascentOf(life);
  const approach = byId(writs.approaches, id);
  const cost = approachCost(life, approach);
  if (cost > life.stones) throw new Error('靈石不足');
  life.stones -= cost;
  for (let i = 0; i < writs.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  writ.approach = id;
  const spotted = rng.chance((approach.spotted ?? 0) * boonFactor(life, 'mishapFactor'));
  life.encounter = preyOf(life, writ, approach, spotted);
  addLog(life, `${fillWrit(writ, writTask(writ.task).text)}${spotted ? approach.spottedText : approach.text}`, 'bad');
  return false;
}

/** 目標倒下之後：可能有人搶功，否則由玩家決定如何了結 */
export function winWrit(save: LivingSave, rng: Rng): string[] {
  const { life } = save;
  const writ = life.sect!.writ!;
  const approach = byId(writs.approaches, writ.approach!);
  const stolen = writTask(writ.task).steals || rng.chance(boonSum(life, 'writSteal')) ? stealSkill(save, rng, writ.sect) : [];
  if (rng.chance((approach.claimed ?? 0) * boonFactor(life, 'mishapFactor'))) {
    const name = newcomer(life, rng);
    life.encounter = { enemyId: sectOf(life)!.disciple, stage: life.stage, strength: writs.claim.strength, deadly: false, kind: 'writClaim', name };
    addLog(life, writs.claim.text.replace('{name}', name), 'bad');
    return stolen;
  }
  decideFate(save, rng);
  return stolen;
}

/** 決定目標的下場，六個魔宗各有自己的做法 */
export function decideFate(save: LivingSave, rng: Rng): void {
  begin(save, rng, byId(adventures, `writ_${save.life.sect!.id}`));
}

/** 從正派那裡學來一門能用的技法；都用不上時換成修為 */
export function stealSkill(save: LivingSave, rng: Rng, from?: string): string[] {
  const { life } = save;
  const pool = (from ? [byId(sects, from)] : rivalsOf(sectOf(life)!)).flatMap((sect) => sect.skills.slice(0, 2))
    .map((id) => byId(skills, id)).filter((skill) => !life.knownSkills.includes(skill.id) && canUseSkill(life, skill));
  return pool.length ? [learnSkill(life, rng.pick(pool))]
    : applyEffects(save, rng, [{ type: 'cultivation', months: balance.adventure.fallbackMonths }]).notes;
}

/** 了結魔令，就此升階 */
export function closeWrit(life: Life, rng: Rng, { infamy, feud, spared }: Extract<Effect, { type: 'writ' }>): string[] {
  const { sect, approach } = life.sect!.writ!;
  const notes = [
    addInfamy(life, writs.infamy[life.sect!.rank]! * infamy),
    addRenown(life, byId(writs.approaches, approach!).renown ?? 0),
    feud ? addFeud(life, rng, sect) : undefined,
  ];
  if (spared) {
    if (!life.flags.includes(SPARED)) life.flags.push(SPARED);
    const { caught, merit, renown, text } = writs.spare;
    if (rng.chance(caught)) notes.push(text, addMerit(life, merit), addRenown(life, renown));
  }
  seize(life, rng);
  notes.push(`晉升${ranks[life.sect!.rank]!.name}`);
  return notes.filter((note): note is string => Boolean(note));
}

/** 魔令失手：令牌收回，視任務遭追殺或結下仇家 */
export function failWrit(life: Life, rng: Rng, kind: Encounter['kind']): string[] {
  const writ = life.sect!.writ!;
  life.sect!.writ = null;
  if (kind === 'writClaim') return [writs.claim.lostText, addMerit(life, writs.claim.merit)].filter((note): note is string => Boolean(note));
  const { onFail } = writTask(writ.task);
  const notes: (string | undefined)[] = [writs.failText];
  if (onFail === 'feud') notes.push(addFeud(life, rng, writ.sect));
  if (onFail === 'pursuit' && !life.pursuit) {
    life.pursuit = { sect: writ.sect, huntersLeft: huntersFor(life) };
    notes.push(`${byId(sects, writ.sect).name}派出了追兵`);
  }
  return notes.filter((note): note is string => Boolean(note));
}
