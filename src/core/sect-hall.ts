import { addressed } from './seniority';
import { canStudy } from './arts';
import { boonFactor, boonSum } from './boons';
import { bodyAllowsSkill } from './crippled';
import { meetAdventure, type Story } from './adventure';
import { fillNames, isAround } from './circle';
import { infamyReward, rollFeud } from './demonic';
import { arts, balance, byId, enemies, factionRules, gearRules, goods, heaven, missions, pills as breakPills, raidRules, ranks, sects, sectRules, sectTrials, skills, texts, type Contest, type Mission } from './data';
import { isNameless } from './heaven-rules';
import { addChronicle, addLog } from './life';
import { locationOf } from './map';
import { applyEffects, gainCultivation, learnArt, learnSkill, scaleStones, whyUseless } from './rewards';
import { gainPill, isPillUseful } from './pills';
import { takeElixir } from './alchemy';
import type { Rng } from './rng';
import { addMerit, championFlag, departSect, expose, lineageFlag, rankOf, rivalsOf, sectOf } from './sect';
import { realmIndex } from './stages';
import { advanceMonth } from './time';
import { customOf, growBody } from './training';
import type { Encounter, Life, LivingSave } from './types';
import { whole } from './numbers';

/** 宗門裡的事都要親自回山門辦理 */
export function requireHall(life: Life) {
  const sect = sectOf(life);
  if (!sect || life.location !== sect.location) throw new Error('須回到自家山門');
  return sect;
}

export interface MissionResult {
  died: boolean;
  story?: Story;
}

/** 練氣弟子只分得到輕省的活，貢獻也少 */
export const missionMerit = (life: Life, { merit }: Mission): number =>
  Math.round(merit * (isNameless(life) ? heaven.stranger.merit : 1) * (realmIndex(life.stage) === 0 ? sectRules.juniorMerit : 1) * infamyReward(life)
    * (life.sect && life.flags.includes(lineageFlag(life.sect.id)) ? 1 + boonSum(life, 'lineageMerit') : 1));

export function doMission(save: LivingSave, rng: Rng, id: string): MissionResult {
  const { life } = save;
  const sect = requireHall(life);
  const mission: Mission = byId(missions, id);
  const { rank } = life.sect!;
  if (rank < mission.minRank) throw new Error(`須為${ranks[mission.minRank]!.name}`);
  if (rank > mission.maxRank) throw new Error('這件差事已不必由你去做');
  if (mission.faction && mission.faction !== sect.faction) throw new Error('本宗沒有這件差事');
  for (let i = 0; i < mission.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  const gearChance = gearRules.rules.mission[mission.id] ?? 0;
  if (mission.rivalChance && isAround(life, 'rival') && rng.chance(mission.rivalChance)) {
    const { rivalStrength, rivalText } = sectRules.circle;
    life.encounter = { ...sparWith(life, rivalStrength), gearChance, merit: missionMerit(life, mission), ...(mission.fight?.spoils && { spoils: mission.fight.spoils }) };
    addLog(life, fillNames(life, rivalText));
    return { died: false };
  }
  if (mission.fight) {
    const { enemy, strength, deadly, spoils } = mission.fight;
    const locals = locationOf(life).enemies.map((e) => byId(enemies, e)).filter((e) => e.minRealm <= realmIndex(life.stage));
    life.encounter = {
      enemyId: enemy === 'rival' ? rng.pick(rivalsOf(sect)).disciple : rng.weighted(locals, (e) => e.weight).id,
      stage: life.stage, strength, deadly, gearChance, merit: missionMerit(life, mission), ...(spoils && { spoils }),
      ...(mission.infamy && { infamy: mission.infamy }), ...(mission.feudChance && { feudChance: mission.feudChance }),
    };
    addLog(life, mission.text, deadly ? 'bad' : 'normal');
    return { died: false };
  }
  const gained = gainCultivation(life, mission.cultivation ?? 0);
  const found = rng.chance(gearChance * boonFactor(life, 'gearFactor')) ? applyEffects(save, rng, [{ type: 'gear' }]).notes : [];
  const paid = mission.stones ? applyEffects(save, rng, [{ type: 'stones', value: mission.stones }]).notes : [];
  const notes = [addMerit(life, missionMerit(life, mission)), ...paid, whole(gained) > 0 && `修為增加 ${whole(gained)}`, ...found].filter(Boolean);
  addLog(life, `${mission.text}${texts.sectCalm}${notes.join('，')}。`);
  // 平靜的差事裡，才有餘裕遇上宗門裡的人與事
  if (!rng.chance(sectRules.adventureChance)) return { died: false };
  return { died: false, story: meetAdventure(save, rng, 'sect') };
}

export function donate(life: Life): void {
  requireHall(life);
  const cost = scaleStones(life, sectRules.donation.stones);
  if (cost > life.stones) throw new Error('靈石不足');
  life.stones -= cost;
  addLog(life, `你向宗門上繳 ${cost} 靈石。${addMerit(life, sectRules.donation.merit)}。`);
}

export const PASSED = '保送下一次宗門秘境';
const CRIPPLED = '殘軀無法修習';

export interface Offer {
  id: string;
  kind: 'art' | 'skill' | 'pill' | 'breakPill';
  name: string;
  merit: number;
  minRank: number;
  /** 不能兌換的原因 */
  blocked: string | null;
}

export function offersFor(life: Life): Offer[] {
  const sect = sectOf(life);
  if (!sect) return [];
  const { prices, pills } = sectRules;
  const discount = customOf(life)?.libraryDiscount ?? 1;
  const offer = (item: Omit<Offer, 'blocked'>, reason: string | null): Offer => ({
    ...item,
    blocked: reason ??
      (life.sect!.rank < item.minRank ? `須為${ranks[item.minRank]!.name}`
        : life.sect!.merit < item.merit ? '貢獻不足' : null),
  });
  return [
    offer({ id: sect.art, kind: 'art', name: byId(arts, sect.art).name, merit: Math.round(prices.art * discount), minRank: 0 },
      life.knownArts.includes(sect.art) ? '已習得' : canStudy(life, byId(arts, sect.art)) ? null : CRIPPLED),
    ...sect.skills.map((id, rank) => offer(
      { id, kind: 'skill', name: byId(skills, id).name, merit: Math.round([0, prices.inner, prices.true][rank]! * discount), minRank: rank },
      life.knownSkills.includes(id) ? '已習得' : bodyAllowsSkill(life, byId(skills, id)) ? null : CRIPPLED)),
    ...pills.filter(({ only }) => only?.includes(sect.id) ?? true).map(({ good, merit, minRank }) => offer(
      { id: good, kind: 'pill', name: byId(goods, good).name, merit, minRank },
      whyUseless(life, byId(goods, good).effects))),
    ...breakPills.flatMap((pill) => (pill.merit === undefined ? [] : offer(
      { id: pill.id, kind: 'breakPill', name: pill.name, merit: pill.merit, minRank: pill.minRank ?? 0 },
      isPillUseful(life, pill) ? null : '目前用不上'))),
  ];
}

export function exchange(save: LivingSave, rng: Rng, id: string): void {
  const { life } = save;
  requireHall(life);
  const offer = offersFor(life).find((o) => o.id === id);
  if (!offer) throw new Error('宗門沒有這樣東西');
  if (offer.blocked) throw new Error(offer.blocked);
  life.sect!.merit -= offer.merit;
  const notes = offer.kind === 'art' ? [learnArt(life, byId(arts, id))]
    : offer.kind === 'skill' ? [learnSkill(life, byId(skills, id))]
    : offer.kind === 'breakPill' ? [gainPill(life, byId(breakPills, id))]
    : byId(goods, id).elixir ? takeElixir(save, rng, byId(goods, id).elixir!)
    : applyEffects(save, rng, byId(goods, id).effects).notes;
  addLog(life, `你以 ${offer.merit} 貢獻換得${offer.name}。${notes.join('，')}。`, 'good');
}

export interface TournamentSchedule {
  edition: number;
  open: boolean;
  /** 舉行中為距結束的月數，否則為距下次的月數 */
  months: number;
}

export function scheduleOf({ periodMonths, openMonths, offsetMonths }: Pick<Contest, 'periodMonths' | 'openMonths' | 'offsetMonths'>, worldMonths: number): TournamentSchedule {
  const shifted = worldMonths + periodMonths - offsetMonths;
  const phase = shifted % periodMonths;
  const open = phase < openMonths;
  return { edition: Math.floor(shifted / periodMonths), open, months: (open ? openMonths : periodMonths) - phase };
}

export const tournamentSchedule = (worldMonths: number): TournamentSchedule => scheduleOf(sectRules.tournament, worldMonths);
export const quotaSchedule = (worldMonths: number): TournamentSchedule => scheduleOf(sectRules.quota, worldMonths);

/** 與同門交手；同期的那個人還在，就是他 */
const sparWith = (life: Life, strength: number): Encounter => ({
  enemyId: sectOf(life)!.disciple, stage: life.stage, strength, deadly: false, ...(isAround(life, 'rival') && { who: 'rival' as const }),
});

function nextBout(life: Life, round: number): void {
  const { strengths } = sectRules.tournament;
  life.tournament = round;
  const { who, ...bout } = sparWith(life, strengths[round]!);
  // 走到最後一場，臺上等著的總是他
  life.encounter = { ...bout, ...(who && round === strengths.length - 1 && { who }), kind: 'tournament' };
}

export function whyCannotContend(save: LivingSave): string | null {
  const { life, worldMonths } = save;
  const { open, edition } = quotaSchedule(worldMonths);
  if (life.sect?.rank !== sectRules.quota.minRank) return `須為${ranks[sectRules.quota.minRank]!.name}`;
  if (!open) return '尚未開始';
  return life.sect.lastQuota === edition ? '這一屆已經比過' : null;
}

/** 代表宗門爭奪秘境名額：先勝過同門，再勝過敵宗弟子 */
export function contendQuota(save: LivingSave): void {
  const { life } = save;
  requireHall(life);
  const reason = whyCannotContend(save);
  if (reason) throw new Error(reason);
  Object.assign(life.sect!, { lastQuota: quotaSchedule(save.worldMonths).edition, quota: 0 });
  life.encounter = { ...sparWith(life, sectRules.quota.strengths[0]!), kind: 'quota' };
  addLog(life, '名額只有一個。執事把香插進爐中，說：先定下由誰代表本宗。');
}

export function finishQuota(save: LivingSave, rng: Rng, won: boolean): string[] {
  const { life } = save;
  const { strengths, merit, winnerEffects } = sectRules.quota;
  const wins = life.sect!.quota! + (won ? 1 : 0);
  if (won && wins < strengths.length) {
    life.sect!.quota = wins;
    life.encounter = {
      enemyId: rng.pick(rivalsOf(sectOf(life)!)).disciple, stage: life.stage, strength: strengths[wins]!, deadly: false, kind: 'quota',
    };
    return [addressed('由你代表本宗，迎戰敵宗弟子', life.stage)];
  }
  life.sect!.quota = null;
  const taken = wins === strengths.length;
  if (taken) life.sect!.pass = true;
  if (taken) addChronicle(life, `為${sectOf(life)!.name}奪得秘境名額。`, 'milestone');
  return [taken ? '奪得秘境名額' : '與秘境名額擦身而過', addMerit(life, merit[wins]!) ?? '', ...(taken ? [PASSED, ...applyEffects(save, rng, winnerEffects).notes] : [])].filter(Boolean);
}

export function enterTournament(save: LivingSave): void {
  const { life, worldMonths } = save;
  if (requireHall(life).faction === 'demonic') throw new Error('魔宗不辦大比，只開血擂');
  const { open, edition } = tournamentSchedule(worldMonths);
  if (!open) throw new Error('宗門大比尚未開始');
  if (life.lastTournament === edition) throw new Error('這一屆已經比過了');
  life.lastTournament = edition;
  addLog(life, `演武場四周坐滿了人。執事唱名，你走上了石臺。`);
  nextBout(life, 0);
}

/** 一場比完：勝則進入下一場，敗、認輸或奪魁則結算名次 */
export function finishBout(save: LivingSave, rng: Rng, won: boolean): string[] {
  const { life } = save;
  const { strengths, merit, championEffects } = sectRules.tournament;
  const wins = life.tournament! + (won ? 1 : 0);
  const custom = customOf(life);
  const { bouts } = life.training;
  bouts[life.sect!.id] = Math.max(bouts[life.sect!.id] ?? 0, wins);
  const growth = won && custom?.boutGrowth ? growBody(life, 'bout', custom.boutGrowth) : [];
  if (won && wins < strengths.length) {
    nextBout(life, wins);
    return [`晉級第${['二', '三'][wins - 1]}場`, ...growth];
  }
  life.tournament = null;
  const champion = wins === strengths.length;
  const title = champion ? '奪得魁首' : `止步第${['一', '二', '三'][wins]}場`;
  const notes = [`宗門大比${title}`, addMerit(life, Math.round(merit[wins]! * (custom?.boutMerit ?? 1))) ?? '', ...growth];
  if (wins >= sectTrials.passBouts) {
    life.sect!.pass = true;
    notes.push(PASSED);
  }
  if (champion) {
    const flag = championFlag(life.sect!.id);
    if (!life.flags.includes(flag)) life.flags.push(flag);
    notes.push(...applyEffects(save, rng, championEffects).notes);
    life.chronicle.push({ age: life.ageMonths, text: `${sectOf(life)!.name}大比奪魁。`, kind: 'milestone' });
  }
  return [...notes, ...expose(life, rng)].filter(Boolean);
}

export type LeavingWay = 'duel' | 'pay' | 'betray';

export function leaveSect(life: Life, way: LeavingWay): void {
  const sect = sectOf(life);
  if (!sect) throw new Error('你不在任何宗門');
  if (way === 'betray') {
    departSect(life, true);
    return;
  }
  requireHall(life);
  if (sect.faction === 'demonic') throw new Error('魔宗只進不出，只能叛門');
  if (way === 'pay') {
    const cost = scaleStones(life, sectRules.leaving.stones);
    if (cost > life.stones) throw new Error('靈石不足');
    life.stones -= cost;
    departSect(life, false);
    return;
  }
  life.encounter = {
    enemyId: sect.disciple, stage: life.stage, strength: sectRules.leaving.duelStrength, deadly: false, kind: 'leaving',
  } satisfies Encounter;
  addLog(life, `你說明來意。${rankOf(life)!.name}要走，規矩是先過同門這一關。`);
}

/** 敵宗或追兵找上門時回傳對手，否則為 null */
export function rollSectEnemy(life: Life, rng: Rng): Encounter | null {
  const { pursuit, enemyChance } = sectRules;
  if (boonSum(life, 'noSectEnemies') || isNameless(life)) return null;
  if (life.pursuit && rng.chance(pursuit.chance)) {
    const hunters = sectRules.sects.find((s) => s.id === life.pursuit!.sect)!;
    return { enemyId: hunters.disciple, stage: life.stage, strength: pursuit.strength, deadly: true, kind: 'pursuit' };
  }
  const feud = rollFeud(life, rng);
  if (feud) return feud;
  // 惡名愈響，找上門的正派愈多，也愈難對付
  const { huntPerPoint, strengthPerPoint } = factionRules.infamy;
  const sect = sectOf(life);
  const { grudge } = life.raids;
  const avenging = sect?.faction === 'demonic' && grudge && life.ageMonths < grudge.until ? grudge.sect : null;
  if (!sect || !rng.chance(enemyChance[sect.faction] + (sect.faction === 'demonic' ? life.infamy * huntPerPoint : 0) + (avenging ? raidRules.siege.extraChance : 0))) return null;
  const fame = sect.faction === 'demonic' ? life.infamy * strengthPerPoint : 0;
  const [weakest, strongest] = balance.travel.enemyStrength.normal;
  // 被攻打過的那一宗，來的人佔一半
  const from = avenging && rng.chance(0.5) ? byId(sects, avenging) : rng.pick(rivalsOf(sect));
  return { enemyId: from.disciple, stage: life.stage, strength: rng.range(weakest!, strongest!) + fame, deadly: false };
}
