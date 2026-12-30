import { shunnedMonths } from './storm-rules';
import { balance, byId, locations } from './data';
import type { Life } from './types';

/** 後期奇遇留下的後果，記在 life.flags 與 life.deeds。life.ts 等基礎模組會用到，所以這裡不能引用其他規則模組，否則會循環載入 */
const { late } = balance;
type Marked = Pick<Life, 'flags' | 'location'>;

/** 冒名的小修、鎮住群獸的獸王、供在廟裡的像、來分擔戰事的後輩，與引進洞府的靈脈 */
const DECOY = 'lateDecoy';
const BEAST = 'lateBeast';
const INCENSE = 'lateIncense';
const JUNIOR = 'lateJunior';
const VEIN = 'lateVein';

const has = ({ flags }: Pick<Life, 'flags'>, flag: string): boolean => flags.includes(flag);

/** 只能用一次的，用掉就沒有了；回傳是否真的有 */
function spend(life: Life, flag: string): boolean {
  if (!has(life, flag)) return false;
  life.flags = life.flags.filter((id) => id !== flag);
  return true;
}

export const spendDecoy = (life: Life): boolean => spend(life, DECOY);
export const spendIncense = (life: Life): boolean => spend(life, INCENSE);
export const spendJunior = (life: Life): boolean => spend(life, JUNIOR);
export const hasBeast = (life: Life): boolean => has(life, BEAST);
export const spendBeast = (life: Life): boolean => spend(life, BEAST);

/** 引進洞府的靈脈，只在洞府裡有用 */
export const veinAura = (life: Pick<Life, 'flags'>): number => (has(life, VEIN) ? late.veinAura : 0);

const grateful = (location: string): string => `lateGrateful:${location}`;
const tame = (region: string): string => `lateTame:${region}`;
const ruined = (location: string): string => `ruined:${location}`;

/** 護過的城，買什麼都便宜 */
export const gratefulFactor = (life: Marked): number => (has(life, grateful(life.location)) ? late.gratefulPrice : 1);

/** 這一州的妖獸認得你，不會動手 */
export const isTame = (life: Marked): boolean => has(life, tame(byId(locations, life.location).region));

/** 這座城的坊市還要幾個月才會重開 */
export const ruinedMonths = ({ deeds, ageMonths }: Pick<Life, 'deeds' | 'ageMonths'>, location: string): number => {
  const since = deeds[ruined(location)];
  return since === undefined ? 0 : Math.max(0, since + late.ruinedYears * 12 - ageMonths);
};

/** 還要幾個月才進得了這座城的坊市：毀了還沒重開，或引過雷而不讓你進 */
export const closedMonths = (life: Pick<Life, 'deeds' | 'ageMonths' | 'storm'>, location: string): number => Math.max(ruinedMonths(life, location), shunnedMonths(life, location));

/** 在眼前這個地方留下痕跡，回傳給玩家看的說明 */
export function leaveMark(life: Life, mark: 'grateful' | 'ruined' | 'tame'): string {
  const { name, region } = byId(locations, life.location);
  if (mark === 'ruined') {
    life.deeds[ruined(life.location)] = life.ageMonths;
    return `${name}的坊市關閉 ${late.ruinedYears} 年`;
  }
  const flag = mark === 'tame' ? tame(region) : grateful(life.location);
  if (!has(life, flag)) life.flags.push(flag);
  return mark === 'tame' ? '這一州的妖獸不再攻擊你' : `在${name}買東西，從此便宜 ${Math.round((1 - late.gratefulPrice) * 100)}%`;
}
