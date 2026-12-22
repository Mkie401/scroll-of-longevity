import { balance, realms, type Realm } from './data';

const SUB_NAMES = ['前期', '中期', '後期'];
const SUBS = SUB_NAMES.length;

export const LAST_STAGE = realms.length * SUBS - 1;

export function realmIndex(stage: number): number {
  return Math.floor(stage / SUBS);
}

export function realmOf(stage: number): Realm {
  const realm = realms[realmIndex(stage)];
  if (!realm) throw new Error(`沒有這個階段：${stage}`);
  return realm;
}

export function subMultiplier(stage: number): number {
  return balance.subStageMultipliers[stage % SUBS] ?? 1;
}

export function stageName(stage: number): string {
  return realmOf(stage).name + SUB_NAMES[stage % SUBS];
}

export function requiredCultivation(stage: number): number {
  return Math.round(realmOf(stage).cultivationBase * subMultiplier(stage));
}

/** 突破進入 stage 時是否跨越大境界 */
export function isMajorStage(stage: number): boolean {
  return stage % SUBS === 0;
}

export function baseBreakthroughRate(stage: number): number {
  const rate = realmOf(stage).breakthroughRates[stage % SUBS];
  if (rate == null) throw new Error(`階段 ${stage} 沒有設定突破成功率`);
  return rate;
}

/** 一段境界範圍的簡短寫法，例如「築基期」、「練氣中後期」、「築基後至金丹中」 */
export function stageRange(low: number, high: number): string {
  if (low === high) return stageName(low);
  const [from, to] = [low % SUBS, high % SUBS];
  const whole = from === 0 && to === SUBS - 1;
  if (realmIndex(low) !== realmIndex(high)) {
    return whole ? `${realmOf(low).name}至${realmOf(high).name}` : [low, high].map((stage) => realmOf(stage).name + SUB_NAMES[stage % SUBS]![0]).join('至');
  }
  if (whole) return `${realmOf(low).name}期`;
  return `${realmOf(low).name}${SUB_NAMES[from]![0]}${SUB_NAMES[to]}`;
}
