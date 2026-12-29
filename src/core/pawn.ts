import { addBond, addRenown, circleOf } from './circle';
import { balance, type Price } from './data';
import { addChronicle, clampAttribute, remainingMonths, traitsOf } from './life';
import { addMerit } from './sect';
import type { CircleRole, Life } from './types';

/** 無名當主：替死木偶還在懷中，以及從他手上買過命之後淡去的緣法 */
const DOLL = 'pawnDoll';
const FADED = 'pawnFaded';
/** 失心修士留下的秘境地圖 */
const MAP = 'pawnMap';

const has = (life: Pick<Life, 'flags'>, flag: string): boolean => life.flags.includes(flag);

/** 死鬥落敗時，木偶還能替死一次 */
export const hasDoll = (life: Life): boolean => has(life, DOLL);

export function spendDoll(life: Life): void {
  life.flags = life.flags.filter((flag) => flag !== DOLL);
}

/** 換過替死木偶的人，遊歷時的奇遇會變少 */
export const pawnedFate = (life: Life): number => (has(life, FADED) ? balance.pawn.adventureFactor : 1);

/** 照著地圖，能再進幾座去過的秘境 */
export const mappedRealms = (life: Pick<Life, 'flags'>): number => (has(life, MAP) ? 1 : 0);

/** 當鋪的價碼，靈石另計 */
export const describePrice = ({ years, luck, renown }: Price): string =>
  [years && `壽元 ${years} 年`, luck && `運氣 ${luck} 點`, renown && '全部聲望、貢獻與門中情誼'].filter(Boolean).join('，');

/** 付不起這個價碼的原因 */
export function whyCannotPay(life: Life, { years = 0, luck = 0, renown = 0 }: Price): string | null {
  if (years && remainingMonths(life) <= years * 12) return '壽元不足';
  if (luck && traitsOf(life).luckLock) return '氣數鎖死，當不掉';
  if (luck && clampAttribute(life.attributes.luck - luck) !== life.attributes.luck - luck) return '運氣不足';
  if (renown && (life.sect?.renown ?? 0) < renown) return `聲望須滿 ${renown}`;
  return null;
}

const ROLES: CircleRole[] = ['mentor', 'rival', 'elder'];

/** 當場交割，回傳付出了什麼 */
export function payPrice(life: Life, { years = 0, luck = 0, renown = 0 }: Price): string[] {
  const notes: string[] = [];
  if (years) {
    life.lifespanMonths -= years * 12;
    notes.push(`壽元 -${years} 年`);
  }
  if (luck) {
    life.attributes.luck -= luck;
    notes.push(`運氣 -${luck}`);
  }
  if (renown && life.sect) {
    const { bond } = circleOf(life) ?? {};
    const lost = [addRenown(life, -life.sect.renown), addMerit(life, -life.sect.merit), ...ROLES.map((who) => (bond && bond[who] > 0 ? addBond(life, who, -bond[who]) : undefined))];
    notes.push(...lost.filter((note) => note !== undefined));
    addChronicle(life, '在鬼市當掉了宗門裡的名聲與人脈。', 'bad');
  }
  return notes;
}
