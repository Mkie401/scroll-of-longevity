import { inAbode } from './abode';
import { fillNames, isAround, mentorBookOf } from './circle';
import { begin } from './adventure';
import { adventures, balance, byId, heaven } from './data';
import { spendIncense } from './late-rules';
import { drawsThunder, isFlaunting, isVeiled, levelsOf, traceLevel } from './heaven-rules';
import { addChronicle, addLog, remainingMonths } from './life';
import { isImmortal } from './immortal';
import { scaleStones } from './rewards';
import type { Rng } from './rng';
import type { Acquaintance, CircleRole, Life, LivingSave, Stance } from './types';

/** 試雷的奇遇 */
const THUNDER = 'clearThunder';
/** 宗門以外的故人，記在哪個旗標、叫什麼名字 */
const FRIENDS: Record<Exclude<Acquaintance, CircleRole>, { flag: string; name: string }> = { ally: { flag: 'ally', name: '柳青禾' }, whitetail: { flag: 'wtGuard', name: '白尾' } };
const PEOPLE: Acquaintance[] = ['mentor', 'rival', 'elder', 'ally', 'whitetail'];

/** 天痕加深或變淡，跨過一級時寫進日誌。斂息時不再加深 */
export function addTrace(life: Life, value: number): void {
  if (life.stage < heaven.minStage || (value > 0 && isVeiled(life))) return;
  const before = traceLevel(life);
  life.heaven.trace = Math.min(heaven.max, Math.max(0, life.heaven.trace + value));
  const now = traceLevel(life);
  for (const level of heaven.levels.slice(before, now)) {
    addLog(life, level.text, 'bad');
    addChronicle(life, `天痕加深，${level.name}。`, 'bad');
    if (level.id === 'forgotten') life.heaven.lastForgot = life.ageMonths;
  }
  // 退回第一級，被忘記的人都想起來了
  if (now < before && !levelsOf(life).some(({ id }) => id === 'forgotten') && life.heaven.forgotten.length) {
    life.heaven.forgotten = [];
    addLog(life, heaven.recall, 'good');
  }
}

/** 突破之後，那片天又近了一些 */
export const advanceTrace = (life: Life): void => addTrace(life, heaven.deepen.advance);

/** 這一世還認得、也還在的人。書不會忘記誰 */
export const acquaintances = (life: Life): Acquaintance[] => PEOPLE.filter((who) => {
  if (who === 'ally' || who === 'whitetail') return life.flags.includes(FRIENDS[who].flag);
  return isAround(life, who) && !(who === 'mentor' && mentorBookOf(life));
});

/** 每過一個月：靈氣消長、天痕隨姿態變化、有人忘記你 */
export function passMonth(life: Life, rng: Rng, sitting: boolean): void {
  if (life.stage < heaven.minStage) return;
  const state = life.heaven;
  const { drain, deepen, veil, forget } = heaven;
  for (const place of Object.keys(state.drained)) {
    if (sitting && place === life.location) continue;
    state.drained[place]! -= drain.recover;
    if (state.drained[place]! <= 0) delete state.drained[place];
  }
  if (sitting && traceLevel(life) > 0 && !(state.vein && inAbode(life))) state.drained[life.location] = Math.min(drain.from + drain.span, (state.drained[life.location] ?? 0) + 1);
  if (isFlaunting(life)) addTrace(life, deepen.flauntPerYear / 12);
  if (isVeiled(life)) addTrace(life, -veil.fadePerYear / 12);
  if (!levelsOf(life).some(({ id }) => id === 'forgotten') || life.ageMonths - state.lastForgot < forget.every) return;
  const left = acquaintances(life).filter((who) => !state.forgotten.includes(who) && !state.kept.includes(who));
  if (!left.length) return;
  if (spendIncense(life)) {
    state.lastForgot = life.ageMonths;
    addLog(life, balance.late.texts.incense, 'good');
    return;
  }
  const who = rng.pick(left);
  state.lastForgot = life.ageMonths;
  // 先寫下經過，名字才填得進去
  addLog(life, fillNames(life, heaven.people[who].forget), 'bad');
  state.forgotten.push(who);
}

/** 無雲之日落下的試探；破綻看滿之後不再來 */
export function meetThunder(save: LivingSave, rng: Rng, months: number): boolean {
  const { life } = save;
  const { gap, monthly, flaunt } = heaven.thunder;
  const { lastThunder, breaches } = life.heaven;
  // 仙體頭上本來就有天罰，不必再試
  if (!drawsThunder(life) || isImmortal(life) || life.encounter || life.adventure || life.delve || breaches >= heaven.breaches.most) return false;
  if (lastThunder >= 0 && life.ageMonths - lastThunder < gap) return false;
  if (!rng.chance(1 - (1 - monthly * (isFlaunting(life) ? flaunt : 1)) ** months)) return false;
  life.heaven.lastThunder = life.ageMonths;
  begin(save, rng, byId(adventures, THUNDER));
  return true;
}

/** 看出一處破綻，渡劫時可以用；回傳給玩家看的說明 */
export function gainBreach(life: Life): string | undefined {
  if (life.heaven.breaches >= heaven.breaches.most) return undefined;
  life.heaven.breaches += 1;
  const flag = `breach:${life.heaven.breaches}`;
  if (!life.flags.includes(flag)) life.flags.push(flag);
  return `看出天劫的一處破綻，共 ${life.heaven.breaches} 處`;
}

/** 還要幾個月才能再改換姿態 */
export const stanceWait = ({ heaven: { stanceAge }, ageMonths }: Life): number =>
  (stanceAge < 0 ? 0 : Math.max(0, stanceAge + heaven.stanceWait - ageMonths));

export function setStance(life: Life, stance: Stance | null): void {
  if (life.stage < heaven.minStage) throw new Error('還沒有天痕，無須遮掩');
  if (stance === life.heaven.stance) throw new Error('已是如此');
  if (stanceWait(life)) throw new Error('氣息還沒有定下來');
  life.heaven.stance = stance;
  life.heaven.stanceAge = life.ageMonths;
  addLog(life, stance ? byId(heaven.stances, stance).text : '你不再刻意收放，氣息回到平常的樣子。');
}

/** 不能替這個人留名的原因 */
export function whyCannotKeep(life: Life, who: Acquaintance): string | null {
  if (life.stage < heaven.minStage) return '還用不著';
  if (life.heaven.kept.includes(who)) return '已留名';
  if (!acquaintances(life).includes(who)) return '人已不在';
  return remainingMonths(life) <= heaven.forget.years * 12 ? '壽元不足' : null;
}

export const nameOfAcquaintance = (life: Life, who: Acquaintance): string => (who === 'ally' || who === 'whitetail' ? FRIENDS[who].name : fillNames(life, `{${who}}`));

/** 折去壽元，把自己的名字留在一個人心裡；已經忘了的也會想起來 */
export function keepName(life: Life, who: Acquaintance): void {
  const reason = whyCannotKeep(life, who);
  if (reason) throw new Error(reason);
  life.lifespanMonths -= heaven.forget.years * 12;
  life.heaven.kept.push(who);
  life.heaven.forgotten = life.heaven.forgotten.filter((id) => id !== who);
  addLog(life, heaven.kept.replace('{}', nameOfAcquaintance(life, who)), 'good');
}

export const veinCost = (life: Life): number => scaleStones(life, heaven.vein.stones);

export function whyCannotOpenVein(life: Life): string | null {
  if (life.stage < heaven.minStage) return '還用不著';
  if (life.heaven.vein) return '已引好';
  if (!inAbode(life)) return '須在自己的洞府';
  return life.stones < veinCost(life) ? '靈石不足' : null;
}

export function openVein(life: Life): void {
  const reason = whyCannotOpenVein(life);
  if (reason) throw new Error(reason);
  const cost = veinCost(life);
  life.stones -= cost;
  life.heaven.vein = true;
  delete life.heaven.drained[life.location];
  addLog(life, `${heaven.vein.text}靈石 -${cost}。`, 'good');
}
