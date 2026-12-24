import { facilityLevel, inAbode } from './abode';
import { artLevel } from './mastery';
import { abodeRules, arts, balance, byId } from './data';
import { isRootless, rootGrade } from './life';
import type { Life } from './types';

/** 衝擊這個階段時結丹 */
export const GOLDEN_STAGE = 6;

const rules = balance.goldenCore;

export interface CorePart {
  label: string;
  value: number;
  max: number;
  detail?: string;
}

/** 已經沉澱幾次，每次算作打磨一回根基 */
const settledTimes = (life: Life): number => Math.min(rules.settling.most, Math.floor(life.settledMonths / rules.settling.months));

/** 打磨根基還差幾個月才滿分 */
export const polishingLeft = ({ settledMonths }: Life): number => Math.max(0, rules.settling.most * rules.settling.months - settledMonths);

/** 靈根底蘊；無靈根改看體修基礎功法練到幾重 */
function foundationPart(life: Life): CorePart {
  const { art, score } = rules.bodyArt;
  const max = balance.mastery.levels.length * score;
  if (!isRootless(life)) return { label: '靈根底蘊', value: rootGrade(life.roots).coreScore, max };
  const level = life.knownArts.includes(art) ? artLevel(life, art) : 0;
  return { label: '淬體根基', value: level * score, max, detail: `${byId(arts, art).name} ${level} 重` };
}

/** 突破前就能算出的評分。聚靈陣要在洞府裡結丹才算 */
export function coreParts(life: Life, pill = false): CorePart[] {
  const { settling, artScore, arrayScore, pillScore } = rules;
  const array = facilityLevel(life, 'array');
  const { art } = life.loadout;
  const [times, level] = [settledTimes(life), art ? artLevel(life, art) : 0];
  return [
    foundationPart(life),
    { label: '沉澱', value: times * settling.score, max: settling.most * settling.score, detail: `${times}/${settling.most} 次` },
    { label: '主修功法', value: level * artScore, max: balance.mastery.levels.length * artScore, detail: art ? `${level} 重` : '沒有主修' },
    { label: '丹藥', value: pill ? pillScore : 0, max: pillScore },
    { label: '聚靈陣', value: array * arrayScore, max: byId(abodeRules.facilities, 'array').costs.length * arrayScore, detail: inAbode(life) ? `${array} 級` : life.abode ? '不在洞府' : '沒有洞府' },
  ];
}

/** 心魔戰得勝時的評分，剩下的氣血愈多愈高，險勝也有底分 */
export const demonScore = (health: number): number => Math.round(rules.demon.least + (rules.demon.best - rules.demon.least) * health);

export const sumOf = (parts: CorePart[]): number => parts.reduce((sum, { value }) => sum + value, 0);

export type CoreGrade = (typeof rules.grades)[number];
export const coreGradeFor = (score: number): CoreGrade => rules.grades.filter(({ minScore }) => score >= minScore).at(-1)!;

/** 高一階的品級，已是無瑕則不變 */
export const nextCoreGrade = ({ id }: CoreGrade): CoreGrade => rules.grades[Math.min(rules.grades.indexOf(byId(rules.grades, id)) + 1, rules.grades.length - 1)]!;
