import { STATUS_NAMES, statusesOf, type BattleStatus } from './battle-status';
import { balance, byId, elementName, elements, minions, physiqueRules, type ControlStatus, type Formation, type Innate, type Minion, type Passive, type Skill, type SkillEffect } from './data';
import { STAT_NAMES } from './gear';
import type { Rng } from './rng';
import type { CombatId } from './types';

export type Side = 'player' | 'enemy';

export interface Fighter {
  name: string;
  stats: Record<CombatId, number>;
  /** 被攻擊時用來判定五行相剋的屬性 */
  elements: string[];
  /** 依施放優先順序排列 */
  skills: Skill[];
  passives: Passive[];
  /** 大境界序，用於境界壓制 */
  realm: number;
  luck: number;
  attackName: string;
  /** 體質的神通 */
  innate?: { skill: Skill; when: Innate['when'] };
}

/** 這一行發生的事，供畫面決定動作與特效 */
export type BattleAction =
  | { type: 'attack'; critical: boolean }
  | { type: 'skill'; skillId: string; hits: number; critical: boolean }
  /** 召喚物出手 */
  | { type: 'minion'; minion: string }
  /** 劍陣出手 */
  | { type: 'formation'; blades: number }
  | { type: 'disabled' }
  | { type: 'ailment'; status: 'burn' | 'chill' | 'poison' }
  | { type: 'recover'; side: Side };

export interface BattleLine {
  /** 行動者；null 為回合結算 */
  side: Side | null;
  action: BattleAction;
  text: string;
  /** 本行造成的傷害，供畫面顯示 */
  hit?: { target: Side; amount: number };
  hp: Record<Side, number>;
  qi: Record<Side, number>;
  minions: Roster;
  /** 雙方劍陣的劍數，沒有劍陣為 0 */
  blades: Record<Side, number>;
  /** 這一行結束時雙方身上的增益與減益 */
  statuses: Record<Side, BattleStatus[]>;
}

/** 雙方場上的召喚物與剩餘氣血比例 */
export type Roster = Record<Side, { id: string; ratio: number }[]>;

export interface BattleRound {
  number: number;
  lines: BattleLine[];
}

export interface BattleReport {
  /** 開戰前就在場上的召喚物與狀態 */
  opening: Pick<BattleLine, 'minions' | 'blades' | 'statuses'>;
  rounds: BattleRound[];
  maxHp: Record<Side, number>;
  maxQi: Record<Side, number>;
  winner: Side;
  /** 到達回合上限，以剩餘氣血比例判定 */
  timeout: boolean;
}

interface Strike { amount: number; critical: boolean; /** 由召喚物承受的傷害 */ absorbed: number }
interface Summoned { kind: Minion; hp: number; maxHp: number; power: number; roundsLeft: number }
interface Modifier { source: string; stat: CombatId; value: number; roundsLeft: number }
interface Dot { source: string; status: 'burn' | 'chill'; amount: number; roundsLeft: number }

export interface Unit extends Fighter {
  side: Side;
  hp: number;
  qi: number;
  cooldowns: Map<string, number>;
  seals: Map<string, number>;
  modifiers: Modifier[];
  dots: Dot[];
  poison: { stacks: number; amount: number };
  control: { name: string; turns: number } | null;
  goesFirst: boolean;
  /** 尚能擋下幾次攻擊 */
  wards: number;
  freeCasts: number;
  innateUsed: boolean;
  minions: Summoned[];
  empowered: { value: number; roundsLeft: number };
  guarding: { value: number; roundsLeft: number };
  /** 免疫控制的剩餘回合 */
  steady: number;
  /** 下一次攻擊打向自己的機率 */
  confused: number;
  /** 佈下的劍陣與目前的劍數 */
  formation: { rule: Formation; blades: number } | null;
  /** 氣血耗盡時重生的比例，用過歸零 */
  undying: number;
  /** 這一行剛剛重生，等著寫進戰報 */
  reborn: boolean;
  /** 常伴的召喚物倒下後，還要幾回合重新凝聚 */
  reforming: number;
  /** 這回合先出手 */
  leading: boolean;
  /** 上一門造成傷害的技法屬性 */
  lastElement: string | null;
  /** 臨場發揮，整場固定的傷害倍率 */
  form: number;
}

/** 五行相剋倍率。守方有多種靈根時取平均，特殊靈根不參與相剋。 */
export function elementMultiplier(attack: string | null, defender: string[]): number {
  const attacker = elements.find(({ id }) => id === attack);
  // 不屬五行的技法不受相剋影響
  if (!attacker || defender.length === 0) return 1;
  const bonuses = defender.map((id) => {
    if (attacker.overcomes === id) return balance.battle.advantage;
    if (byId(elements, id).overcomes === attack) return balance.battle.disadvantage;
    return 0;
  });
  return 1 + bonuses.reduce((sum, bonus) => sum + bonus, 0) / bonuses.length;
}

function luckBias(fighter: Fighter): number {
  return (fighter.luck - 5) * balance.cultivation.luckPerPoint;
}

/** 計入功法、天賦與裝備加成後的屬性；suppression 為境界壓制 */
export function boostedStats({ stats, passives }: Pick<Fighter, 'stats' | 'passives'>, suppression = 1): Record<CombatId, number> {
  const boosted = { ...stats };
  for (const id of Object.keys(boosted) as CombatId[]) {
    const bonus = passives.reduce((sum, passive) => sum + (passive.stats?.[id] ?? 0), 0);
    boosted[id] = Math.max(1, Math.round(boosted[id] * (1 + bonus) * suppression));
  }
  return boosted;
}

function createUnit(side: Side, fighter: Fighter, opponentRealm: number, rng: Rng): Unit {
  const gap = Math.max(0, opponentRealm - fighter.realm);
  const suppression = (1 - balance.battle.realmSuppression) ** gap;
  const stats = boostedStats(fighter, suppression);
  const bodyAttack = fighter.passives.reduce((sum, passive) => sum + (passive.bodyAttack ?? 0), 0);
  stats.attack = Math.round(stats.attack + stats.hp * bodyAttack);
  const rule = fighter.passives.flatMap((passive) => passive.formation ?? [])[0];
  return {
    ...fighter, side, stats, hp: stats.hp, qi: stats.qi,
    cooldowns: new Map(), seals: new Map(), modifiers: [], dots: [],
    poison: { stacks: 0, amount: 0 }, control: null, goesFirst: false,
    wards: fighter.passives.some((passive) => passive.ward) ? 1 : 0, freeCasts: 0, innateUsed: false, lastElement: null,
    minions: [], empowered: { value: 0, roundsLeft: 0 }, guarding: { value: 0, roundsLeft: 0 }, steady: 0, confused: 0, leading: false,
    formation: rule ? { rule, blades: rule.start } : null,
    undying: Math.max(0, ...fighter.passives.map((passive) => passive.undying ?? 0)), reborn: false, reforming: 0,
    form: rng.vary(balance.battle.formVariance, luckBias(fighter)),
  };
}

type PassiveSum = 'damage' | 'heavySkill' | 'alternate' | 'healing' | 'burn' | 'control' | 'extraHit' | 'haste' | 'pursuit' | 'critical' | 'guard' | 'thrift'
  | 'firstStrike' | 'poisonDamage' | 'hitPoison' | 'corrode' | 'fury' | 'leech' | 'pursuitLeech' | 'soulDrain';

const passiveSum = (unit: Unit, key: PassiveSum): number =>
  unit.passives.reduce((sum, passive) => sum + (passive[key] ?? 0), 0);

function statOf(unit: Unit, stat: CombatId): number {
  const bonus = unit.modifiers.reduce((sum, m) => sum + (m.stat === stat ? m.value : 0), 0);
  return unit.stats[stat] * Math.max(0.1, 1 + bonus);
}

const roster = (unit: Unit) => unit.minions.map(({ kind, hp, maxHp }) => ({ id: kind.id, ratio: hp / maxHp }));

/** 已損失的氣血比例 */
const missing = (unit: Unit): number => 1 - unit.hp / unit.stats.hp;

const minionBonus = (unit: Unit, id: string, key: 'cap' | 'inherit'): number =>
  unit.passives.reduce((sum, passive) => sum + (passive.minions?.[id]?.[key] ?? 0), 0);

const minionCap = (unit: Unit, kind: Minion): number => kind.cap + minionBonus(unit, kind.id, 'cap');
const countOf = (unit: Unit, id: string): number => unit.minions.filter(({ kind }) => kind.id === id).length;
/** 能替主人擋下攻擊的召喚物 */
const covering = (unit: Unit): Summoned[] => unit.minions.filter(({ kind }) => !kind.ethereal);

const isAttack = ({ type }: SkillEffect): boolean => type === 'damage' || type === 'detonate' || type === 'burst';

/** 此刻施展有沒有意義：召喚已滿、沒有召喚物可用、毒層不足或氣血不夠時跳過 */
function worthCasting(actor: Unit, target: Unit, skill: Skill): boolean {
  const rules = balance.battle;
  return skill.effects.every((effect) => {
    switch (effect.type) {
      case 'summon': return countOf(actor, effect.minion) < minionCap(actor, byId(minions, effect.minion));
      case 'empower': return covering(actor).length > 0;
      // 威力看剩餘氣血的，等到快散了才引爆等於白費
      case 'burst': return covering(actor).some((m) => effect.basis === 'maxHp' || m.hp >= m.maxHp / 2);
      case 'detonate': return target.poison.stacks >= rules.detonateStacks;
      case 'bloodCost': {
        const reserve = skill.effects.some(isAttack) ? rules.bloodReserve.attack : rules.bloodReserve.support;
        return actor.hp - actor.stats.hp * effect.ratio >= actor.stats.hp * reserve;
      }
      default: return true;
    }
  });
}

/** 模擬整場戰鬥。純函式，只透過 rng 取得隨機性。 */
export function simulateBattle(playerInfo: Fighter, enemyInfo: Fighter, rng: Rng): BattleReport {
  const player = createUnit('player', playerInfo, enemyInfo.realm, rng);
  const enemy = createUnit('enemy', enemyInfo, playerInfo.realm, rng);
  const rounds: BattleRound[] = [];
  let lines: BattleLine[] = [];

  const scene = (): BattleReport['opening'] => ({
    minions: { player: roster(player), enemy: roster(enemy) },
    blades: { player: player.formation?.blades ?? 0, enemy: enemy.formation?.blades ?? 0 },
    statuses: { player: statusesOf(player), enemy: statusesOf(enemy) },
  });
  const say = (side: Side | null, action: BattleAction, text: string, hit?: BattleLine['hit']) => {
    let note = '';
    for (const unit of [player, enemy]) {
      if (unit.reborn) note += `${unit.name}氣血已盡，卻有一縷生機不肯散去，回復${unit.hp}點氣血。`;
      unit.reborn = false;
    }
    lines.push({
      side, action, text: text + note, hit,
      hp: { player: player.hp, enemy: enemy.hp },
      qi: { player: player.qi, enemy: enemy.qi },
      ...scene(),
    });
  };
  const opponent = (unit: Unit) => (unit === player ? enemy : player);
  const over = () => player.hp <= 0 || enemy.hp <= 0;
  const vary = (unit: Unit) => rng.vary(balance.battle.variance, luckBias(unit));

  function hurt(target: Unit, amount: number): number {
    const dealt = Math.min(target.hp, Math.max(1, Math.round(amount)));
    target.hp -= dealt;
    if (target.hp <= 0 && target.undying > 0) {
      target.hp = Math.max(1, Math.round(target.stats.hp * target.undying));
      target.undying = 0;
      target.reborn = true;
    }
    return dealt;
  }

  function strike(actor: Unit, target: Unit, power: number, element: string | null, extra = 0, ignoreDefense = 0, sense = false): Strike {
    const attack = sense ? statOf(actor, 'spirit') : statOf(actor, 'attack') * (1 + passiveSum(actor, 'fury') * Math.floor(missing(actor) * 10));
    // 神識壓過對方時，防禦形同虛設
    const pierced = sense && statOf(actor, 'spirit') > statOf(target, 'spirit') ? 1 : ignoreDefense;
    const corroded = Math.min(balance.battle.maxCorrode, Math.floor(target.poison.stacks / 5) * passiveSum(actor, 'corrode'));
    const defense = statOf(target, 'defense') * (1 - pierced) * (1 - corroded);
    const bonus = extra + passiveSum(actor, 'damage') + (actor.leading ? passiveSum(actor, 'firstStrike') : 0) + (element
      ? actor.passives.reduce((sum, p) => sum + (p.elementDamage?.[element] ?? 0), 0)
      : 0);
    // 攻防相等時減傷一半；攻防同比成長時，各境界的戰鬥長度維持一致
    const critical = rng.chance(balance.battle.criticalChance + passiveSum(actor, 'critical'));
    const guard = Math.min(balance.battle.maxGuard, passiveSum(target, 'guard') + target.guarding.value);
    const force =
      attack * power * (attack / (attack + defense)) * (1 + bonus) *
        elementMultiplier(element, target.elements) * vary(actor) * actor.form * (1 - guard) *
        (critical ? balance.battle.criticalMultiplier : 1);
    const shields = covering(target);
    if (shields.length && rng.chance(balance.battle.minionCover)) {
      const shield = rng.pick(shields);
      const absorbed = Math.min(shield.hp, Math.max(1, Math.round(force)));
      shield.hp -= absorbed;
      target.minions = target.minions.filter(({ hp }) => hp > 0);
      return { amount: 0, critical, absorbed };
    }
    return { amount: hurt(target, force), critical, absorbed: 0 };
  }

  function addPoison(actor: Unit, target: Unit, stacks: number, potency = 1): string {
    if (target.passives.some((p) => p.poisonImmune)) return `${target.name}不受毒侵。`;
    const { poison } = target;
    const fresh = statOf(actor, 'attack') * balance.battle.poisonPerStack * potency * (1 + passiveSum(actor, 'poisonDamage'));
    // 毒性不同時依層數平均，普通攻擊附帶的毒不會沖淡練熟的毒
    poison.amount = (poison.amount * poison.stacks + fresh * stacks) / (poison.stacks + stacks);
    poison.stacks += stacks;
    return `${target.name}身中${target.poison.stacks}層毒。`;
  }

  function setModifier(target: Unit, modifier: Modifier): void {
    target.modifiers = target.modifiers.filter(
      (m) => m.source !== modifier.source || m.stat !== modifier.stat,
    );
    target.modifiers.push(modifier);
  }

  function subdue(target: Unit, status: ControlStatus, rounds: number): string {
    if (target.steady > 0) return `${target.name}不為所動。`;
    target.control = { name: STATUS_NAMES[status], turns: rounds };
    return `${target.name}陷入${STATUS_NAMES[status]}。`;
  }

  function summon(actor: Unit, id: string, count: number, potency = 1): string {
    const kind = byId(minions, id);
    const room = Math.min(count, minionCap(actor, kind) - countOf(actor, id));
    const inherit = (kind.inherit + minionBonus(actor, id, 'inherit')) * potency;
    const hp = Math.max(1, Math.round(actor.stats.hp * inherit));
    for (let i = 0; i < room; i++) actor.minions.push({ kind, hp, maxHp: hp, power: inherit, roundsLeft: kind.rounds ?? Infinity });
    return `${room}${kind.unit}${kind.name}應聲而至。`;
  }

  /** 異火附著在對方身上，每次命中都重新燃起 */
  function ignite(actor: Unit, target: Unit): string {
    const embers = actor.passives.flatMap(({ ember }) => ember ?? []);
    if (embers.length === 0) return '';
    const burning = target.dots.some(({ source }) => source === 'ember');
    target.dots = target.dots.filter(({ source }) => source !== 'ember');
    const power = embers.reduce((sum, ember) => sum + ember.power, 0);
    target.dots.push({
      source: 'ember', status: 'burn', amount: statOf(actor, 'attack') * power * (1 + passiveSum(actor, 'burn')),
      roundsLeft: Math.max(...embers.map(({ rounds }) => rounds)),
    });
    return burning ? '' : `異火附上${target.name}。`;
  }

  /** 攻擊落定之後：吸血、附毒，以及對方的反制 */
  function aftermath(actor: Unit, target: Unit, dealt: number, leech = 0): string {
    let note = '';
    const drained = Math.min(actor.stats.hp - actor.hp, Math.round(dealt * (leech + passiveSum(actor, 'leech'))));
    if (drained > 0) {
      actor.hp += drained;
      note += `${actor.name}吸取${drained}點氣血。`;
    }
    if (target.hp <= 0) return note;
    note += ignite(actor, target);
    const poison = passiveSum(actor, 'hitPoison');
    if (poison) note += addPoison(actor, target, poison);
    for (const { retaliate } of target.passives) {
      if (retaliate && !actor.control && rng.chance(retaliate.chance)) note += subdue(actor, retaliate.status, 1);
    }
    return note;
  }

  /** 神智迷亂時，這次攻擊可能打向自己；不論結果，迷亂都到此為止 */
  function strays(actor: Unit): boolean {
    const chance = actor.confused;
    actor.confused = 0;
    return chance > 0 && rng.chance(chance);
  }

  const shieldText = (absorbed: number) => (absorbed ? `召喚物擋下${absorbed}點。` : '');

  function applyEffect(actor: Unit, target: Unit, skill: Skill, effect: SkillEffect): string {
    switch (effect.type) {
      case 'damage':
      case 'detonate':
      case 'burst':
      case 'bloodCost':
        return ''; // 傷害與代價在 useSkill 先行結算
      case 'summon':
        return summon(actor, effect.minion, effect.count, effect.potency);
      case 'empower':
        actor.empowered = { value: effect.value, roundsLeft: effect.rounds };
        return '召喚物攻勢大盛。';
      case 'guard':
        actor.guarding = { value: effect.value, roundsLeft: effect.rounds };
        return `${actor.name}受到的傷害降低。`;
      case 'immune':
        actor.steady = effect.rounds;
        return `${actor.name}不受控制。`;
      case 'weaken':
        for (const stat of ['attack', 'defense', 'speed', 'spirit'] as const) {
          setModifier(target, { source: skill.id, stat, value: -effect.value, roundsLeft: effect.rounds });
        }
        return `${target.name}全屬性下降。`;
      case 'confuse':
        if (target.steady > 0) return `${target.name}不為所動。`;
        target.confused = effect.chance;
        return `${target.name}神智迷亂。`;
      case 'heal': {
        const healed = Math.min(
          actor.stats.hp - actor.hp,
          Math.round(actor.stats.hp * effect.ratio * (1 + passiveSum(actor, 'healing')) * vary(actor)),
        );
        actor.hp += healed;
        return `回復${healed}點氣血。`;
      }
      case 'dot':
        target.dots = target.dots.filter((dot) => dot.source !== skill.id);
        target.dots.push({
          source: skill.id, status: effect.status,
          amount: statOf(actor, 'attack') * effect.power * (1 + (effect.status === 'burn' ? passiveSum(actor, 'burn') : 0)), roundsLeft: effect.rounds,
        });
        return `${target.name}陷入${STATUS_NAMES[effect.status]}。`;
      case 'poison':
        return addPoison(actor, target, effect.stacks, effect.potency);
      case 'modifier': {
        const receiver = effect.target === 'self' ? actor : target;
        setModifier(receiver, { source: skill.id, stat: effect.stat, value: effect.value, roundsLeft: effect.rounds });
        return `${receiver.name}${STAT_NAMES[effect.stat]}${effect.value > 0 ? '提升' : '下降'}。`;
      }
      case 'control': {
        // 神識低於對方時，控制較容易被抵抗
        const chance = effect.contest && statOf(actor, 'spirit') > statOf(target, 'spirit')
          ? 1
          : Math.min(1, effect.chance + passiveSum(actor, 'control')) * Math.min(1, statOf(actor, 'spirit') / statOf(target, 'spirit'));
        if (!rng.chance(chance)) return effect.chance === 1 ? `${target.name}以神識抵抗。` : '';
        return subdue(target, effect.status, effect.rounds);
      }
      case 'seal': {
        const sealed = target.skills.find((s) => !target.seals.has(s.id));
        if (!sealed) return '';
        target.seals.set(sealed.id, effect.rounds);
        return `${target.name}的${sealed.name}被封住。`;
      }
      case 'initiative':
        actor.goesFirst = true;
        return `${actor.name}下回合必定先手。`;
      case 'cleanse':
        actor.dots = [];
        actor.poison = { stacks: 0, amount: 0 };
        actor.modifiers = actor.modifiers.filter((m) => m.value > 0);
        actor.seals.clear();
        actor.confused = 0;
        return '負面狀態一掃而空。';
      case 'ward':
        actor.wards = Math.min(balance.battle.maxWards, actor.wards + 1);
        return '下一次攻擊將由替身承受。';
      case 'freeCast':
        actor.freeCasts = effect.count;
        return `接下來${effect.count}門技法不耗靈力。`;
      case 'pursue':
        return ''; // 追擊在 useSkill 最後結算
    }
  }

  /** 無相魔宗的技法臨場決定屬性：隨機，或挑選剋制對方的一種 */
  function elementOf(skill: Skill, target: Unit): string {
    const mode = skill.effects.flatMap((e) => (e.type === 'damage' && e.element ? [e.element] : []))[0];
    if (!mode) return skill.element;
    const five = elements.filter((e) => !e.special);
    if (mode === 'random') return rng.pick(five).id;
    return five.reduce((best, e) => (elementMultiplier(e.id, target.elements) > elementMultiplier(best.id, target.elements) ? e : best)).id;
  }

  /** 替身擋下整次攻擊後碎裂 */
  function blocked(actor: Unit, target: Unit, name: string, action: BattleAction): boolean {
    if (target.wards === 0) return false;
    target.wards -= 1;
    say(actor.side, action, `${actor.name}以${name}攻來，護身靈光為${target.name}擋下這一擊，應聲碎裂。`);
    return true;
  }

  /** 御劍追擊：攻擊之後再補一劍，追擊本身不會再觸發追擊 */
  function pursue(actor: Unit, target: Unit, certain = false): void {
    if (target.hp <= 0) return;
    const chance = passiveSum(actor, 'pursuit');
    if (!certain && (chance <= 0 || !rng.chance(chance))) return;
    const { amount, critical, absorbed } = strike(actor, target, balance.battle.pursuitPower, 'sword');
    const drained = Math.min(actor.stats.hp - actor.hp, Math.round(amount * (passiveSum(actor, 'leech') + passiveSum(actor, 'pursuitLeech'))));
    actor.hp += drained;
    say(actor.side, { type: 'attack', critical }, `${actor.name}御劍追擊${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}${drained ? `${actor.name}吸取${drained}點氣血。` : ''}`, { target: target.side, amount });
  }

  const costOf = (actor: Unit, skill: Skill) => (actor.freeCasts > 0 ? 0 : Math.round(actor.stats.qi * skill.qiCost * (1 - passiveSum(actor, 'thrift'))));

  function useSkill(actor: Unit, target: Unit, skill: Skill): void {
    actor.qi -= costOf(actor, skill);
    if (skill !== actor.innate?.skill) actor.freeCasts = Math.max(0, actor.freeCasts - 1);
    const cooldown = Math.max(0, skill.cooldown - Math.floor(passiveSum(actor, 'haste')));
    actor.cooldowns.set(skill.id, cooldown + 1);
    const offensive = skill.effects.some(isAttack);
    for (const effect of skill.effects) {
      if (effect.type === 'bloodCost') actor.hp = Math.max(1, actor.hp - Math.round(actor.stats.hp * effect.ratio));
    }
    const stray = offensive && strays(actor);
    if (stray) target = actor;
    if (offensive && !stray && blocked(actor, target, skill.name, { type: 'skill', skillId: skill.id, hits: 0, critical: false })) return;
    const element = elementOf(skill, target);
    const extra = ((skill.originalCooldown ?? skill.cooldown) >= balance.battle.heavyCooldown ? passiveSum(actor, 'heavySkill') : 0) +
      (actor.lastElement && actor.lastElement !== element ? passiveSum(actor, 'alternate') : 0);
    if (offensive) actor.lastElement = element;
    let total = 0;
    let hits = 0;
    let critical = false;
    let absorbed = 0;
    let leech = 0;
    let pursuits = 1;
    const land = (result: Strike) => {
      total += result.amount;
      absorbed += result.absorbed;
      critical ||= result.critical;
      hits += 1;
    };
    for (const effect of skill.effects) {
      if (effect.type === 'detonate' && target.poison.stacks > 0) {
        land(strike(actor, target, effect.power * target.poison.stacks, element, extra));
        target.poison.stacks = Math.ceil(target.poison.stacks / 2);
      }
      if (effect.type === 'burst') {
        const victim = covering(actor).reduce((best, m) => ((effect.basis === 'hp' ? m.hp > best.hp : m.hp < best.hp) ? m : best));
        actor.minions = actor.minions.filter((m) => m !== victim);
        const force = (effect.basis === 'hp' ? victim.hp : victim.maxHp) * effect.ratio * vary(actor);
        land({ amount: hurt(target, force), critical: false, absorbed: 0 });
      }
      if (effect.type !== 'damage') continue;
      leech += effect.leech ?? 0;
      const power = effect.power * (1 + (effect.lastStand ?? 0) * missing(actor)) + ((effect.bodyPower ?? 0) * actor.stats.hp + (effect.defensePower ?? 0) * statOf(actor, 'defense')) / actor.stats.attack;
      const extraHit = effect.hits > 1 && rng.chance(passiveSum(actor, 'extraHit')) ? 1 : 0;
      for (let i = 0; i < effect.hits + extraHit && target.hp > 0; i++) {
        land(strike(actor, target, power, element, extra, effect.ignoreDefense, effect.sense));
      }
      if (effect.pursueEach) pursuits = effect.hits;
      const drain = effect.sense ? passiveSum(actor, 'soulDrain') : 0;
      if (drain && !stray) {
        const before = target.modifiers.find((m) => m.source === 'soulDrain')?.value ?? 0;
        setModifier(target, { source: 'soulDrain', stat: 'spirit', value: Math.max(-balance.battle.maxSoulDrain, before - drain), roundsLeft: 3 });
      }
    }
    const multiplier = elementMultiplier(element, target.elements);
    const chosen = element === skill.element ? '' : `，化為${elementName(element)}行`;
    const parts = [`${actor.name}施展${skill.name}${chosen}${stray ? '，卻打向了自己' : ''}`];
    if (hits > 0) {
      const relation = multiplier > 1.05 ? '，五行相剋' : multiplier < 0.95 ? '，五行受制' : '';
      parts.push(`${hits > 1 ? `，連擊${hits}次` : ''}${relation}${critical ? '，正中要害' : ''}，造成${total}點傷害`);
    }
    const lasting = target.hp > 0 && !stray
      ? skill.effects.map((effect) => applyEffect(actor, target, skill, effect)).join('')
      : '';
    const notes = shieldText(absorbed) + lasting + (offensive && !stray ? aftermath(actor, target, total, leech) : '');
    say(actor.side, { type: 'skill', skillId: skill.id, hits, critical }, `${parts.join('')}。${notes}`, hits > 0 ? { target: target.side, amount: total } : undefined);
    if (!offensive || stray) return;
    for (let i = 0; i < pursuits; i++) pursue(actor, target, skill.effects.some((effect) => effect.type === 'pursue'));
  }

  function normalAttack(actor: Unit, target: Unit): void {
    const stray = strays(actor);
    if (stray) {
      const { amount, critical } = strike(actor, actor, 1, null);
      say(actor.side, { type: 'attack', critical }, `${actor.name}神智迷亂，${actor.attackName}打在自己身上，造成${amount}點傷害。`, { target: actor.side, amount });
      return;
    }
    if (blocked(actor, target, actor.attackName, { type: 'attack', critical: false })) return;
    const { amount: damage, critical, absorbed } = strike(actor, target, 1, null);
    let note = shieldText(absorbed);
    if (target.hp > 0) {
      for (const { attackPoison } of actor.passives) if (attackPoison) note += addPoison(actor, target, attackPoison);
      const slows = actor.passives.flatMap(({ attackSlow }) => attackSlow ?? []);
      if (slows.length) {
        const value = slows.reduce((sum, slow) => sum + slow.value, 0);
        setModifier(target, { source: 'attackSlow', stat: 'speed', value, roundsLeft: Math.max(...slows.map(({ rounds }) => rounds)) });
        note += `${target.name}動作遲緩。`;
      }
    }
    note += aftermath(actor, target, damage);
    say(actor.side, { type: 'attack', critical }, `${actor.name}以${actor.attackName}攻擊${critical ? '，正中要害' : ''}，造成${damage}點傷害。${note}`, { target: target.side, amount: damage });
    pursue(actor, target);
  }

  /** 劍陣隨主人出手，主人受制時也不會停；每回合多一柄劍 */
  function formationActs(actor: Unit): void {
    const { formation } = actor;
    if (!formation) return;
    const target = opponent(actor);
    const { rule, blades } = formation;
    const { amount, critical, absorbed } = strike(actor, target, rule.power * blades, 'sword');
    formation.blades = Math.min(rule.max, blades + 1);
    say(actor.side, { type: 'formation', blades }, `${rule.name}轉動，${blades}道劍光齊落${critical ? '，正中要害' : ''}，造成${amount}點傷害。${shieldText(absorbed)}`, { target: target.side, amount });
  }

  /** 召喚物跟在主人之後出手，同一種合成一行 */
  function minionsAct(actor: Unit): void {
    const target = opponent(actor);
    for (const kind of new Set(actor.minions.map((m) => m.kind))) {
      if (over()) return;
      const group = actor.minions.filter((m) => m.kind === kind);
      const boost = kind.ethereal ? 1 : 1 + actor.empowered.value;
      let total = 0;
      let absorbed = 0;
      for (const { power } of group) {
        if (over()) break;
        const result = strike(actor, target, power * boost, null, 0, 0, kind.sense);
        total += result.amount;
        absorbed += result.absorbed;
      }
      if (kind.dread && target.hp > 0) setModifier(target, { source: kind.id, stat: 'attack', value: -kind.dread, roundsLeft: 2 });
      const mended = Math.min(actor.stats.hp - actor.hp, Math.round(actor.stats.hp * (kind.mend ?? 0) * group.length));
      actor.hp += mended;
      say(actor.side, { type: 'minion', minion: kind.id }, `${actor.name}的${kind.name}${kind.attackText}，造成${total}點傷害。${shieldText(absorbed)}${mended ? `${actor.name}回復${mended}點氣血。` : ''}`, { target: target.side, amount: total });
    }
  }

  function takeTurn(actor: Unit): void {
    if (actor.control) {
      say(actor.side, { type: 'disabled' }, `${actor.name}因${actor.control.name}無法行動。`);
      actor.control.turns -= 1;
      if (actor.control.turns <= 0) actor.control = null;
      return;
    }
    const target = opponent(actor);
    const { innate } = actor;
    if (innate && !actor.innateUsed && (innate.when === 'opening' || actor.hp <= actor.stats.hp * physiqueRules.desperateRatio)) {
      // 神通不佔出手機會
      actor.innateUsed = true;
      useSkill(actor, target, innate.skill);
      if (over()) return;
    }
    const skill = actor.skills.find(
      (s) =>
        !actor.cooldowns.has(s.id) && !actor.seals.has(s.id) &&
        actor.qi >= costOf(actor, s) && worthCasting(actor, target, s),
    );
    if (skill) useSkill(actor, target, skill);
    else normalAttack(actor, target);
  }

  function tick(counter: Map<string, number>): void {
    for (const [id, left] of counter) {
      if (left <= 1) counter.delete(id);
      else counter.set(id, left - 1);
    }
  }

  function endRound(unit: Unit): void {
    for (const dot of unit.dots) {
      if (over()) return;
      const amount = hurt(unit, dot.amount);
      say(null, { type: 'ailment', status: dot.status }, `${unit.name}受${STATUS_NAMES[dot.status]}侵蝕，損失${amount}點氣血。`, { target: unit.side, amount });
      dot.roundsLeft -= 1;
    }
    if (over()) return;
    if (unit.poison.stacks > 0) {
      const amount = hurt(unit, unit.poison.stacks * unit.poison.amount);
      say(null, { type: 'ailment', status: 'poison' }, `${unit.name}體內${unit.poison.stacks}層毒發作，損失${amount}點氣血。`, { target: unit.side, amount });
      if (over()) return;
    }
    const regen = unit.passives.reduce((sum, passive) => sum + (passive.regen ?? 0), 0);
    const healed = Math.min(unit.stats.hp - unit.hp, Math.round(unit.stats.hp * regen));
    if (healed > 0) {
      unit.hp += healed;
      say(null, { type: 'recover', side: unit.side }, `${unit.name}調勻氣息，回復${healed}點氣血。`);
    }
    unit.dots = unit.dots.filter((dot) => dot.roundsLeft > 0);
    unit.modifiers = unit.modifiers.filter((modifier) => (modifier.roundsLeft -= 1) > 0);
    for (const timed of [unit.empowered, unit.guarding]) {
      timed.roundsLeft -= 1;
      if (timed.roundsLeft <= 0) timed.value = 0;
    }
    unit.steady = Math.max(0, unit.steady - 1);
    unit.minions = unit.minions.filter((minion) => (minion.roundsLeft -= 1) > 0);
    reform(unit);
    tick(unit.cooldowns);
    tick(unit.seals);
  }

  /** 常伴的召喚物倒下後，隔幾回合重新凝聚 */
  function reform(unit: Unit): void {
    for (const { companion } of unit.passives) {
      if (!companion || countOf(unit, companion) > 0) continue;
      const kind = byId(minions, companion);
      unit.reforming = (unit.reforming || (kind.reform ?? Infinity) + 1) - 1;
      if (unit.reforming > 0) continue;
      summon(unit, companion, 1);
      say(null, { type: 'recover', side: unit.side }, `${unit.name}的${kind.name}重新凝聚。`);
    }
  }

  function turnOrder(): Unit[] {
    const forced = [player, enemy].filter((unit) => unit.goesFirst);
    player.goesFirst = false;
    enemy.goesFirst = false;
    const only = forced.length === 1 ? forced[0] : undefined;
    if (only) return [only, opponent(only)];
    const difference = statOf(player, 'speed') - statOf(enemy, 'speed');
    const playerFirst = difference === 0 ? rng.chance(0.5) : difference > 0;
    return playerFirst ? [player, enemy] : [enemy, player];
  }

  for (const unit of [player, enemy]) for (const { companion } of unit.passives) if (companion) summon(unit, companion, 1);
  const opening = scene();

  while (!over() && rounds.length < balance.battle.maxRounds) {
    lines = [];
    rounds.push({ number: rounds.length + 1, lines });
    const order = turnOrder();
    order.forEach((unit, index) => { unit.leading = index === 0; });
    for (const unit of order) {
      if (!over()) takeTurn(unit);
      if (!over()) formationActs(unit);
      if (!over()) minionsAct(unit);
    }
    for (const unit of order) if (!over()) endRound(unit);
  }

  const timeout = !over();
  const playerWins = timeout
    ? player.hp / player.stats.hp > enemy.hp / enemy.stats.hp
    : player.hp > 0;
  return {
    opening, rounds, timeout, winner: playerWins ? 'player' : 'enemy',
    maxHp: { player: player.stats.hp, enemy: enemy.stats.hp },
    maxQi: { player: player.stats.qi, enemy: enemy.stats.qi },
  };
}
