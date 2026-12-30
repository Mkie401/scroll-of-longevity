import { meetAdventure, type Story } from './adventure';
import { TRUSTED, USURPED, addRenown, hallOf } from './circle';
import { byId, pills, sectRules, vaultRules, type Dispatch, type Hall, type Share } from './data';
import { addChronicle, addLog } from './life';
import { isPillUseful } from './pills';
import { applyEffects, whyUseless } from './rewards';
import type { Rng } from './rng';
import { addMerit } from './sect';
import { requireHall } from './sect-hall';
import { advanceMonth } from './time';
import type { Duty, Life, LivingSave } from './types';

const { duties } = sectRules;
export const ELDER = 3;

/** 成了長老的左右手，或架空了他，堂口的所得都會增加 */
export const influence = (life: Life): number =>
  (life.flags.includes(TRUSTED) || life.flags.includes(USURPED) ? duties.influenceFactor : 1);

/** 算到現在為止積下的份例或案子，只有丹堂受權勢影響 */
export function stockOf(life: Life, { hall, stock, countedAt }: Duty): number {
  const { cap } = hallOf(hall);
  const seasons = Math.floor((life.ageMonths - countedAt) / duties.seasonMonths);
  return Math.min(cap, stock + seasons * (hall === 'elixir' ? influence(life) : 1));
}

/** 還要幾個月才能改換堂口 */
export const termLeft = (life: Life): number =>
  (life.sect?.duty ? Math.max(0, life.sect.duty.since + duties.termMonths - life.ageMonths) : 0);

function requireDuty(life: Life, id: Hall['id']): Duty {
  requireHall(life);
  const duty = life.sect!.duty;
  if (duty?.hall !== id) throw new Error('這不是你執掌的堂口');
  return duty;
}

/** 接掌一處堂口；任期滿後可以改換 */
export function takeHall(life: Life, id: string): void {
  const { name } = requireHall(life);
  if (life.sect!.rank < ELDER) throw new Error('須為長老');
  const hall = hallOf(id);
  if (life.sect!.duty?.hall === hall.id) throw new Error('你已執掌這處堂口');
  if (termLeft(life)) throw new Error('任期未滿');
  if (life.sect!.duty?.dispatch) throw new Error('派出去的弟子還沒回來');
  const paidAt = life.sect!.duty?.paidAt ?? life.ageMonths;
  life.sect!.duty = { hall: hall.id, since: life.ageMonths, countedAt: life.ageMonths, stock: 0, dispatch: null, paidAt };
  addLog(life, `你從執事手中接過${hall.name}的印信。`, 'good');
  addChronicle(life, `執掌${name}${hall.name}。`, 'milestone');
}

/** 花掉積存的份例或案子，把季數結算到現在 */
function spend(life: Life, duty: Duty, cost: number): void {
  const stock = stockOf(life, duty);
  const { seasonMonths } = duties;
  duty.countedAt += Math.floor((life.ageMonths - duty.countedAt) / seasonMonths) * seasonMonths;
  duty.stock = stock - cost;
}

/** 執掌堂口積下、還沒領的貢獻；太久沒回來的部分不補 */
export function duesOf(life: Life): { months: number; merit: number } {
  const { perYear, capMonths } = vaultRules.elder.dues;
  const months = life.sect?.duty ? Math.min(capMonths, life.ageMonths - life.sect.duty.paidAt) : 0;
  return { months, merit: Math.floor((months * perYear) / 12) };
}

export function collectDues(life: Life): void {
  requireHall(life);
  const { merit } = duesOf(life);
  if (!merit) throw new Error('還沒有可折的功勞');
  life.sect!.duty!.paidAt = life.ageMonths;
  addLog(life, `${vaultRules.elder.dues.text}${addMerit(life, merit) ?? ''}。`, 'good');
}

export function whyCannotDraw(life: Life, { cost, effects }: Share): string | null {
  const duty = life.sect?.duty;
  if (!duty || stockOf(life, duty) < cost) return '份例不足';
  if (effects.some(({ type }) => type === 'pill') && !pills.some((pill) => isPillUseful(life, pill))) return '目前用不上';
  return whyUseless(life, effects);
}

/** 以丹堂的份例換取丹藥 */
export function drawShare(save: LivingSave, rng: Rng, id: string): void {
  const { life } = save;
  const duty = requireDuty(life, 'elixir');
  const share = byId(hallOf('elixir').shares!, id);
  const reason = whyCannotDraw(life, share);
  if (reason) throw new Error(reason);
  spend(life, duty, share.cost);
  const { notes } = applyEffects(save, rng, share.effects);
  addLog(life, `你從丹堂的份例中取了${share.label}。${notes.join('，')}。`, 'good');
}

/** 審一件案子，回傳壽元是否耗盡 */
export function judge(save: LivingSave, rng: Rng): { died: boolean; story?: Story } {
  const { life } = save;
  const duty = requireDuty(life, 'justice');
  if (stockOf(life, duty) < 1) throw new Error('案上沒有待審的案子');
  spend(life, duty, 1);
  for (let i = 0; i < hallOf('justice').judgeMonths!; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  return { died: false, story: meetAdventure(save, rng, undefined, { during: 'court' }) };
}

export const dispatchOf = (id: string): Dispatch => byId(hallOf('affairs').dispatches!, id);

/** 派出去的弟子還要幾個月才回來，沒有派人時為 null */
export function dispatchLeft(life: Life): number | null {
  const dispatch = life.sect?.duty?.dispatch;
  return dispatch ? Math.max(0, dispatch.sentAt + dispatchOf(dispatch.id).months - life.ageMonths) : null;
}

export function sendDisciples(life: Life, id: string): void {
  const duty = requireDuty(life, 'affairs');
  if (duty.dispatch) throw new Error('派出去的弟子還沒回來');
  const { label } = dispatchOf(id);
  duty.dispatch = { id, sentAt: life.ageMonths };
  addLog(life, `你在令牌上寫下「${label}」四個字，交給階下的弟子。`);
}

/** 弟子歸來，依當初的風險結算收穫與傷亡 */
export function collectDispatch(save: LivingSave, rng: Rng): void {
  const { life } = save;
  const duty = requireDuty(life, 'affairs');
  if (dispatchLeft(life) !== 0) throw new Error('派出去的弟子還沒回來');
  const { stones, gearChance, lossChance } = dispatchOf(duty.dispatch!.id);
  duty.dispatch = null;
  const { loss, returnText, lossText } = hallOf('affairs');
  const hurt = rng.chance(lossChance);
  const { notes } = applyEffects(save, rng, [
    { type: 'stones', value: stones * influence(life) * (hurt ? loss!.stonesFactor : 1) },
    ...(!hurt && rng.chance(gearChance) ? [{ type: 'gear' } as const] : []),
  ]);
  const cost = hurt ? [addMerit(life, loss!.merit), addRenown(life, loss!.renown)] : [];
  addLog(life, `${hurt ? lossText : returnText}${[...notes, ...cost].filter(Boolean).join('，')}。`, hurt ? 'bad' : 'good');
}
