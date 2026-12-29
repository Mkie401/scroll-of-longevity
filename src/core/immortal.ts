import { boonRootPool, boonSum } from './boons';
import { byId, immortal, type Power, type Seal } from './data';
import { addChronicle, addLog, isRootless, rootName, traitsOf } from './life';
import type { Rng } from './rng';
import { realmIndex, realmOf } from './stages';
import type { Life, LivingSave, Meta } from './types';

const { appearance, body, seals, texts } = immortal;

export const IMMORTAL = body.id;
/** 敗於天罰，可得「天地不容」結局 */
export const SCOURGED = 'scourged';
/** 體修的基礎功法與技法：靈根封著的時候只能從這裡起步 */
const BASICS = { art: 'piledriving', skill: 'crushingFist' };

export const isImmortal = ({ physique }: Pick<Life, 'physique'>): boolean => physique === IMMORTAL;

/** 仙體出現在這一世待選體質裡的機率；沒遇上的，下一世更高 */
export const immortalChance = ({ immortalMisses }: Pick<Meta, 'immortalMisses'>): number => Math.min(1, appearance.base + appearance.step * immortalMisses);

/** 投胎時另擲一次，不佔其他體質的位子。沒有靈根可封，或情境鎖定了靈根與殘軀的那一世不會出現 */
export function rollImmortal(life: Life, meta: Meta, rng: Rng): boolean {
  if (isRootless(life) || boonRootPool(life) || boonSum(life, 'startCrippled')) return false;
  const met = rng.chance(immortalChance(meta));
  meta.immortalMisses = met ? 0 : meta.immortalMisses + 1;
  return met;
}

/** 覺醒仙體：靈根封起，改從不看靈根的功法與技法起步 */
export function sealBody(life: Life): void {
  life.bodyState.sealedRoots = life.roots;
  life.roots = [];
  if (!life.knownArts.includes(BASICS.art)) life.knownArts.push(BASICS.art);
  if (!life.knownSkills.includes(BASICS.skill)) life.knownSkills.push(BASICS.skill);
  life.loadout.art ??= BASICS.art;
  if (!life.loadout.skills.includes(BASICS.skill)) life.loadout.skills = [BASICS.skill, ...life.loadout.skills].slice(0, realmOf(life.stage).skillSlots);
  addLog(life, texts.awaken, 'bad');
}

/** 還壓在身上的封印 */
export const sealsLeft = (life: Life): Seal[] => (isImmortal(life) ? seals.slice(life.bodyState.unsealed) : []);

/** 這個大境界該過而還沒過的天罰；築基起每個大境界一場 */
export const dueSeal = (life: Life): Seal | undefined => (life.bodyState.unsealed < realmIndex(life.stage) ? sealsLeft(life)[0] : undefined);

const allPowers = seals.flatMap(({ powers }) => powers);

/** 已經選定的仙人能力 */
export const powersOf = ({ bodyState }: Pick<Life, 'bodyState'>): Power[] => bodyState.powers.map((id) => byId(allPowers, id));

/** 有這種能力時傳回它的資料 */
export const powerOf = (life: Pick<Life, 'bodyState'>, id: string): Power | undefined => powersOf(life).find((power) => power.id === id);

/** 剛解開封印，等著二選一；沒有時為 null */
export const powerChoice = ({ bodyState: { powers, unsealed } }: Life): Power[] | null => (powers.length < unsealed ? seals[powers.length]!.powers : null);

/** 選定一種，這一世不能更改 */
export function choosePower(life: Life, id: string): void {
  const power = powerChoice(life)?.find((option) => option.id === id);
  if (!power) throw new Error('不能選擇這種能力');
  life.bodyState.powers.push(id);
  addLog(life, `你取回了「${power.name}」：${power.description}。`, 'good');
  addChronicle(life, `取回仙人之能「${power.name}」。`, 'milestone');
}

/** 奪歲：死鬥取勝時奪走對手的壽元 */
export function reapYears(life: Life, foeStage: number): string[] {
  const power = powerOf(life, 'reapYears');
  if (!power) return [];
  const realm = realmIndex(life.stage);
  const { reaped } = life.bodyState;
  if (reaped.realm !== realm) Object.assign(reaped, { realm, used: 0 });
  if (reaped.used >= power.times!) return [];
  reaped.used += 1;
  const months = Math.round(realmOf(foeStage).lifespanYears * 12 * power.years!);
  life.lifespanMonths += months;
  return [`奪歲，壽元 +${Math.round(months / 12)} 年`];
}

/** 這個大境界還能不能蛻殼脫身 */
export const canShed = (life: Life): boolean => powerOf(life, 'shedShell') !== undefined && life.bodyState.shedRealm !== realmIndex(life.stage);

/** 引下頭頂的天罰。還沒動手之前隨時能退 */
export function summonScourge(life: Life): void {
  const seal = dueSeal(life);
  if (!seal) throw new Error('天罰未至');
  const { enemy, strength, laws, text } = seal.trial;
  life.encounter = { enemyId: enemy.id, stage: life.stage, strength, deadly: true, kind: 'scourge', ...(laws && { laws }) };
  addLog(life, `${text}${enemy.intro}`, 'bad');
}

/** 勝過天罰，解開一道封印 */
export function unseal({ life }: LivingSave): string[] {
  const seal = sealsLeft(life)[0]!;
  const { bodyState } = life;
  bodyState.unsealed += 1;
  if (seal.burden.traits?.rootsSealed) {
    life.roots = bodyState.sealedRoots;
    bodyState.sealedRoots = [];
  }
  // 覺醒以來每一段壽元都被折過，一併還回
  const { lifespanFactor } = seal.burden;
  if (lifespanFactor) life.lifespanMonths += Math.round(realmOf(life.stage).lifespanYears * 12 * (1 - lifespanFactor));
  addLog(life, seal.trial.won, 'good');
  addChronicle(life, `勝過${seal.trial.enemy.name}，解開${seal.name}。`, 'milestone');
  return [`解開${seal.name}，${seal.release}`, ...(life.roots.length && seal.burden.traits?.rootsSealed ? [`靈根為${rootName(life)}`] : [])];
}

/** 敗於天罰：沒有誰攔得住 */
export function fallToScourge(life: Life, name: string): void {
  life.flags.push(SCOURGED);
  addLog(life, texts.defeat, 'bad');
  addChronicle(life, texts.defeatChronicle.replace('{name}', name), 'bad');
}

/** 進入新的大境界，雲便壓低一些 */
export function gatherScourge(life: Life): void {
  if (dueSeal(life)) addLog(life, texts.gather, 'bad');
}

/** 陣樞認得這副身子，劫中的敵人更強 */
export const tribulationStrength = (life: Life): number => traitsOf(life).tribulationFactor ?? 1;
