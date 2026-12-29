import { isDemonic } from './demonic';
import { byId, factionRules, sects } from './data';
import { ELDER } from './duty';
import { addLog, remainingMonths } from './life';
import { newcomer } from './names';
import { scaleStones } from './rewards';
import type { Rng } from './rng';
import { addMerit, rivalsOf, sectOf } from './sect';
import { requireHall } from './sect-hall';
import { advanceMonth } from './time';
import { isHome } from './training';
import type { Encounter, Life, LivingSave } from './types';

const { tithe: rules } = factionRules;
export type TitheWay = 'stones' | 'blood' | 'lifespan' | 'captive' | 'refuse';

/** 當上長老就不必繳，改為向底下的人抽成 */
export const collects = (life: Life): boolean => life.sect!.rank >= ELDER;

/** 距上次繳清或收帳的月數 */
const elapsed = (life: Life): number => life.ageMonths - Math.max(life.sect!.joinedAge, life.sect!.lastTithe);

/** 距離下一次繳稅的月數，0 為已經到期 */
export const titheWait = (life: Life): number => Math.max(0, rules.periodMonths - elapsed(life));

export const owesTithe = (life: Life): boolean => isDemonic(life) && !collects(life) && titheWait(life) === 0;

export interface TitheBill {
  stones: number;
  hp: number;
  bloodMerit: number;
  years: number;
  lifeMerit: number;
}

/** 這一次的帳，階級愈高繳得愈多 */
export function billOf(life: Life, times = 1): TitheBill {
  const { rank } = life.sect!;
  const shares = (rank + 1) * times;
  return {
    stones: scaleStones(life, rules.stones[rank]! * times),
    hp: rules.blood.hp * shares, bloodMerit: rules.blood.merit * shares,
    years: rules.lifespan.years * shares, lifeMerit: rules.lifespan.merit * shares,
  };
}

export function clearTithe(life: Life): void {
  Object.assign(life.sect!, { lastTithe: life.ageMonths, titheNoted: -1 });
}

/** 剛當上長老：從前的帳一筆勾銷，抽成從今日算起 */
export function openLedger(life: Life): void {
  clearTithe(life);
  addLog(life, rules.elderText);
}

/** 血最多只能抵到這裡，再放就站不住了 */
const LEAST_BODY = -0.5;

export function whyCannotPay(life: Life, way: TitheWay): string | null {
  if (!owesTithe(life)) return '還沒到繳稅的時候';
  const { stones, hp, years } = billOf(life);
  if (way === 'stones') return life.stones < stones ? '靈石不足' : null;
  if (way === 'blood') return life.training.body.hp - hp < LEAST_BODY ? '氣血已虧得太深' : null;
  if (way === 'lifespan') return remainingMonths(life) <= (years + 1) * 12 ? '壽元已不足以抵稅' : null;
  return null;
}

/** 抓來抵數的正派弟子，還沒有名字；供事前估算勝算 */
export const captiveOf = (life: Life, sect = rivalsOf(sectOf(life)!)[0]!.id): Encounter => ({
  enemyId: byId(sects, sect).disciple, stage: life.stage, strength: rules.captive.strengths[life.sect!.rank]!, deadly: false, kind: 'tithe',
  infamy: rules.captive.infamy, feudChance: rules.captive.feudChance,
});

export const enforcerOf = (life: Life): Encounter => ({
  enemyId: sectOf(life)!.disciple, stage: life.stage, strength: rules.enforcer.strength, deadly: false, kind: 'enforcer', name: rules.enforcer.name,
});

function sendEnforcer(life: Life): void {
  life.encounter = enforcerOf(life);
  addLog(life, rules.enforcer.text, 'bad');
}

/** 繳稅、抓人或抗稅，回傳壽元是否在途中耗盡 */
export function payTithe(save: LivingSave, rng: Rng, way: TitheWay): boolean {
  const { life } = save;
  const sect = requireHall(life);
  const reason = whyCannotPay(life, way);
  if (reason) throw new Error(reason);
  if (way === 'refuse') {
    sendEnforcer(life);
    return false;
  }
  if (way === 'captive') {
    const { months, text } = rules.captive;
    for (let i = 0; i < months; i++) {
      if (advanceMonth(save, rng, 'travel')) return true;
    }
    const prey = rng.pick(rivalsOf(sect));
    const name = newcomer(life, rng);
    life.encounter = { ...captiveOf(life, prey.id), name };
    addLog(life, text.replace('{prey}', prey.name).replace('{name}', name), 'bad');
    return false;
  }
  const { stones, hp, bloodMerit, years, lifeMerit } = billOf(life);
  clearTithe(life);
  if (way === 'stones') {
    life.stones -= stones;
    addLog(life, `你照帳紙上的數目繳清了血稅。靈石 -${stones}。`);
  } else {
    if (way === 'blood') life.training.body.hp -= hp;
    else life.lifespanMonths -= years * 12;
    const cost = way === 'blood' ? `氣血上限 -${Math.round(hp * 100)}%` : `壽元 -${years} 年`;
    addLog(life, `你以自身抵了這一次的血稅。${[cost, addMerit(life, way === 'blood' ? bloodMerit : lifeMerit)].filter(Boolean).join('，')}。`);
  }
  return false;
}

/** 抓到了人，或打退了執法弟子 */
export function settleTithe(life: Life): string {
  clearTithe(life);
  return '這一次的血稅已了';
}

/** 抗稅落敗或低頭：當場收走加倍的靈石，不夠的部分用血來抵 */
export function seizeTithe(life: Life): string[] {
  const { stones, hp } = billOf(life, rules.enforcer.penalty);
  const taken = Math.min(life.stones, stones);
  life.stones -= taken;
  const blood = Math.min(hp * (1 - taken / stones), Math.max(0, life.training.body.hp - LEAST_BODY));
  life.training.body.hp -= blood;
  clearTithe(life);
  return ['血稅加倍收走', ...(taken ? [`靈石 -${taken}`] : []), ...(Math.round(blood * 100) ? [`不足的用血來抵，氣血上限 -${Math.round(blood * 100)}%`] : [])];
}

/** 長老積到現在的抽成 */
export const cutOf = (life: Life): { months: number; stones: number } => {
  const months = Math.min(rules.periodMonths, elapsed(life));
  return { months, stones: scaleStones(life, rules.elderPerMonth * months) };
};

export function collectTithe(life: Life): void {
  requireHall(life);
  if (!isDemonic(life) || !collects(life)) throw new Error('帳紙不是你寫的');
  const { stones } = cutOf(life);
  if (!stones) throw new Error('底下的人還沒繳上來');
  clearTithe(life);
  life.stones += stones;
  addLog(life, `底下的人把這些日子的血稅送了上來，你留下自己的那一份。靈石 +${stones}。`, 'good');
}

/** 在自家山門度過時間：到期先送帳紙，拖得太久執法弟子就會上門。回傳是否有人上門 */
export function stirTithe(life: Life, months: number): boolean {
  if (!life.sect || !months || !isHome(life) || life.encounter || life.adventure || life.delve || !owesTithe(life)) return false;
  if (life.sect.titheNoted < 0) {
    life.sect.titheNoted = life.ageMonths;
    addLog(life, rules.noticeText, 'bad');
    return false;
  }
  if (life.ageMonths - life.sect.titheNoted < rules.graceMonths) return false;
  sendEnforcer(life);
  return true;
}
