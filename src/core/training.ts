import { byId, commons, customs, facilities, sects, type FacilityEffect, type Passive, type SectCustom } from './data';
import { realmIndex } from './stages';
import type { Life, Training } from './types';
import { signedPercent as share } from './numbers';

type EffectOf<T extends FacilityEffect['type']> = Extract<FacilityEffect, { type: T }>;

/** 資料中這一類設施的設定，每一類只有一個宗門有 */
function effectOf<T extends FacilityEffect['type']>(type: T): EffectOf<T> {
  const effect = facilities.flatMap(({ options }) => options).find((option) => option.effect.type === type)?.effect;
  if (!effect) throw new Error(`沒有這種設施：${type}`);
  return effect as EffectOf<T>;
}

const tomb = effectOf('swordInsight');
const temper = effectOf('temper');
const retreat = commons.find(({ effect }) => effect.type === 'retreat')!;
/** 劍塚裡能悟得的天賦 */
export const swordInsights = tomb.talents;

export const untrained = (): Training =>
  ({ tempered: [], body: { hp: 0, defense: 0 }, insights: [], pursuit: 0, antidotes: 0, uses: {}, bouts: {} });

/** 所屬宗門的宗風；散修與還沒定下宗風的宗門為 undefined */
export const customOf = (life: Life): SectCustom | undefined => customs.find(({ sect }) => sect === life.sect?.id);

export const isHome = (life: Life): boolean => life.sect !== null && byId(sects, life.sect.id).location === life.location;

/** 祖地閉關過的大境界，沉澱上限多出的成功率 */
export function retreatSettle({ stage, training }: Life): number {
  const { id, effect } = retreat;
  return effect.type === 'retreat' && training.uses[`${id}:${realmIndex(stage)}`] ? effect.settle : 0;
}

/** 開過鋒的裝備，效果的倍率 */
export const temperFactor = (life: Life, gear: string): number =>
  (life.training.tempered.some(({ id }) => id === gear) ? temper.factor : 1);

/** 這一世的氣血與防禦提高一些，key 相同的來源共用次數上限 */
export function growBody(life: Life, key: string, { hp, defense, max }: { hp: number; defense: number; max: number }): string[] {
  const { body, uses } = life.training;
  if ((uses[key] ?? 0) >= max) return [];
  uses[key] = (uses[key] ?? 0) + 1;
  body.hp += hp;
  body.defense += defense;
  return [`氣血 ${share(hp)}，防禦 ${share(defense)}`];
}

/** 帶進戰鬥的修練成果 */
export function trainingPassives({ training: { body, insights, pursuit } }: Life): Passive[] {
  return [
    ...(body.hp || body.defense ? [{ stats: { hp: body.hp, defense: body.defense } }] : []),
    ...insights.map((id) => byId(swordInsights, id).passive),
    ...(pursuit ? [{ pursuit: pursuit * tomb.pursuit }] : []),
  ];
}

/** 給玩家看的修練成果 */
export function describeTraining({ training: { body, pursuit, antidotes } }: Life): string[] {
  return [
    body.hp && `氣血 ${share(body.hp)}`,
    body.defense && `防禦 ${share(body.defense)}`,
    pursuit && `御劍追擊的機率 ${share(pursuit * tomb.pursuit)}`,
    antidotes && `清毒散 ${antidotes} 份`,
  ].filter((text): text is string => Boolean(text));
}

