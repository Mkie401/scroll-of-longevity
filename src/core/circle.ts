import { addressed } from './seniority';
import { adventures, byId, sectRules, sects } from './data';
import { hasForgotten } from './heaven-rules';
import { newcomer } from './names';
import type { Rng } from './rng';
import { realmIndex } from './stages';
import type { Circle, CircleRole, Encounter, Life, Mentor } from './types';

/** 三人組的關係走向，記在 life.flags；離宗時一併清掉 */
export const MENTOR_GONE = 'mentor:gone';
export const RIVAL_GONE = 'rival:gone';
/** 贏得內門唯一的真傳推舉 */
export const SEAT = 'rival:seat';
export const TRUSTED = 'elder:trusted';
export const USURPED = 'elder:usurped';
const RENOWNED = 'elder:renowned';
const STANCES = ['conservative', 'radical'] as const;
const PREFIXES = ['mentor:', 'rival:', 'elder:'];

const rules = sectRules.circle;

export const circleOf = (life: Life): Circle | null => life.sect?.circle ?? null;

/** 有些宗門不拜活人，師父是一本書 */
export const mentorBookOf = (life: Life) => (life.sect ? byId(sects, life.sect.id).mentorBook : undefined);

const MENTORS = Object.keys(rules.mentors) as Mentor[];
const PLACEHOLDER = new RegExp(`\\{(mentor|rival|elder|${MENTORS.join('|')})\\}`, 'g');

/** 拜的是哪一位師父，還沒拜師為 null；師父離去後仍記得是誰 */
export const mentorOf = (life: Life): Mentor | null =>
  MENTORS.find((id) => life.flags.includes(`mentor:${id}`)) ?? null;

/** 這個人是否還在門中，師父須先拜過；書不會離去 */
export function isAround(life: Life, who: CircleRole): boolean {
  if (!circleOf(life)) return false;
  if (who === 'mentor') return mentorOf(life) !== null && (mentorBookOf(life) !== undefined || !life.flags.includes(MENTOR_GONE));
  return who === 'elder' || !life.flags.includes(RIVAL_GONE);
}

/** 某位師父的名字；舊存檔沒記下的，以稱號代替 */
const mentorName = (circle: Circle, id: Mentor): string => circle.names[id] ?? rules.mentors[id].title;

/** 金剛寺不立個別師父，全寺都向方丈請益 */
const ABBEY = 'jingang';

export function nameOf(life: Life, who: CircleRole): string {
  if (who === 'mentor' && life.sect?.id === ABBEY) return byId(sects, ABBEY).leader?.name ?? '苦行方丈';
  const fixed = mentorBookOf(life) ?? (life.sect && byId(sects, life.sect.id).mentorName);
  if (who === 'mentor' && fixed) return fixed;
  const circle = circleOf(life);
  const mentor = mentorOf(life);
  if (who === 'mentor') return circle && mentor ? mentorName(circle, mentor) : '師父';
  return circle?.names[who] ?? (who === 'rival' ? '同門' : '長老');
}

/** 把文案裡的 {mentor}、{rival} 等換成這一世的名字；{target}、{prey} 是魔令的目標與他的宗門 */
export function fillNames(life: Life, text: string): string {
  if (!text.includes('{')) return text;
  const writ = life.sect?.writ;
  if (writ) text = text.replaceAll('{target}', writ.name).replaceAll('{prey}', byId(sects, writ.sect).name);
  const { captive, raids } = life;
  if (captive) text = text.replaceAll('{captive}', captive.name).replaceAll('{prey}', byId(sects, captive.sect).name);
  if (raids.siege) text = text.replaceAll('{prey}', byId(sects, raids.siege.sect).name);
  const circle = circleOf(life);
  return text.replace(PLACEHOLDER, (_, key: Mentor | CircleRole) => {
    if (key === 'mentor' || key === 'rival' || key === 'elder') return nameOf(life, key);
    return circle ? mentorName(circle, key) : '師父';
  });
}

/** 進內門時定下三個人，直到離開宗門都不會變 */
export function formCircle(life: Life, rng: Rng, bond = 0): void {
  const person = () => newcomer(life, rng);
  life.sect!.circle = {
    names: { hermit: person(), magnate: person(), rival: person(), elder: person(), strict: person(), weary: person() },
    bond: { mentor: bond, rival: bond, elder: bond }, lastMet: life.ageMonths, visited: {}, guarded: [],
  };
  life.flags.push(`elder:${rng.pick(STANCES)}`);
  // 換了宗門，便是另外三個人的故事
  life.adventures = life.adventures.filter((id) => byId(adventures, id).during !== 'circle');
}

/** 離開宗門，這些人與事都留在身後 */
export function dissolveCircle(life: Life): void {
  life.flags = life.flags.filter((flag) => !PREFIXES.some((prefix) => flag.startsWith(prefix)));
}

export function addBond(life: Life, who: CircleRole, value: number): string | undefined {
  const circle = circleOf(life);
  if (!circle || !isAround(life, who)) return undefined;
  const before = circle.bond[who];
  circle.bond[who] = Math.min(rules.bondLimit, Math.max(-rules.bondLimit, before + value));
  const change = circle.bond[who] - before;
  const bond = who === 'mentor' && mentorBookOf(life) ? `對${nameOf(life, who)}的領會` : `與${nameOf(life, who)}的情誼`;
  return change ? `${bond} ${change > 0 ? '+' : '-'}${Math.abs(change)}` : undefined;
}

export function addRenown(life: Life, value: number): string | undefined {
  const { sect } = life;
  if (!sect) return undefined;
  const change = Math.max(-sect.renown, value);
  sect.renown += change;
  life.flags = life.flags.filter((flag) => flag !== RENOWNED);
  if (sect.renown >= rules.renowned) life.flags.push(RENOWNED);
  return change ? `聲望 ${change > 0 ? '+' : '-'}${Math.abs(change)}` : undefined;
}

export type Stance = (typeof STANCES)[number];
export const stanceOf = (life: Life): Stance => (life.flags.includes('elder:radical') ? 'radical' : 'conservative');

/** 隱脈師父此刻是否還能出手護你，每個大境界一次；書護不了人 */
export const isGuarded = (life: Life): boolean =>
  mentorOf(life) === 'hermit' && !mentorBookOf(life) && isAround(life, 'mentor') && !hasForgotten(life, 'mentor') && !circleOf(life)!.guarded.includes(realmIndex(life.stage));

/** 師父擋災時的專屬說法，沒寫的宗門是親自趕來 */
export const guardWords = (life: Life) => (life.sect ? byId(sects, life.sect.id).mentorGuard : undefined);

/** 師父出手一次，回傳他的名字 */
export function spendGuard(life: Life): string {
  circleOf(life)!.guarded.push(realmIndex(life.stage));
  addBond(life, 'mentor', 5);
  return nameOf(life, 'mentor');
}

/** 與師父翻臉後沒有分出生死，他也不會再留在門中 */
export function escapeMentor(life: Life, { who }: Encounter): string | undefined {
  if (who !== 'mentor' || !isAround(life, 'mentor')) return undefined;
  life.flags.push(MENTOR_GONE);
  return `${nameOf(life, 'mentor')}從此不知去向`;
}

/** 對手的稱呼：三人組用名字，其餘用敵人的名稱 */
export const foeName = (life: Life, { who, name, stage }: Encounter, fallback: string): string =>
  (who && circleOf(life) ? nameOf(life, who) : addressed(name ?? fallback, stage));

/** 距離下次能探望還有幾個月 */
export function visitWait(life: Life, who: CircleRole): number {
  const last = circleOf(life)?.visited[who];
  return last === undefined ? 0 : Math.max(0, last + rules.visit.everyMonths - life.ageMonths);
}

export const hallOf = (id: string) => byId(sectRules.duties.halls, id);
