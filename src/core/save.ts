import { freshTown, pastCause, sectlessStart, startingKit, wanderingStart } from './birth';
import {
  abodeRules, adventures, arts, assembly, balance, bosses, byId, clueEntries, consequences, disguise, domains, elements, elixirs, endings, enemies, expeditions, factionRules, formations, gearItems, gearRules, heaven, heirlooms, immortal, immortalForms, laws, legacyPerks, legacyPhysiques, legends, locations, map, origins, pages, perks, physiques, pills, plates, raidRules, ranks, realms, relicRules, relics, renamedPhysiques, routes, scenarios, sectRules, sects, sectTrials, skillConditions, skills, spoils, townRules, treasures, tribulation, vaultRules, type BoonEffects, type LegacyPerk,
} from './data';
import { freshHeaven, freshLegends } from './heaven-rules';
import { bareHands } from './gear';
import { freshRaids } from './raid-rules';
import { freshRelicState } from './relic-effects';
import { COMPASS } from './relics';
import { newSave } from './game';
import { naturalRoots, rootGrade, traitsOf } from './life';
import { freshStorm } from './storm';
import { storms } from './storm-rules';
import { pillFor } from './pills';
import { drawPhysiques, freshBody } from './physique';
import { swordInsights, untrained } from './training';
import { Rng } from './rng';
import { LAST_STAGE } from './stages';
import { addToCollection, checkCollection, emptyCollection, recordCollection } from './collection';
import { formCircle } from './circle';
import { IMMORTAL } from './immortal';
import { rememberNames } from './names';
import { championFlag, freshStanding } from './sect';
import { canLay } from './heirloom';
import { wayOf } from './sect-trial';
import { isWildArt, isWildSkill } from './wild';
import type { AssemblyDelve, DisguiseDelve, Entry, Life, Meta, Save, TrialDelve } from './types';

export const SAVE_KEY = 'scroll-of-longevity.save';

/** 第 21 版以前的盡頭：元嬰後期 */
const FORMER_LAST_STAGE = 11;
/** 第 25 版以前的盡頭：煉虛後期 */
const VOID_LAST_STAGE = 17;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireNumbers(value: Json, keys: string[]): void {
  for (const key of keys) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      throw new Error(`存檔欄位有誤：${key}`);
    }
  }
}

function requireArrays(value: Json, keys: string[]): void {
  for (const key of keys) {
    if (!Array.isArray(value[key])) throw new Error(`存檔欄位有誤：${key}`);
  }
}

function requireObject(value: unknown, label: string): Json {
  if (!isObject(value)) throw new Error(`存檔欄位有誤：${label}`);
  return value;
}

function checkEntries(value: unknown): void {
  for (const entry of value as unknown[]) {
    const item = requireObject(entry, 'entry');
    requireNumbers(item, ['age']);
    if (typeof item.text !== 'string') throw new Error('存檔欄位有誤：text');
  }
}

/** 當世與結算共用的角色欄位；查不到的 id 會由 byId 丟出錯誤 */
function checkCharacter(value: Json): void {
  if (typeof value.name !== 'string') throw new Error('存檔欄位有誤：name');
  requireNumbers(value, ['ageMonths', 'maxStage']);
  requireArrays(value, ['roots', 'chronicle']);
  byId(origins, String(value.originId));
  const roots = value.roots as string[];
  roots.forEach((id) => byId(elements, id));
  const { graft, heavenly } = value;
  if (typeof heavenly !== 'boolean') throw new Error('存檔欄位有誤：heavenly');
  if (graft !== null && !(roots.includes(String(graft)) && byId(elements, String(graft)).special)) throw new Error('存檔欄位有誤：graft');
  const grade = rootGrade(naturalRoots({ roots, graft: graft as string | null }));
  if (heavenly && grade.count !== 1) throw new Error('存檔欄位有誤：heavenly');
  checkStage(value.maxStage);
  checkEntries(value.chronicle);
}

function checkStage(stage: unknown): void {
  if (!Number.isInteger(stage) || (stage as number) < 0 || (stage as number) > LAST_STAGE) {
    throw new Error('存檔欄位有誤：stage');
  }
}

function checkCombat(life: Json): void {
  requireArrays(life, ['knownArts', 'knownSkills']);
  const knownArts = life.knownArts as string[];
  const knownSkills = life.knownSkills as string[];
  knownArts.forEach((id) => byId(arts, id));
  knownSkills.forEach((id) => byId(skills, id));
  const mastery = requireObject(life.mastery, 'mastery');
  requireNumbers(mastery, Object.keys(mastery));
  const artMonths = requireObject(life.artMonths, 'artMonths');
  requireNumbers(artMonths, Object.keys(artMonths));
  Object.keys(artMonths).forEach((id) => byId(arts, id));
  requireArrays(life, ['stolenTalents']);
  (life.stolenTalents as string[]).forEach((id) => byId(elements, id));
  if (!Object.keys(mastery).every((id) => knownSkills.includes(id))) throw new Error('存檔欄位有誤：mastery');
  for (const [id, branch] of Object.entries(requireObject(life.masteryBranches, 'masteryBranches'))) {
    if (!knownSkills.includes(id) || !byId(skills, id).branches?.some((b) => b.id === branch)) throw new Error('存檔欄位有誤：masteryBranches');
  }
  for (const [id, branch] of Object.entries(requireObject(life.artBranches, 'artBranches'))) {
    if (!knownArts.includes(id) || !byId(arts, id).layers?.some(({ branches }) => branches?.some((b) => b.id === branch))) throw new Error('存檔欄位有誤：artBranches');
  }
  const loadout = requireObject(life.loadout, 'loadout');
  requireArrays(loadout, ['skills']);
  if (loadout.holds !== undefined) requireArrays(loadout, ['holds']);
  if ((loadout.holds as string[] | undefined)?.some((id) => !knownSkills.includes(id))) throw new Error('存檔欄位有誤：holds');
  for (const [id, condition] of Object.entries(requireObject(loadout.conditions, 'conditions'))) {
    if (!knownSkills.includes(id) || !skillConditions.some((c) => c.id === condition)) throw new Error('存檔欄位有誤：conditions');
  }
  if (!(loadout.skills as string[]).every((id) => knownSkills.includes(id))) {
    throw new Error('存檔欄位有誤：loadout');
  }
  if (loadout.art !== null && !knownArts.includes(loadout.art as string)) {
    throw new Error('存檔欄位有誤：loadout');
  }
  if (loadout.second !== null && !knownArts.includes(loadout.second as string)) {
    throw new Error('存檔欄位有誤：loadout');
  }
  if (life.encounter !== null) {
    const encounter = requireObject(life.encounter, 'encounter');
    byId(enemies, String(encounter.enemyId));
    checkStage(encounter.stage);
    requireNumbers(encounter, ['strength']);
    if (encounter.domain !== undefined) byId(domains, String(encounter.domain));
    if (encounter.laws !== undefined) {
      requireArrays(encounter, ['laws']);
      (encounter.laws as string[]).forEach((id) => byId<{ id: string }>(laws, id));
    }
    if (encounter.spoils !== undefined) byId(spoils, String(encounter.spoils));
    if (encounter.sequel !== undefined) Object.values(requireObject(encounter.sequel, 'sequel')).forEach((id) => byId(adventures, String(id)));
  }
}

/** 第 1 版沒有戰鬥：補上累計次數，進行中的一世依第一個靈根給予入門技法 */
function upgradeFromV1(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  meta.timesSlain = 0;
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['roots']);
    const root = (life.roots as string[])[0];
    const starter = skills.find((skill) => skill.starter && skill.element === root);
    if (!starter) throw new Error('存檔欄位有誤：roots');
    Object.assign(life, startingKit(starter.id));
  }
  save.version = 2;
}

/** 第 2 版的輪迴強化只對一世有效；第 3 版改為輪迴樹並加入突破前的沉澱，點數原樣保留，進行中的一世維持當時的數值 */
function upgradeFromV2(save: Json): void {
  Object.assign(requireObject(save.meta, 'meta'), { perks: [], perksOff: [] });
  if (save.phase === 'life') Object.assign(requireObject(save.life, 'life'), { perks: [], settledMonths: 0 });
  save.version = 3;
}

/** 第 4 版加入地圖與奇遇：築基以上安置在原本所在的棲霞山，其餘在青石村 */
function upgradeFromV3(save: Json): void {
  requireObject(save.meta, 'meta').adventuresSeen = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    Object.assign(life, wanderingStart(Number(life.stage) >= byId(locations, 'qixia').minStage ? 'qixia' : map.start));
  }
  save.version = 4;
}

/** 第 5 版加入宗門、金丹與輔修功法，已學會的技法與功法原樣保留 */
function upgradeFromV4(save: Json): void {
  requireObject(save.meta, 'meta').sectsJoined = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    Object.assign(life, sectlessStart());
    requireObject(life.loadout, 'loadout').second = null;
  }
  save.version = 5;
}

/** 第 6 版加入裝備，進行中的一世從兩手空空開始 */
function upgradeFromV5(save: Json): void {
  if (save.phase === 'life') requireObject(save.life, 'life').gear = bareHands();
  save.version = 6;
}

/** 第 7 版的破境丹藥改為收著，突破時才服用；已經服下的藥力換成下一次突破用得上的一枚 */
function upgradeFromV6(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    const stage = Number(life.stage);
    life.pills = Number(life.breakthroughAid) > 0 && stage < FORMER_LAST_STAGE ? [pillFor(stage + 1).id] : [];
    delete life.breakthroughAid;
  }
  save.version = 7;
}

/** 第 8 版加入技法熟練度，已學會的技法都從一重開始 */
function upgradeFromV7(save: Json): void {
  if (save.phase === 'life') requireObject(save.life, 'life').mastery = {};
  save.version = 8;
}

/** 第 9 版加入體質：進行中的一世補抽一次，由玩家自己決定何時覺醒 */
function upgradeFromV8(save: Json): void {
  // 另起一組亂數，不影響這一世原本的走向
  if (save.phase === 'life') {
    Object.assign(requireObject(save.life, 'life'), {
      physique: null, physiqueDraw: { options: drawPhysiques(new Rng(Number(save.rng) ^ 0x5bd1e995)), redraws: 0 },
    });
  }
  save.version = 9;
}

/** 第 10 版加入飾品，秘境改為每一世只能去一次；正在探的算這一世的一次，以前開啟時去過的不計 */
function upgradeFromV9(save: Json): void {
  requireObject(save.meta, 'meta').relics = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    Object.assign(life, { relics: [], realmsVisited: life.delve ? [life.location] : [] });
    if (life.delve) requireObject(life.delve, 'delve').kind = 'cave';
    delete life.lastOpening;
  }
  save.version = 10;
}

/** 第 11 版加入宗門秘傳與主線線索；入門年月與大比奪魁從大事紀找回 */
function upgradeFromV10(save: Json): void {
  requireObject(save.meta, 'meta').clues = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['chronicle', 'flags']);
    const chronicle = life.chronicle as Entry[];
    Object.assign(life, { heirlooms: [], clues: [] });
    requireObject(life.loadout, 'loadout').formation = null;
    if (life.sect !== null) {
      const sect = requireObject(life.sect, 'sect');
      const { id, name } = byId(sects, String(sect.id));
      sect.joinedAge = chronicle.find(({ text }) => text.startsWith(`拜入${name}`))?.age ?? life.ageMonths;
      if (chronicle.some(({ text }) => text === `${name}大比奪魁。`)) (life.flags as string[]).push(championFlag(id));
    }
  }
  save.version = 11;
}

/** 第 12 版加入人物手稿與上一世的選擇。五宗的線索成為「正派秘辛」的碎片，id 沿用，已取得的直接對應 */
function upgradeFromV11(save: Json): void {
  Object.assign(requireObject(save.meta, 'meta'), { pages: [], echoes: [] });
  save.version = 12;
}

/** 第 13 版改寫體質：進行中的一世換成最接近的一種，已經得到的壽元不變；還沒選定的重新抽 */
function upgradeFromV12(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    const successor = legacyPhysiques[String(life.physique)];
    if (successor) {
      life.physique = successor;
      requireArrays(life, ['log']);
      (life.log as Entry[]).push({ age: Number(life.ageMonths), text: '你的體質有了新的樣貌。', kind: 'milestone' });
    }
    if (life.physiqueDraw) requireObject(life.physiqueDraw, 'physiqueDraw').options = drawPhysiques(new Rng(Number(save.rng) ^ 0x3c6ef372));
  }
  save.version = 13;
}

/** 第 15 版起功法也有熟練度；進行中的一世，鎮派功法從入門那年算起 */
function upgradeFromV14(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    const { art } = requireObject(life.loadout, 'loadout');
    const joined = life.sect ? Number(requireObject(life.sect, 'sect').joinedAge) : NaN;
    const months = Number(life.ageMonths) - joined;
    const studied = art && byId(arts, String(art)).sect && months > 0;
    Object.assign(life, { artMonths: studied ? { [String(art)]: months } : {}, stolenTalents: [] });
  }
  save.version = 15;
}

/** 第 14 版換了輪迴樹：花掉的點數全額退還，進行中的一世沿用投胎時的加成與飾品 */
function upgradeFromV13(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  requireNumbers(meta, ['points']);
  requireArrays(meta, ['perks', 'perksOff', 'relics']);
  const refund = countLevels(meta.perks as string[]).reduce((sum, [perk, level]) => sum + perk.costs.slice(0, level).reduce((a, b) => a + b, 0), 0);
  meta.points = Number(meta.points) + refund;
  delete meta.perks;
  delete meta.perksOff;
  Object.assign(meta, {
    upgrades: {}, scenarios: [], scenariosOn: [], equipped: (meta.relics as string[]).slice(0, relicRules.slots), marked: null, lastSkill: null,
  });
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['perks', 'log']);
    const carried = countLevels(life.perks as string[]).flatMap(([{ effects, stepEffects = effects }, level]) => [effects, ...Array<BoonEffects>(level - 1).fill(stepEffects)]);
    delete life.perks;
    Object.assign(life, { upgrades: {}, scenarios: [], carried, remembered: null, crossSkill: null });
    if (refund) (life.log as Entry[]).push({ age: Number(life.ageMonths), text: `輪迴樹重新生長，退還 ${refund} 輪迴點數。這一世仍沿用原本的加成。`, kind: 'milestone' });
  }
  if (save.phase === 'settlement') requireObject(save.settlement, 'settlement').keepsakes = [];
  save.version = 14;
}

/** 舊輪迴樹以重複的 id 記錄等級；超出上限的部分不計 */
function countLevels(ids: string[]): [LegacyPerk, number][] {
  return [...new Set(ids)].map((id) => {
    const perk = byId(legacyPerks, id);
    return [perk, Math.min(perk.costs.length, ids.filter((other) => other === id).length)];
  });
}

/** 第 16 版加入宗門設施的修練成果；在大比奪過魁的補上名次 */
function upgradeFromV15(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['flags']);
    const won = sects.filter(({ id }) => (life.flags as string[]).includes(championFlag(id)));
    life.training = { ...untrained(), bouts: Object.fromEntries(won.map(({ id }) => [id, sectRules.tournament.strengths.length])) };
  }
  save.version = 16;
}

function checkFaction(life: Json): void {
  requireNumbers(life, ['infamy']);
  checkNames(life.metNames);
  const deeds = requireObject(life.deeds, 'deeds');
  requireNumbers(deeds, Object.keys(deeds));
  const crimes = requireObject(life.crimes, 'crimes');
  requireNumbers(crimes, Object.keys(crimes));
  checkRaids(life.raids);
  requireArrays(life, ['feuds']);
  for (const entry of [...life.feuds as unknown[], ...(life.captive === null ? [] : [life.captive])]) {
    const feud = requireObject(entry, 'feuds');
    byId(sects, String(feud.sect));
    if (typeof feud.name !== 'string') throw new Error('存檔欄位有誤：feuds');
  }
}

function checkRaids(value: unknown): void {
  const raids = requireObject(value, 'raids');
  const { marks: tiers, ways } = raidRules.list;
  requireNumbers(raids, ['listedAt', 'lastSiege']);
  requireArrays(raids, ['marks']);
  for (const entry of raids.marks as unknown[]) {
    const mark = requireObject(entry, 'raids');
    byId(tiers, String(mark.tier));
    byId(sects, String(mark.sect));
    if (mark.gear !== null) byId(gearItems, String(mark.gear));
    if (typeof mark.name !== 'string' || typeof mark.gone !== 'boolean') throw new Error('存檔欄位有誤：raids');
  }
  if (raids.chasing !== null) {
    const chasing = requireObject(raids.chasing, 'raids');
    if (!(raids.marks as unknown[])[chasing.index as number]) throw new Error('存檔欄位有誤：raids');
    byId(ways, String(chasing.way));
  }
  if (raids.siege !== null) {
    const siege = requireObject(raids.siege, 'raids');
    byId(sects, String(siege.sect));
    requireNumbers(siege, ['wins', 'health']);
  }
  if (raids.grudge !== null) {
    const grudge = requireObject(raids.grudge, 'raids');
    byId(sects, String(grudge.sect));
    requireNumbers(grudge, ['until']);
  }
}

function checkWrit(value: unknown): void {
  if (value === null) return;
  const writ = requireObject(value, 'writ');
  byId(factionRules.writs.tasks, String(writ.task));
  byId(sects, String(writ.sect));
  if (writ.approach !== null) byId(factionRules.writs.approaches, String(writ.approach));
  if (typeof writ.name !== 'string') throw new Error('存檔欄位有誤：writ');
}

function checkCircle(sect: Json): void {
  requireNumbers(sect, ['renown', 'lastQuota', 'lastTrial', 'marks', 'lastDuel', 'lastUsurped', 'lastStipend', 'lastTithe', 'titheNoted']);
  if (sect.arena !== null) {
    const run = requireObject(sect.arena, 'arena');
    requireNumbers(run, ['wins', 'merit', 'stones', 'months', 'health']);
    if (!factionRules.arena.strengths[run.wins as number] && run.fallen === null) throw new Error('存檔欄位有誤：arena');
    if (run.fallen !== null && typeof run.fallen !== 'string') throw new Error('存檔欄位有誤：arena');
  }
  checkWrit(sect.writ);
  if (typeof sect.pass !== 'boolean') throw new Error('存檔欄位有誤：sect');
  if (sect.quota !== null && sectRules.quota.strengths[sect.quota as number] === undefined) throw new Error('存檔欄位有誤：quota');
  if (sect.circle !== null) {
    const circle = requireObject(sect.circle, 'circle');
    const people = requireObject(circle.names, 'circle');
    if (!['hermit', 'magnate', 'rival', 'elder'].every((who) => typeof people[who] === 'string')) throw new Error('存檔欄位有誤：circle');
    // 後來才有的兩位師父，舊存檔可以沒有
    if (!['strict', 'weary'].every((who) => ['string', 'undefined'].includes(typeof people[who]))) throw new Error('存檔欄位有誤：circle');
    requireNumbers(requireObject(circle.bond, 'circle'), ['mentor', 'rival', 'elder']);
    requireNumbers(circle, ['lastMet']);
    const visited = requireObject(circle.visited, 'circle');
    requireNumbers(visited, Object.keys(visited));
    requireArrays(circle, ['guarded']);
  } else if (Number(sect.rank) >= 1) throw new Error('存檔欄位有誤：circle');
  if (sect.duty === null) return;
  const duty = requireObject(sect.duty, 'duty');
  const { dispatches = [] } = byId(sectRules.duties.halls, String(duty.hall));
  requireNumbers(duty, ['since', 'countedAt', 'stock', 'paidAt']);
  if (duty.dispatch === null) return;
  const dispatch = requireObject(duty.dispatch, 'duty');
  byId(dispatches, String(dispatch.id));
  requireNumbers(dispatch, ['sentAt']);
}

/** 宗門試玩檔的第 16 版沒有經過第 15 版，匯入時補上缺的欄位 */
function patchTrial(save: Json): void {
  if (save.phase !== 'life' || 'artMonths' in requireObject(save.life, 'life')) return;
  upgradeFromV14(save);
  save.version = 16;
}

/** 第 17 版加入洞府、煉丹與丹毒 */
function upgradeFromV16(save: Json): void {
  addAbode(save);
  save.version = 17;
}

function addAbode(save: Json): void {
  requireObject(save.meta, 'meta').abode = null;
  if (save.phase === 'life') Object.assign(requireObject(save.life, 'life'), { medicines: [], toxicity: 0, antidoteAge: 0, superb: [], recipes: [], ingredients: 0, abode: null });
}

function checkAbode(value: Json): void {
  if (value.abode === null) return;
  const levels = requireObject(value.abode, 'abode');
  for (const { id, costs } of abodeRules.facilities) {
    const level = levels[id];
    if (!Number.isInteger(level) || (level as number) < 0 || (level as number) > costs.length) throw new Error('存檔欄位有誤：abode');
  }
}

/** 第 18 版加入特殊出身，可以輪迴點指定下一世 */
function upgradeFromV17(save: Json): void {
  // 宗門試玩檔也叫第 17 版，但沒有洞府
  if (!('abode' in requireObject(save.meta, 'meta'))) addAbode(save);
  requireObject(save.meta, 'meta').destined = null;
  save.version = 18;
}

/**
 * 第 19 版加入師門三人組、長老堂口、宗門秘境與正魔規矩：內門以上補上三個人，下次在山門時可拜師；舊的師徒與結義線頭改由三人組接手。
 * 宗門試玩檔已有部分新欄位：缺的補上，有的保留；那一版的靈石可能被扣成負數，一併歸零
 */
function upgradeFromV18(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['flags', 'adventures']);
    Object.assign(life, {
      plates: [], fragments: 0, infamy: 0, feuds: [], ...life,
      stones: Math.max(0, Number(life.stones)),
      flags: (life.flags as string[]).filter((flag) => flag !== 'master' && flag !== 'sworn'),
      metNames: [String(life.name)],
    });
    if (life.sect !== null) {
      const sect = requireObject(life.sect, 'sect');
      life.sect = { ...freshStanding(), ...sect };
      // 另起一組亂數，不影響這一世原本的走向
      if (Number(sect.rank) >= 1 && !sect.circle) formCircle(life as unknown as Life, new Rng(Number(save.rng) ^ 0x2545f491));
    }
  }
  save.version = 19;
}

/** 第 20 版體質改為 26 種：進行中的一世換成最接近的一種，已經得到的壽元與屬性不變；還沒選定的重新抽 */
function upgradeFromV19(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    life.bodyState = freshBody();
    const successor = renamedPhysiques[String(life.physique)];
    if (successor) {
      life.physique = successor;
      requireArrays(life, ['log']);
      (life.log as Entry[]).push({ age: Number(life.ageMonths), text: `你的體質有了新的樣貌，如今是${byId(physiques, successor).name}。`, kind: 'milestone' });
    }
    if (life.physiqueDraw) requireObject(life.physiqueDraw, 'physiqueDraw').options = drawPhysiques(new Rng(Number(save.rng) ^ 0x6a09e667));
  }
  save.version = 20;
}

/** 第 23 版加入鎮派功法的道統；第 22 版的結構與第 21 版相同 */
function upgradeFromV22(save: Json): void {
  if (save.phase === 'life') requireObject(save.life, 'life').artBranches = {};
  save.version = 23;
}

/** 第 21 版加入技法的施放條件與五重化境 */
function upgradeFromV20(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireObject(life.loadout, 'loadout').conditions = {};
    life.masteryBranches = {};
  }
  save.version = 21;
}

/** 第 24 版開放化神與煉虛，加入領域、道標強敵與道韻。從前走到元嬰圓滿便到了盡頭，如今還能往前走 */
function upgradeFromV23(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    if (life.stage === FORMER_LAST_STAGE) {
      requireArrays(life, ['log']);
      (life.log as Entry[]).push({ age: Number(life.ageMonths), text: '元嬰之後的書頁不再空白。化神之道，如今走得通了。', kind: 'milestone' });
    }
    requireObject(life.loadout, 'loadout').domain = null;
    Object.assign(life, { defeatedBosses: [], rhymes: [] });
  }
  save.version = 24;
}

/** 第 25 版記下上一世怎麼結束，以及託澄雲保管的東西 */
function upgradeFromV24(save: Json): void {
  Object.assign(requireObject(save.meta, 'meta'), { lastCause: null, keptByPainter: null });
  save.version = 25;
}

/** 第 26 版開放合體、大乘與渡劫。停在煉虛圓滿的人還能往前走 */
function upgradeFromV25(save: Json): void {
  if (save.phase === 'settlement') requireObject(save.settlement, 'settlement').asides = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    if (life.stage === VOID_LAST_STAGE) {
      requireArrays(life, ['log']);
      (life.log as Entry[]).push({ age: Number(life.ageMonths), text: '煉虛之後的書頁有人續寫了。合體之道，就在前頭。', kind: 'milestone' });
    }
  }
  save.version = 26;
}

/** 第 27 版：輪迴樹的中後期節點要看歷世到過哪裡、得過什麼 */
function upgradeFromV26(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  requireArrays(meta, ['rootRealms', 'endingsSeen']);
  // 每一世到過的大境界都記在 rootRealms，只能推估到該境界的初期
  const realmStages = (meta.rootRealms as string[]).map((key) => realms.findIndex(({ id }) => id === key.split(':')[1]) * 3);
  const settled = save.phase === 'settlement' ? Number(requireObject(save.settlement, 'settlement').maxStage) || 0 : 0;
  Object.assign(meta, {
    highestStageReached: Math.max(0, settled, ...realmStages), unlockedWildArts: [], unlockedWildSkills: [], tribulationSeen: false, heirArt: null,
  });
  save.version = 27;
}

/** 第 28 版加入圖鑑：從手上的東西與留有紀錄的往事補起，其餘無從得知 */
function upgradeFromV27(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  requireArrays(meta, ['unlockedWildArts', 'unlockedWildSkills', 'sectsJoined']);
  const collection = emptyCollection();
  meta.collection = collection;
  const old = { collection };
  addToCollection(old, 'arts', meta.unlockedWildArts as string[]);
  addToCollection(old, 'skills', meta.unlockedWildSkills as string[]);
  // 拜入宗門必定學到第一門技法
  addToCollection(old, 'skills', (meta.sectsJoined as string[]).map((id) => byId(sects, id).skills[0]!));
  if (meta.lastSkill) addToCollection(old, 'skills', [String(meta.lastSkill)]);
  const settled = save.phase === 'settlement' ? requireObject(save.settlement, 'settlement').keepsakes : [];
  for (const item of [meta.marked, meta.keptByPainter, ...(Array.isArray(settled) ? settled : [])]) {
    if (!item) continue;
    const { kind, id } = requireObject(item, 'keepsake');
    addToCollection(old, kind === 'gear' ? 'gear' : kind === 'pill' ? 'pills' : 'skills', [String(id)]);
  }
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    requireArrays(life, ['knownArts', 'knownSkills', 'heirlooms', 'plates', 'pills', 'medicines']);
    requireArrays(requireObject(life.gear, 'gear'), ['owned']);
    recordCollection(old, { ...(life as unknown as Life), treasures: [], formations: {} });
  }
  save.version = 28;
}

/** 第 29 版加入秘境異寶、附生靈根與天靈根 */
function upgradeFromV28(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  meta.treasureMisses = 0;
  requireObject(meta.collection, 'collection').treasures = [];
  const unchanged = { graft: null, heavenly: false };
  if (save.phase === 'life') Object.assign(requireObject(save.life, 'life'), { ...unchanged, treasures: [], treasureOffer: null, imprint: null });
  if (save.phase === 'settlement') Object.assign(requireObject(save.settlement, 'settlement'), unchanged);
  save.version = 29;
}

/** 第 30 版把附生不了的靈根寶物改為煉入肉身的專屬能力 */
function upgradeFromV29(save: Json): void {
  if (save.phase === 'life') requireObject(save.life, 'life').embodied = [];
  save.version = 30;
}

/** 第 31 版飾品改為各有機制。進行中的一世已經得到的壽元與運氣不收回，其餘改用新效果 */
function upgradeFromV30(save: Json): void {
  const meta = requireObject(save.meta, 'meta');
  Object.assign(meta, { purse: 0, slip: null });
  if (save.phase === 'life') requireObject(save.life, 'life').relicState = freshRelicState(pastCause(meta as unknown as Meta));
  save.version = 31;
}

function checkRelicState(life: Json): void {
  const state = requireObject(life.relicState, 'relicState');
  requireNumbers(state, ['satMonths', 'pearl']);
  requireArrays(state, ['seen']);
  for (const key of ['bells', 'coins']) requireNumbers(requireObject(state[key], 'relicState'), ['realm', 'used']);
  if (!['unlit', 'lit', 'spent'].includes(String(state.wick)) || typeof state.demonRetried !== 'boolean' || typeof state.warded !== 'boolean') throw new Error('存檔欄位有誤：relicState');
  if (state.past !== null && !endings.some(({ cause }) => cause === state.past)) throw new Error('存檔欄位有誤：relicState');
  if (state.compass !== null && !COMPASS.some(({ id }) => id === state.compass)) throw new Error('存檔欄位有誤：relicState');
  (state.seen as string[]).forEach((id) => byId(skills, id));
  if (state.copied !== null && !(life.knownSkills as string[]).includes(String(state.copied))) throw new Error('存檔欄位有誤：relicState');
}

function checkTreasures(life: Json): void {
  requireArrays(life, ['treasures']);
  (life.treasures as string[]).forEach((id) => byId(treasures, id));
  requireArrays(life, ['embodied']);
  if (!(life.embodied as string[]).every((id) => (life.treasures as string[]).includes(id) && byId(treasures, id).body)) throw new Error('存檔欄位有誤：embodied');
  if (life.treasureOffer !== null) {
    requireArrays(life, ['treasureOffer']);
    (life.treasureOffer as string[]).forEach((id) => byId(treasures, id));
  }
  if (life.imprint !== null) byId<{ id: string }>(laws, String(life.imprint));
}

/** 第 32 版：輪迴樹加入百業、本命與魔途 */
function upgradeFromV31(save: Json): void {
  Object.assign(requireObject(save.meta, 'meta'), { route: null, lineage: null, lastRecipes: [] });
  save.version = 32;
}

/** 第 32 版的輪迴樹試玩檔還沒有飾品改版，缺的欄位在這裡補上 */
function upgradeFromV32(save: Json): void {
  if (requireObject(save.meta, 'meta').purse === undefined) upgradeFromV30(save);
  save.version = 33;
}

/** 第 34 版：記住用過的人名；進行中的一世從還認得的人記起 */
function upgradeFromV33(save: Json): void {
  requireObject(save.meta, 'meta').pastNames = [];
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life') as unknown as Life;
    const people = [life.name, ...Object.values(life.sect?.circle?.names ?? {}), ...(life.feuds ?? []).map(({ name }) => name), life.sect?.writ?.name, life.encounter?.name];
    life.metNames = rememberNames([], ...people.filter((name) => typeof name === 'string'));
  }
  save.version = 34;
}

/** 第 35 版：魔道的血擂與血稅。舊存檔的稅從現在起算，還沒比完的大比照舊比完 */
function upgradeFromV34(save: Json): void {
  // 血擂的試玩檔也標成第 34 版，還沒有記人名
  if (requireObject(save.meta, 'meta').pastNames === undefined) upgradeFromV33(save);
  if (save.phase === 'life') {
    const { sect, ageMonths } = requireObject(save.life, 'life');
    if (sect && (sect as Json).arena === undefined) {
      const own = requireObject(sect, 'sect');
      Object.assign(own, { arena: null, lastTithe: byId(sects, String(own.id)).faction === 'demonic' ? ageMonths : -1, titheNoted: -1 });
    }
  }
  save.version = 35;
}

const freshPowers = () => {
  const { unsealed, sealedRoots, powers, reaped, shedRealm, secondDomain } = freshBody();
  return { unsealed, sealedRoots, powers, reaped, shedRealm, secondDomain };
};

/** 第 36 版加入仙體 */
function upgradeFromV35(save: Json): void {
  requireObject(save.meta, 'meta').immortalMisses = 0;
  if (save.phase === 'life') Object.assign(requireObject(requireObject(save.life, 'life').bodyState, 'bodyState'), freshPowers());
  save.version = 36;
}

function checkNames(value: unknown): void {
  if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) throw new Error('存檔欄位有誤：names');
}

function checkLegacy(meta: Json): void {
  checkNames(meta.pastNames);
  if (meta.route !== null) byId(routes, String(meta.route));
  if (meta.lineage !== null) byId(sects, String(meta.lineage));
  requireArrays(meta, ['lastRecipes']);
  (meta.lastRecipes as string[]).forEach((id) => byId(abodeRules.recipes, id));
  requireNumbers(meta, ['highestStageReached', 'treasureMisses', 'immortalMisses']);
  checkStage(meta.highestStageReached);
  requireArrays(meta, ['unlockedWildArts', 'unlockedWildSkills']);
  const seen = meta.unlockedWildArts as string[];
  if (!seen.every((id) => isWildArt(byId(arts, id)))) throw new Error('存檔欄位有誤：unlockedWildArts');
  if (!(meta.unlockedWildSkills as string[]).every((id) => isWildSkill(byId(skills, id)))) throw new Error('存檔欄位有誤：unlockedWildSkills');
  if (typeof meta.tribulationSeen !== 'boolean') throw new Error('存檔欄位有誤：tribulationSeen');
  if (meta.heirArt !== null && !seen.includes(String(meta.heirArt))) throw new Error('存檔欄位有誤：heirArt');
}

/** 第 25 版試玩時一度能寄放技法，後來只收裝備與破境丹 */
function dropKeptSkill(meta: Json): void {
  if ((meta.keptByPainter as Json | null | undefined)?.kind === 'skill') meta.keptByPainter = null;
}

function checkPastLife({ lastCause, keptByPainter }: Json): void {
  if (lastCause !== null && !endings.some(({ flag, cause }) => lastCause === (flag ?? cause))) throw new Error('存檔欄位有誤：lastCause');
  if (keptByPainter === null) return;
  const { kind, id } = requireObject(keptByPainter, 'keptByPainter');
  const shelf = ({ gear: gearItems, pill: pills } as Record<string, { id: string }[]>)[String(kind)];
  if (!shelf) throw new Error('存檔欄位有誤：keptByPainter');
  byId(shelf, String(id));
}

function checkDestined(value: unknown): void {
  if (value === null) return;
  const destined = requireObject(value, 'destined');
  requireNumbers(destined, ['paid']);
  if (!byId(origins, String(destined.id)).special) throw new Error('存檔欄位有誤：destined');
}

function checkTraining(life: Json): void {
  const training = requireObject(life.training, 'training');
  requireArrays(training, ['tempered', 'insights']);
  requireNumbers(training, ['pursuit', 'antidotes']);
  requireNumbers(requireObject(training.body, 'training'), ['hp', 'defense']);
  for (const key of ['uses', 'bouts']) {
    const counts = requireObject(training[key], 'training');
    requireNumbers(counts, Object.keys(counts));
  }
  for (const entry of training.tempered as unknown[]) {
    const item = requireObject(entry, 'training');
    byId(gearItems, String(item.id));
    requireNumbers(item, ['monthsLeft']);
  }
  (training.insights as string[]).forEach((id) => byId(swordInsights, id));
}

function checkClues(value: Json): void {
  requireArrays(value, ['clues']);
  (value.clues as string[]).forEach((id) => byId(clueEntries, id));
}

/** 第 42 版：各宗專屬陣法。第 41 版留給坊市改版，兩邊合併後第 41 版照樣走到這裡 */
function upgradeFromV41(save: Json): void {
  requireObject(requireObject(save.meta, 'meta').collection, 'collection').formations ??= [];
  if (save.phase === 'life') requireObject(save.life, 'life').formations ??= {};
  save.version = 42;
}

/** 第 43 版：天忌劫體改為頭上跟著一片劫雲；正在玩的人從一層雲開始，鎖住的運氣也放開 */
function upgradeFromV42(save: Json): void {
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    if (life.storm === undefined) {
      life.storm = freshStorm(life as unknown as Life);
      const attributes = requireObject(life.attributes, 'attributes');
      if (life.storm && attributes.luck === 1) attributes.luck = 5;
    }
    delete requireObject(life.bodyState, 'bodyState').overcame;
  }
  save.version = 43;
}

function checkStorm(life: Json): void {
  if (life.storm === null) return;
  const storm = requireObject(life.storm, 'storm');
  requireNumbers(storm, ['cloud', 'clear', 'drift', 'stayed', 'scars']);
  requireNumbers(requireObject(storm.shunned, 'storm'), Object.keys(storm.shunned as Json));
  const inRange = (key: string, most: number) => Number.isInteger(storm[key]) && Number(storm[key]) >= 0 && Number(storm[key]) <= most;
  if (typeof storm.falling !== 'boolean' || !inRange('cloud', storms.layers) || !inRange('scars', storms.scars.most) || !storms.kinds.some(({ id }) => id === storm.kind)) throw new Error('存檔欄位有誤：storm');
  if (!traitsOf(life as unknown as Life).storm) throw new Error('存檔欄位有誤：storm');
}

function checkFormations(value: unknown): void {
  for (const [id, pieces] of Object.entries(requireObject(value, 'formations'))) {
    byId(formations, id);
    if (![1, 2, 3].includes(pieces as number)) throw new Error('存檔欄位有誤：formations');
  }
}

function checkHeirlooms(life: Json): void {
  checkFormations(life.formations);
  checkStorm(life);
  requireArrays(life, ['heirlooms', 'plates']);
  requireNumbers(life, ['fragments']);
  (life.plates as string[]).forEach((id) => byId(plates, id));
  const held = life.heirlooms as string[];
  held.forEach((id) => byId(heirlooms, id));
  const formation = requireObject(life.loadout, 'loadout').formation;
  if (formation !== null && !canLay(life as unknown as Life, formation as string)) throw new Error('存檔欄位有誤：loadout');
}

function checkRelics(value: Json): void {
  requireArrays(value, ['relics']);
  const held = value.relics as string[];
  held.forEach((id) => byId(relics, id));
  if (new Set(held).size !== held.length) throw new Error('存檔欄位有誤：relics');
}

function checkPhysique(life: Json): void {
  const state = requireObject(life.bodyState, 'bodyState');
  requireNumbers(state, ['hungry', 'devoured', 'rewound', 'unsealed']);
  if (state.inherited !== null) byId(skills, String(state.inherited));
  if (life.physique !== null) byId(physiques, String(life.physique));
  requireArrays(state, ['sealedRoots']);
  rootGrade(state.sealedRoots as string[]);
  requireArrays(state, ['powers']);
  requireNumbers(state, ['shedRealm']);
  requireNumbers(requireObject(state.reaped, 'bodyState'), ['realm', 'used']);
  if (state.secondDomain !== null) byId(domains, String(state.secondDomain));
  if ((state.powers as string[]).length > Number(state.unsealed) || !(state.powers as string[]).every((id, i) => immortal.seals[i]?.powers.some((power) => power.id === id))) throw new Error('存檔欄位有誤：powers');
  if (!immortalForms[Number(state.unsealed)] || (life.physique !== IMMORTAL && (state.unsealed !== 0 || (state.sealedRoots as string[]).length > 0))) throw new Error('存檔欄位有誤：bodyState');
  if (life.physiqueDraw === null) return;
  const draw = requireObject(life.physiqueDraw, 'physiqueDraw');
  requireArrays(draw, ['options']);
  requireNumbers(draw, ['redraws']);
  (draw.options as string[]).forEach((id) => byId(physiques, id));
}

function checkGear(life: Json): void {
  const gear = requireObject(life.gear, 'gear');
  requireArrays(gear, ['owned']);
  const owned = gear.owned as string[];
  owned.forEach((id) => byId(gearItems, id));
  const worn = requireObject(gear.worn, 'gear');
  for (const { id: slot } of gearRules.slots) {
    const id = worn[slot];
    if (id !== null && (!owned.includes(id as string) || byId(gearItems, id as string).slot !== slot)) throw new Error('存檔欄位有誤：gear');
  }
}

function checkSect(life: Json): void {
  requireArrays(life, ['formerSects']);
  (life.formerSects as string[]).forEach((id) => byId(sects, id));
  requireNumbers(life, ['lastTournament']);
  checkFaction(life);
  const limits = requireObject(life.artLimits, 'artLimits');
  requireNumbers(limits, Object.keys(limits));
  if (life.sect !== null) {
    const sect = requireObject(life.sect, 'sect');
    byId(sects, String(sect.id));
    requireNumbers(sect, ['merit', 'totalMerit', 'joinedAge']);
    if (!ranks[sect.rank as number]) throw new Error('存檔欄位有誤：sect');
    checkCircle(sect);
    checkVault(sect);
  }
  if (life.pursuit !== null) {
    const pursuit = requireObject(life.pursuit, 'pursuit');
    byId(sects, String(pursuit.sect));
    requireNumbers(pursuit, ['huntersLeft']);
  }
  if (life.tournament !== null && (life.sect === null || sectRules.tournament.strengths[life.tournament as number] === undefined)) {
    throw new Error('存檔欄位有誤：tournament');
  }
  if (life.goldenCore !== null) byId(balance.goldenCore.grades, String(life.goldenCore));
}

function checkWandering(life: Json): void {
  byId(locations, String(life.location));
  requireNumbers(life, ['stones', 'toxicity', 'antidoteAge', 'ingredients']);
  requireArrays(life, ['adventures', 'flags', 'pills', 'medicines', 'superb', 'recipes', 'realmsVisited']);
  (life.medicines as string[]).forEach((id) => byId(elixirs, id));
  (life.superb as string[]).forEach((id) => byId<{ id: string }>([...pills, ...elixirs], id));
  (life.recipes as string[]).forEach((id) => byId(abodeRules.recipes, id));
  (life.realmsVisited as string[]).forEach((id) => byId(locations, id));
  (life.adventures as string[]).forEach((id) => byId(adventures, id));
  (life.pills as string[]).forEach((id) => byId(pills, id));
  if (life.adventure !== null) byId(adventures, String(life.adventure));
  requireArrays(life, ['defeatedBosses', 'rhymes']);
  const defeated = life.defeatedBosses as string[];
  defeated.forEach((id) => byId(bosses, id));
  if (new Set(defeated).size !== defeated.length) throw new Error('存檔欄位有誤：defeatedBosses');
  if (!(life.rhymes as string[]).every((id) => defeated.includes(id))) throw new Error('存檔欄位有誤：rhymes');
  const { domain } = requireObject(life.loadout, 'loadout');
  const { vow } = requireObject(life.loadout, 'loadout');
  if (vow !== undefined && ![0, 1, 2].includes(vow as number)) throw new Error('存檔欄位有誤：loadout');
  if (domain !== null && !domains.some(({ id }) => id === domain)) throw new Error('存檔欄位有誤：loadout');
  if (life.delve !== null) checkDelve(requireObject(life.delve, 'delve'), life);
}

function checkDelve(delve: Json, life: Json): void {
  const { tower, maze, voyage, palace, loot } = expeditions;
  const wrong = () => new Error('存檔欄位有誤：delve');
  if (delve.kind === 'cave') {
    if (!map.secretRealm.floors[delve.floor as number]) throw wrong();
    return;
  }
  if (delve.kind === 'assembly') {
    requireNumbers(delve, ['group', 'day', 'acts', 'self', 'health']);
    requireArrays(delve, ['entrants', 'rounds', 'scouted', 'seen']);
    const { group, day, seat, entrants, rounds, self, prize, rule, seen } = delve as unknown as AssemblyDelve;
    if (!assembly.groups[group] || !assembly.days[day - 1] || !['open', 'held', 'done', 'out'].includes(seat) || !entrants[self]) throw wrong();
    entrants.forEach((entrant) => byId(enemies, entrant.enemyId));
    if (!rounds.length || !rounds.every((alive) => Array.isArray(alive) && alive.every((index) => entrants[index]))) throw wrong();
    byId(gearItems, prize);
    if (delve.stake !== undefined) byId(skills, delve.stake as string);
    byId(assembly.rules, rule);
    seen.forEach((id) => byId(assembly.scenes, id));
    return;
  }
  if (delve.kind === 'disguise') {
    requireNumbers(delve, ['group', 'day', 'acts', 'suspicion', 'health']);
    requireArrays(delve, ['seen']);
    const { group, prep, seen, prize, job, gate, over } = delve as unknown as DisguiseDelve;
    requireNumbers(requireObject(prep, 'delve'), Object.keys(prep));
    if (!assembly.groups[group] || (gate !== null && !over && !disguise.gates[gate]) || typeof over !== 'boolean') throw wrong();
    byId(gearItems, prize);
    if (job !== null) byId(disguise.jobs, job);
    seen.forEach((id) => byId(disguise.scenes, id));
    return;
  }
  if (delve.kind === 'tribulation') {
    requireNumbers(delve, ['step', 'health', 'qi']);
    const ratios = [delve.health, delve.qi] as number[];
    if (!tribulation.steps[(delve.step as number) - 1] || ratios.some((ratio) => ratio < 0 || ratio > 1) || life.stage !== LAST_STAGE) throw wrong();
    if (delve.breach !== undefined) {
      const { way, first } = requireObject(delve.breach, 'delve');
      byId<{ id: string }>(heaven.ways, String(way));
      if (first !== undefined) byId<{ id: string }>(laws, String(first));
    }
    if (delve.deciding !== undefined && (typeof delve.deciding !== 'boolean' || delve.step !== tribulation.steps.length)) throw wrong();
    return;
  }
  requireArrays(delve, ['haul']);
  (delve.haul as string[]).forEach((id) => byId(loot, id));
  const fight = delve.fight ? requireObject(delve.fight, 'delve') : null;
  if (fight) {
    requireArrays(fight, ['loot']);
    (fight.loot as string[]).forEach((id) => byId(loot, id));
  }
  if (delve.kind === 'palace') {
    if (!palace.floors[delve.floor as number]) throw wrong();
  } else if (delve.kind === 'tower') {
    requireNumbers(delve, ['floor', 'vigor']);
    requireArrays(delve, ['options']);
    const rooms = [...tower.rooms, ...tower.answers];
    [...(delve.options as string[]), ...(delve.chosen ? [String(delve.chosen)] : [])].forEach((id) => byId(rooms, id));
  } else if (delve.kind === 'maze') {
    requireNumbers(delve, ['at', 'water']);
    requireArrays(delve, ['cells', 'links']);
    const cells = delve.cells as unknown[];
    if (cells.length !== maze.columns * maze.rows || !cells[delve.at as number]) throw wrong();
    cells.forEach((cell) => requireObject(cell, 'delve'));
    if (!(delve.links as unknown[]).every((link) => Array.isArray(link) && link.every((cell) => cells[cell as number]))) throw wrong();
  } else if (delve.kind === 'voyage') {
    requireNumbers(delve, ['leagues', 'lamp', 'kindled']);
    requireArrays(delve, ['options']);
    (delve.options as string[]).forEach((id) => byId(voyage.headings, id));
  } else if (String(delve.kind) in sectTrials.templates) {
    requireNumbers(delve, ['step', 'vigor']);
    requireArrays(delve, ['options']);
    const trial = delve as unknown as TrialDelve;
    if (requireObject(life.sect, 'delve').id !== trial.sect || (trial.chosen !== null && !trial.options[trial.chosen])) throw wrong();
    for (const option of trial.options) {
      if (!wayOf(trial, option).way) throw wrong();
      option.loot.forEach((id) => byId(loot, id));
    }
    if (trial.dispute) [trial.dispute.loot, ...trial.dispute.carried].forEach((id) => byId(loot, id));
  } else throw wrong();
}

function checkTree(value: Json, keys: string[]): void {
  const levels = requireObject(value.upgrades, 'upgrades');
  for (const [id, level] of Object.entries(levels)) {
    if (!Number.isInteger(level) || (level as number) < 1 || (level as number) > byId(perks, id).costs.length) throw new Error('存檔欄位有誤：upgrades');
  }
  requireArrays(value, keys);
  for (const key of keys) {
    const ids = value[key] as string[];
    ids.forEach((id) => byId(scenarios, id));
    if (new Set(ids).size !== ids.length) throw new Error(`存檔欄位有誤：${key}`);
  }
}

function checkKeepsake(value: unknown): void {
  const { kind, id } = requireObject(value, 'keepsake');
  byId<{ id: string }>(kind === 'gear' ? gearItems : skills, String(id));
}

/** 第 37 版：後期強敵與天痕。已在合體以上的人，照走過的階段補上天痕 */
function upgradeFromV36(save: Json): void {
  requireObject(save.meta, 'meta').past = null;
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    const passed = Math.max(0, Number(life.stage) - heaven.minStage + 1);
    Object.assign(life, { legends: freshLegends(), heaven: { ...freshHeaven(), ...(passed && { trace: Math.min(heaven.max, passed * heaven.deepen.advance), lastForgot: Number(life.ageMonths) }) } });
  }
  save.version = 37;
}

/** 第 38 版：記住做下日後會有餘波的事時的年紀。試玩過只有餘波的第 37 版的人，另補後期強敵與天痕 */
function upgradeFromV37(save: Json): void {
  if (requireObject(save.meta, 'meta').past === undefined) upgradeFromV36(save);
  if (save.phase === 'life') requireObject(save.life, 'life').deeds ??= {};
  save.version = 38;
}

/** 第 39 版：宗門寶庫與長老的用度。堂口的貢獻從現在起算 */
function upgradeFromV38(save: Json): void {
  requireObject(save.meta, 'meta').bequest ??= null;
  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    life.urn ??= { held: null, found: null };
    if (life.sect !== null) {
      const sect = requireObject(life.sect, 'sect');
      life.sect = { ...freshStanding(), ...sect };
      if (sect.duty) requireObject(sect.duty, 'duty').paidAt ??= Number(life.ageMonths);
    }
  }
  save.version = 39;
}

function checkBequest(value: unknown): void {
  if (value === null) return;
  const bequest = requireObject(value, 'bequest');
  requireNumbers(bequest, ['merit']);
  if (bequest.gear !== null) byId(gearItems, String(bequest.gear));
}

function checkVault(sect: Json): void {
  checkBequest(sect.bequest);
  if (sect.inherited !== null) byId(gearItems, String(sect.inherited));
  if (sect.regalia !== null) byId(vaultRules.elder.regalia.items, String(sect.regalia));
  if (sect.vault === null) return;
  const vault = requireObject(sect.vault, 'vault');
  requireNumbers(vault, ['edition']);
  requireArrays(vault, ['items']);
  const shelves: Record<string, { id: string }[]> = { gear: gearItems, ware: vaultRules.wares, rare: vaultRules.rares, plate: plates, recipe: abodeRules.recipes };
  for (const entry of vault.items as unknown[]) {
    const item = requireObject(entry, 'vault');
    const shelf = shelves[String(item.kind)];
    if (!shelf) throw new Error('存檔欄位有誤：vault');
    byId(shelf, String(item.id));
  }
}

function checkUrn(value: unknown): void {
  const urn = requireObject(value, 'urn');
  for (const key of ['held', 'found']) {
    if (urn[key] === null) continue;
    const soul = requireObject(urn[key], 'urn');
    if (typeof soul.name !== 'string') throw new Error('存檔欄位有誤：urn');
    requireNumbers(soul, ['stage', 'might']);
  }
}

/** 第 40 版：處置敗在手下的正派弟子、在各處作惡的年紀，與長老的獵名榜、血洗山門 */
function upgradeFromV39(save: Json): void {
  if (save.phase === 'life') Object.assign(requireObject(save.life, 'life'), { captive: null, crimes: {}, raids: freshRaids() });
  save.version = 40;
}

/** 第 41 版：城鎮的榜文、消息與存貨 */
function upgradeFromV40(save: Json): void {
  if (save.phase === 'life') requireObject(save.life, 'life').town ??= freshTown();
  save.version = 41;
}

function checkBounty(value: unknown): void {
  const bounty = requireObject(value, 'bounty');
  byId(townRules.board.kinds, String(bounty.kind));
  byId(townRules.towns, String(bounty.town));
  byId(locations, String(bounty.target));
  checkStage(bounty.stage);
  requireNumbers(bounty, ['stones']);
  if (bounty.extra !== null) byId(townRules.board.extras, String(bounty.extra));
  if (bounty.enemyId !== undefined) byId(enemies, String(bounty.enemyId));
  if (!['string', 'undefined'].includes(typeof bounty.name)) throw new Error('存檔欄位有誤：bounty');
}

function checkTown(life: Json): void {
  const town = requireObject(life.town, 'town');
  requireArrays(town, ['bounties', 'rumors', 'intel']);
  for (const bounty of town.bounties as unknown[]) {
    checkBounty(bounty);
    requireNumbers(bounty as Json, ['deadline']);
  }
  for (const entry of town.rumors as unknown[]) {
    const rumor = requireObject(entry, 'rumor');
    byId(adventures, String(rumor.adventure));
    byId(locations, String(rumor.location));
  }
  (town.intel as string[]).forEach((id) => byId(locations, id));
  for (const [id, value] of Object.entries(requireObject(town.stocks, 'stocks'))) {
    byId(townRules.towns, id);
    const stock = requireObject(value, 'stocks');
    requireNumbers(stock, ['edition']);
    requireArrays(stock, ['board', 'stall', 'barter', 'bought']);
    (stock.board as unknown[]).forEach(checkBounty);
    for (const entry of stock.stall as unknown[]) {
      const item = requireObject(entry, 'stall');
      byId(townRules.stall.looks, String(item.look));
      byId(townRules.stall.wares, String(item.ware));
      requireNumbers(item, ['depth']);
    }
    for (const entry of stock.barter as unknown[]) {
      const offer = requireObject(entry, 'barter');
      byId(townRules.barter.asks, String(offer.ask));
      byId(townRules.barter.gives, String(offer.give));
    }
  }
}

function checkFallen(value: unknown): void {
  const past = requireObject(value, 'past');
  requireArrays(past, ['roots', 'skills']);
  if (typeof past.name !== 'string') throw new Error('存檔欄位有誤：past');
  (past.roots as string[]).forEach((id) => byId(elements, id));
  if (past.art !== null) byId(arts, String(past.art));
  for (const entry of past.skills as unknown[]) {
    const skill = requireObject(entry, 'past');
    byId(skills, String(skill.id));
    requireNumbers(skill, ['level']);
  }
}

function checkLegends(life: Json): void {
  const state = requireObject(life.legends, 'legends');
  requireArrays(state, ['met', 'beaten', 'hunts', 'spare']);
  for (const key of ['met', 'beaten', 'spare']) (state[key] as string[]).forEach((id) => byId(legends, id));
  if (state.craft !== null && !byId(legends, String(state.craft)).craft) throw new Error('存檔欄位有誤：legends');
  for (const [gear, core] of Object.entries(requireObject(state.cores, 'legends'))) {
    byId(gearItems, gear);
    if (!byId(legends, String(core)).core) throw new Error('存檔欄位有誤：legends');
  }
  for (const entry of state.hunts as unknown[]) {
    const hunt = requireObject(entry, 'legends');
    byId(legends, String(hunt.id));
    requireNumbers(hunt, ['bout', 'foe', 'health', 'qi', 'since']);
  }
  const trace = requireObject(life.heaven, 'heaven');
  requireNumbers(trace, ['trace', 'stanceAge', 'lastForgot', 'lastThunder', 'breaches']);
  requireArrays(trace, ['forgotten', 'kept']);
  const drained = requireObject(trace.drained, 'heaven');
  Object.keys(drained).forEach((id) => byId(locations, id));
  requireNumbers(drained, Object.keys(drained));
  if (trace.stance !== null) byId<{ id: string }>(heaven.stances, String(trace.stance));
  if ([...trace.forgotten as string[], ...trace.kept as string[]].some((who) => !(who in heaven.people))) throw new Error('存檔欄位有誤：heaven');
}

/** 驗證外來存檔的結構，並把舊版本轉換成目前版本。 */
/** 正停在暫停使用的劇情裡、或正面對它引來的敵人，就當作沒有發生過 */
function leavePaused(life: Record<string, unknown>): void {
  const paused = adventures.filter((adventure) => adventure.paused);
  if (paused.some(({ id }) => id === life.adventure)) life.adventure = null;
  const outcomes = paused.flatMap(({ choices = [] }) => choices.flatMap((choice) => choice.outcomes));
  const claimed = outcomes.flatMap(({ effects }) => effects.flatMap((effect) => (effect.type === 'fight' && effect.spoils ? [effect.spoils] : [])));
  const { spoils: prize } = (life.encounter ?? {}) as { spoils?: string };
  if (prize && claimed.includes(prize)) life.encounter = null;
}

export function parseSave(text: string): Save {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('這不是有效的存檔檔案');
  }
  const save = requireObject(data, 'save');
  if (save.version === 1) upgradeFromV1(save);
  if (save.version === 2) upgradeFromV2(save);
  if (save.version === 3) upgradeFromV3(save);
  if (save.version === 4) upgradeFromV4(save);
  if (save.version === 5) upgradeFromV5(save);
  if (save.version === 6) upgradeFromV6(save);
  if (save.version === 7) upgradeFromV7(save);
  if (save.version === 8) upgradeFromV8(save);
  if (save.version === 9) upgradeFromV9(save);
  if (save.version === 10) upgradeFromV10(save);
  if (save.version === 11) upgradeFromV11(save);
  if (save.version === 12) upgradeFromV12(save);
  if (save.version === 13) upgradeFromV13(save);
  if (save.version === 14) upgradeFromV14(save);
  if (save.version === 15) upgradeFromV15(save);
  if (save.version === 16) {
    patchTrial(save);
    upgradeFromV16(save);
  }
  if (save.version === 17) upgradeFromV17(save);
  if (save.version === 18) upgradeFromV18(save);
  if (save.version === 19) upgradeFromV19(save);
  if (save.version === 20) upgradeFromV20(save);
  if (save.version === 21) save.version = 22;
  if (save.version === 22) upgradeFromV22(save);
  if (save.version === 23) upgradeFromV23(save);
  if (save.version === 24) upgradeFromV24(save);
  if (save.version === 25) upgradeFromV25(save);
  if (save.version === 26) upgradeFromV26(save);
  if (save.version === 27) upgradeFromV27(save);
  if (save.version === 28) upgradeFromV28(save);
  if (save.version === 29) upgradeFromV29(save);
  if (save.version === 30) upgradeFromV30(save);
  if (save.version === 31) upgradeFromV31(save);
  if (save.version === 32) upgradeFromV32(save);
  if (save.version === 33) upgradeFromV33(save);
  if (save.version === 34) upgradeFromV34(save);
  if (save.version === 35) upgradeFromV35(save);
  if (save.version === 36) upgradeFromV36(save);
  if (save.version === 37) upgradeFromV37(save);
  if (save.version === 38) upgradeFromV38(save);
  if (save.version === 39) upgradeFromV39(save);
  if (save.version === 40) upgradeFromV40(save);
  if (save.version === 41) upgradeFromV41(save);
  // 專屬陣法的試玩檔已是第 42 版，但還沒有坊市
  if (save.version === 42 && save.phase === 'life') requireObject(save.life, 'life').town ??= freshTown();
  if (save.version === 42) upgradeFromV42(save);
  if (save.version !== 43) throw new Error('不支援這個存檔版本');
  requireNumbers(save, ['rng', 'worldMonths']);

  const meta = requireObject(save.meta, 'meta');
  requireNumbers(meta, ['points', 'lives', 'timesSlain']);
  requireArrays(meta, ['achievements', 'rootRealms', 'endingsSeen', 'severeSeen']);
  requireObject(meta.originCounts, 'originCounts');
  checkTree(meta, ['scenarios', 'scenariosOn']);
  checkRelics(meta);
  requireArrays(meta, ['equipped']);
  if (!(meta.equipped as string[]).every((id) => (meta.relics as string[]).includes(id))) throw new Error('存檔欄位有誤：equipped');
  if (!(meta.scenariosOn as string[]).every((id) => (meta.scenarios as string[]).includes(id))) throw new Error('存檔欄位有誤：scenariosOn');
  if (meta.lastSkill !== null) byId(skills, String(meta.lastSkill));
  if (meta.marked !== null) checkKeepsake(meta.marked);
  checkDestined(meta.destined);
  dropKeptSkill(meta);
  requireNumbers(meta, ['purse']);
  if (meta.slip !== null) byId(skills, String(meta.slip));
  checkPastLife(meta);
  checkLegacy(meta);
  if (meta.past !== null) checkFallen(meta.past);
  checkBequest(meta.bequest);
  if (meta.bequest) byId(sects, String(requireObject(meta.bequest, 'bequest').sect));
  checkCollection(requireObject(meta.collection, 'collection'));
  checkClues(meta);
  checkAbode(meta);
  requireArrays(meta, ['pages', 'echoes']);
  (meta.pages as string[]).forEach((id) => byId(pages, id));
  requireArrays(meta, ['adventuresSeen', 'sectsJoined']);
  (meta.sectsJoined as string[]).forEach((id) => byId(sects, id));
  (meta.adventuresSeen as string[]).forEach((id) => byId(adventures, id));

  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    checkCharacter(life);
    requireNumbers(life, ['birthMood', 'lifespanMonths', 'stage', 'cultivation', 'settledMonths']);
    checkStage(life.stage);
    requireNumbers(requireObject(life.attributes, 'attributes'), ['insight', 'mood', 'luck']);
    requireArrays(life, ['afflictions', 'log']);
    checkEntries(life.log);
    checkCombat(life);
    checkTree(life, ['scenarios']);
    for (const key of ['remembered', 'crossSkill']) if (life[key] !== null) byId(skills, String(life[key]));
    checkWandering(life);
    checkSect(life);
    checkGear(life);
    checkTraining(life);
    checkPhysique(life);
    checkRelics(life);
    checkRelicState(life);
    checkTreasures(life);
    checkClues(life);
    checkLegends(life);
    checkUrn(life.urn);
    checkTown(life);
    checkHeirlooms(life);
    checkAbode(life);
    leavePaused(life);
    for (const affliction of life.afflictions as unknown[]) {
      byId(consequences, String(requireObject(affliction, 'affliction').id));
    }
  } else if (save.phase === 'settlement') {
    const settlement = requireObject(save.settlement, 'settlement');
    checkCharacter(settlement);
    byId(endings, String(settlement.endingId));
    requireNumbers(settlement, ['total']);
    requireArrays(settlement, ['lines', 'asides']);
  } else if (save.phase !== 'birth') {
    throw new Error('存檔欄位有誤：phase');
  }
  return data as Save;
}

export type LoadResult =
  | { status: 'ok'; save: Save }
  | { status: 'empty' }
  | { status: 'broken'; raw: string; reason: string };

export function loadSave(storage: Storage): LoadResult {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return { status: 'empty' };
  try {
    return { status: 'ok', save: parseSave(raw) };
  } catch (error) {
    return { status: 'broken', raw, reason: error instanceof Error ? error.message : String(error) };
  }
}

export function storeSave(storage: Storage, save: Save): void {
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function createSave(): Save {
  return newSave(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
}
