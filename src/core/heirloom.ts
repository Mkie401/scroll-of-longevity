import { readClue, type Story } from './adventure';
import { gainClue } from './clues';
import { arts, byId, heirlooms, pills, plates, ranks, sectTrials, skills, type Heirloom, type HeirloomRequirement, type Plate } from './data';
import { assembled, heldFormations, piecesOf } from './formation';
import { addChronicle, addLog } from './life';
import { masteryLevel, masteryName } from './mastery';
import { applyEffects, learnArt, learnSkill, scaleStones } from './rewards';
import { takeOut } from './pills';
import type { Rng } from './rng';
import { championFlag, sectOf } from './sect';
import { LAST_STAGE } from './stages';
import { advanceMonth } from './time';
import type { Encounter, Life, LivingSave } from './types';

/** 自家宗門的秘傳；還沒寫出來的宗門為 null */
export const heirloomOf = (life: Life): Heirloom | null => heirlooms.find(({ sect }) => sect === life.sect?.id) ?? null;

/** 戰鬥中生效的秘傳：佈下的陣法，以及一直帶著的異火與丹靈 */
export const activeHeirlooms = (life: Life): (Heirloom | Plate)[] => [
  ...life.heirlooms.map((id) => byId(heirlooms, id)).filter(({ id, kind }) => kind === 'flame' || kind === 'spirit' || life.loadout.formation === id),
  ...plates.filter(({ id }) => life.loadout.formation === id),
  ...heldFormations(life).filter(({ id }) => life.loadout.formation === id).map((item) => assembled(item, piecesOf(life, item.id))),
];

/** 佔陣法欄位的東西：陣法類的秘傳、陣盤與宗門專屬陣法 */
export const formationOf = (life: Pick<Life, 'formations'>, id: string): Heirloom | Plate =>
  byId([...heirlooms.filter(({ kind }) => kind === 'formation'), ...plates, ...heldFormations(life).map((item) => assembled(item, piecesOf(life, item.id)))], id);
export const canLay = (life: Pick<Life, 'heirlooms' | 'plates' | 'formations'>, id: string): boolean =>
  life.plates.includes(id) || piecesOf(life, id) > 0 || (life.heirlooms.includes(id) && byId(heirlooms, id).kind === 'formation');

export interface Condition {
  text: string;
  met: boolean;
  /** 以祖師印記抵過 */
  waived?: boolean;
}

function checkRequirement(life: Life, need: HeirloomRequirement): Condition {
  switch (need.type) {
    case 'rank':
      return { text: `身為${ranks[need.rank]!.name}`, met: (life.sect?.rank ?? -1) >= need.rank };
    case 'skill':
      return { text: `習得${byId(skills, need.skill).name}`, met: life.knownSkills.includes(need.skill) };
    case 'mastery':
      return {
        text: `${byId(skills, need.skill).name}練至${masteryName(need.level)}`,
        met: life.knownSkills.includes(need.skill) && masteryLevel(life, need.skill) >= need.level,
      };
    case 'champion':
      return { text: '在宗門大比奪魁', met: life.sect !== null && life.flags.includes(championFlag(life.sect.id)) };
    case 'years': {
      const years = life.sect ? Math.floor((life.ageMonths - life.sect.joinedAge) / 12) : 0;
      return { text: `入門滿${need.years}年（已${years}年）`, met: years >= need.years };
    }
  }
}

/** 求取秘傳的條件與代價，逐項標出是否已滿足 */
export function conditionsOf(life: Life, { requires, cost }: Heirloom): Condition[] {
  const conditions: Condition[] = requires.map((need) => checkRequirement(life, need));
  // 階級與獻出的東西抵不了
  const lacking = conditions.find(({ met }, i) => !met && requires[i]!.type !== 'rank');
  if (lacking && (life.sect?.marks ?? 0) >= sectTrials.marksNeeded) Object.assign(lacking, { met: true, waived: true, text: `${lacking.text}（以 ${sectTrials.marksNeeded} 枚祖師印記抵過）` });
  if (cost.pills) conditions.push({ text: `獻出 ${cost.pills} 枚破境丹藥（現有 ${life.pills.length}）`, met: life.pills.length >= cost.pills });
  if (cost.stones) {
    const price = scaleStones(life, cost.stones);
    conditions.push({ text: `${price} 靈石（現有 ${life.stones}）`, met: life.stones >= price });
  }
  return conditions;
}

/** 以屬性判定的試煉，成功的機率；其他試煉為 null */
export function trialRate(life: Life, { trial }: Heirloom): number | null {
  if (trial?.type !== 'attribute') return null;
  return Math.min(1, Math.max(0.05, trial.base + (life.attributes[trial.attribute] - 5) * trial.perPoint));
}

/** 須過招的試煉會遇到的守關者；其他試煉為 null */
export function trialEncounter(life: Life, { trial }: Heirloom): Encounter | null {
  const sect = sectOf(life);
  if (trial?.type !== 'fight' || !sect) return null;
  return { enemyId: sect.disciple, stage: Math.min(LAST_STAGE, life.stage + trial.offset), strength: trial.strength, deadly: false, kind: 'heirloom' };
}

export interface SeekResult {
  /** 壽元在途中耗盡 */
  died: boolean;
  story?: Story;
}

/** 花時間求取秘傳：可能直接到手、看屬性成敗，或須再勝過一名對手 */
export function seekHeirloom(save: LivingSave, rng: Rng): SeekResult {
  const { life } = save;
  const sect = sectOf(life);
  const heirloom = heirloomOf(life);
  if (!sect || life.location !== sect.location) throw new Error('須回到自家山門');
  if (!heirloom) throw new Error('這個宗門沒有秘傳');
  if (life.heirlooms.includes(heirloom.id)) throw new Error('已得到這份秘傳');
  const conditions = conditionsOf(life, heirloom);
  if (conditions.some(({ met }) => !met)) throw new Error('條件未足');
  if (conditions.some(({ waived }) => waived)) life.sect!.marks -= sectTrials.marksNeeded;
  const { cost, trial, name, startText, gainText, failText } = heirloom;

  life.stones -= scaleStones(life, cost.stones ?? 0);
  // 從最尋常的丹藥用起
  const offered = pills.flatMap(({ id }) => life.pills.filter((held) => held === id)).slice(0, cost.pills ?? 0);
  for (const id of offered) takeOut(life, life.pills, id, false);
  const rate = trialRate(life, heirloom);
  for (let i = 0; i < cost.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }

  const guardian = trialEncounter(life, heirloom);
  if (guardian) {
    life.encounter = guardian;
    addLog(life, startText);
    return { died: false };
  }
  if (trial?.type === 'attribute' && !rng.chance(rate!)) {
    const { notes } = applyEffects(save, rng, trial.failure);
    addLog(life, `${startText}${failText ?? ''}${notes.length ? `${notes.join('，')}。` : ''}`, 'bad');
    return { died: false, story: { name, text: `${startText}${failText ?? ''}`, notes } };
  }
  const known = save.meta.clues.includes(heirloom.clue);
  const notes = claimHeirloom(save, heirloom);
  addLog(life, `${startText}${gainText}${notes.join('，')}。`, 'good');
  return { died: false, story: { name, text: `${startText}${gainText}`, notes, ...(!known && { readings: [readClue(save.meta, heirloom.clue)] }) } };
}

/** 勝過守關者，秘傳到手 */
export function passTrial(save: LivingSave): string[] {
  const heirloom = heirloomOf(save.life);
  if (!heirloom || save.life.heirlooms.includes(heirloom.id)) return [];
  addLog(save.life, heirloom.gainText, 'good');
  return claimHeirloom(save, heirloom);
}

/** 得到秘傳與它帶來的線索；線索跨世保留，之後再得到同一份秘傳不會重複 */
function claimHeirloom(save: LivingSave, { id, name, kind, skill, art, clue }: Heirloom): string[] {
  const { life } = save;
  life.heirlooms.push(id);
  const notes = [`得到宗門秘傳「${name}」`];
  if (skill && !life.knownSkills.includes(skill)) notes.push(learnSkill(life, byId(skills, skill)));
  if (art && !life.knownArts.includes(art)) notes.push(`${learnArt(life, byId(arts, art))}，可在整備中更換`);
  if (kind === 'formation') life.loadout.formation ??= id;
  addChronicle(life, `得到${sectOf(life)!.name}秘傳「${name}」。`, 'milestone');
  const note = gainClue(save, clue);
  if (note) notes.push(note);
  return notes;
}
