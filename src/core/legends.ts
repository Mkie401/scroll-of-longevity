import { begin } from './adventure';
import { simulateBattle, boostedStats, type BattleReport, type Fighter } from './battle';
import { adventures, arts, byId, gearItems, legendRules, legends, type Legend, type Passive } from './data';
import { playerFighter } from './fighter';
import { addChronicle, addLog, remainingMonths, stageStats } from './life';
import { activeBranch, masteredSkill, masteryLevel, ownSkill } from './mastery';
import { applyEffects, scaleStones } from './rewards';
import type { Rng } from './rng';
import { stageName } from './stages';
import type { Encounter, EncounterKind, Fallen, Hunt, Life, LivingSave, Meta, Stake } from './types';

/** 押得上桌的裝備至少要這個品階，0 起算 */
const STAKE_TIER = 4;
const KINDS: Record<Legend['kind'], EncounterKind> = { elder: 'elder', beast: 'hunt', remnant: 'remnant' };

const ENEMY_OF = new Map(legends.map((legend) => [legend.enemy.id, legend]));
export const legendOf = (enemyId: string): Legend | undefined => ENEMY_OF.get(enemyId);

/** 這個地點還沒分出勝負的強敵；修為未到的不列 */
export const legendsAt = (life: Life, location: string): Legend[] =>
  legends.filter((legend) => legend.location === location && life.stage >= legend.minStage && !life.legends.met.includes(legend.id));

/** 隱世老祖要神識夠高才看得出來；兇獸與殘魂不躲人 */
export function perceives(life: Life, { sense, stage, enemy }: Legend): boolean {
  if (!sense) return true;
  return boostedStats(playerFighter(life)).spirit >= stageStats(stage, enemy.stats).spirit * sense;
}

export const huntOf = (life: Life, id: string): Hunt | undefined => life.legends.hunts.find((hunt) => hunt.id === id);

/** 隔了這些日子，雙方各自養回多少 */
export function restedHunt(life: Life, id: string): Pick<Hunt, 'bout' | 'foe' | 'health' | 'qi'> {
  const hunt = huntOf(life, id);
  if (!hunt) return { bout: 1, foe: 1, health: 1, qi: 1 };
  const months = life.ageMonths - hunt.since;
  const { ownPerMonth, foePerMonth } = legendRules.hunt;
  const mend = (ratio: number, rate: number) => Math.min(1, ratio + months * rate);
  return { bout: hunt.bout, foe: mend(hunt.foe, foePerMonth), health: mend(hunt.health, ownPerMonth), qi: mend(hunt.qi, ownPerMonth) };
}

export const wagerYears = legendRules.wagers.years;
export const wagerStones = (life: Life): number => scaleStones(life, legendRules.wagers.stones);
/** 能押上桌的裝備 */
export const wagerGear = (life: Life): string[] => life.gear.owned.filter((id) => byId(gearItems, id).tier >= STAKE_TIER);

export function whyCannotStake(life: Life, stake: Stake): string | null {
  if (stake.kind === 'years') return remainingMonths(life) > wagerYears * 12 ? null : '壽元不足';
  if (stake.kind === 'stones') return life.stones >= wagerStones(life) ? null : '靈石不足';
  return wagerGear(life).includes(stake.id) ? null : '這件入不了他的眼';
}

/** 能交給女冠的技法 */
export const lendable = (life: Life): string[] => life.loadout.skills.filter((id) => life.knownSkills.includes(id));

/** 站到這名強敵面前時的對手 */
export function legendEncounter(life: Life, { past: fallen }: Pick<Meta, 'past'>, legend: Legend): Encounter {
  const { kind, enemy, stage, strength, laws, lawCycle, past } = legend;
  const own = past && fallen ? fallen : undefined;
  const hunt = kind === 'beast' ? restedHunt(life, legend.id) : undefined;
  return {
    enemyId: enemy.id, stage: Math.max(stage, life.stage), strength, deadly: kind !== 'elder', kind: KINDS[kind],
    ...(laws.length && { laws }), ...(lawCycle && { lawCycle }),
    ...(own && { past: own, name: own.name }),
    ...(hunt && { bout: hunt.bout, foeHealth: hunt.foe, ownHealth: hunt.health, ownQi: hunt.qi }),
  };
}

export interface Terms { stake?: Stake; lent?: string }

/** 登門：老祖要先押上一樣東西，女冠還要先借走一門技法 */
export function challengeLegend({ life, meta }: LivingSave, id: string, { stake, lent }: Terms): void {
  const legend = byId(legends, id);
  if (life.location !== legend.location) throw new Error('須親自前往');
  if (life.stage < legend.minStage) throw new Error(`修為達${stageName(legend.minStage)}才能挑戰`);
  if (life.legends.met.includes(id)) throw new Error('這一世已經分過勝負');
  if (!perceives(life, legend)) throw new Error('神識還探不出他的所在');
  const encounter = legendEncounter(life, meta, legend);
  if (legend.kind === 'elder') {
    const reason = stake ? whyCannotStake(life, stake) : '須先押上一樣東西';
    if (reason) throw new Error(reason);
    encounter.stake = stake!;
  }
  if (legend.borrows) {
    const open = lendable(life);
    if (open.length && !open.includes(lent ?? '')) throw new Error('須先交出一門技法');
    if (open.length) encounter.lent = lent!;
  }
  life.encounter = encounter;
  addLog(life, encounter.past && legend.pastIntro ? legend.pastIntro.replace('{name}', encounter.name!) : legend.enemy.intro, 'bad');
}

/** 把強敵的規則加到對手身上；交出去的技法、前世的自己也在這裡換上 */
export function armLegend(life: Life | null, encounter: Encounter, foe: Fighter): Fighter {
  const legend = legendOf(encounter.enemyId);
  if (!legend) return foe;
  const { bout = legendRules.hunt.bouts, past, lent } = encounter;
  const last = bout >= legendRules.hunt.bouts;
  const { crush, ...rule } = legend.rule;
  const passives: Passive[] = [...foe.passives, rule, ...(crush && last ? [{ crush }] : [])];
  const armed: Fighter = { ...foe, passives, ...(legend.kind === 'beast' && !last && { bout: legend.rounds ?? legendRules.hunt.rounds }) };
  if (lent && life) armed.skills = [ownSkill(life, lent)];
  if (past) {
    const art = past.art ? byId(arts, past.art) : undefined;
    const layer = art?.layers?.at(-1)?.passive ?? art?.passive;
    Object.assign(armed, {
      name: past.name, elements: past.roots,
      skills: past.skills.length ? past.skills.map(({ id, level, branch }) => masteredSkill(id, level, branch)) : foe.skills,
      passives: [...passives, ...(layer ? [layer] : [])],
    });
  }
  return armed;
}

const ratioAt = (report: BattleReport, side: 'player' | 'enemy', key: 'hp' | 'qi'): number => {
  const last = report.rounds.at(-1)?.lines.at(-1);
  const most = (key === 'hp' ? report.maxHp : report.maxQi)[side];
  return last && most ? Math.max(0, last[key][side] / most) : 1;
};

/** 這一次交手打滿了回合，還沒分出勝負 */
export const isParted = ({ kind, bout = 0 }: Encounter, { timeout }: BattleReport): boolean =>
  kind === 'hunt' && timeout && bout < legendRules.hunt.bouts;

/** 連著把剩下幾次交手打完，中間不休整；預估勝算用 */
export function winsHunt(player: Fighter, foeAt: (bout: number, health: number) => Fighter, from: Encounter, rng: Rng): boolean {
  const own = { ...player };
  let foe = from.foeHealth ?? 1;
  for (let bout = from.bout ?? 1; ; bout += 1) {
    const report = simulateBattle(own, foeAt(bout, foe), rng);
    if (!isParted({ ...from, bout }, report)) return report.winner === 'player';
    foe = ratioAt(report, 'enemy', 'hp');
    Object.assign(own, { health: ratioAt(report, 'player', 'hp'), energy: ratioAt(report, 'player', 'qi') });
  }
}

/** 各自退開，把雙方的傷記下來 */
export function partHunt(life: Life, { enemyId, bout = 1 }: Encounter, report: BattleReport): string[] {
  const legend = legendOf(enemyId)!;
  const hunt: Hunt = { id: legend.id, bout: bout + 1, foe: Math.max(0.01, ratioAt(report, 'enemy', 'hp')), health: Math.max(0.01, ratioAt(report, 'player', 'hp')), qi: ratioAt(report, 'player', 'qi'), since: life.ageMonths };
  life.legends.hunts = [...life.legends.hunts.filter(({ id }) => id !== legend.id), hunt];
  return [`${legend.enemy.name}還剩 ${Math.ceil(hunt.foe * 100)}% 氣血`, `你還剩 ${Math.ceil(hunt.health * 100)}% 氣血`, `還能再交手 ${legendRules.hunt.bouts - bout} 次`];
}

/** 勝負已分，這一世不會再遇上 */
export function closeLegend(life: Life, enemyId: string): void {
  const legend = legendOf(enemyId);
  if (!legend || life.legends.met.includes(legend.id)) return;
  life.legends.met.push(legend.id);
  life.legends.hunts = life.legends.hunts.filter(({ id }) => id !== legend.id);
}

/** 勝過之後：兇獸留下獸核，老祖與殘魂另有一段抉擇 */
export function winLegend(save: LivingSave, rng: Rng, { enemyId, name }: Encounter): string[] {
  const { life } = save;
  const legend = legendOf(enemyId)!;
  closeLegend(life, enemyId);
  life.legends.beaten.push(legend.id);
  addChronicle(life, `勝過${name ?? legend.enemy.name}。`, 'milestone');
  if (legend.core) {
    life.legends.spare.push(legend.id);
    addLog(life, legend.won!, 'good');
    return [`得到${legend.core.name}，可在整備時嵌進一件裝備`, ...applyEffects(save, rng, legend.rewards ?? []).notes];
  }
  begin(save, rng, byId(adventures, storyOf(legend.id)));
  return [];
}

export const storyOf = (id: string): string => `legend_${id}`;

/** 輸給老祖：願賭服輸，此外沒有損失 */
export function loseStake(life: Life, { stake }: Encounter): string[] {
  if (!stake) return [];
  if (stake.kind === 'years') {
    life.lifespanMonths -= wagerYears * 12;
    return [`壽元 -${wagerYears} 年`];
  }
  if (stake.kind === 'stones') {
    const paid = Math.min(life.stones, wagerStones(life));
    life.stones -= paid;
    return [`靈石 -${paid}`];
  }
  const { id } = stake;
  const { gear } = life;
  gear.owned = gear.owned.filter((held) => held !== id);
  for (const slot of Object.keys(gear.worn) as (keyof typeof gear.worn)[]) if (gear.worn[slot] === id) gear.worn[slot] = null;
  // 嵌在上頭的獸核一併輸掉
  delete life.legends.cores[id];
  return [`失去${byId(gearItems, id).name}`];
}

/** 把一枚獸核嵌進一件裝備；嵌下就取不出來 */
export function embedCore(life: Life, core: string, gear: string): void {
  if (!life.legends.spare.includes(core)) throw new Error('沒有這枚獸核');
  if (!life.gear.owned.includes(gear)) throw new Error('沒有這件裝備');
  if (life.legends.cores[gear]) throw new Error('這件裝備已經嵌過獸核');
  life.legends.spare = life.legends.spare.filter((id) => id !== core);
  life.legends.cores[gear] = core;
  addLog(life, `你把${byId(legends, core).core!.name}嵌進${byId(gearItems, gear).name}，它自己合上了縫。`, 'good');
}

/** 敗在天劫之下的人，會留在落雷原 */
export const leaveRemnant = (life: Life): Fallen => ({
  name: life.name, roots: [...life.roots], art: life.loadout.art,
  skills: life.loadout.skills.map((id) => ({ id, level: masteryLevel(life, id), branch: activeBranch(life, id)?.id })),
});
