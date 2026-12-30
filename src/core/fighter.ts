import { activeArts, activeResonances, canUseSkill, describeArt, skillSlots } from './arts';
import type { BattleReport, Fighter } from './battle';
import { boonFactor, boonPassives, boonSum } from './boons';
import { crippledOf } from './crippled';
import { domainOf, secondDomainOf } from './domains';
import { balance, byId, factionRules, heaven, legends, innateSkills, origins, sects, skills, talents, type Craft, type Innate, type Passive, type Talent } from './data';
import { isVeiled } from './heaven-rules';
import { describePassive, wornGear, wornItem } from './gear';
import type { ArrayRule } from './formation-rules';
import { activeHeirlooms } from './heirloom';
import { powersOf } from './immortal';
import { combatStats, gradeOf, naturalRoots, remainingMonths, traitsOf } from './life';
import { activeBranch, masteryLevel, ownSkill } from './mastery';
import { scalePassive } from './passive';
import { underRule } from './assembly-rules';
import { battleRelics, relicPassives } from './relic-effects';
import { physiqueOf, physiquePassive, physiquePassives } from './physique';
import { realmIndex } from './stages';
import { heldTreasures, treasurePassive } from './treasure';
import { toxicPassives } from './toxicity';
import { trainingPassives } from './training';
import { feedWisp, wispPassives, wispProfile } from './wisp-rules';
import type { DeathCause, Encounter, Life } from './types';

export interface BattleResult {
  report: BattleReport;
  /** 心魔戰的對手是自己，為 null */
  enemyId: string | null;
  /** 對手是認識的人時，他的名字 */
  enemyName?: string;
  enemyStage: number;
  playerName: string;
  playerStage: number;
  deadly: boolean;
  /** 開戰當下的配置；戰後習得的功法不算在內 */
  arts: { name: string; description: string }[];
  talents: { name: string; description: string }[];
  skills: { id: string; mastery: number; branch?: string }[];
  gear: string[];
  /** 陣法、異火、常伴的丹靈與燈靈 */
  heirlooms: string[];
  /** 佈下的宗門專屬陣法 */
  array: ArrayRule | null;
  /** 在戰鬥中起作用的飾品與成對效果 */
  relics: { name: string; description: string }[];
  /** 出身自帶的異變，畫面據此列出 */
  origin: string;
  /** 體質與當時的加成 */
  physique: { id: string; passive: Passive } | null;
  /** 戰後的收穫與損失 */
  notes: string[];
  /** 落敗身亡時的死因 */
  slainBy?: DeathCause;
  /** 死鬥落敗但被救過的道友救下 */
  rescued?: boolean;
  /** 與兇獸打滿了回合，各自退開 */
  parted?: boolean;
  /** 死劫被回溯，敵人還在眼前 */
  rewound?: boolean;
  /** 出手相救的師父；省略為柳青禾 */
  rescuer?: string;
  /** 相救的經過，省略為親自趕來 */
  rescue?: string;
}

export function activeTalents(life: Life): Talent[] {
  if (traitsOf(life).talentsSealed) return [];
  // 靈根愈駁雜，每一種天賦愈淡
  const { talentFactor } = gradeOf(life);
  return talents.filter(({ root }) => life.roots.includes(root) || life.stolenTalents.includes(root))
    .map((talent) => ({ ...talent, passive: scalePassive(talent.passive, talent.root === life.graft ? Math.max(1, talentFactor) : talentFactor) }));
}

/** 靈寶與陣法，古族血脈能讓它們多發揮幾分 */
const heritage = (passive: Passive, factor: number): Passive => (factor === 1 ? passive : scalePassive(passive, factor));

/** 佈下的陣法。宗門專屬陣法的機制不隨加成放大，改為添一份傷害 */
function laid(life: Life, passive: Passive): Passive[] {
  const factor = boonFactor(life, 'formationFactor') * (1 + (physiquePassive(life)?.formationPower ?? 0));
  return passive.array ? [passive, ...(factor > 1 ? [{ damage: (factor - 1) * balance.battle.arrayBoost }] : [])] : [heritage(passive, factor)];
}

/** 身上裝備與秘傳的效果 */
const possessions = (life: Life): Passive[] => [
  ...heldTreasures(life).flatMap((item) => treasurePassive(life, item) ?? []),
  ...wornGear(life).map(({ slot, passive }) => heritage(passive, slot === 'treasure' ? boonFactor(life, 'treasureFactor') : 1)),
  ...activeHeirlooms(life).flatMap(({ id, passive }) => (!passive ? [] : id === life.loadout.formation ? laid(life, passive) : [passive])),
];

/** 欄位內且目前功法駕馭得了的技法 */
const usableSkills = (life: Life): string[] =>
  life.loadout.skills.slice(0, skillSlots(life)).filter((id) => canUseSkill(life, byId(skills, id)));

/** 把神通整理成戰鬥單位用的樣子 */
export const readyInnate = ({ id, when, below, interval, stacks }: Innate): NonNullable<Fighter['innates']>[number] =>
  ({ skill: byId(innateSkills, id), when, below, interval, stacks });

const DUELS: Encounter['kind'][] = ['blood', 'usurper', 'writ', 'writClaim'];
const GREAT_REALMS = ['cave', 'tower', 'maze', 'voyage', 'palace'];

/** 看處境才生效的輪迴樹加成：佩劍、身在秘境、魔道的爭鬥與惡名 */
function situational(life: Life): Passive[] {
  const { encounter, delve, sect } = life;
  const damage = (encounter && delve && GREAT_REALMS.includes(delve.kind) ? boonSum(life, 'realmDamage') : 0)
    + (DUELS.includes(encounter?.kind) ? boonSum(life, 'duelDamage') : 0)
    + (sect && byId(sects, sect.id).faction === 'demonic' ? boonSum(life, 'rankDamage') * sect.rank : 0);
  const critical = wornItem(life, 'sword') ? boonSum(life, 'swordCritical') : 0;
  const attack = boonSum(life, 'infamyAttack') * life.infamy / factionRules.infamy.max;
  return [...(damage ? [{ damage }] : []), ...(critical ? [{ critical }] : []), ...(attack ? [{ stats: { attack } }] : [])];
}

/** 向老祖學來的看家本領，與裝備上嵌著的獸核 */
export const legendGifts = ({ legends: { craft, cores } }: Life, worn: string[]): Craft[] => [
  ...(craft ? [byId(legends, craft).craft!] : []),
  ...worn.flatMap((id) => (cores[id] ? [byId(legends, cores[id]).core!] : [])),
];

/** 天劫的破綻用在這一劫上 */
function breachPassives({ delve }: Life): Passive[] {
  const way = delve?.kind === 'tribulation' ? delve.breach?.way : undefined;
  return way === 'sight' ? [{ lawWard: heaven.breaches.lawWard }] : way === 'miss' ? [{ sidestep: true }] : [];
}

export function playerFighter(life: Life): Fighter {
  const passives = activeTalents(life).map((talent) => talent.passive);
  const innates = [physiqueOf(life)?.innate, traitsOf(life).talentsSealed ? undefined : byId(origins, life.originId).innate].filter((innate) => innate !== undefined);
  const { ownDamage, purity } = gradeOf(life);
  const roots = naturalRoots(life);
  if (ownDamage) passives.push({ elementDamage: Object.fromEntries(roots.map((root) => [root, ownDamage])) });
  passives.push(...physiquePassives(life));
  passives.push(...boonPassives(life), ...relicPassives(life), ...situational(life));
  const crippled = crippledOf(life);
  if (crippled) passives.push(crippled.boon.passive);
  passives.push(...activeArts(life).map(({ passive }) => passive), ...activeResonances(life).flatMap(({ passive }) => passive ?? []), ...possessions(life), ...trainingPassives(life), ...toxicPassives(life));
  passives.push(...legendGifts(life, wornGear(life).map(({ id }) => id)).map(({ passive }) => passive), ...breachPassives(life), ...wispPassives(life));
  const [main] = activeArts(life);
  return underRule({
    ...(main && !main.second && { mainArt: { name: main.art.name, passive: main.passive } }),
    ...(life.urn.held && { soul: life.urn.held }),
    ...(life.beatenSects && { houses: life.beatenSects.length }),
    ...(life.loadout.vow !== undefined && { vow: life.loadout.vow }),
    name: life.name,
    // 演武時帶著上一場的傷
    ...(life.delve?.kind === 'arena' && { health: life.delve.vigor }),
    ...((life.delve?.kind === 'assembly' || life.delve?.kind === 'disguise') && { health: life.delve.health }),
    // 渡劫時帶著上一劫剩下的氣血與靈力
    ...(life.delve?.kind === 'tribulation' && { health: life.delve.health, energy: life.delve.qi }),
    stats: combatStats(life),
    elements: roots,
    purity,
    skills: usableSkills(life).map((id) => {
      const condition = life.loadout.conditions[id];
      return { ...ownSkill(life, id), ...(condition && { condition }) };
    }),
    passives,
    emptySlots: skillSlots(life) - usableSkills(life).length,
    realm: realmIndex(life.stage),
    stage: life.stage,
    luck: life.attributes.luck,
    stones: life.stones,
    attackName: crippled?.bodiless ? '神念' : wornItem(life, 'sword')?.name ?? '拳掌',
    innates: innates.map(readyInnate),
    // 斂息的人不能展開領域
    ...(!isVeiled(life) && { domain: domainOf(life)?.id, ...(secondDomainOf(life) && { secondDomain: secondDomainOf(life)!.id }) }),
    ...(life.imprint && { imprint: life.imprint }),
  }, life.delve?.kind === 'assembly' ? life.delve.rule : undefined);
}

/** 戰鬥畫面上列出的功法、天賦、技法與隨身之物 */
export const profileOf = (life: Life): Pick<BattleResult, 'arts' | 'talents' | 'skills' | 'gear' | 'heirlooms' | 'array' | 'relics' | 'origin' | 'physique'> => ({
  arts: legendGifts(life, wornGear(life).map(({ id }) => id)).map(({ name, description }) => ({ name, description })).concat(activeArts(life).map(({ art, second }) => ({
    name: second ? `${art.name}（輔修）` : art.name, description: describeArt(life, art),
  })).concat(activeResonances(life).map(({ name, description }) => ({ name: `共鳴．${name}`, description })))),
  talents: [...activeTalents(life), ...(crippledOf(life) ? [crippledOf(life)!.boon] : [])].map(({ name, passive }) => ({ name, description: describePassive(passive) }))
    .concat(powersOf(life).map(({ name, description }) => ({ name: `仙體．${name}`, description })), wispProfile(life)),
  skills: usableSkills(life).map((id) => ({ id, mastery: masteryLevel(life, id), branch: activeBranch(life, id)?.id })),
  gear: wornGear(life).map((item) => item.id),
  array: activeHeirlooms(life).flatMap(({ passive }) => passive?.array ?? [])[0] ?? null,
  heirlooms: [...activeHeirlooms(life).filter(({ passive }) => !passive?.array), ...heldTreasures(life).filter((item) => treasurePassive(life, item))].map(({ id }) => id),
  relics: battleRelics(life),
  origin: life.originId,
  physique: life.physique ? { id: life.physique, passive: physiquePassive(life)! } : null,
});

/** 戰鬥中灑出去的靈石 */
function payStones(life: Life, { stonesSpent }: BattleReport): string[] {
  if (stonesSpent <= 0) return [];
  const paid = Math.min(life.stones, stonesSpent);
  life.stones -= paid;
  return [`灑出靈石 ${paid}`];
}

/** 戰鬥中付出去、由自己承擔的代價 */
export const payBattle = (life: Life, report: BattleReport): string[] => [...payFate(life, report), ...payStones(life, report), ...feedWisp(life, report)];

/** 點到為止的比試傷不了性命，要付出壽元的替死也就不會發動 */
export const spareFate = (fighter: Fighter): Fighter => ({ ...fighter, passives: fighter.passives.filter(({ fated }) => !fated) });

/** 靠付出代價的方式重生過一次，戰後折去壽元 */
function payFate(life: Life, report: BattleReport): string[] {
  if (!report.fated) return [];
  const { name, lifespanCost = 0 } = physiqueOf(life)!.trait!;
  const paid = Math.floor(remainingMonths(life) * lifespanCost);
  life.lifespanMonths -= paid;
  return [`${name}耗去壽元 ${Math.round(paid / 12)} 年`];
}
