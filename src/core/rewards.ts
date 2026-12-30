import { applyConsequence, settledBonus, settlingMonthsLeft } from './breakthrough';
import { abodeRules, adventures, arts, balance, byId, consequences, elements, elixirs, gearItems, gearRules, heaven, heirlooms, legends, origins, pills, plates, relicRules, sects, sectTrials, skills, spoils, type Art, type Effect, type Elixir, type Skill } from './data';
import { addTrace, gainBreach } from './heaven';
import { isNameless } from './heaven-rules';
import { begin } from './adventure';
import { crossRift, swapGear } from './late';
import { gratefulFactor, leaveMark, spendJunior } from './late-rules';
import { canStudy, canUseSkill, needsRoot, skillSlots } from './arts';
import { addBond, addRenown } from './circle';
import { gainClue } from './clues';
import { addFeud, addInfamy, closeWrit, stealSkill } from './demonic';
import { pressOn } from './raid-rules';
import { addPrep, addSuspicion, inDisguise } from './disguise';
import { atone } from './discipline';
import { describeTraining, untrained } from './training';
import { bodyAllowsSkill } from './crippled';
import { meetEnemy } from './foes';
import { gainGear, rollGear, dropGear } from './gear';
import { addCultivation, clampAttribute, embracesAll, isFull, isRootless, monthlyGain, traitsOf } from './life';
import { gainMastery, MASTERY_MAX, masteryLevel, masteryName, masteryPoints, stakeable } from './mastery';
import { gainPill, recipeName, rollPill } from './pills';
import { keepItem, retrieveItem } from './companion';
import { describeRelic } from './relic-effects';
import { boonFactor } from './boons';
import { physiqueOf } from './physique';
import { claimRelic } from './relics';
import type { Rng } from './rng';
import { addMerit, departSect, enterSect, matchingSects, rivalsOf, sectOf, whyCannotJoin } from './sect';
import { LAST_STAGE, realmIndex } from './stages';
import { advanceMonth } from './time';
import { whyCannotDose } from './toxicity';
import type { AttributeId, Life, LivingSave } from './types';
import { percent, whole } from './numbers';

const ATTRIBUTE_NAMES: Record<AttributeId, string> = { insight: '悟性', mood: '心境', luck: '運氣' };

/** 靈石的收入與價格都隨大境界放大 */
export function scaleStones(life: Life, value: number): number {
  return Math.round(value * (balance.stones.realmScale[realmIndex(life.stage)] ?? 1));
}

/** 坊市價格，商賈出身另有折扣 */
export const priceOf = (life: Life, value: number): number =>
  Math.round(scaleStones(life, value) * (isNameless(life) ? heaven.stranger.price : 1) * (byId(origins, life.originId).discount ?? 1) * gratefulFactor(life) * boonFactor(life, 'priceFactor'));

/** 遊歷、差事與奇遇的修為以打坐月數計；境界愈高，一次際遇抵得上愈久的苦修 */
export function gainCultivation(life: Life, sittingMonths: number): number {
  return addCultivation(life, monthlyGain(life) * sittingMonths * balance.travel.gainByRealm[realmIndex(life.stage)]!);
}

/** 帶著醫者的療傷丹，用掉後消失 */
export const MEDICINE = 'healerMedicine';
/** 丹藥治得好的傷 */
const CURABLE = ['meridian', 'unsettled'];

/** 收下一枚丹藥，想服用時再服 */
export function gainMedicine(life: Life, { id, name, description }: Elixir): string {
  life.medicines.push(id);
  return `得到${name}，${description}`;
}

/** 照著丹方，丹房等級不夠也能煉 */
function learnRecipe(life: Life, id: string): string {
  life.recipes.push(id);
  return `得到${recipeName(id)}的丹方`;
}

export function inflict(save: LivingSave, rng: Rng, id: string): string | undefined {
  const { life } = save;
  if (life.afflictions.some((affliction) => affliction.id === id)) return undefined;
  const consequence = byId(consequences, id);
  const { immuneInnerDemon, noHealPills, noPills } = traitsOf(life);
  if (immuneInnerDemon && id === 'deviation') return `${physiqueOf(life)!.name}使你免去${consequence.name}`;
  if (CURABLE.includes(id) && life.flags.includes(MEDICINE) && !noHealPills && !noPills) {
    life.flags = life.flags.filter((flag) => flag !== MEDICINE);
    return `服下醫者的療傷丹，免去${consequence.name}`;
  }
  applyConsequence(save.life, save.meta, rng, consequence);
  return `${consequence.name}：${consequence.effect}`;
}

/**
 * 在宗門之外能學到的技法。內門與真傳技法只在門內傳授，屬於靈根的外門技法則流傳在外；
 * 體修、神識等流派的技法須拜入宗門才學得到。無靈根的人只碰得了不拘靈根的那幾門。
 */
export function learnableSkills(life: Life): Skill[] {
  const everything = embracesAll(life) || life.knownArts.some((id) => byId(arts, id).layers?.some((layer) => layer.passive.anyElement));
  return skills.filter((s) =>
    !life.knownSkills.includes(s.id) && bodyAllowsSkill(life, s) && (embracesAll(life) || !(isRootless(life) && needsRoot(s))) &&
    s.rank === 'outer' && elements.some(({ id }) => id === s.element) && (everything || isRootless(life) || life.roots.includes(s.element)));
}

/** 奇遇與秘境才有的機緣：不拘靈根的罕見技法 */
const rareSkills = (life: Life): Skill[] => skills.filter((s) => s.rank === 'wander' && !life.knownSkills.includes(s.id) && bodyAllowsSkill(life, s));

/** 秘境專屬與宗門的鎮派功法不會在其他地方出現 */
export const learnableArts = (life: Life): Art[] =>
  arts.filter((art) => !art.secret && !art.sect && !art.basic && !life.knownArts.includes(art.id) && canStudy(life, art));

/** 這些效果對現在的角色毫無作用時回傳原因，避免白花靈石或貢獻 */
export function whyUseless(life: Life, effects: Effect[]): string | null {
  const useless = effects.every((effect) => {
    switch (effect.type) {
      case 'cultivation': return isFull(life);
      case 'heal': return !life.afflictions.some((a) => CURABLE.includes(a.id));
      case 'skill': return learnableSkills(life).length === 0;
      case 'art': return learnableArts(life).length === 0;
      case 'recipe': return abodeRules.recipes.every(({ id }) => (effect.id !== undefined && effect.id !== id) || life.recipes.includes(id));
      default: return false;
    }
  });
  return useless ? '目前用不上' : whyCannotDose(life, effects);
}

/** 把 @own、@rival 換成同門或敵宗弟子，@kindred 換成修你同一路魔功的人，離了宗也算 */
function resolveEnemy(life: Life, rng: Rng, enemyId: string): string {
  if (!enemyId.startsWith('@')) return enemyId;
  if (enemyId === '@kindred') {
    const roots = [life.sect?.id, ...[...life.formerSects].reverse()].flatMap((id) => (id ? [byId(sects, id)] : []));
    return roots.find(({ faction }) => faction === 'demonic')?.disciple ?? 'bandit';
  }
  const sect = sectOf(life);
  if (!sect) throw new Error('沒有宗門可對應');
  return enemyId === '@own' ? sect.disciple : rng.pick(rivalsOf(sect)).disciple;
}

export function learnSkill(life: Life, skill: Skill): string {
  life.knownSkills.push(skill.id);
  // 不自動裝上：輔助技法佔去出手機會，未必讓戰力提升，交給玩家在整備時決定
  return `習得技法「${skill.name}」，可在整備中裝上`;
}

export function learnArt(life: Life, art: Art): string {
  life.knownArts.push(art.id);
  if (canStudy(life, art)) life.loadout.art ??= art.id;
  return `習得功法「${art.name}」`;
}

/** 殘軀另起爐灶：裝上新的功法與技法，舊技法散去，一部分熟練度化入新技法 */
export function relearn(life: Life, art: Art, skill: Skill, text: string): string[] {
  const { masteryRatio, floor } = balance.relearn;
  const notes: string[] = [];
  if (!life.knownArts.includes(art.id)) notes.push(learnArt(life, art));
  if (!life.knownSkills.includes(skill.id)) {
    life.knownSkills.push(skill.id);
    notes.push(`習得技法「${skill.name}」`);
  }
  life.loadout.art = art.id;
  if (life.loadout.second && (life.loadout.second === art.id || !canStudy(life, byId(arts, life.loadout.second)))) life.loadout.second = null;

  const scattered = life.knownSkills.filter((id) => !bodyAllowsSkill(life, byId(skills, id)));
  const spent = scattered.reduce((sum, id) => sum + masteryPoints(life, id), 0);
  for (const id of scattered) delete life.mastery[id];
  // 修為本身也算底子，境界高的人不會從一重練起
  const most = balance.mastery.levels[MASTERY_MAX - 1]!.need;
  life.mastery[skill.id] = Math.min(most, Math.max(floor[realmIndex(life.maxStage)]!, masteryPoints(life, skill.id) + Math.round(spent * masteryRatio)));

  const kept = life.loadout.skills.filter((id) => id !== skill.id && canUseSkill(life, byId(skills, id)));
  life.loadout.skills = [skill.id, ...kept].slice(0, skillSlots(life));
  notes.push(`${text.replace('{}', life.roots.includes('sword') ? '劍意' : isRootless(life) ? '舊日所學' : '靈力')}，${skill.name}直達${masteryName(masteryLevel(life, skill.id))}`);
  return notes;
}

/** 險中求道：奇遇與秘境的靈石與修為加倍，裝備容易高出一階 */
export function enrich(life: Life, effects: Effect[]): Effect[] {
  const bounty = boonFactor(life, 'bountyFactor');
  if (bounty === 1) return effects;
  return effects.map((effect) => {
    if (effect.type === 'cultivation') return { ...effect, months: effect.months * bounty };
    if (effect.type === 'stones' && effect.value > 0) return { ...effect, value: effect.value * bounty };
    return effect.type === 'gear' ? { ...effect, better: true } : effect;
  });
}

export interface EffectResult {
  notes: string[];
  /** 等待期間壽元耗盡 */
  died: boolean;
}

/** 依序套用奇遇、商品與戰利品的效果，回傳給玩家看的收穫說明 */
export function applyEffects(save: LivingSave, rng: Rng, effects: Effect[]): EffectResult {
  const { life } = save;
  const notes: string[] = [];
  const cultivate = (months: number) => {
    const gained = gainCultivation(life, months);
    if (whole(gained)) notes.push(`修為增加 ${whole(gained)}`);
  };
  for (const effect of effects) {
    switch (effect.type) {
      case 'cultivation':
        cultivate(effect.months);
        break;
      case 'loseCultivation': {
        const lost = life.cultivation * effect.ratio;
        life.cultivation -= lost;
        if (whole(lost)) notes.push(`修為損失 ${whole(lost)}`);
        break;
      }
      case 'stones': {
        // 最多賠到一塊不剩：靈石變成負數的話，連不花錢的選項都付不起
        const change = Math.max(-life.stones, scaleStones(life, effect.value));
        life.stones += change;
        if (change !== 0) notes.push(`靈石 ${change > 0 ? '+' : ''}${change}`);
        break;
      }
      case 'attribute': {
        const before = life.attributes[effect.id];
        // 氣數鎖死的人，福緣與厄運都改不動他的運氣
        if (effect.id === 'luck' && traitsOf(life).luckLock) break;
        life.attributes[effect.id] = clampAttribute(before + effect.value);
        const change = life.attributes[effect.id] - before;
        if (change) notes.push(`${ATTRIBUTE_NAMES[effect.id]} ${change > 0 ? '+' : '-'}${Math.abs(change)}`);
        break;
      }
      case 'skill': {
        // 指定的等級都學會時，退而求其次；全部學會則化為修為
        const ranked = effect.rank === 'inner' ? rareSkills(life) : [];
        const named = ranked.filter(({ id }) => id === effect.id);
        const common = ranked.filter(({ unique }) => !unique);
        const pool = named.length ? named : common.length ? common : learnableSkills(life);
        if (pool.length) notes.push(learnSkill(life, rng.pick(pool)));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'art': {
        const pool = effect.id ? arts.filter((a) => a.id === effect.id && !life.knownArts.includes(a.id))
          : effect.lost ? arts.filter((a) => a.lost && !life.knownArts.includes(a.id) && canStudy(life, a)) : learnableArts(life);
        if (pool.length) notes.push(learnArt(life, rng.pick(pool)));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'relearn':
        notes.push(...relearn(life, byId(arts, effect.art), byId(skills, effect.skill), effect.text));
        break;
      case 'affliction': {
        const note = inflict(save, rng, effect.id);
        if (note) notes.push(note);
        break;
      }
      case 'heal': {
        const healed = life.afflictions.filter((a) => CURABLE.includes(a.id));
        life.afflictions = life.afflictions.filter((a) => !healed.includes(a));
        notes.push(...healed.map((a) => `${byId(consequences, a.id).name}痊癒`));
        break;
      }
      case 'lifespan':
        life.lifespanMonths += effect.years * 12;
        notes.push(`壽元 +${effect.years} 年`);
        break;
      case 'pill': {
        const pill = effect.id ? byId(pills, effect.id) : rollPill(life, rng, effect.major);
        if (pill) notes.push(gainPill(life, pill));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'mend':
        if (life.delve?.kind !== 'assembly') break;
        life.delve.health = Math.min(1, life.delve.health + effect.value);
        notes.push(`氣血回復至 ${percent(life.delve.health)}`);
        break;
      case 'stakeSkill':
        if (life.delve?.kind === 'assembly') {
          life.delve.stake = stakeable(life).at(effect.pick === 'best' ? 0 : -1);
          if (life.delve.stake) notes.push(`押下${byId(skills, life.delve.stake).name}`);
        }
        break;
      case 'suspicion':
        if (inDisguise(life.delve)) notes.push(addSuspicion(life.delve, effect.value));
        break;
      case 'prep':
        if (inDisguise(life.delve)) notes.push(addPrep(life.delve, effect.value, effect.job));
        break;
      case 'prize':
        if (inDisguise(life.delve)) notes.push(...applyEffects(save, rng, [{ type: 'gear', id: life.delve.prize }]).notes);
        break;
      case 'infamy': {
        const note = addInfamy(life, effect.value);
        if (note) notes.push(note);
        break;
      }
      case 'siege':
        pressOn(life);
        break;
      case 'feud': {
        // 眼前沒有俘虜，記仇的便是與你作對的宗門裡的人
        const own = sectOf(life);
        const foe = life.captive ?? { sect: rng.pick(own ? rivalsOf(own) : sects).id, name: undefined };
        const note = rng.chance(effect.chance) && addFeud(life, rng, foe.sect, foe.name);
        if (note) notes.push(note);
        break;
      }
      case 'place':
        notes.push(leaveMark(life, effect.mark));
        break;
      case 'swapGear':
        notes.push(...swapGear(life, rng));
        break;
      case 'rift':
        notes.push(...crossRift(save, rng, effect.years));
        break;
      case 'next':
        if (!effect.anyFlags || effect.anyFlags.some((id) => life.flags.includes(id))) begin(save, rng, byId(adventures, effect.id));
        break;
      case 'antidote':
        life.training.antidotes += 1;
        notes.push('得到清毒散一份');
        break;
      case 'recipe': {
        const pool = abodeRules.recipes.filter(({ id }) => (!effect.id || effect.id === id) && !life.recipes.includes(id));
        if (pool.length) notes.push(learnRecipe(life, rng.pick(pool).id));
        else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'ingredient':
        life.ingredients += effect.value;
        notes.push(`靈材 +${effect.value}`);
        break;
      case 'elixir':
        notes.push(gainMedicine(life, byId(elixirs, effect.id)));
        break;
      case 'settle': {
        const before = settledBonus(life);
        life.settledMonths += Math.min(effect.months, settlingMonthsLeft(life));
        const deepened = settledBonus(life) - before;
        if (deepened > 0) notes.push(`沉澱加深，突破成功率 +${percent(deepened)}`);
        break;
      }
      case 'page':
        if (!save.meta.pages.includes(effect.id)) save.meta.pages.push(effect.id);
        break;
      case 'clue': {
        const note = gainClue(save, effect.id);
        if (note) notes.push(note);
        break;
      }
      case 'trace': {
        const before = life.heaven.trace;
        addTrace(life, effect.value);
        if (life.heaven.trace !== before) notes.push(effect.value > 0 ? '天痕加深' : '天痕變淡');
        break;
      }
      case 'breach': {
        const note = gainBreach(life);
        if (note) notes.push(note);
        break;
      }
      case 'craft': {
        const { craft } = byId(legends, effect.id);
        life.legends.craft = effect.id;
        if (!life.flags.includes('craft')) life.flags.push('craft');
        notes.push(`學會「${craft!.name}」，${craft!.description}`);
        break;
      }
      case 'flag':
        if (!life.flags.includes(effect.id)) life.flags.push(effect.id);
        break;
      case 'deed':
        life.deeds[effect.id] = life.ageMonths;
        break;
      case 'loseGear':
        if (!life.gear.owned.includes(effect.id)) break;
        dropGear(life, effect.id);
        notes.push(`失去${byId(gearItems, effect.id).name}`);
        break;
      case 'clearFlag':
        life.flags = life.flags.filter((id) => id !== effect.id);
        break;
      case 'merit': {
        const note = addMerit(life, effect.value);
        if (note) notes.push(note);
        break;
      }
      case 'bond': {
        const note = addBond(life, effect.who, effect.value);
        if (note) notes.push(note);
        break;
      }
      case 'renown': {
        const note = addRenown(life, effect.value);
        if (note) notes.push(note);
        break;
      }
      case 'mastery': {
        const improved = life.loadout.skills.flatMap((id) => gainMastery(life, id, effect.points));
        notes.push(`裝備中的技法熟練度 +${Math.round(effect.points * boonFactor(life, 'masteryFactor'))}`, ...improved);
        break;
      }
      case 'mark': {
        const heirloom = heirlooms.find(({ sect }) => sect === life.sect?.id);
        if (life.sect && heirloom && !life.heirlooms.includes(heirloom.id)) {
          life.sect.marks += 1;
          notes.push(`祖師印記 ${life.sect.marks} 枚`);
          break;
        }
        const note = addMerit(life, sectTrials.spareMark);
        if (note) notes.push(note);
        break;
      }
      case 'plate': {
        const pool = plates.filter(({ id, unique }) => !life.plates.includes(id) && (effect.id ? id === effect.id : !unique));
        if (pool.length) {
          const plate = rng.pick(pool);
          life.plates.push(plate.id);
          life.loadout.formation ??= plate.id;
          notes.push(`得到陣盤「${plate.name}」，${life.loadout.formation === plate.id ? '已佈下' : '可在整備中更換'}`);
        } else cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'fragment': {
        const art = byId(arts, sectTrials.fragmentArt);
        const studied = life.loadout.art;
        if (life.knownArts.includes(art.id)) {
          if (studied) {
            life.artMonths[studied] = (life.artMonths[studied] ?? 0) + sectTrials.spareFragmentMonths;
            notes.push(`${byId(arts, studied).name}的火候加深，抵得上主修 ${sectTrials.spareFragmentMonths / 12} 年`);
          } else cultivate(balance.adventure.fallbackMonths);
          break;
        }
        life.fragments += 1;
        if (life.fragments < sectTrials.fragmentsNeeded) notes.push(`功法殘頁 ${life.fragments} / ${sectTrials.fragmentsNeeded}`);
        else {
          life.fragments = 0;
          notes.push(`殘頁湊齊，${learnArt(life, art)}`);
        }
        break;
      }
      // 以下三項等煉丹系統合併後，改接丹方、靈材與收著的丹藥
      case 'writ':
        notes.push(...closeWrit(life, rng, effect));
        break;
      case 'steal':
        notes.push(...stealSkill(save, rng, life.raids.siege?.sect));
        break;
      case 'body': {
        const { body } = life.training;
        body.hp += effect.hp;
        body.defense += effect.defense;
        notes.push(...describeTraining({ ...life, training: { ...untrained(), body: { hp: effect.hp, defense: effect.defense } } }));
        break;
      }
      case 'atone':
        notes.push(...atone(life, rng));
        break;
      case 'leaveSect':
        notes.push(`叛出${sectOf(life)!.name}，從此被追殺`);
        departSect(life, true);
        break;
      case 'gear': {
        const { id } = effect;
        const item = !id ? rollGear(life, rng, effect.slot, effect.better, effect.tier) : life.gear.owned.includes(id) ? null : byId(gearItems, id);
        if (item) notes.push(gainGear(life, item));
        else notes.push(...applyEffects(save, rng, [{ type: 'stones', value: gearRules.rules.spareStones }]).notes);
        break;
      }
      case 'relic': {
        const relic = claimRelic(save, rng);
        if (relic) notes.push(`得到飾品「${relic.name}」，${describeRelic(relic, life.relicState.past)}，${life.relics.includes(relic.id) ? '已戴在身上' : '欄位已滿，下一世可以選帶'}`);
        else notes.push(...applyEffects(save, rng, relicRules.exhausted).notes);
        break;
      }
      case 'reclaim': {
        const { marked } = save.meta;
        if (!marked) break;
        save.meta.marked = null;
        const known = marked.kind === 'gear' ? life.gear.owned : life.knownSkills;
        if (known.includes(marked.id)) cultivate(balance.adventure.fallbackMonths);
        else notes.push(marked.kind === 'gear' ? gainGear(life, byId(gearItems, marked.id)) : learnSkill(life, byId(skills, marked.id)));
        break;
      }
      case 'keepItem': {
        const note = keepItem(save);
        if (note) notes.push(note);
        break;
      }
      case 'retrieveKeptItem': {
        const note = retrieveItem(life, save.meta);
        if (note) notes.push(note);
        else if (note === null) cultivate(balance.adventure.fallbackMonths);
        break;
      }
      case 'joinSect': {
        const options = effect.sect === 'match' ? matchingSects(life) : sects.filter((s) => s.id === effect.sect && !whyCannotJoin(life, s));
        if (options.length) notes.push(...enterSect(life, save.meta, rng.pick(options), rng));
        break;
      }
      case 'wait':
        for (let i = 0; i < effect.months; i++) {
          if (advanceMonth(save, rng, 'travel')) return { notes, died: true };
        }
        break;
      case 'fight':
        if (effect.enemyId === '@local') {
          meetEnemy(life, rng, effect.offset, effect.strength, effect.deadly);
          if (effect.spoils) life.encounter!.spoils = effect.spoils;
          break;
        }
        life.encounter = {
          enemyId: resolveEnemy(life, rng, effect.enemyId),
          stage: effect.stage ?? Math.min(LAST_STAGE, Math.max(0, life.stage + effect.offset)),
          strength: effect.strength,
          deadly: effect.deadly,
          ...(effect.spoils && { spoils: effect.spoils }),
          ...(effect.kind && { kind: effect.kind }),
          ...(effect.who && { who: effect.who }),
          ...(effect.name && { name: effect.name }),
          ...(effect.sequel && { sequel: effect.sequel }),
          ...(effect.laws && { laws: effect.laws }),
        };
        if (effect.kind === 'war' && spendJunior(life)) {
          life.encounter.strength *= balance.late.juniorFactor;
          notes.push(balance.late.texts.junior.replace(/。$/, ''));
        }
        break;
    }
  }
  return { notes, died: false };
}

export const spoilEffects = (id: string): Effect[] => byId(spoils, id).effects;
