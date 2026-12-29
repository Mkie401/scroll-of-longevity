import { byId, perkBranches, perks, routes, scenarios, type BoonEffects, type Perk, type PerkEffect, type Scenario } from './data';
import type { Life, Meta } from './types';

type Levels = Record<string, number>;

/** 節點的等級，沒點亮為 0 */
export const perkLevel = (levels: Levels, id: string): number => levels[id] ?? 0;

const FEATURES: Record<string, BoonEffects> = { qi_refining_batch_meditate: { batchSit: 1 }, pawnbroker_cross_life_ledger: { pawnLedger: 1 } };
/** 預設的體質三選一 */
const BASE_CHOICES = 3;

/** 設定檔的效果換成規則讀的加成。依賴未開放系統的換成空的，對應的系統做好後在這裡接上 */
const TRANSLATE: Record<string, (value: number) => BoonEffects> = {
  cultivation_gain_pct: (v) => ({ cultivationFactor: 1 + v }),
  high_tier_root_weight_pct: (v) => ({ highRoot: v }),
  high_tier_constitution_weight_pct: (v) => ({ highPhysique: v }),
  constitution_reroll_bonus: (v) => ({ freeRedraws: v }),
  constitution_pick_count: (v) => ({ extraChoices: v - BASE_CHOICES }),
  major_breakthrough_rate_flat: (v) => ({ majorBonus: v }),
  init_comprehension_flat: (v) => ({ attributes: { insight: v } }),
  init_mindset_flat: (v) => ({ attributes: { mood: v } }),
  init_luck_flat: (v) => ({ attributes: { luck: v } }),
  skill_proficiency_gain_pct: (v) => ({ masteryFactor: 1 + v }),
  qi_deviation_chance_pct: (v) => ({ deviationFactor: 1 + v }),
  meditate_breakthrough_cap_flat: (v) => ({ settleCap: v }),
  breakthrough_fail_severity_reduction: (v) => ({ mildFactor: 1 - v }),
  secondary_manual_unlock_realm: (v) => ({ secondRealm: v }),
  secondary_manual_nascent_ratio: (v) => ({ secondRatio: v }),
  resonance_secondary_ratio: (v) => ({ resonanceRatio: v }),
  mastery_recast_per_life: (v) => ({ recasts: v }),
  lost_lore_weight_pct: (v) => ({ loreFactor: 1 + v }),
  inherit_wild_art: (v) => ({ heirArt: v }),
  inherit_wild_skill: (v) => ({ heirSkill: v }),
  probe_threshold_reduction: (v) => ({ probeEase: v }),
  domain_clash_spirit_pct: (v) => ({ passive: { clashSense: v } }),
  free_domain_choice: (v) => ({ anyDomain: v }),
  law_damage_reduction: (v) => ({ passive: { lawWard: v } }),
  palace_burn_years: (v) => ({ palaceBurnYears: v }),
  rhyme_bonus_flat: (v) => ({ rhymePower: v }),
  rhyme_kept_on_failure: (v) => ({ rhymeKept: v }),
  tribulation_respite: (v) => ({ respite: v }),
  base_hp_pct: (v) => ({ combat: { hp: v } }),
  base_def_pct: (v) => ({ combat: { defense: v } }),
  base_atk_pct: (v) => ({ combat: { attack: v } }),
  base_spd_pct: (v) => ({ combat: { speed: v } }),
  lifespan_cap_pct: (v) => ({ lifespanFactor: 1 + v }),
  inherit_top_skill_proficiency_level: (v) => ({ inheritSkill: v }),
  reincarnation_relic_slots: (v) => ({ keepsakes: v }),
  init_spirit_stones_flat: (v) => ({ startingStones: v }),
  market_discount_pct: (v) => ({ priceFactor: 1 - v }),
  secret_realm_accessory_slots_bonus: (v) => ({ relicSlots: v }),
  secret_realm_extra_entries_per_life: (v) => ({ extraRealms: v }),
  breakthrough_exp_req_pct: (v) => ({ majorRequirement: v }),
  meditate_exp_pct: (v) => ({ sitFactor: 1 + v }),
  combat_win_exp_pct: (v) => ({ winGainFactor: 1 + v }),
  max_skill_slots_override: (v) => ({ skillSlots: v }),
  skill_cd_flat: (v) => ({ passive: { haste: -v } }),
  skill_damage_pct: (v) => ({ passive: { skillDamage: v } }),
  cross_alignment_skill_slots: (v) => ({ crossSkills: v }),
  exposure_hunt_risk_pct: (v) => ({ exposure: v }),
  demonic_event_weight_pct: (v) => ({ demonicFactor: 1 + v }),
  rogue_event_weight_pct: (v) => ({ rogueFactor: 1 + v }),
  danger_event_weight_pct: (v) => ({ dangerFactor: 1 + v, deadlyFactor: 1 + v }),
  loot_quality_multiplier: (v) => ({ bountyFactor: v }),
  pill_toxicity_decay_pct: (v) => ({ toxicityDecayFactor: 1 + v }),
  inner_demon_power_pct: (v) => ({ demonFactor: 1 + v }),
  special_origin_chance_pct: (v) => ({ specialOriginFactor: 1 + v }),
  special_origin_buy_discount_pct: (v) => ({ originPriceFactor: 1 - v }),
  init_righteous_reputation: () => ({}),
  sect_join_merit: (v) => ({ joinMerit: v }),
  circle_bond_flat: (v) => ({ circleBond: v }),
  first_trial_free: (v) => ({ freeTrial: v }),
  lineage_merit_pct: (v) => ({ lineageMerit: v }),
  abode_discount_pct: (v) => ({ abodeCostFactor: 1 - v }),
  brew_rate_flat: (v) => ({ brewBonus: v }),
  superb_rate_pct: (v) => ({ superbFactor: 1 + v }),
  inherit_recipe: (v) => ({ heirRecipe: v }),
  gear_chance_pct: (v) => ({ gearFactor: 1 + v }),
  gear_fit: (v) => ({ gearFit: v }),
  starting_gear_tier: (v) => ({ startingGearTier: v }),
  formation_power_pct: (v) => ({ formationFactor: 1 + v }),
  realm_supply_flat: (v) => ({ realmSupply: v }),
  haul_kept_flat: (v) => ({ haulKept: v }),
  realm_damage_pct: (v) => ({ realmDamage: v }),
  sword_critical_flat: (v) => ({ swordCritical: v }),
  free_sword_casts: (v) => ({ passive: { freeSwords: v } }),
  opening_pierce: (v) => ({ passive: { openingPierce: v } }),
  defense_to_attack: (v) => ({ passive: { defenseAttack: v } }),
  wounded_guard: (v) => ({ passive: { grit: v } }),
  opening_shield: (v) => ({ passive: { openingShield: v } }),
  base_qi_pct: (v) => ({ combat: { qi: v } }),
  alternate_damage_pct: (v) => ({ passive: { alternate: v } }),
  qi_wellspring: (v) => ({ passive: { wellspring: v } }),
  ailment_damage_pct: (v) => ({ passive: { ailmentDamage: v } }),
  minion_damage_pct: (v) => ({ passive: { minionPower: v } }),
  exploit_ailments: (v) => ({ passive: { exploit: v } }),
  demonic_duel_damage_pct: (v) => ({ duelDamage: v }),
  demonic_rank_damage_pct: (v) => ({ rankDamage: v }),
  writ_mishap_pct: (v) => ({ mishapFactor: 1 - v }),
  writ_waiver: (v) => ({ writWaiver: v }),
  infamy_reward_pct: (v) => ({ infamyFactor: 1 + v }),
  infamy_attack_pct: (v) => ({ infamyAttack: v }),
  feud_gain_pct: (v) => ({ feudFactor: 1 + v }),
  exposure_reduction_pct: (v) => ({ exposureFactor: 1 - v }),
  fewer_hunters: (v) => ({ fewerHunters: v }),
  writ_steal_chance: (v) => ({ writSteal: v }),
};

/** 值不是數字的效果，以「類型:值」對照 */
const SWITCHES: Record<string, BoonEffects> = {
  'force_root_pool:special_only': { rootPool: 'special' },
  'force_root_pool:five_elements': { rootPool: 'penta' },
  'force_root_pool:none': { rootPool: 'none' },
  'grant_starting_manual:manual_body_basic': { bodyManual: 1 },
  'starting_severe_injury:random_paralyzed_or_meridian': { startCrippled: 1 },
  // 向死而生寫在殘軀本身，不必另外給
  'grant_starting_talent:talent_born_from_death': {},
  'breakthrough_fail_min_tier:severe': { onlySevere: 1 },
  'enable_action:burn_lifespan_20_pct': { burnLifespan: 1 },
  'elemental_disadvantage_mode:reflect_30_mana_10': { passive: { reversed: { reflect: 0.3, qi: 0.1 } } },
  'inner_demon_win_reward:steal_talent_or_core_grade_up': { demonGift: 1 },
  // 兩項合起來是一件事：不減藥效，代價在戰鬥裡
  'ignore_pill_toxicity_penalty:true': { pillSha: 1 },
  'enable_mechanic:pill_sha_berserk': {},
  'disable_sect_join:true': { hermit: 1 },
  'disable_sect_enemies:true': { noSectEnemies: 1 },
};

function translate(type: string, value: unknown): BoonEffects {
  const effects = typeof value === 'number' ? TRANSLATE[type]?.(value) : SWITCHES[`${type}:${value}`];
  if (!effects) throw new Error(`沒有對應的效果：${type}`);
  return effects;
}

function upgradeEffect({ type, valuesByLevel, feature, minLevel = 1 }: PerkEffect, level: number): BoonEffects {
  if (feature) return level >= minLevel ? FEATURES[feature]! : {};
  return translate(type, valuesByLevel![level - 1]);
}

/** 某個節點在指定等級的完整效果 */
export const effectsAt = (perk: Perk, level: number): BoonEffects[] => (level > 0 ? perk.effects.map((effect) => upgradeEffect(effect, level)) : []);

/** 還不能開啟的情境沒有效果可讀 */
export const scenarioEffects = ({ unavailable, modifiers }: Scenario): BoonEffects[] => (unavailable ? [] : modifiers.map(({ type, value }) => translate(type, value)));

/** 這一世鎖定的節點與情境帶來的效果 */
export const treeEffects = ({ upgrades = {}, scenarios: active = [] }: Partial<Pick<Life, 'upgrades' | 'scenarios'>>): BoonEffects[] => [
  ...Object.entries(upgrades).flatMap(([id, level]) => effectsAt(byId(perks, id), level)),
  ...active.flatMap((id) => scenarioEffects(byId(scenarios, id))),
];

/** 節點屬於哪一條本命道途，其他節點為 undefined */
export const routeOf = ({ branch }: Perk): string | undefined => byId(perkBranches, branch).route;
/** 點亮過節點、可以選的本命道途 */
export const openRoutes = ({ upgrades }: Pick<Meta, 'upgrades'>) => routes.filter(({ id }) => perks.some((perk) => routeOf(perk) === id && perkLevel(upgrades, perk.id) > 0));

/** 決定下一世走哪一條道途 */
export function chooseRoute(meta: Meta, id: string): void {
  if (!openRoutes(meta).some((route) => route.id === id)) throw new Error('還沒點亮這條道途');
  meta.route = id;
}

/** 投胎時鎖定的節點：沒選的那幾條道途不生效 */
export const lockedUpgrades = ({ upgrades, route }: Pick<Meta, 'upgrades' | 'route'>): Levels =>
  Object.fromEntries(Object.entries(upgrades).filter(([id]) => [undefined, route].includes(routeOf(byId(perks, id)))));

/** 節點已經顯現；還沒走到那一步的人只看得見剪影 */
export const isRevealed = ({ highestStageReached = 0, tribulationSeen = false }: Meta, { minStageReached = 0, requireTribulationSeen = false }: Perk): boolean =>
  highestStageReached >= minStageReached && (tribulationSeen || !requireTribulationSeen);

const UNLOCKS = {
  wildArts: { of: ({ unlockedWildArts = [] }: Meta) => unlockedWildArts, reason: '須先在某一世得到野外功法' },
  wildSkills: { of: ({ unlockedWildSkills = [] }: Meta) => unlockedWildSkills, reason: '須先在某一世學會野外技法' },
};

/** 節點現在不能點亮的原因；點數夠不夠另外算 */
export function whyLocked(meta: Meta, perk: Perk): string | null {
  if (perk.unavailable) return '這個節點尚未開放';
  if (!isRevealed(meta, perk)) return HIDDEN;
  if (!isReachable(meta, perk)) return `須先點亮前一個節點：${perk.prerequisites.map((id) => byId(perks, id).name).join(perk.prereqMode === 'any' ? '或' : '與')}`;
  const unlock = perk.requireUnlocked && UNLOCKS[perk.requireUnlocked];
  return unlock && unlock.of(meta).length === 0 ? unlock.reason : null;
}
/** 剪影上的字，不透露名稱與效果 */
export const HIDDEN = '待更高境界印證';

/** 前置節點已點亮；尚未開放的前置節點直接越過，看它自己的前置 */
export function isReachable(meta: Meta, { prerequisites, prereqMode }: Perk): boolean {
  if (prerequisites.length === 0) return true;
  const passed = (id: string) => {
    const perk = byId(perks, id);
    return perkLevel(meta.upgrades, id) > 0 || (perk.unavailable !== undefined && isReachable(meta, perk));
  };
  return prereqMode === 'any' ? prerequisites.some(passed) : prerequisites.every(passed);
}

/** 點亮或升到下一級的花費，已滿級為 null */
export const nextCost = (meta: Meta, perk: Perk): number | null => perk.costs[perkLevel(meta.upgrades, perk.id)] ?? null;

function pay(meta: Meta, cost: number): void {
  if (cost > meta.points) throw new Error('輪迴點數不足');
  meta.points -= cost;
}

/** 點亮節點，或把已點亮的節點升一級 */
export function unlockPerk(meta: Meta, id: string): void {
  const perk = byId(perks, id);
  const locked = whyLocked(meta, perk);
  if (locked) throw new Error(locked);
  const cost = nextCost(meta, perk);
  if (cost === null) throw new Error('這個節點已經滿級');
  pay(meta, cost);
  meta.upgrades[id] = perkLevel(meta.upgrades, id) + 1;
  // 頭一次點亮的道途就是下一世要走的，之後可以改
  meta.route ??= routeOf(perk) ?? null;
}

export function unlockScenario(meta: Meta, id: string): void {
  const scenario = byId(scenarios, id);
  if (scenario.unavailable) throw new Error('這個情境尚未開放');
  if (meta.scenarios.includes(id)) throw new Error('這個情境已經解鎖');
  pay(meta, scenario.unlockCost);
  meta.scenarios.push(id);
}

/** 決定下一世要不要開啟；與它互斥的會自動關閉 */
export function toggleScenario(meta: Meta, id: string): void {
  const { mutuallyExclusiveWith } = byId(scenarios, id);
  if (!meta.scenarios.includes(id)) throw new Error('尚未解鎖這個情境');
  meta.scenariosOn = meta.scenariosOn.includes(id)
    ? meta.scenariosOn.filter((other) => other !== id)
    : [...meta.scenariosOn.filter((other) => !mutuallyExclusiveWith.includes(other)), id];
}

/** 結算點數的加成 */
export const pointBonus = (active: string[]): number => active.reduce((sum, id) => sum + byId(scenarios, id).pointBonusPct, 0);
