import { byId, elementName, gearItems, gearRules, minions, type GearItem, type Passive } from './data';
import { scalePassive } from './passive';
import { temperFactor } from './training';
import type { Rng } from './rng';
import { realmIndex } from './stages';
import type { CombatId, Gear, GearSlot, Life } from './types';

export const STAT_NAMES: Record<CombatId, string> = {
  hp: '氣血', qi: '靈力', attack: '攻擊', defense: '防禦', speed: '速度', spirit: '神識',
};

/** 投胎時兩手空空，裝備不會跨世保留 */
export const bareHands = (): Gear => ({ owned: [], worn: { sword: null, robe: null, treasure: null } });

export function wornItem(life: Life, slot: GearSlot): GearItem | null {
  const id = life.gear.worn[slot];
  return id ? byId(gearItems, id) : null;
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
  const signed = (value: number) => `${value > 0 ? '+' : '-'}${+(Math.abs(value) * 100).toFixed(1)}%`;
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
  if (passive.reversed) parts.push(`五行受制時不減傷；受剋制的技法所傷時，反彈 ${signed(passive.reversed.reflect).slice(1)} 傷害並回復 ${signed(passive.reversed.qi).slice(1)} 靈力`);
  if (passive.steadfast) parts.push(`${signed(passive.steadfast).slice(1)} 機率抵抗控制與迷亂`);
  if (passive.ward) parts.push('開戰時抵擋對方第一次攻擊');
  return parts.join('，');
}

/** 這件裝備的屬性加成是否用得上 */
function suits(life: Life, { passive }: GearItem): boolean {
  const boosted = Object.keys(passive.elementDamage ?? {});
  return boosted.length === 0 || boosted.some((id) => life.roots.includes(id));
}

/** 從還沒有的裝備中挑一件，不會超過目前境界太多；全都有了則回傳 null */
export function rollGear(life: Life, rng: Rng, slot?: GearSlot, better = false): GearItem | null {
  const { tierWeights, betterChance, mismatchFactor } = gearRules.rules;
  const fresh = gearItems.filter((item) => !life.gear.owned.includes(item.id) && (!slot || item.slot === slot));
  const realm = realmIndex(life.stage);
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
  const empty = life.gear.worn[item.slot] === null;
  if (empty) life.gear.worn[item.slot] = item.id;
  return `得到${slotName(item.slot)}「${item.name}」（${tierName(item)}），${empty ? '已裝備' : '可在整備中換上'}`;
}

export function wear(life: Life, slot: GearSlot, id: string | null): void {
  if (id !== null && (!life.gear.owned.includes(id) || byId(gearItems, id).slot !== slot)) throw new Error('不能裝備這件東西');
  life.gear.worn[slot] = id;
}
