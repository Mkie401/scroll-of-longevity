import { addressed } from './seniority';
import { boonSum } from './boons';
import { addBond, addRenown, isAround, nameOf, RIVAL_GONE, TRUSTED } from './circle';
import type { Story } from './adventure';
import { ancestorPages, byId, ranks, sectTrials, type SectTrial, type TrialTier, type TrialWay } from './data';
import { awardPiece } from './formation';
import { leaveWith, lootFavor, lootName, pack } from './haul';
import { addChronicle, addLog, clampAttribute } from './life';
import { newcomer } from './names';
import type { Rng } from './rng';
import { addMerit, sectOf } from './sect';
import { requireHall, scheduleOf, type TournamentSchedule } from './sect-hall';
import { LAST_STAGE } from './stages';
import { advanceMonth } from './time';
import type { AttributeId, Delve, Encounter, Life, LivingSave, TrialDelve, TrialOption } from './types';

const { templates, dispute: rivalry } = sectTrials;

/** 本宗的宗門秘境 */
export const trialOf = (life: Life): SectTrial | null => sectTrials.sects.find(({ sect }) => sect === life.sect?.id) ?? null;
/** 正在宗門秘境裡 */
export const isTrial = (delve: Delve | null): delve is TrialDelve => delve !== null && delve.kind in templates;

export const trialSchedule = (worldMonths: number): TournamentSchedule => scheduleOf(sectTrials.schedule, worldMonths);

/** 換一個名額所需的貢獻；大比前茅與贏得秘境名額的人免費 */
export const trialPrice = (life: Life): number => (life.sect!.pass || (life.sect!.lastTrial < 0 && boonSum(life, 'freeTrial')) ? 0 : sectTrials.prices[life.sect!.rank]!);

export function whyCannotTry({ life, worldMonths }: LivingSave): string | null {
  const { open, edition } = trialSchedule(worldMonths);
  const { rank, merit, pass, lastTrial } = life.sect!;
  if (!open) return '尚未開啟';
  if (lastTrial === edition) return '這一屆已去過';
  if (rank < sectTrials.minRank && !pass) return `須為${ranks[sectTrials.minRank]!.name}`;
  return merit < trialPrice(life) ? '貢獻不足' : null;
}

export const isTrialFinal = ({ kind, step }: TrialDelve): boolean => templates[kind].final !== undefined && step === templates[kind].steps;

/** 一條路屬於哪一類，與它的名字和描述。本宗自己的那幾句排在最前面 */
export function wayOf(delve: TrialDelve, { tier, way }: TrialOption): { tier: TrialTier; way: TrialWay } {
  const own = byId(sectTrials.sects.map((trial) => ({ ...trial, id: trial.sect })), delve.sect);
  const { final, tiers } = templates[delve.kind];
  if (tier === 'final') return { tier: final!, way: own.final! };
  return { tier: tiers[tier]!, way: [own.ways[tier]!, ...tiers[tier]!.ways][way]! };
}

/** 考驗通過的機率；best 取悟性與心境較高的一項，冒險則與屬性無關 */
export function checkChance(life: Life, { check, chance = 1 }: TrialTier): number {
  if (!check) return chance;
  const { insight, mood } = life.attributes;
  const value = check.attribute === 'best' ? Math.max(insight, mood) : life.attributes[check.attribute as AttributeId];
  return Math.min(0.95, Math.max(0.05, check.base + (clampAttribute(value) - 5) * sectTrials.perPoint));
}

function rollOptions(life: Life, delve: TrialDelve, rng: Rng): TrialOption[] {
  const { tiers, final } = templates[delve.kind];
  if (isTrialFinal(delve)) return [{ tier: 'final', way: 0, loot: final!.loot }];
  const { drops } = byId(sectTrials.sects.map((trial) => ({ ...trial, id: trial.sect })), delve.sect);
  return Object.entries(tiers).map(([id, tier], order) => {
    // 最穩妥的那條路，拿不到本宗的好東西
    const pool = [...tier.loot, ...(order ? drops.map((drop) => ({ id: drop, weight: sectTrials.dropWeight })) : [])];
    const loot: string[] = [];
    while (loot.length < tier.count) {
      const found = rng.weighted(pool.filter((entry) => !loot.includes(entry.id)), ({ id: entry, weight }) => weight * lootFavor(life, [entry])).id;
      loot.push(found);
    }
    const last = delve.options.find((option) => option.tier === id)?.way;
    const others = Array.from({ length: tier.ways.length + 1 }, (_, i) => i).filter((i) => i !== last);
    return { tier: id, way: rng.pick(others), loot };
  });
}

/** 進入本宗秘境。回傳壽元是否在途中耗盡 */
export function enterTrial(save: LivingSave, rng: Rng): boolean {
  const { life } = save;
  requireHall(life);
  const reason = whyCannotTry(save);
  if (reason) throw new Error(reason);
  const { sect, kind, name, start } = trialOf(life)!;
  const paid = trialPrice(life);
  const standing = life.sect!;
  const passed = standing.pass;
  standing.merit -= paid;
  standing.pass = false;
  standing.lastTrial = trialSchedule(save.worldMonths).edition;
  const delve: TrialDelve = {
    kind, sect, step: 0, vigor: kind === 'arena' ? 1 : kind === 'vein' ? templates.vein.steps : templates.stele.mind!,
    options: [], chosen: null, dispute: null, disputed: false, haul: [],
  };
  delve.options = rollOptions(save.life, delve, rng);
  life.delve = delve;
  addLog(life, `${name}十年一開。${paid ? `你以 ${paid} 貢獻換得名額。` : passed ? '你持著保送的木牌入內。' : '守門人認得你的眉眼，擺擺手，免了你的貢獻。'}${start}`);
  for (let i = 0; i < sectTrials.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  return false;
}

/** 帶著所得離開；走完全程的另記一筆 */
function finish(save: LivingSave, rng: Rng, text: string, { half = false, done = false, told = false } = {}): string[] {
  const { name } = trialOf(save.life)!;
  const notes = leaveWith(save, rng, { text, half, told, record: done ? { text: `走完${name}，滿載而歸。`, kind: 'milestone' } : { text: `入${name}試煉，${half ? '力竭而退' : '半途折返'}。`, kind: 'normal' } });
  return done ? [...notes, ...awardPiece(save.life)] : notes;
}

/** 走完一步：全程結束便離開，否則換上新的路，也可能遇上看中同一件東西的同門 */
function proceed(save: LivingSave, rng: Rng, delve: TrialDelve, told: boolean): string[] {
  delve.chosen = null;
  const { steps } = templates[delve.kind];
  const over = delve.kind === 'vein' ? delve.vigor <= 0 : delve.step > steps;
  if (over) return finish(save, rng, trialOf(save.life)!.end, { done: true, told });
  delve.options = rollOptions(save.life, delve, rng);
  if (!delve.disputed && rng.chance(rivalry.chance)) meetRival(save.life, rng, delve);
  return [];
}

function meetRival(life: Life, rng: Rng, delve: TrialDelve): void {
  const { loot, text } = rivalry[delve.kind];
  const rival = isAround(life, 'rival') && rng.chance(rivalry.rivalChance);
  const name = rival ? nameOf(life, 'rival') : newcomer(life, rng);
  const pool = Object.values(templates[delve.kind].tiers).flatMap((tier) => tier.loot).map(({ id }) => id);
  delve.disputed = true;
  delve.dispute = { name, rival, loot: rng.pick(loot), carried: rng.sample([...new Set(pool)], rivalry.stolen), fighting: false };
  addLog(life, text.replace('{name}', name));
}

export type DisputeWay = 'yield' | 'duel' | 'slay';
/** 同門相爭時有哪些選擇；滅口只有魔道做得出來 */
export const disputeWays = (life: Life): DisputeWay[] => (sectOf(life)?.faction === 'demonic' ? ['yield', 'duel', 'slay'] : ['yield', 'duel']);

/** 滅口被察覺的機率；掌權長老視你為左右手時，會替你遮掩幾分 */
export const caughtChance = (life: Life): number => (life.flags.includes(TRUSTED) ? rivalry.slay.trusted : rivalry.slay.caught);

const sentence = (text: string, notes: (string | undefined)[]): string => {
  const told = notes.filter(Boolean);
  return `${text}${told.length ? `${told.join('，')}。` : ''}`;
};

function settleDispute(save: LivingSave, rng: Rng, delve: TrialDelve, way: DisputeWay): void {
  const { life } = save;
  const dispute = delve.dispute!;
  const { name, rival, loot, carried } = dispute;
  const say = (text: string) => text.replace('{name}', name);
  if (way === 'duel') {
    dispute.fighting = true;
    life.encounter = { ...spar(life, 0, rivalry.strength), ...(rival ? { who: 'rival' as const } : { name }) };
    addLog(life, `你與${name}各退三步，約定點到為止，勝者取物。`);
    return;
  }
  delve.dispute = null;
  if (way === 'yield') {
    addLog(life, sentence(say(rivalry.yieldText), [
      addMerit(life, rivalry.yield.merit), rival ? addBond(life, 'rival', rivalry.yield.bond) : addRenown(life, rivalry.yield.renown),
    ]), 'good');
    return;
  }
  const { merit, renown, bond } = rivalry.slay;
  const taken = [loot, ...carried];
  if (rival) life.flags.push(RIVAL_GONE);
  addChronicle(life, `在${trialOf(life)!.name}中害了同門${name}。`, 'bad');
  if (!rng.chance(caughtChance(life))) {
    addLog(life, sentence(say(rivalry.slayText), pack(delve.haul, taken)), 'bad');
    return;
  }
  // 事發之後，一半是執法堂追贓問罪，一半是東西留得住、人心留不住
  if (rng.chance(0.5)) {
    addLog(life, sentence(say(rivalry.slayText) + rivalry.chargedText, ['所奪之物盡數沒收', addMerit(life, -merit), addRenown(life, -renown)]), 'bad');
    return;
  }
  const { circle } = life.sect!;
  addLog(life, sentence(say(rivalry.slayText) + rivalry.hatedText, [
    ...pack(delve.haul, taken), addRenown(life, -renown),
    ...(circle ? [addBond(life, 'rival', -bond), addBond(life, 'elder', -bond)] : [addMerit(life, -merit)]),
  ]), 'bad');
}

const spar = (life: Life, offset: number, strength: number): Encounter => ({
  enemyId: sectOf(life)!.disciple, stage: Math.min(LAST_STAGE, Math.max(0, life.stage + offset)), strength, deadly: false,
});

/** 選一條路。讀到祖師留下的話時，回傳給玩家看的一段 */
export function tryWay(save: LivingSave, rng: Rng, delve: TrialDelve, index: number, meet: (offset: number, strength: number) => void): Story | undefined {
  const { life } = save;
  if (delve.dispute) {
    const way = disputeWays(life)[index];
    if (!way) throw new Error('沒有這個選擇');
    settleDispute(save, rng, delve, way);
    return undefined;
  }
  const option = delve.options[index];
  if (!option) throw new Error('沒有這條路');
  const { tier, way } = wayOf(delve, option);
  const { cost = 0, fight, fail = 0 } = tier;
  if (cost > delve.vigor) throw new Error('剩下的步數不夠');
  if (delve.kind === 'vein') delve.vigor -= cost;
  if (fight) {
    delve.chosen = index;
    // 靈脈裡是護著機緣的妖獸，演武則是同門
    if (delve.kind === 'vein') meet(fight.offset, fight.strength);
    else life.encounter = spar(life, fight.offset, fight.strength);
    addLog(life, `${addressed(way.name, life.stage)}。${way.text}`);
    return undefined;
  }
  const last = isTrialFinal(delve);
  const passed = rng.chance(checkChance(life, tier));
  const page = last && passed ? nextWords(save, delve.sect) : undefined;
  if (delve.kind === 'stele') delve.step += 1;
  if (passed) {
    const notes = pack(delve.haul, option.loot);
    addLog(life, sentence(`${way.name}。${way.text}`, notes), 'good');
    if (page) {
      save.meta.pages.push(page.id);
      addChronicle(life, `讀到${sectOf(life)!.name}祖師留在碑上的話。`, 'milestone');
    }
  } else if (last) {
    addLog(life, `${way.name}。${way.text}${templates.stele.texts.silent}`);
  } else {
    if (delve.kind === 'stele') delve.vigor = Math.max(0, delve.vigor - fail);
    addLog(life, sentence(`${way.name}。${way.text}`, ['空手而回', fail ? `心神 -${fail}` : undefined]), 'bad');
    if (delve.kind === 'stele' && delve.vigor === 0) {
      finish(save, rng, templates.stele.texts.defeat, { half: true });
      return undefined;
    }
  }
  proceed(save, rng, delve, false);
  return page && { name: way.name, text: way.text, notes: [], readings: [page] };
}

/** 本宗祖師留下的話，一次讀到一段；都讀過就沒有了 */
const nextWords = ({ meta }: LivingSave, sect: string) => ancestorPages.find((page) => page.sect === sect && !meta.pages.includes(page.id));

/** 演武時氣血不回滿：帶著上一場剩下的，稍作調息就上下一場 */
export function carryWounds(delve: Delve | null, left: number): void {
  if (delve?.kind === 'arena') delve.vigor = Math.min(1, Math.max(0, left) + templates.arena.recover!);
}

export function winInTrial(save: LivingSave, rng: Rng, delve: TrialDelve): string[] {
  const { life } = save;
  if (delve.dispute) {
    const { name, rival, loot } = delve.dispute;
    delve.dispute = null;
    const bond = rival && addBond(life, 'rival', rivalry.duel.bond);
    return [rivalry.winText.replace('{name}', name).replace(/。$/, ''), ...pack(delve.haul, [loot]), ...(bond ? [bond] : [])];
  }
  const option = delve.options[delve.chosen!]!;
  const { markFrom = Infinity } = templates[delve.kind];
  if (delve.kind === 'arena') delve.step += 1;
  const notes = pack(delve.haul, [...option.loot, ...(delve.kind === 'arena' && delve.step >= markFrom ? ['mark'] : [])]);
  return [...notes, ...proceed(save, rng, delve, true)];
}

/** 戰敗或避開之後 */
export function retreatInTrial(save: LivingSave, rng: Rng, delve: TrialDelve, fled: boolean): string[] {
  if (delve.dispute) {
    const { name, loot } = delve.dispute;
    delve.dispute = null;
    return [...(fled ? [] : [rivalry.loseText.replace('{name}', name).replace(/。$/, '')]), `${lootName(loot)}歸了${name}`];
  }
  const { texts } = templates[delve.kind];
  if (delve.kind === 'arena') return [fled ? '就此下臺' : '試煉到此為止', ...finish(save, rng, fled ? texts.leave : texts.defeat, { half: !fled, told: true })];
  // 掉頭得早，省得下一步
  if (fled) delve.vigor += 1;
  return [fled ? `${texts.fled.replace(/。$/, '')}，步數 -1` : texts.defeat.replace(/。$/, ''), ...proceed(save, rng, delve, true)];
}

export function leaveTrial(save: LivingSave, rng: Rng, delve: TrialDelve): void {
  if (delve.dispute) throw new Error('先了結眼前的爭執');
  finish(save, rng, templates[delve.kind].texts.leave);
}
