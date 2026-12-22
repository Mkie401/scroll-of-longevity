import { simulateBattle, type BattleReport, type Fighter } from './battle';
import { applyConsequence } from './breakthrough';
import {
  arts, balance, byId, consequences, enemies, skills, talents, texts,
  type Art, type Enemy, type Skill, type Talent,
} from './data';
import { addChronicle, addLog, combatStats, monthlyGain, stageStats } from './life';
import { perkFactor } from './perks';
import { Rng } from './rng';
import { LAST_STAGE, realmIndex, realmOf, requiredCultivation, stageName } from './stages';
import { advanceMonth } from './time';
import type { Encounter, EnemyKind, Life, LivingSave, Loadout } from './types';

export interface BattleResult {
  report: BattleReport;
  enemyId: string;
  enemyStage: number;
  playerName: string;
  playerStage: number;
  deadly: boolean;
  /** 開戰當下的配置；戰後習得的功法不算在內 */
  arts: string[];
  talents: string[];
  skills: string[];
  /** 戰後的收穫與損失 */
  notes: string[];
  /** 死鬥落敗時的敵人類型 */
  slainBy?: EnemyKind;
}

export function activeTalents(life: Life): Talent[] {
  return talents.filter((talent) => life.roots.includes(talent.root));
}

export function skillSlots(life: Life): number {
  return realmOf(life.stage).skillSlots;
}

export function playerFighter(life: Life): Fighter {
  const passives = activeTalents(life).map((talent) => talent.passive);
  if (life.loadout.art) passives.push(byId(arts, life.loadout.art).passive);
  return {
    name: life.name,
    stats: combatStats(life),
    elements: life.roots,
    skills: life.loadout.skills.slice(0, skillSlots(life)).map((id) => byId(skills, id)),
    passives,
    realm: realmIndex(life.stage),
    luck: life.attributes.luck,
    attackName: '拳掌',
  };
}

export function enemyFighter({ enemyId, stage, strength }: Encounter): Fighter {
  const enemy = byId(enemies, enemyId);
  return {
    name: enemy.name,
    stats: stageStats(stage, enemy.stats, strength),
    elements: [enemy.element],
    skills: enemy.skills.map((id) => byId(skills, id)),
    passives: talents.filter((t) => t.root === enemy.element).map((t) => t.passive),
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

function luckFactor(life: Life): number {
  return 1 + (life.attributes.luck - 5) * balance.travel.luckPerPoint;
}

function gainCultivation(life: Life, months: number): number {
  const before = life.cultivation;
  life.cultivation = Math.min(requiredCultivation(life.stage), before + monthlyGain(life) * months);
  return life.cultivation - before;
}

/** 遊歷一趟，回傳壽元是否在途中耗盡 */
export function travel(save: LivingSave, rng: Rng): boolean {
  const { life } = save;
  const rules = balance.travel;
  for (let i = 0; i < rules.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return true;
  }
  if (!rng.chance(rules.encounterChance)) {
    const gained = gainCultivation(life, rules.calmGainMonths);
    addLog(life, rng.pick(texts.travelCalm) + (gained >= 0.05 ? `修為增加${gained.toFixed(1)}。` : ''));
    return false;
  }

  // 運氣越高，機緣越多，也越兇險
  const deadly = rng.chance(rules.deadlyChance * luckFactor(life) * perkFactor(life.perks, 'deadlyFactor'));
  const offset = rng.pick(rules.stageOffsets[deadly ? 'deadly' : 'normal']);
  const stage = Math.min(LAST_STAGE, Math.max(0, life.stage + offset));
  const enemy = rng.weighted(enemies.filter((e) => e.minRealm <= realmIndex(stage)), (e: Enemy) => e.weight);
  const [weakest, strongest] = rules.enemyStrength[deadly ? 'deadly' : 'normal'];
  life.encounter = { enemyId: enemy.id, stage, strength: rng.range(weakest!, strongest!), deadly };
  addLog(life, enemy.intro, deadly ? 'bad' : 'normal');
  return false;
}

function requireEncounter(life: Life): Encounter {
  if (!life.encounter) throw new Error('眼前沒有敵人');
  return life.encounter;
}

function inflict(save: LivingSave, rng: Rng, id: string): string | undefined {
  if (save.life.afflictions.some((affliction) => affliction.id === id)) return undefined;
  const consequence = byId(consequences, id);
  applyConsequence(save.life, save.meta, rng, consequence);
  return `${consequence.name}：${consequence.effect}`;
}

export function avoidEncounter(save: LivingSave, rng: Rng): void {
  const { life } = save;
  const { deadly } = requireEncounter(life);
  life.encounter = null;
  if (!deadly) {
    addLog(life, texts.travelAvoid);
    return;
  }
  life.cultivation *= 1 - balance.travel.escapeDeadly.cultivationLoss;
  addLog(life, texts.travelEscape, 'bad');
  const injury = inflict(save, rng, 'unsettled');
  if (injury) addLog(life, `${injury}。`, 'bad');
}

function learnSomething(life: Life, rng: Rng, innerWeight: number): string | undefined {
  const { outerWeight, artWeight } = balance.travel;
  type Loot = { kind: 'skill'; item: Skill } | { kind: 'art'; item: Art };
  const pool: Loot[] = [
    ...skills
      .filter((s) => life.roots.includes(s.element) && !life.knownSkills.includes(s.id))
      .map((item): Loot => ({ kind: 'skill', item })),
    ...arts.filter((a) => !life.knownArts.includes(a.id)).map((item): Loot => ({ kind: 'art', item })),
  ];
  if (pool.length === 0) return undefined;
  const loot = rng.weighted(pool, (l) =>
    l.kind === 'art' ? artWeight : l.item.rank === 'inner' ? innerWeight : outerWeight);

  if (loot.kind === 'skill') {
    life.knownSkills.push(loot.item.id);
    // 不自動裝上：輔助技法佔去出手機會，未必讓戰力提升，交給玩家在整備時決定
    return `習得技法「${loot.item.name}」，可在整備中裝上`;
  }
  life.knownArts.push(loot.item.id);
  life.loadout.art ??= loot.item.id;
  return `習得功法「${loot.item.name}」`;
}

export function fightEncounter(save: LivingSave, rng: Rng): BattleResult {
  const { life } = save;
  const encounter = requireEncounter(life);
  const enemy = byId(enemies, encounter.enemyId);
  const { deadly } = encounter;
  const report = simulateBattle(playerFighter(life), enemyFighter(encounter), rng);
  const result: BattleResult = {
    report, deadly, enemyId: enemy.id, enemyStage: encounter.stage,
    playerName: life.name, playerStage: life.stage, notes: [],
    arts: life.loadout.art ? [life.loadout.art] : [],
    talents: activeTalents(life).map((talent) => talent.id),
    skills: life.loadout.skills.slice(0, skillSlots(life)),
  };
  const { notes } = result;
  const foe = `${stageName(encounter.stage)}的${enemy.name}`;
  life.encounter = null;

  if (report.winner === 'player') {
    const reward = balance.travel.win[deadly ? 'deadly' : 'normal'];
    const gained = gainCultivation(life, reward.gainMonths * perkFactor(life.perks, 'winGainFactor'));
    if (gained >= 0.05) notes.push(`修為增加 ${gained.toFixed(1)}`);
    if (rng.chance(reward.lootChance * luckFactor(life) * perkFactor(life.perks, 'lootFactor'))) {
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
    addLog(life, `${rng.pick(texts.travelWin)}${notes.length ? `${notes.join('，')}。` : ''}`, 'good');
    return result;
  }

  if (deadly) {
    addChronicle(life, `死鬥中敗於${foe}。`, 'bad');
    result.slainBy = enemy.kind;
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
  life.loadout = { art: loadout.art, skills: [...loadout.skills] };
}
