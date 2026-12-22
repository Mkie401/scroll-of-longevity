import { balance, byId, elements, type Passive, type Skill, type SkillEffect } from './data';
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
}

/** 這一行發生的事，供畫面決定動作與特效 */
export type BattleAction =
  | { type: 'attack'; critical: boolean }
  | { type: 'skill'; skillId: string; hits: number; critical: boolean }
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
}

export interface BattleRound {
  number: number;
  lines: BattleLine[];
}

export interface BattleReport {
  rounds: BattleRound[];
  maxHp: Record<Side, number>;
  maxQi: Record<Side, number>;
  winner: Side;
  /** 到達回合上限，以剩餘氣血比例判定 */
  timeout: boolean;
}

interface Strike { amount: number; critical: boolean }
interface Modifier { source: string; stat: CombatId; value: number; roundsLeft: number }
interface Dot { source: string; status: 'burn' | 'chill'; amount: number; roundsLeft: number }

interface Unit extends Fighter {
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
  /** 臨場發揮，整場固定的傷害倍率 */
  form: number;
}

export const STATUS_NAMES = {
  burn: '灼燒', chill: '寒氣', stun: '暈眩', petrify: '石化', freeze: '凍結',
} as const;

export const STAT_NAMES: Record<CombatId, string> = {
  hp: '氣血', qi: '靈力', attack: '攻擊', defense: '防禦', speed: '速度', spirit: '神識',
};

/** 五行相剋倍率。守方有多種靈根時取平均，特殊靈根不參與相剋。 */
export function elementMultiplier(attack: string | null, defender: string[]): number {
  if (!attack || defender.length === 0) return 1;
  const attacker = byId(elements, attack);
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

function createUnit(side: Side, fighter: Fighter, opponentRealm: number, rng: Rng): Unit {
  const gap = Math.max(0, opponentRealm - fighter.realm);
  const suppression = (1 - balance.battle.realmSuppression) ** gap;
  const stats = { ...fighter.stats };
  for (const id of Object.keys(stats) as CombatId[]) {
    const bonus = fighter.passives.reduce((sum, passive) => sum + (passive.stats?.[id] ?? 0), 0);
    stats[id] = Math.max(1, Math.round(stats[id] * (1 + bonus) * suppression));
  }
  return {
    ...fighter, side, stats, hp: stats.hp, qi: stats.qi,
    cooldowns: new Map(), seals: new Map(), modifiers: [], dots: [],
    poison: { stacks: 0, amount: 0 }, control: null, goesFirst: false,
    form: rng.vary(balance.battle.formVariance, luckBias(fighter)),
  };
}

function statOf(unit: Unit, stat: CombatId): number {
  const bonus = unit.modifiers.reduce((sum, m) => sum + (m.stat === stat ? m.value : 0), 0);
  return unit.stats[stat] * Math.max(0.1, 1 + bonus);
}

/** 模擬整場戰鬥。純函式，只透過 rng 取得隨機性。 */
export function simulateBattle(playerInfo: Fighter, enemyInfo: Fighter, rng: Rng): BattleReport {
  const player = createUnit('player', playerInfo, enemyInfo.realm, rng);
  const enemy = createUnit('enemy', enemyInfo, playerInfo.realm, rng);
  const rounds: BattleRound[] = [];
  let lines: BattleLine[] = [];

  const say = (side: Side | null, action: BattleAction, text: string, hit?: BattleLine['hit']) =>
    lines.push({
      side, action, text, hit,
      hp: { player: player.hp, enemy: enemy.hp },
      qi: { player: player.qi, enemy: enemy.qi },
    });
  const opponent = (unit: Unit) => (unit === player ? enemy : player);
  const over = () => player.hp <= 0 || enemy.hp <= 0;
  const vary = (unit: Unit) => rng.vary(balance.battle.variance, luckBias(unit));

  function hurt(target: Unit, amount: number): number {
    const dealt = Math.min(target.hp, Math.max(1, Math.round(amount)));
    target.hp -= dealt;
    return dealt;
  }

  function strike(actor: Unit, target: Unit, power: number, element: string | null): Strike {
    const attack = statOf(actor, 'attack');
    const defense = statOf(target, 'defense');
    const bonus = element
      ? actor.passives.reduce((sum, p) => sum + (p.elementDamage?.[element] ?? 0), 0)
      : 0;
    // 攻防相等時減傷一半；攻防同比成長時，各境界的戰鬥長度維持一致
    const critical = rng.chance(balance.battle.criticalChance);
    const amount = hurt(
      target,
      attack * power * (attack / (attack + defense)) * (1 + bonus) *
        elementMultiplier(element, target.elements) * vary(actor) * actor.form *
        (critical ? balance.battle.criticalMultiplier : 1),
    );
    return { amount, critical };
  }

  function addPoison(actor: Unit, target: Unit, stacks: number): string {
    if (target.passives.some((p) => p.poisonImmune)) return `${target.name}不受毒侵。`;
    target.poison.stacks += stacks;
    target.poison.amount = statOf(actor, 'attack') * balance.battle.poisonPerStack;
    return `${target.name}身中${target.poison.stacks}層毒。`;
  }

  function setModifier(target: Unit, modifier: Modifier): void {
    target.modifiers = target.modifiers.filter(
      (m) => m.source !== modifier.source || m.stat !== modifier.stat,
    );
    target.modifiers.push(modifier);
  }

  function applyEffect(actor: Unit, target: Unit, skill: Skill, effect: SkillEffect): string {
    switch (effect.type) {
      case 'damage':
        return ''; // 傷害在 useSkill 先行結算
      case 'heal': {
        const healed = Math.min(
          actor.stats.hp - actor.hp,
          Math.round(actor.stats.hp * effect.ratio * vary(actor)),
        );
        actor.hp += healed;
        return `回復${healed}點氣血。`;
      }
      case 'dot':
        target.dots = target.dots.filter((dot) => dot.source !== skill.id);
        target.dots.push({
          source: skill.id, status: effect.status,
          amount: statOf(actor, 'attack') * effect.power, roundsLeft: effect.rounds,
        });
        return `${target.name}陷入${STATUS_NAMES[effect.status]}。`;
      case 'poison':
        return addPoison(actor, target, effect.stacks);
      case 'modifier': {
        const receiver = effect.target === 'self' ? actor : target;
        setModifier(receiver, { source: skill.id, stat: effect.stat, value: effect.value, roundsLeft: effect.rounds });
        return `${receiver.name}${STAT_NAMES[effect.stat]}${effect.value > 0 ? '提升' : '下降'}。`;
      }
      case 'control': {
        // 神識低於對方時，控制較容易被抵抗
        const chance = effect.chance * Math.min(1, statOf(actor, 'spirit') / statOf(target, 'spirit'));
        if (!rng.chance(chance)) return effect.chance === 1 ? `${target.name}以神識抵抗。` : '';
        target.control = { name: STATUS_NAMES[effect.status], turns: effect.rounds };
        return `${target.name}陷入${STATUS_NAMES[effect.status]}。`;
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
    }
  }

  function useSkill(actor: Unit, target: Unit, skill: Skill): void {
    actor.qi -= Math.round(actor.stats.qi * skill.qiCost);
    actor.cooldowns.set(skill.id, skill.cooldown + 1);
    let total = 0;
    let hits = 0;
    let critical = false;
    for (const effect of skill.effects) {
      if (effect.type !== 'damage') continue;
      for (let i = 0; i < effect.hits && target.hp > 0; i++) {
        const result = strike(actor, target, effect.power, skill.element);
        total += result.amount;
        critical ||= result.critical;
        hits += 1;
      }
    }
    const multiplier = elementMultiplier(skill.element, target.elements);
    const parts = [`${actor.name}施展${skill.name}`];
    if (hits > 0) {
      const relation = multiplier > 1.05 ? '，五行相剋' : multiplier < 0.95 ? '，五行受制' : '';
      parts.push(`${hits > 1 ? `，連擊${hits}次` : ''}${relation}${critical ? '，正中要害' : ''}，造成${total}點傷害`);
    }
    const notes = target.hp > 0
      ? skill.effects.map((effect) => applyEffect(actor, target, skill, effect)).join('')
      : '';
    say(actor.side, { type: 'skill', skillId: skill.id, hits, critical }, `${parts.join('')}。${notes}`, hits > 0 ? { target: target.side, amount: total } : undefined);
  }

  function normalAttack(actor: Unit, target: Unit): void {
    const { amount: damage, critical } = strike(actor, target, 1, null);
    let note = '';
    if (target.hp > 0) {
      for (const { attackPoison, attackSlow } of actor.passives) {
        if (attackPoison) note += addPoison(actor, target, attackPoison);
        if (attackSlow) {
          setModifier(target, { source: 'attackSlow', stat: 'speed', value: attackSlow.value, roundsLeft: attackSlow.rounds });
          note += `${target.name}動作遲緩。`;
        }
      }
    }
    say(actor.side, { type: 'attack', critical }, `${actor.name}以${actor.attackName}攻擊${critical ? '，正中要害' : ''}，造成${damage}點傷害。${note}`, { target: target.side, amount: damage });
  }

  function takeTurn(actor: Unit): void {
    if (actor.control) {
      say(actor.side, { type: 'disabled' }, `${actor.name}因${actor.control.name}無法行動。`);
      actor.control.turns -= 1;
      if (actor.control.turns <= 0) actor.control = null;
      return;
    }
    const target = opponent(actor);
    const skill = actor.skills.find(
      (s) =>
        !actor.cooldowns.has(s.id) && !actor.seals.has(s.id) &&
        actor.qi >= Math.round(actor.stats.qi * s.qiCost),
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
    tick(unit.cooldowns);
    tick(unit.seals);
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

  while (!over() && rounds.length < balance.battle.maxRounds) {
    lines = [];
    rounds.push({ number: rounds.length + 1, lines });
    const order = turnOrder();
    for (const unit of order) if (!over()) takeTurn(unit);
    for (const unit of order) if (!over()) endRound(unit);
  }

  const timeout = !over();
  const playerWins = timeout
    ? player.hp / player.stats.hp > enemy.hp / enemy.stats.hp
    : player.hp > 0;
  return {
    rounds, timeout, winner: playerWins ? 'player' : 'enemy',
    maxHp: { player: player.stats.hp, enemy: enemy.stats.hp },
    maxQi: { player: player.stats.qi, enemy: enemy.stats.qi },
  };
}
