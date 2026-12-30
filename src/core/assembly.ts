import { inDisguise, putOnFace } from './disguise';
import { begin, isEligible, type Story } from './adventure';
import { addRenown, isAround, nameOf } from './circle';
import { isComplete } from './clues';
import { arts, assembly, byId, clues, disguise, domains, domainRules, gearItems, mainClues, sects, skills, type AssemblyScene } from './data';
import { isDemonic } from './demonic';
import { addChronicle, addLog } from './life';
import { masteryPoints, shiftMastery, stakeable } from './mastery';
import { newcomer } from './names';
import { applyEffects } from './rewards';
import type { Rng } from './rng';
import { addMerit, championFlag, sectOf } from './sect';
import { scheduleOf, type TournamentSchedule } from './sect-hall';
import { advanceMonth } from './time';
import { isHome } from './training';
import type { AssemblyDelve, Delve, Encounter, Entrant, Life, LivingSave, Meta } from './types';

const { groups, texts, rewards } = assembly;
/** 高階組：白天辦事，入夜關了城門才上臺 */
export const isHigh = (group: number): boolean => groups[group]?.high === true;
export const roundsOf = (group: number): string[] => groups[group]!.rounds;
export const seatsOf = (group: number): number => 2 ** roundsOf(group).length;
/** 高階組奪過魁的人，同一組不再下場 */
const crownOf = (group: number): string => `asmCrown:${groups[group]!.id}`;
export const CHAMPION = 'asmChampion';

export const assemblySchedule = (worldMonths: number): TournamentSchedule => scheduleOf(assembly.schedule, worldMonths);
export const inAssembly = (delve: Delve | null): delve is AssemblyDelve => delve?.kind === 'assembly';
export const groupOf = (stage: number): number => groups.findIndex(({ stages: [from, to] }) => stage >= from && stage <= to);

/** 有自己的組別，而且還沒在高階組奪過魁 */
const canContest = ({ stage, flags }: Life): boolean => groupOf(stage) >= 0 && !flags.includes(crownOf(groupOf(stage)));
/** 魔修一張假臉藏得住的修為 */
const canHide = ({ stage }: Life): boolean => groupOf(stage) >= 0 && !isHigh(groupOf(stage));

/** 以什麼身分赴會：下場、坐貴賓席，或隨宗門飛舟觀禮；魔修只能易容潛入；地方不對就沒有 */
export function attendance(life: Life): 'contest' | 'guest' | 'escort' | 'disguise' | null {
  if (isDemonic(life)) return life.location === assembly.location && life.stage >= groups[0]!.stages[0] ? 'disguise' : null;
  if (life.location === assembly.location && life.stage >= groups[0]!.stages[0]) return canContest(life) ? 'contest' : 'guest';
  return isHome(life) && life.stage < groups[0]!.stages[0] ? 'escort' : null;
}

/** 不能赴會的原因 */
export function whyNoAssembly({ life, worldMonths }: LivingSave): string | null {
  const { open, edition } = assemblySchedule(worldMonths);
  if (!open) return '尚未開鑼';
  if (life.lastAssembly === edition) return '這一屆已經去過';
  return isDemonic(life) && !canHide(life) ? disguise.texts.tooStrong : null;
}

/** 皇族之女這一屆在不在，以及她怎麼看你 */
export function heirMood({ flags }: Life, group: number): Entrant['heir'] {
  const has = (id: string) => flags.includes(id);
  if (has('prSeized') || has('prSlain') || has('prReconciled') || has('prReleased')) return undefined;
  if (has('prBetrayed')) return group === 1 ? 'foe' : undefined;
  return has('prMet') ? 'friend' : 'stranger';
}

/** 同階的人各有自己的領域：宗門弟子依鎮派功法，散修隨意 */
function domainFor(sect: string | null, stage: number, rng: Rng): Pick<Entrant, 'domain'> {
  if (stage < domainRules.unlockStage) return {};
  const tags = sect ? byId(arts, byId(sects, sect).art).tags : [];
  const own = domains.find((domain) => domain.tags.some((tag) => tags.includes(tag)));
  return { domain: (own ?? (sect ? byId(domains, domainRules.fallback) : rng.pick(domains))).id };
}

/** 高階組：對手與你同一個大境界，出自不同宗門或散修；元嬰組的首輪可能是昔日對手 */
function drawElders(life: Life, group: number, rng: Rng): Pick<AssemblyDelve, 'entrants' | 'self'> {
  const seats = seatsOf(group);
  const low = Math.floor(life.stage / 3) * 3;
  const create = (sect: string | null, enemyId: string): Entrant => {
    const stage = Math.min(low + 2, Math.max(low, life.stage + rng.pick([-1, 0, 0, 1])));
    return { sect, name: newcomer(life, rng), enemyId, stage, edge: rng.range(-assembly.spread, assembly.spread), ...domainFor(sect, stage, rng) };
  };
  const old = groups[group]!.id === 'nascent' ? life.oldFoe : undefined;
  const others = sects.filter(({ id, faction }) => faction === 'righteous' && id !== life.sect?.id && id !== old?.sect);
  const wild = groups[group]!.rogues! - (life.sect ? 0 : 1) - (old && !old.sect ? 1 : 0);
  const rest = rng.sample([
    ...rng.sample(assembly.rogues, wild).map((enemyId) => create(null, enemyId)),
    ...rng.sample(others, seats - 1 - wild - (old ? 1 : 0)).map(({ id, disciple }) => create(id, disciple)),
  ], seats);
  const self = rng.int(0, seats - 1);
  const own: Entrant = { sect: life.sect?.id ?? null, name: life.name, enemyId: sectOf(life)?.disciple ?? 'rogue', stage: life.stage, edge: 0 };
  return { self, entrants: Array.from({ length: seats }, (_, i) => (i === self ? own : old && i === (self ^ 1) ? { ...create(old.sect, old.enemyId), ...old } : rest.pop()!)) };
}

/** 本屆的規矩：高階組另有三條，用不上的不抽 */
function ruleFor({ stage }: Life, group: number, edition: number): (typeof assembly.rules)[number] {
  const pool = assembly.rules.filter(({ high, minStage = 0 }) => (!high || isHigh(group)) && stage >= minStage);
  // 與獎品的輪替錯開，免得同一件獎品總是配同一條規矩
  return pool[(edition + (isHigh(group) ? Math.floor(edition / groups[group]!.prizes.length) : 0)) % pool.length]!;
}

/** 十六席：自家一席留給玩家，其餘十一宗各派一人，再加散修 */
function drawLots(life: Life, group: number, rng: Rng): Pick<AssemblyDelve, 'entrants' | 'self'> {
  const [low, high] = groups[group]!.stages;
  const stage = () => Math.min(high, Math.max(low, life.stage - rng.pick([0, 0, 1])));
  const edge = () => rng.range(-assembly.spread, assembly.spread);
  const righteous = sects.filter(({ faction }) => faction === 'righteous');
  const others: Entrant[] = righteous.filter(({ id }) => id !== life.sect?.id)
    .map(({ id, disciple }) => ({ sect: id, name: newcomer(life, rng), enemyId: disciple, stage: stage(), edge: edge() }));
  const mood = heirMood(life, group);
  const heir: Entrant | null = mood ? {
    sect: null, name: mood === 'foe' ? newcomer(life, rng) : '帷帽散修', enemyId: 'royalHeir', stage: life.stage, edge: assembly.heir[mood], heir: mood,
  } : null;
  const SEATS = seatsOf(group);
  const wild = rng.sample(assembly.rogues, SEATS - 1 - others.length - (heir ? 1 : 0))
    .map((enemyId): Entrant => ({ sect: null, name: newcomer(life, rng), enemyId, stage: stage(), edge: edge() }));
  const rest = rng.sample([...others, ...wild], SEATS);
  const self = rng.int(0, SEATS - 1);
  // 她與你分在同一半區的另外一邊，兩人都走得下去才會碰頭
  const block = 2 ** assembly.heir.round;
  const seat = (Math.floor(self / block) ^ 1) * block + rng.int(0, block - 1);
  const own: Entrant = { sect: life.sect?.id ?? null, name: life.name, enemyId: sectOf(life)?.disciple ?? 'rogue', stage: life.stage, edge: 0 };
  return { self, entrants: Array.from({ length: SEATS }, (_, i) => (i === self ? own : heir && i === seat ? heir : rest.pop()!)) };
}

/** 還要上臺的人，眼前是第幾輪（0 起算） */
export const isCompeting = ({ group, seat, rounds }: AssemblyDelve): boolean => seat === 'held' && rounds.length <= roundsOf(group).length;
/** 走完全程，成了魁首 */
export const isChampion = (delve: AssemblyDelve): boolean => winsOf(delve) === roundsOf(delve.group).length;
/** 上臺的那個時段：低階組是白天，高階組是入夜 */
export const isDark = ({ group, night, day, seat }: AssemblyDelve): boolean => (isHigh(group) ? !night || day === 4 || (day === groups[group]!.day && seat === 'done') : night);
export const roundOf = ({ rounds }: AssemblyDelve): number => rounds.length - 1;
/** 這一屆贏了幾場 */
export const winsOf = ({ seat, rounds, self }: AssemblyDelve): number =>
  (seat === 'held' || seat === 'done' ? rounds.filter((alive) => alive.includes(self)).length - 1 : 0);
export const opponentOf = ({ rounds, self }: AssemblyDelve): number => {
  const alive = rounds.at(-1)!;
  return alive[alive.indexOf(self) ^ 1]!;
};

/** 下一場的對手；事前估算勝算也用這裡 */
export function boutEncounter(life: Life, delve: AssemblyDelve): Encounter {
  const index = opponentOf(delve);
  const { name, enemyId, stage, edge, domain } = delve.entrants[index]!;
  const ready = life.flags.includes('asmSteps') ? assembly.opening.steps : delve.scouted.includes(index) ? assembly.opening.scouted : undefined;
  return {
    enemyId, name, stage, strength: groups[delve.group]!.strengths[roundOf(delve)]! + edge, deadly: false, kind: 'assembly', rule: delve.rule, ...(ready && { foeHealth: ready }), ...(domain && { domain }),
  };
}

/** 爭名額的那一場：本宗的人先與同門分高下，散修走資格賽 */
export function seatEncounter(life: Life, { rule }: AssemblyDelve): Encounter {
  const sect = sectOf(life);
  return {
    enemyId: sect?.disciple ?? 'rogue', stage: life.stage, strength: sect ? assembly.qualifier.sect : assembly.qualifier.rogue, deadly: false, kind: 'assembly', rule,
    ...(isAround(life, 'rival') && { who: 'rival' as const }),
  };
}

/** 其他人這一輪的勝負。她在遇上你之前不會輸 */
function settleRound(delve: AssemblyDelve, rng: Rng, own?: number): void {
  const alive = delve.rounds.at(-1)!;
  const power = (index: number) => {
    const { edge, stage, heir } = delve.entrants[index]!;
    return heir && roundOf(delve) < assembly.heir.round ? Infinity : Math.max(0.1, 1 + edge * 4 + (stage - delve.entrants[delve.self]!.stage) * 0.4);
  };
  delve.rounds.push(Array.from({ length: alive.length / 2 }, (_, i) => {
    const [a, b] = [alive[i * 2]!, alive[i * 2 + 1]!];
    if (own !== undefined && (a === own || b === own)) return own;
    if (power(a) === Infinity || power(b) === Infinity) return power(a) === Infinity ? a : b;
    return rng.chance(power(a) / (power(a) + power(b))) ? a : b;
  }));
}

function settleRest(delve: AssemblyDelve, rng: Rng): void {
  while (delve.rounds.at(-1)!.length > 1) settleRound(delve, rng);
}

export const championOf = ({ rounds, entrants }: AssemblyDelve): Entrant => entrants[rounds.at(-1)![0]!]!;

const sentence = (text: string, notes: (string | undefined)[]): string => {
  const told = notes.filter(Boolean);
  return `${text}${told.length ? `${told.join('，')}。` : ''}`;
};

function nightfall(delve: AssemblyDelve): void {
  Object.assign(delve, { night: true, acts: assembly.nightActs, breather: false });
}

/** 名額沒有到手，本宗那一席換人來坐 */
function giveSeat(life: Life, delve: AssemblyDelve, rng: Rng): void {
  delve.seat = 'out';
  delve.entrants[delve.self]!.name = isAround(life, 'rival') ? nameOf(life, 'rival') : newcomer(life, rng);
}

/** 眼前遇得到的場外事 */
function scenesAt(save: LivingSave, delve: AssemblyDelve | null, when: AssemblyScene['when'][number]): AssemblyScene[] {
  return assembly.scenes.filter((scene) => scene.when.includes(when) && isEligible(save, scene, { during: 'assembly' }) &&
    (!delve || (!delve.seen.includes(scene.id) && (scene.group ?? delve.group) === delve.group && (scene.nights?.includes(delve.day) ?? true) && (!scene.competing || isCompeting(delve)) &&
      Boolean(scene.high) === isHigh(delve.group) && (!scene.past || delve.entrants.some(({ past }) => past === scene.past)) && (!scene.stakes || stakeable(save.life).length > 0))));
}

export type AssemblyOption =
  | { type: 'merit' | 'contend' | 'watch' | 'bout' | 'treat' | 'scout' | 'meditate' | 'dawn'; barred?: string }
  | { type: 'scene'; scene: AssemblyScene; barred?: undefined };

/** 此刻能做的事，次序就是送出選擇時的 index */
export function assemblyOptions(save: LivingSave, delve: AssemblyDelve): AssemblyOption[] {
  const { life } = save;
  if (delve.seat === 'open') {
    return [
      ...(life.sect ? [{ type: 'merit' as const, ...(life.sect.merit < assembly.seatPrice && { barred: '貢獻不足' }) }] : []),
      { type: 'contend' }, { type: 'watch' },
    ];
  }
  const scenes = (when: 'night' | 'break') => scenesAt(save, delve, when).map((scene): AssemblyOption => ({ type: 'scene', scene }));
  const scout: AssemblyOption[] = isCompeting(delve) && !delve.scouted.includes(opponentOf(delve)) ? [{ type: 'scout' }] : [];
  if (delve.night) return [...(delve.acts ? [...scout, ...scenes('night'), { type: 'meditate' } as const] : []), { type: 'dawn' }];
  return [...(delve.breather ? [...(delve.health < 1 ? [{ type: 'treat' } as const] : []), ...scout, ...scenes('break')] : []), { type: 'bout' }];
}

/** 赴會。回傳壽元是否在途中耗盡 */
export function attendAssembly(save: LivingSave, rng: Rng, guest = false): { died: boolean; story?: Story } {
  const { life } = save;
  const role = attendance(life);
  if (!role) throw new Error('這裡沒有論道會');
  if (guest && !(role === 'contest' && isHigh(groupOf(life.stage)))) throw new Error('沒有替你留貴賓席');
  const reason = whyNoAssembly(save);
  if (reason) throw new Error(reason);
  const { edition } = assemblySchedule(save.worldMonths);
  life.lastAssembly = edition;
  for (let i = 0; i < assembly.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  if (role === 'disguise') {
    const group = groupOf(life.stage);
    const { prizes } = groups[group]!;
    return { died: false, story: putOnFace(life, group, prizes[edition % prizes.length]!) };
  }
  if (role !== 'contest' || guest) return { died: false, story: begin(save, rng, scenesAt(save, null, guest ? 'guest' : role as 'guest' | 'escort')[0]!) };
  const group = groupOf(life.stage);
  const { prizes } = groups[group]!;
  const rule = ruleFor(life, group, edition);
  const high = isHigh(group);
  const ranked = high && (life.sect?.rank ?? -1) >= assembly.seatRank;
  const invited = ranked || (life.sect !== null && life.flags.includes(championFlag(life.sect.id)));
  const delve: AssemblyDelve = {
    kind: 'assembly', group, day: 1, night: true, acts: assembly.nightActs, seat: invited ? 'held' : 'open', ...(high ? drawElders : drawLots)(life, group, rng),
    rounds: [Array.from({ length: seatsOf(group) }, (_, i) => i)], health: 1, breather: false, scouted: [], seen: [], rule: rule.id, prize: prizes[edition % prizes.length]!,
  };
  life.delve = delve;
  const text = high ? texts.openingHigh : `${texts.opening}${life.flags.includes('cyMet') ? '' : texts.drawer}`;
  const notes = [`${groups[group]!.name}的獎品是${byId(gearItems, delve.prize).name}`, `本屆規矩為${rule.name}，${rule.text.replace(/。$/, '')}`, ...(invited ? [ranked ? texts.seatFreeHigh : texts.seatFree.replace(/。$/, '')] : [])];
  addLog(life, sentence(text, notes));
  return { died: false, story: { name: assembly.name, text, notes } };
}

export function exploreAssembly(save: LivingSave, rng: Rng, delve: AssemblyDelve, index: number): Story | undefined {
  const { life } = save;
  const option = assemblyOptions(save, delve)[index];
  if (!option) throw new Error('沒有這個選擇');
  if (option.barred) throw new Error(option.barred);
  const act = () => {
    if (delve.night) delve.acts -= 1;
    else delve.breather = false;
  };
  switch (option.type) {
    case 'merit':
      delve.seat = 'held';
      addLog(life, sentence(texts.seatBought, [addMerit(life, -assembly.seatPrice)]), 'good');
      return undefined;
    case 'contend':
      life.encounter = seatEncounter(life, delve);
      return undefined;
    case 'watch':
      giveSeat(life, delve, rng);
      addLog(life, texts.watch);
      return undefined;
    case 'bout': {
      life.encounter = boutEncounter(life, delve);
      life.flags = life.flags.filter((flag) => flag !== 'asmSteps');
      if (delve.entrants[opponentOf(delve)]!.heir === 'stranger') life.flags.push('asmVeil');
      return undefined;
    }
    case 'treat':
      act();
      delve.health = Math.min(1, delve.health + assembly.treat);
      addLog(life, texts.treat);
      return undefined;
    case 'scout':
      act();
      delve.scouted.push(opponentOf(delve));
      addLog(life, texts.scout);
      return undefined;
    case 'meditate':
      act();
      addLog(life, sentence(isHigh(delve.group) ? texts.meditateHigh : texts.meditate, applyEffects(save, rng, [{ type: 'cultivation', months: isHigh(delve.group) ? assembly.highMeditation : assembly.meditation }]).notes));
      return undefined;
    case 'scene':
      act();
      delve.seen.push(option.scene.id);
      return begin(save, rng, option.scene);
    case 'dawn':
      return daybreak(save, rng, delve);
  }
}

/** 天亮：上臺、看別組比試、頒獎或散會 */
function daybreak(save: LivingSave, rng: Rng, delve: AssemblyDelve): Story | undefined {
  const { life } = save;
  const { name } = groups[delve.group]!;
  if (isHigh(delve.group) && groups[delve.group]!.day === delve.day) {
    // 高階組當晚就比，比完或看完才過這一天
    if (isCompeting(delve)) {
      Object.assign(delve, { night: false, acts: 0, health: 1 });
      addLog(life, texts.dusk.replace('{group}', name));
      return undefined;
    }
    if (delve.seat !== 'done') {
      settleRest(delve, rng);
      addLog(life, `你在城樓上看完了${name}的比試，魁首是${championOf(delve).name}。`);
    }
  }
  delve.day += 1;
  if (delve.day === 4) return award(save, rng, delve);
  if (delve.day === 5) return close(save, rng, delve);
  if (isHigh(delve.group)) {
    nightfall(delve);
    // 前一夜有人上過臺，才看得到裂痕
    addLog(life, delve.day > 2 ? texts.dawnHigh : texts.dawnFirst);
    return undefined;
  }
  const own = groups[delve.group]!.day === delve.day;
  if (own && isCompeting(delve)) {
    Object.assign(delve, { night: false, acts: 0, health: 1 });
    addLog(life, `${texts.dawn}今天是${name}的比試，籤表上輪到你了。`);
    return undefined;
  }
  nightfall(delve);
  if (own) {
    settleRest(delve, rng);
    addLog(life, `${texts.dawn}你在臺下看完了${name}的比試，魁首是${championOf(delve).name}。`);
    return undefined;
  }
  const scene = scenesAt(save, delve, 'watch')[0];
  if (!scene) return undefined;
  delve.seen.push(scene.id);
  return begin(save, rng, scene);
}

/** 一場打完 */
export function endBout(save: LivingSave, rng: Rng, delve: AssemblyDelve, result: 'won' | 'beaten' | 'yielded'): string[] {
  const { life } = save;
  const won = result === 'won';
  const bare = (text: string) => text.replace(/。$/, '');
  if (delve.seat === 'open') {
    if (won) delve.seat = 'held';
    else giveSeat(life, delve, rng);
    delve.health = 1;
    return [bare(won ? isHigh(delve.group) ? texts.seatWonHigh : texts.seatWon : texts.seatLost)];
  }
  const { name } = groups[delve.group]!;
  const roundNames = roundsOf(delve.group);
  const place = roundNames[roundOf(delve)]!;
  const foe = delve.entrants[opponentOf(delve)]!;
  // 到了元嬰組，會再遇見這一世交過手的人
  if (!isHigh(delve.group) && !foe.heir) life.oldFoe = { sect: foe.sect, name: foe.name, enemyId: foe.enemyId, past: won ? 'won' : 'lost' };
  settleRound(delve, rng, won ? delve.self : opponentOf(delve));
  if (won && isCompeting(delve)) {
    delve.breather = true;
    return [`晉級${roundNames[roundOf(delve)]!}`];
  }
  delve.seat = 'done';
  settleRest(delve, rng);
  nightfall(delve);
  if (isHigh(delve.group)) delve.acts = 0;
  if (!won) {
    addChronicle(life, `${assembly.name}${name}，止步${place}。`);
    return [`止步${place}`, `${name}的魁首是${championOf(delve).name}`];
  }
  life.flags.push(CHAMPION, ...(isHigh(delve.group) ? [crownOf(delve.group)] : []));
  addChronicle(life, `${assembly.name}${name}奪魁。`, 'milestone');
  return [`${name}奪魁`];
}

/** 帶著傷打下一場，兩場之間自然回復一些 */
export function carryBout(delve: Delve | null, left: number): void {
  if (inAssembly(delve)) delve.health = Math.min(1, Math.max(0, left) + assembly.recover);
  if (inDisguise(delve)) delve.health = Math.min(1, Math.max(0, left) + disguise.recover);
}

/** 碑前讀到什麼：本組的碎片、另一組的碎片在哪裡，都有了便指向還沒找到的主線 */
function readStele(save: LivingSave, group: number): { text: string; clue?: string } {
  const { meta } = save;
  const { clue } = groups[group]!;
  if (!meta.clues.includes(clue)) return { text: texts.stele, clue };
  const hint = nextHint(meta);
  return { text: hint ? texts.steleAgain.replace('{hint}', hint) : texts.steleQuiet };
}

/** 論道會自己的旁證，還缺的先指路 */
const HALL = ['championStele', 'nineBells'];
const nextHint = (meta: Meta): string | undefined => {
  const missing = clues.flatMap(({ id, fragments = [] }) => (HALL.includes(id) ? fragments : [])).find(({ id }) => !meta.clues.includes(id));
  return (missing ?? mainClues.find((clue) => !isComplete(meta, clue)))?.hint;
};

function award(save: LivingSave, rng: Rng, delve: AssemblyDelve): Story {
  const { life } = save;
  const wins = winsOf(delve);
  const high = isHigh(delve.group);
  const champion = isChampion(delve);
  // 高階組席次少，名次比照同一輪的人
  const place = delve.seat !== 'done' ? 0 : wins + rewards.stones.length - 1 - roundsOf(delve.group).length;
  const stele = champion && !high ? readStele(save, delve.group) : null;
  const known = [...save.meta.clues];
  const notes = applyEffects(save, rng, [
    { type: 'stones', value: rewards.stones[place]! },
    ...(champion ? [{ type: 'gear' as const, id: delve.prize }] : place === rewards.stones.length - 2 ? [{ type: 'pill' as const, major: true }] : []),
    ...(stele?.clue ? [{ type: 'clue' as const, id: stele.clue }] : []),
  ]).notes;
  const merit = delve.seat === 'done' ? addMerit(life, rewards.merit[place]!) : undefined;
  if (merit) notes.push(merit);
  const renown = champion && addRenown(life, rewards.renown);
  if (renown) notes.push(renown);
  const wagers: string[] = [];
  for (const { win, text } of assembly.wagers.filter((wager) => life.flags.includes(wager.flag))) {
    if (wins >= assembly.wagerWins) {
      wagers.push(text);
      notes.push(...applyEffects(save, rng, win).notes);
    } else notes.push('暗巷裡押下的那一注，當主沒有派人來找你');
  }
  if (delve.stake) {
    const { win, lose } = assembly.skillStake;
    const { name } = byId(skills, delve.stake);
    wagers.push((champion ? texts.stakeWon : texts.stakeLost).replace('{skill}', name));
    notes.push(...settleStake(life, delve, champion ? win : lose));
  }
  if (life.flags.includes('asmTaught')) wagers.push(texts.taught);
  nightfall(delve);
  const text = [high ? texts.awardHigh : texts.award, champion ? high ? texts.championHigh : texts.champion : wins ? '' : texts.awardSeat, stele?.text ?? '', ...wagers].join('');
  addLog(life, sentence(text, notes), wins ? 'good' : 'normal');
  const piece = stele?.clue && !known.includes(stele.clue) ? clues.flatMap(({ fragments = [] }) => fragments).find(({ id }) => id === stele.clue) : undefined;
  const banquet = (high ? champion : delve.entrants.some(({ heir }) => heir && heir !== 'foe')) && scenesAt(save, delve, 'banquet')[0];
  if (banquet) {
    delve.seen.push(banquet.id);
    if (!high && !life.flags.includes('prMet') && !life.flags.includes('asmVeil')) life.flags.push('asmVeil');
    begin(save, rng, banquet);
  }
  return { name: assembly.days[3]!, text, notes, ...(piece && { readings: [{ title: piece.name, text: `「${piece.text}」` }] }) };
}

function depart(life: Life): void {
  life.delve = null;
  life.flags = life.flags.filter((flag) => !assembly.passing.includes(flag));
}

/** 押出去的技法，照輸贏改算熟練度 */
function settleStake(life: Life, delve: AssemblyDelve, factor: number): string[] {
  const id = delve.stake!;
  delete delve.stake;
  return shiftMastery(life, id, masteryPoints(life, id) * (factor - 1));
}

function close(save: LivingSave, rng: Rng, delve: AssemblyDelve): Story {
  const { life } = save;
  const { clue, id } = groups[delve.group]!;
  const champion = isChampion(delve);
  const ringer = champion && id === 'nascent';
  const known = save.meta.clues.includes(clue);
  const hint = nextHint(save.meta);
  const bell = !known ? texts.bell : hint ? texts.bellAgain.replace('{hint}', hint) : texts.bellQuiet;
  const text = [ringer ? `${bell}${texts.closingHigh}` : texts.closing, champion && !isHigh(delve.group) ? texts.closingChampion : isHigh(delve.group) ? '' : texts.closingRest].join('');
  const notes = ringer && !known ? applyEffects(save, rng, [{ type: 'clue', id: clue }]).notes : [];
  const piece = ringer && !known ? clues.flatMap(({ fragments = [] }) => fragments).find((fragment) => fragment.id === clue) : undefined;
  depart(life);
  addLog(life, sentence(text, notes));
  return { name: assembly.days[4]!, text, notes, ...(piece && { readings: [{ title: piece.name, text: `「${piece.text}」` }] }) };
}

/** 提前離席：還沒頒的獎不補 */
export function leaveAssembly(life: Life): void {
  // 押出去的東西，人走了也要算
  if (inAssembly(life.delve) && life.delve.stake) settleStake(life, life.delve, assembly.skillStake.lose);
  depart(life);
  addLog(life, texts.leave);
}

/** 開鑼的消息；同一屆只說一次，回傳是否剛聽見 */
export function heraldAssembly(save: LivingSave): boolean {
  const { life, worldMonths } = save;
  const { open, edition } = assemblySchedule(worldMonths);
  if (!open || life.assemblyNoted === edition || life.lastAssembly === edition || life.stage > assembly.heraldUntil) return false;
  if (life.stage < groups[0]!.stages[0] && !life.sect) return false;
  if (isDemonic(life) ? !canHide(life) : life.stage >= groups[0]!.stages[0] && !canContest(life)) return false;
  life.assemblyNoted = edition;
  addLog(life, isDemonic(life) ? disguise.texts.herald : texts.herald);
  return true;
}
