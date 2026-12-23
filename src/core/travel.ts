import { simulateBattle, type BattleReport, type Fighter } from './battle';
import { begin, meetAdventure, type Story } from './adventure';
import { beatAt } from './characters';
import { activeArts, canStudy, canStudySecond, canUseSkill, describeArt, skillSlots } from './arts';
import { adventures, arts, balance, byId, enemies, gearRules, goods, heirlooms, innateSkills, sects, skills, talents, texts, type Art, type Passive, type Skill, type Talent } from './data';
import { describePassive, wornGear, wornItem } from './gear';
import { crippledOf } from './crippled';
import { addChronicle, addLog, combatStats, remainingMonths, rootGrade, stageStats } from './life';
import { activeHeirlooms, passTrial } from './heirloom';
import { retreatInRealm, winInRealm } from './expedition';
import { meetEnemy } from './foes';
import { locationOf, travelMonths } from './map';
import { enemyMastery, ownSkill, practise, refineSkill, masteryLevel } from './mastery';
import { scalePassive } from './passive';
import { physiqueOf, physiquePassive, physiquePassives } from './physique';
import { takePill } from './pills';
import { boonFactor, boonPassives } from './boons';
import {
  applyEffects, gainCultivation, inflict, learnArt, learnSkill, learnableArts, learnableSkills, priceOf, spoilEffects, whyUseless,
} from './rewards';
import { Rng } from './rng';
import { burnLifespan } from './breakthrough';
import { KEEPSAKE, keepsakeStage } from './keepsake';
import { addMerit, departSect, expose } from './sect';
import { finishBout, rollSectEnemy } from './sect-hall';
import { realmIndex, stageName } from './stages';
import { advanceMonth } from './time';
import { customOf, trainingPassives } from './training';
import { seizeSkill } from './facility';
import type { DeathCause, Encounter, Life, LivingSave, Loadout } from './types';

export interface BattleResult {
  report: BattleReport;
  enemyId: string;
  enemyStage: number;
  playerName: string;
  playerStage: number;
  deadly: boolean;
  /** 開戰當下的配置；戰後習得的功法不算在內 */
  arts: { name: string; description: string }[];
  talents: { name: string; description: string }[];
  skills: { id: string; mastery: number }[];
  gear: string[];
  /** 陣法、異火與常伴的丹靈 */
  heirlooms: string[];
  /** 體質與當時的加成 */
  physique: { id: string; passive: Passive } | null;
  /** 戰後的收穫與損失 */
  notes: string[];
  /** 落敗身亡時的死因 */
  slainBy?: DeathCause;
  /** 死鬥落敗但被救過的道友救下 */
  rescued?: boolean;
}

/** 救下柳青禾後得到的信符 */
export const ALLY = 'ally';

export function activeTalents(life: Life): Talent[] {
  // 靈根愈駁雜，每一種天賦愈淡
  const { talentFactor } = rootGrade(life.roots);
  return talents.filter((talent) => life.roots.includes(talent.root))
    .map((talent) => ({ ...talent, passive: scalePassive(talent.passive, talentFactor) }));
}

/** 欄位內且目前功法駕馭得了的技法 */
const usableSkills = (life: Life): string[] =>
  life.loadout.skills.slice(0, skillSlots(life)).filter((id) => canUseSkill(life, byId(skills, id)));

export function playerFighter(life: Life): Fighter {
  const passives = activeTalents(life).map((talent) => talent.passive);
  const born = physiqueOf(life);
  passives.push(...physiquePassives(life));
  passives.push(...boonPassives(life));
  const crippled = crippledOf(life);
  if (crippled) passives.push(crippled.boon.passive);
  passives.push(...activeArts(life).map(({ passive }) => passive), ...wornGear(life).map(({ passive }) => passive), ...activeHeirlooms(life).flatMap(({ passive }) => passive ?? []), ...trainingPassives(life));
  return {
    name: life.name,
    stats: combatStats(life),
    elements: life.roots,
    purity: rootGrade(life.roots).purity,
    skills: usableSkills(life).map((id) => ownSkill(life, id)),
    passives,
    realm: realmIndex(life.stage),
    luck: life.attributes.luck,
    attackName: crippled?.bodiless ? '神念' : wornItem(life, 'sword')?.name ?? '拳掌',
    ...(born?.innate && { innate: { skill: byId(innateSkills, born.innate.id), when: born.innate.when, below: born.innate.below } }),
  };
}

export function enemyFighter({ enemyId, stage, strength }: Encounter): Fighter {
  const enemy = byId(enemies, enemyId);
  const passives = talents.filter((t) => t.root === enemy.element).map((t) => t.passive);
  let known = enemy.skills;
  if (enemy.sect) {
    // 宗門弟子每高一個大境界，多會一門技法，功法也多一層
    const sect = byId(sects, enemy.sect);
    const realm = realmIndex(stage);
    known = sect.skills.slice(0, Math.max(1, realm)).reverse();
    const layer = byId(arts, sect.art).layers?.[Math.min(realm, 3) - 1];
    if (layer) passives.push(layer.passive);
  }
  return {
    name: enemy.name,
    stats: stageStats(stage, enemy.stats, strength * balance.travel.strengthByRealm[realmIndex(stage)]!),
    elements: [enemy.element],
    skills: known.map((id) => refineSkill(byId(skills, id), enemyMastery(realmIndex(stage)))),
    passives,
    realm: realmIndex(stage),
    luck: 5,
    attackName: enemy.attackName,
  };
}

/** 以固定種子試打多場估算勝算，不動用存檔的亂數，因此不會洩漏這一戰的結果。 */
export function estimateWinRate(life: Life, encounter: Encounter, trials = 200): number {
  const rng = new Rng(20261222);
  const player = playerFighter(life);
  const enemy = enemyFighter(encounter);
  let wins = 0;
  for (let i = 0; i < trials; i++) {
    if (simulateBattle(player, enemy, rng).winner === 'player') wins += 1;
  }
  return wins / trials;
}

export function luckFactor(life: Life): number {
  return 1 + (life.attributes.luck - 5) * balance.travel.luckPerPoint;
}

export interface TravelResult {
  /** 壽元在途中耗盡 */
  died: boolean;
  story?: Story;
}

/** 在目前地點遊歷一趟：可能觸發奇遇、遇敵，或平靜度過 */
export function travel(save: LivingSave, rng: Rng): TravelResult {
  const { life, meta } = save;
  const rules = balance.travel;
  const { find } = gearRules.rules;
  const location = locationOf(life);
  if (location.kind === 'secretRealm') throw new Error('秘境須由洞口進入');
  if (location.kind === 'sect') throw new Error('山門之內不能遊歷');
  for (let i = 0; i < rules.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  const beat = beatAt(save);
  if (beat) return { died: false, story: begin(save, rng, beat) };
  if (meta.marked && life.stage >= keepsakeStage(meta.marked)) return { died: false, story: begin(save, rng, byId(adventures, KEEPSAKE)) };
  expose(life, rng);
  const foe = rollSectEnemy(life, rng);
  if (foe) {
    life.encounter = { ...foe, gearChance: find.win[foe.deadly ? 'deadly' : 'normal'] };
    addLog(life, foe.kind === 'pursuit' ? texts.pursuers : byId(enemies, foe.enemyId).intro, foe.deadly ? 'bad' : 'normal');
    return { died: false };
  }
  // 運氣越高，機緣越多，也越兇險
  const custom = customOf(life);
  const waters = custom?.waters?.includes(life.location) ? custom.waterFactor ?? 1 : 1;
  if (rng.chance(rules.adventureChance * waters * luckFactor(life) * boonFactor(life, 'adventureFactor'))) {
    return { died: false, story: meetAdventure(save, rng) };
  }
  if (!rng.chance(location.enemyChance)) {
    const gained = gainCultivation(life, rules.calmGainMonths);
    addLog(life, rng.pick(texts.travelCalm) + (gained >= 0.05 ? `修為增加${gained.toFixed(1)}。` : ''));
    if (rng.chance(find.calm * luckFactor(life))) addLog(life, `${rng.pick(texts.gearFound)}${applyEffects(save, rng, [{ type: 'gear' }]).notes.join('，')}。`, 'good');
    return { died: false };
  }
  const deadly = rng.chance(
    rules.deadlyChance * luckFactor(life) * location.dangerFactor * boonFactor(life, 'deadlyFactor'),
  );
  const offset = rng.pick(rules.stageOffsets[deadly ? 'deadly' : 'normal']);
  const [weakest, strongest] = rules.enemyStrength[deadly ? 'deadly' : 'normal'];
  const enemy = meetEnemy(life, rng, offset, rng.range(weakest!, strongest!), deadly);
  life.encounter!.gearChance = find.win[deadly ? 'deadly' : 'normal'];
  addLog(life, enemy.intro, deadly ? 'bad' : 'normal');
  return { died: false };
}

/** 沿路前往另一個地點，每段路一個月，回傳壽元是否在途中耗盡 */
export function moveTo(save: LivingSave, rng: Rng, to: string): boolean {
  const { life } = save;
  const months = travelMonths(life, to);
  if (!months) throw new Error('無法前往這個地點');
  for (let i = 0; i < months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  life.location = to;
  addLog(life, `你來到${locationOf(life).name}。${locationOf(life).description}`);
  return false;
}

/** 買下一件商品；滄瀾宗弟子偶爾會因此另遇機緣 */
export function buy(save: LivingSave, rng: Rng, id: string): Story | undefined {
  const { life } = save;
  const good = byId(goods, id);
  if (locationOf(life).kind !== 'market') throw new Error('這裡沒有坊市');
  const reason = whyCannotBuy(life, id);
  if (reason) throw new Error(reason);
  life.stones -= priceOf(life, good.price);
  if (good.pill) takePill(life);
  if (good.once) life.flags.push(boughtFlag(id));
  const { notes } = applyEffects(save, rng, good.effects);
  addLog(life, `你買下${good.name}。${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
  return rng.chance(customOf(life)?.tradeChance ?? 0) ? meetAdventure(save, rng) : undefined;
}

const boughtFlag = (id: string) => `bought:${id}`;

/** 不能購買的原因，可以購買時為 null。避免玩家花錢買到沒有作用的東西。 */
export function whyCannotBuy(life: Life, id: string): string | null {
  const good = byId(goods, id);
  if (life.flags.includes(boughtFlag(id))) return '已經用過';
  const useless = whyUseless(life, good.effects);
  if (useless) return useless;
  return priceOf(life, good.price) > life.stones ? '靈石不足' : null;
}

/** 對手比自己弱太多時所得漸少，越階取勝則更多 */
export function gapReward(life: Life, enemyStage: number): number {
  const { weaker, strongerPerStage, strongest } = balance.travel.gapReward;
  const gap = enemyStage - life.stage;
  if (gap <= 0) return weaker[Math.min(-gap, weaker.length - 1)]!;
  return Math.min(strongest, 1 + (gap - 1) * strongerPerStage);
}

function requireEncounter(life: Life): Encounter {
  if (!life.encounter) throw new Error('眼前沒有敵人');
  return life.encounter;
}

/** 從死鬥中逃離損失的修為比例 */
export const escapeLoss = (life: Life): number => customOf(life)?.escapeLoss ?? balance.travel.escapeDeadly.cultivationLoss;

/** 避開眼前的敵人；回傳是否因此喪命（海上燈火耗盡） */
export function avoidEncounter(save: LivingSave, rng: Rng): boolean {
  const { life } = save;
  const { deadly, kind } = requireEncounter(life);
  life.encounter = null;
  const cost = life.delve && retreatInRealm(save, rng, true);
  if (cost) {
    addLog(life, `${texts.travelAvoid}${cost.notes.join('，')}。`);
    return cost.died;
  }
  if (kind === 'tournament') {
    addLog(life, `你向對手抱拳認輸。${finishBout(save, rng, false).join('，')}。`);
    return false;
  }
  if (kind === 'prison') {
    addLog(life, texts.prisonLeave);
    return false;
  }
  if (!deadly) {
    addLog(life, texts.travelAvoid);
    return false;
  }
  life.cultivation *= 1 - escapeLoss(life);
  addLog(life, texts.travelEscape, 'bad');
  if (customOf(life)?.escapeLoss !== undefined) return false;
  const injury = inflict(save, rng, 'unsettled');
  if (injury) addLog(life, `${injury}。`, 'bad');
  return false;
}

function learnSomething(life: Life, rng: Rng, innerWeight: number): string | undefined {
  const { outerWeight, artWeight } = balance.travel;
  type Loot = { kind: 'skill'; item: Skill } | { kind: 'art'; item: Art };
  const pool: Loot[] = [
    ...learnableSkills(life).map((item): Loot => ({ kind: 'skill', item })),
    ...learnableArts(life).map((item): Loot => ({ kind: 'art', item })),
  ];
  if (pool.length === 0) return undefined;
  const loot = rng.weighted(pool, (l) =>
    l.kind === 'art' ? artWeight : l.item.rank === 'inner' ? innerWeight : outerWeight);
  return loot.kind === 'skill' ? learnSkill(life, loot.item) : learnArt(life, loot.item);
}

/** 燃壽時全屬性暴漲 */
const burst = (): Passive => ({ stats: Object.fromEntries(Object.keys(balance.combatBase).map((id) => [id, balance.burnLifespan.stats])) });

export function fightEncounter(save: LivingSave, rng: Rng, burning = false): BattleResult {
  const { life } = save;
  const encounter = requireEncounter(life);
  const enemy = byId(enemies, encounter.enemyId);
  const { deadly } = encounter;
  const player = playerFighter(life);
  if (burning) {
    if (!deadly) throw new Error('只有死鬥才能燃壽');
    burnLifespan(life);
    player.passives.push(burst());
  }
  const report = simulateBattle(player, enemyFighter(encounter), rng);
  const result: BattleResult = {
    report, deadly, enemyId: enemy.id, enemyStage: encounter.stage,
    playerName: life.name, playerStage: life.stage, notes: [],
    arts: activeArts(life).map(({ art, second }) => ({
      name: second ? `${art.name}（輔修）` : art.name, description: describeArt(life, art),
    })),
    talents: [...activeTalents(life), ...(crippledOf(life) ? [crippledOf(life)!.boon] : [])].map(({ name, passive }) => ({ name, description: describePassive(passive) })),
    skills: usableSkills(life).map((id) => ({ id, mastery: masteryLevel(life, id) })),
    gear: wornGear(life).map((item) => item.id),
    heirlooms: activeHeirlooms(life).map(({ id }) => id),
    physique: life.physique ? { id: life.physique, passive: physiquePassive(life)! } : null,
  };
  const { notes } = result;
  const foe = `${stageName(encounter.stage)}的${enemy.name}`;
  life.encounter = null;
  if (burning) notes.push('燃去兩成餘壽');
  notes.push(...practise(life, report));
  if (report.fated) {
    const { name, lifespanCost = 0 } = physiqueOf(life)!.trait!;
    const paid = Math.floor(remainingMonths(life) * lifespanCost);
    life.lifespanMonths -= paid;
    notes.push(`${name}耗去壽元 ${Math.round(paid / 12)} 年`);
  }

  if (report.winner === 'player') {
    const prison = encounter.kind === 'prison';
    // 牢裡的俘虜只給得出一門技法，其餘所得與尋常切磋相同
    const tier = deadly && !prison ? 'deadly' : 'normal';
    const reward = balance.travel.win[tier];
    const worth = gapReward(life, encounter.stage);
    const gained = gainCultivation(life, reward.gainMonths * worth * boonFactor(life, 'winGainFactor'));
    if (gained >= 0.05) notes.push(`修為增加 ${gained.toFixed(1)}`);
    const [fewest, most] = balance.stones.win[tier];
    notes.push(...applyEffects(save, rng, [{ type: 'stones', value: rng.int(fewest!, most!) * worth }]).notes);
    if (prison) notes.push(...seizeSkill(life, rng, encounter));
    else if (rng.chance(reward.lootChance * worth * luckFactor(life) * boonFactor(life, 'lootFactor'))) {
      const learned = learnSomething(life, rng, reward.innerWeight);
      if (learned) {
        notes.push(learned);
        addChronicle(life, `擊敗${enemy.name}，有所領悟。`, 'good');
      }
    }
    if (realmIndex(encounter.stage) > realmIndex(life.stage)) {
      life.overcameRealm = true;
      notes.push('越一個大境界取勝');
      addChronicle(life, `越級擊敗${foe}。`, 'milestone');
    } else if (deadly) {
      addChronicle(life, `死鬥中擊敗${foe}。`, 'milestone');
    }
    if (encounter.gearChance && rng.chance(encounter.gearChance * worth * luckFactor(life))) notes.push(...applyEffects(save, rng, [{ type: 'gear' }]).notes);
    if (encounter.spoils) notes.push(...applyEffects(save, rng, spoilEffects(encounter.spoils)).notes);
    const earned = encounter.merit && addMerit(life, encounter.merit);
    if (earned) notes.push(earned);
    if (encounter.kind === 'leaving') departSect(life, false);
    if (encounter.kind === 'pursuit' && life.pursuit) {
      life.pursuit.huntersLeft -= 1;
      if (life.pursuit.huntersLeft === 0) {
        life.pursuit = null;
        notes.push('追殺令就此作罷');
        addChronicle(life, '擊退最後一批追兵，追殺令就此作罷。', 'milestone');
      }
    }
    if (encounter.kind === 'heirloom') notes.push(...passTrial(save));
    if (encounter.kind === 'tournament') notes.push(...finishBout(save, rng, true));
    notes.push(...winInRealm(save, rng));
    addLog(life, `${rng.pick(texts.travelWin)}${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
    return result;
  }

  const inRealm = life.delve !== null;
  if (inRealm && !deadly) {
    const cost = retreatInRealm(save, rng, false);
    if (cost) {
      notes.push(...cost.notes);
      addLog(life, `${rng.pick(texts.travelLose)}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
      if (cost.died) result.slainBy = 'secretRealm';
      return result;
    }
  }
  life.delve = null;
  if (deadly && !inRealm && life.flags.includes(ALLY)) {
    // 救過的道友趕來相助，人情只能用一次
    const { rescueCultivationLoss: ratio } = balance.adventure;
    notes.push(...applyEffects(save, rng, [
      { type: 'clearFlag', id: ALLY }, { type: 'loseCultivation', ratio }, { type: 'affliction', id: 'meridian' },
    ]).notes);
    result.rescued = true;
    addLog(life, texts.rescued, 'bad');
    addChronicle(life, `死鬥中敗於${foe}，為柳青禾所救。`, 'milestone');
    return result;
  }
  if (deadly) {
    addChronicle(life, `${inRealm ? `在${locationOf(life).name}中` : '死鬥中'}敗於${foe}。`, 'bad');
    result.slainBy = inRealm ? 'secretRealm' : encounter.kind === 'war' ? 'sectWar' : enemy.kind;
    return result;
  }

  if (encounter.kind === 'tournament') {
    // 同門較技點到為止，落敗不受傷
    notes.push(...finishBout(save, rng, false));
    addLog(life, `你抱拳認輸，走下石臺。${notes.join('，')}。`);
    return result;
  }

  const { cultivationLoss, injuryChance } = balance.travel.defeat;
  const lost = life.cultivation * cultivationLoss;
  life.cultivation -= lost;
  if (lost >= 0.05) notes.push(`修為損失 ${lost.toFixed(1)}`);
  if (rng.chance(injuryChance)) {
    const injury = inflict(save, rng, 'meridian');
    if (injury) notes.push(injury);
  }
  addLog(life, `${rng.pick(texts.travelLose)}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
  return result;
}

export function equip(life: Life, loadout: Loadout): void {
  const unique = new Set(loadout.skills);
  if (unique.size !== loadout.skills.length || unique.size > skillSlots(life)) {
    throw new Error('技能欄位配置不合法');
  }
  if (loadout.skills.some((id) => !life.knownSkills.includes(id))) throw new Error('尚未習得這門技法');
  if (loadout.art !== null && !life.knownArts.includes(loadout.art)) throw new Error('尚未習得這門功法');
  if (loadout.second !== null) {
    if (!canStudySecond(life)) throw new Error('元嬰後才能輔修');
    if (!life.knownArts.includes(loadout.second) || loadout.second === loadout.art) throw new Error('不能輔修這門功法');
  }
  if ([loadout.art, loadout.second].some((id) => id !== null && !canStudy(life, byId(arts, id)))) throw new Error('殘軀修不了這門功法');
  if (loadout.skills.some((id) => !canUseSkill(life, byId(skills, id), loadout))) throw new Error('靈根不合，無法施展這門技法');
  if (loadout.formation !== null && (!life.heirlooms.includes(loadout.formation) || byId(heirlooms, loadout.formation).kind !== 'formation')) throw new Error('不能佈下這個陣法');
  life.loadout = { art: loadout.art, second: loadout.second, formation: loadout.formation, skills: [...loadout.skills] };
}
