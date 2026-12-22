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
