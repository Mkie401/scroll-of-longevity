import { STATUS_NAMES } from './battle-status';
import { byId, elementName, gearItems, gearRules, minions, type GearItem, type Passive } from './data';
import { scalePassive } from './passive';
import { describeWay } from './way-rules';
import { boonSum } from './boons';
import { traitsOf } from './life';
import { temperFactor } from './training';
import type { Rng } from './rng';
import { realmIndex } from './stages';
import type { CombatId, Gear, GearSlot, Life } from './types';
import { percent, signedPercent as signed } from './numbers';

export const STAT_NAMES: Record<CombatId, string> = {
  hp: '氣血', qi: '靈力', attack: '攻擊', defense: '防禦', speed: '速度', spirit: '神識',
};

/** 投胎時兩手空空，裝備不會跨世保留 */
export const bareHands = (): Gear => ({ owned: [], worn: { sword: null, robe: null, treasure: null } });

export function wornItem(life: Life, slot: GearSlot): GearItem | null {
  const id = life.gear.worn[slot];
  return id && !traitsOf(life).noGear ? byId(gearItems, id) : null;
}

/** 依劍、衣服、靈寶的順序；開過鋒的裝備效果較強 */
export const wornGear = (life: Life): GearItem[] =>
  gearRules.slots.flatMap(({ id }) => {
    const item = wornItem(life, id);
    if (!item) return [];
    const factor = temperFactor(life, item.id);
    return factor === 1 ? item : { ...item, passive: scalePassive(item.passive, factor) };
  });

export const tierName = (item: GearItem): string => gearRules.tiers[item.tier]!;
export const slotName = (slot: GearSlot): string => byId(gearRules.slots, slot).name;

export function describePassive(passive: Passive): string {
  const parts = Object.entries(passive.stats ?? {}).map(([id, value]) => `${STAT_NAMES[id as CombatId]} ${signed(value)}`);
  const boosted = Object.entries(passive.elementDamage ?? {});
  if (boosted.length) parts.push(`${boosted.map(([id]) => elementName(id)).join('、')}屬性傷害 ${signed(boosted[0]![1])}`);
  const add = (value: number | undefined, text: (amount: string) => string) => {
    if (value) parts.push(text(signed(value)));
  };
  add(passive.damage, (v) => `所有傷害 ${v}`);
  add(passive.critical, (v) => `暴擊機率 ${v}`);
  add(passive.pursuit, (v) => `攻擊後御劍追擊的機率 ${v}`);
  add(passive.heavySkill, (v) => `冷卻 5 回合以上的技法傷害 ${v}`);
  add(passive.burn, (v) => `灼燒傷害 ${v}`);
  add(passive.control, (v) => `控制命中 ${v}`);
  add(passive.healing, (v) => `回復效果 ${v}`);
  add(passive.regen, (v) => `每回合回復 ${v.slice(1)} 氣血`);
  add(passive.guard, (v) => `受到的攻擊傷害 -${v.slice(1)}`);
  add(passive.thrift, (v) => `技法靈力消耗 -${v.slice(1)}`);
  if (passive.attackSlow) parts.push(`普通攻擊使對方速度 ${signed(passive.attackSlow.value)}，持續 ${passive.attackSlow.rounds} 回合`);
  if (passive.dotImmune) parts.push('免疫灼燒、寒氣與中毒');
  else if (passive.poisonImmune) parts.push('免疫中毒');
  add(passive.pillPotency, (v) => `破境丹藥的藥效 ${v}`);
  add(passive.brewing, (v) => `煉丹成功率 ${v}`);
  if (passive.openingPoison) parts.push(`開戰時令對手身中 ${passive.openingPoison} 層毒`);
  add(passive.sha, (v) => `每回合流失 ${v.slice(1)} 氣血`);
  if (passive.realmGuard) parts.push(`境界壓制減輕 ${signed(passive.realmGuard).slice(1)}`);
  if (passive.nullify) parts.push(`每${passive.nullify}回合化去一次敵方技法的傷害`);
  if (passive.ascend) parts.push(`第${passive.ascend.from}回合起，每回合防禦與回復效果 ${signed(passive.ascend.step)}，最多${passive.ascend.layers}層，疊滿後免疫控制`);
  if (passive.attackPoison) parts.push(`普通攻擊疊加 ${passive.attackPoison} 層毒`);
  if (passive.formation) {
    const { start, max, power } = passive.formation;
    parts.push(`開戰即佈陣，每回合隨你出手，由${start}道劍光逐回合增至${max}道，每道 ${signed(power).slice(1)} 劍屬性傷害`);
  }
  if (passive.ember) parts.push(`每次命中都讓對方灼燒${passive.ember.rounds}回合，每回合 ${signed(passive.ember.power).slice(1)} 傷害`);
  if (passive.undying) parts.push(`每場一次，氣血耗盡時重生，回復 ${signed(passive.undying).slice(1)} 氣血`);
  if (passive.murk) {
    const { drain, thin, feed } = passive.murk;
    parts.push(`對手每回合流失 ${signed(drain).slice(1)} 靈力，回復的靈力少 ${signed(thin).slice(1)}${feed ? `，流失的靈力有 ${signed(feed).slice(1)} 歸你` : ''}`);
  }
  if (passive.companion) {
    const { name, inherit, mend, reform } = byId(minions, passive.companion);
    parts.push(`${name}開戰就在身旁，繼承 ${signed(inherit).slice(1)} 屬性，會替你擋下部分攻擊${mend ? `，每回合為你回復 ${signed(mend).slice(1)} 氣血` : ''}${reform ? `。倒下後${reform}回合重新凝聚` : ''}`);
  }
  if (passive.mindful) parts.push(`所有攻擊與召喚物都以神識出手，普通攻擊威力為 ${signed(passive.mindful).slice(1)}`);
  if (passive.defiance) {
    const { below, damage, spirit } = passive.defiance;
    parts.push(`氣血低於 ${signed(below).slice(1)} 時，${[damage && `所有傷害 ${signed(damage)}`, spirit && `神識 ${signed(spirit)}`].filter(Boolean).join('，')}`);
  }
  if (passive.senseGuard) parts.push(`受到的神識傷害 -${signed(passive.senseGuard).slice(1)}`);
  if (passive.skillDamage) parts.push(`技法傷害 ${signed(passive.skillDamage)}`);
  if (passive.lawWard) parts.push(`殘界法則的傷害 -${signed(passive.lawWard).slice(1)}`);
  if (passive.clashSense) parts.push(`領域對撞時神識 ${signed(passive.clashSense)}`);
  if (passive.reversed) parts.push(`五行受制時不減傷；受剋制的技法所傷時，反彈 ${signed(passive.reversed.reflect).slice(1)} 傷害並回復 ${signed(passive.reversed.qi).slice(1)} 靈力`);
  add(passive.extraHit, (v) => `連擊技法 ${v.slice(1)} 機率多打一段`);
  add(passive.onset, (v) => `開戰第一回合的傷害 ${v}`);
  add(passive.firstStrike, (v) => `先出手的回合傷害 ${v}`);
  add(passive.poisonDamage, (v) => `毒傷 ${v}`);
  add(passive.fury, (v) => `氣血每少一成，攻擊 ${v}`);
  add(passive.leech, (v) => `攻擊造成傷害後，回復其中的 ${v.slice(1)}`);
  add(passive.soulDrain, (v) => `神識攻擊命中後，對方神識 -${v.slice(1)}，可累積`);
  if (passive.retaliate) parts.push(`受到攻擊時 ${signed(passive.retaliate.chance).slice(1)} 機率令對方${STATUS_NAMES[passive.retaliate.status]}`);
  if (passive.steadfast) parts.push(`${signed(passive.steadfast).slice(1)} 機率抵抗控制與迷亂`);
  if (passive.ward) parts.push('開戰時抵擋對方第一次攻擊');
  if (passive.signature) parts.push(passive.signature.description);
  if (passive.array) parts.push(passive.array.description);
  parts.push(...describeBody(passive), ...describeWay(passive));
  return parts.join('，');
}

/** 體質才有的效果與代價 */
function describeBody(passive: Passive): string[] {
  const { retaliateSlow: slow, minionStats: minion, reverseSuppression: reverse, elementVulnerability, rage, rageCap, qiCostFactor = 1, healingReceivedFactor = 1, leechFactor = 1 } = passive;
  const weak = Object.entries(elementVulnerability ?? {});
  const immune = [passive.freezeImmune && '凍結與寒氣', passive.slowImmune && '減速', passive.burnImmune && '灼燒'].filter(Boolean);
  return [
    passive.qiRegen && `每回合回復 ${percent(passive.qiRegen)} 靈力`,
    passive.dodge && `${percent(passive.dodge)} 機率完全閃過一擊`,
    immune.length > 0 && `免疫${immune.join('、')}`,
    slow && `受到攻擊時 ${percent(slow.chance)} 機率使對方速度 -${percent(slow.value)}，持續 ${slow.rounds} 回合`,
    minion?.hp && `召喚物氣血 +${percent(minion.hp)}`,
    minion?.attack && `召喚物攻擊 +${percent(minion.attack)}`,
    passive.minionPower && `召喚物傷害 +${percent(passive.minionPower)}`,
    passive.formationPower && `陣法效果 +${percent(passive.formationPower)}`,
    passive.ignoreDefense && `所有攻擊無視 ${percent(passive.ignoreDefense)} 防禦`,
    passive.swift && `技法冷卻 -${passive.swift} 回合（至少 1 回合）`,
    rage && `每損失一成氣血，傷害 +${percent(rage)}${rageCap ? `，最高 +${percent(rageCap)}` : ''}`,
    passive.anyElement && '不拘靈根都能施展技法',
    passive.alternate && `連續施放不同屬性的技法時，傷害 +${percent(passive.alternate)}`,
    passive.alternateQiRestore && `每次切換屬性回復 ${percent(passive.alternateQiRestore)} 靈力`,
    passive.ignoreElementDisadvantage && '不受五行剋制',
    reverse && `對手每高一個小階段，傷害 +${percent(reverse.damagePerStage)}、受到的傷害 -${percent(reverse.guardPerStage)}，最多算 ${reverse.maxStages} 階，且不受境界壓制`,
    passive.castWithHpWhenOom && '靈力不足時以等額比例的氣血補上',
    weak.length > 0 && `受到的${weak.map(([id]) => (id === 'burn' ? '灼燒' : `${elementName(id)}屬性`)).join('、')}傷害 +${percent(weak[0]![1])}`,
    qiCostFactor !== 1 && `技法靈力消耗 +${percent(qiCostFactor - 1)}`,
    passive.noNaturalQiRegen && '不會自行回復靈力',
    passive.selfBleedPerRound && `每回合結束自損 ${percent(passive.selfBleedPerRound)} 氣血，至少留 1 點`,
    healingReceivedFactor !== 1 && `受到的回復 -${percent(1 - healingReceivedFactor)}`,
    leechFactor !== 1 && `吸血 -${percent(1 - leechFactor)}`,
    passive.noShield && '護盾與護身都附不上身',
    passive.noWoodHeal && '木屬性技法的回復無效',
  ].filter((text): text is string => Boolean(text));
}

/** 這件裝備的屬性加成是否用得上 */
function suits(life: Life, { passive }: GearItem): boolean {
  const boosted = Object.keys(passive.elementDamage ?? {});
  return boosted.length === 0 || boosted.some((id) => life.roots.includes(id));
}

/** 從還沒有的裝備中挑一件，不會超過目前境界太多；全都有了則回傳 null */
export function rollGear(life: Life, rng: Rng, slot?: GearSlot, better = false, tier?: number): GearItem | null {
  const { tierWeights, betterChance } = gearRules.rules;
  const mismatchFactor = boonSum(life, 'gearFit') ? gearRules.rules.fittedFactor : gearRules.rules.mismatchFactor;
  const fresh = gearItems.filter((item) => !item.sect && !item.unique && !life.gear.owned.includes(item.id) && (!slot || item.slot === slot) && (tier === undefined || item.tier === tier));
  if (tier !== undefined) return fresh.length ? rng.weighted(fresh, (item) => (suits(life, item) ? 1 : mismatchFactor)) : null;
  // 品階到古寶為止，合體與大乘不再往上
  const realm = Math.min(realmIndex(life.stage), gearRules.tiers.length - 1);
  const higher = fresh.filter((item) => item.tier === realm + 1);
  const pool = better && higher.length && rng.chance(betterChance) ? higher : fresh.filter((item) => item.tier <= realm);
  if (pool.length === 0) return null;
  return rng.weighted(pool, (item) => {
    const behind = Math.max(0, realm - item.tier);
    const weight = [tierWeights.same, tierWeights.below][behind] ?? tierWeights.older;
    return weight * (suits(life, item) ? 1 : mismatchFactor);
  });
}

/** 收下裝備；欄位空著就直接穿上，否則留給玩家決定 */
export function gainGear(life: Life, item: GearItem): string {
  life.gear.owned.push(item.id);
  if (traitsOf(life).noGear) return `得到${slotName(item.slot)}「${item.name}」（${tierName(item)}），只是體質留不住外物`;
  const empty = life.gear.worn[item.slot] === null;
  if (empty) life.gear.worn[item.slot] = item.id;
  return `得到${slotName(item.slot)}「${item.name}」（${tierName(item)}），${empty ? '已裝備' : '可在整備中換上'}`;
}

export function wear(life: Life, slot: GearSlot, id: string | null): void {
  if (id !== null && traitsOf(life).noGear) throw new Error('體質留不住外物');
  if (id !== null && (!life.gear.owned.includes(id) || byId(gearItems, id).slot !== slot)) throw new Error('不能裝備這件東西');
  life.gear.worn[slot] = id;
}

/** 失去一件裝備；嵌在上頭的獸核與開過的鋒一併沒了 */
export function dropGear(life: Life, id: string): void {
  const { gear, legends, training } = life;
  gear.owned = gear.owned.filter((held) => held !== id);
  for (const { id: slot } of gearRules.slots) if (gear.worn[slot] === id) gear.worn[slot] = null;
  delete legends.cores[id];
  training.tempered = training.tempered.filter((item) => item.id !== id);
}
