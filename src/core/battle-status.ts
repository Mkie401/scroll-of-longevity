import type { ArrayRule, ArrayState } from './formation-rules';
import type { Unit } from './battle';
import { STEADY_TIER } from './body-rules';
import { STAT_NAMES } from './gear';
import type { SignatureRule } from './signature-rules';
import type { CombatId } from './types';
import { percent, signedPercent as signed } from './numbers';

/** 顯示在靈力條下方的一個狀態 */
export interface BattleStatus {
  id: string;
  /** 對承受者有利 */
  good: boolean;
  name: string;
  detail: string;
  /** 剩餘回合；次數型或整場有效的狀態沒有 */
  rounds?: number;
  /** 層數、次數或劍數 */
  count?: number;
}

export const STATUS_NAMES = {
  burn: '灼燒', chill: '寒氣', stun: '暈眩', petrify: '石化', freeze: '凍結', paralyze: '麻痺', charm: '魅惑',
} as const;

/** 暈眩、石化等控制，以各自的名稱為 id */
const controlId = (name?: string): string =>
  Object.entries(STATUS_NAMES).find(([, label]) => label === name)?.[0] ?? 'stun';

/** 一次影響這麼多項屬性時合併顯示 */
const ALL_STATS = 4;

/** 同一項屬性的增與減各自加總；全屬性的削弱合併成一個 */
function modifierStatuses({ modifiers }: Unit): BattleStatus[] {
  if (modifiers.length === 0) return [];
  const statuses: BattleStatus[] = [];
  const sources = new Map<string, Unit['modifiers']>();
  for (const modifier of modifiers) sources.set(modifier.source, [...(sources.get(modifier.source) ?? []), modifier]);
  const byStat = new Map<string, { stat: CombatId; value: number; rounds: number }>();
  for (const [source, group] of sources) {
    const { value, roundsLeft } = group[0]!;
    if (group.length >= ALL_STATS) {
      statuses.push({ id: `all:${source}`, good: value > 0, name: `全屬性 ${signed(value)}`, detail: '攻擊、防禦、速度與神識都受影響', rounds: roundsLeft });
      continue;
    }
    for (const { stat, value: change, roundsLeft: rounds } of group) {
      const key = `${stat}:${change > 0 ? 'up' : 'down'}`;
      const sum = byStat.get(key);
      byStat.set(key, { stat, value: (sum?.value ?? 0) + change, rounds: Math.max(sum?.rounds ?? 0, rounds) });
    }
  }
  for (const [id, { stat, value, rounds }] of byStat) {
    statuses.push({ id, good: value > 0, name: `${STAT_NAMES[stat]} ${signed(value)}`, detail: `${STAT_NAMES[stat]}${value > 0 ? '提升' : '下降'}`, rounds });
  }
  return statuses;
}

function dotStatuses({ dots }: Unit): BattleStatus[] {
  if (dots.length === 0) return [];
  return (['burn', 'chill'] as const).flatMap((status) => {
    const active = dots.filter((dot) => dot.status === status && dot.roundsLeft > 0);
    if (active.length === 0) return [];
    const total = active.reduce((sum, { amount }) => sum + amount, 0);
    return [{
      id: status, good: false, name: STATUS_NAMES[status],
      detail: `每回合結束損失約 ${Math.max(1, Math.round(total))} 點氣血`, rounds: Math.max(...active.map(({ roundsLeft }) => roundsLeft)),
      ...(active.length > 1 && { count: active.length }),
    }];
  });
}

/** 氣血低到觸發「向死而生」時的加成 */
export const defianceOf = ({ hp, stats, passives }: Unit, key: 'damage' | 'spirit'): number =>
  passives.reduce((sum, { defiance }) => sum + (defiance && hp < stats.hp * defiance.below ? defiance[key] ?? 0 : 0), 0);

/** 不朽道軀疊加的防禦與回復效果 */
export const ascendBonus = ({ ascension, passives }: Unit): number =>
  ascension * passives.reduce((sum, { ascend }) => sum + (ascend?.step ?? 0), 0);

const COUNTED: Partial<Record<ArrayRule['type'], string>> = {
  halberds: '金戈', flood: '水位', suns: '烈日', peaks: '壓山', scars: '劍痕', storm: '雷雲', crucible: '爐中', tombs: '劍塚', ghosts: '附魂', threads: '情絲',
};
const countOfArray = ({ type }: ArrayRule, { count, pool }: ArrayState): number => (type === 'sea' ? Math.round(pool) : COUNTED[type] ? count : 0);
/** 陣法的名字，後面跟著目前累積了多少 */
function arrayLabel(rule: ArrayRule, state: ArrayState): string {
  const count = countOfArray(rule, state);
  return count ? `${rule.name}．${rule.type === 'sea' ? '血海' : COUNTED[rule.type]} ${count}` : rule.name;
}

/** 此刻身上所有的增益與減益，增益在前；murk 是落在他身上的蝕靈煞氣 */
export function statusesOf(unit: Unit, murk?: { drain: number; thin: number }): BattleStatus[] {
  const { control, poison, confused, seals, wards, freeCasts, empowered, guarding, steady, goesFirst, formation, passives, rebirths, skills, shield, sanctity, nullify, ascension, thrifty, hasty, composed, uphill, thorns, exposed, renewing, momentum, forbidden, reprisal, history, mirrored, emptySlots, hexagram, foreseen, debts, qi, stats, asked, asking } = unit;
  const list: BattleStatus[] = [...modifierStatuses(unit), ...dotStatuses(unit)];
  // 每一行戰報都要拍一次快照，沒有的狀態不組字
  const add = (active: unknown, status: () => BattleStatus) => {
    if (active) list.push(status());
  };
  add(formation, () => ({ id: 'formation', good: true, name: `${formation?.rule.name}．${formation?.blades}劍`, detail: '每回合隨你出手，劍數逐回合增加', count: formation?.blades }));
  const [rebirth] = rebirths;
  add(rebirth, () => ({ id: 'undying', good: true, name: rebirths.length > 1 ? `生機不絕 x${rebirths.length}` : '生機不絕', detail: `氣血耗盡時重生一次，回復 ${percent(rebirth!.ratio)} 氣血` }));
  add(shield.amount, () => ({ id: 'shield', good: true, name: shield.reflect ? '劍氣護盾' : '靈力護盾', detail: `還能承受 ${shield.amount} 點傷害${shield.reflect ? '，被擊破時反擊一次' : ''}`, count: shield.amount }));
  add(sanctity, () => ({ id: 'sanctity', good: true, name: '道心清明', detail: '免疫一切負面狀態', rounds: sanctity }));
  add(nullify?.wait === 0, () => ({ id: 'nullify', good: true, name: '萬法不侵', detail: '化去下一次敵方技法的傷害' }));
  add(ascension, () => ({ id: 'ascend', good: true, name: `不朽 x${ascension}`, detail: `防禦與回復效果 +${percent(ascendBonus(unit))}`, count: ascension }));
  const [damage, spirit] = [defianceOf(unit, 'damage'), defianceOf(unit, 'spirit')];
  add(damage || spirit, () => ({
    id: 'defiance', good: true, name: '向死而生', detail: [damage && `所有傷害 ${signed(damage)}`, spirit && `神識 ${signed(spirit)}`].filter(Boolean).join('，'),
  }));
  add(guarding.value, () => ({ id: 'guard', good: true, name: `減傷 ${percent(guarding.value)}`, detail: '受到的攻擊傷害降低', rounds: guarding.roundsLeft }));
  add(thrifty.value, () => ({ id: 'thrift', good: true, name: `耗靈 -${percent(thrifty.value)}`, detail: '技法所耗的靈力減少', rounds: thrifty.roundsLeft }));
  add(hasty.value, () => ({ id: 'hasty', good: true, name: '催法', detail: `技法冷卻 -${hasty.value} 回合，至少 1 回合`, rounds: hasty.roundsLeft }));
  add(composed, () => ({ id: 'composed', good: true, name: '定念', detail: '免去下一次控制或迷亂' }));
  add(uphill, () => ({ id: 'uphill', good: true, name: `逆壓 x${uphill}`, detail: `對手高出 ${uphill} 個小階段，傷害與減傷都因此提高，也不受境界壓制`, count: uphill }));
  add(wards, () => ({ id: 'ward', good: true, name: wards > 1 ? `護身 x${wards}` : '護身', detail: `抵擋接下來 ${wards} 次攻擊${reprisal ? '，擋下時反擊' : ''}`, count: wards }));
  add(thorns.value, () => ({ id: 'thorns', good: true, name: '反震', detail: `受擊時反彈自身防禦 ${percent(thorns.value)} 的傷害`, rounds: thorns.roundsLeft }));
  add(renewing.value, () => ({ id: 'renew', good: true, name: '生機', detail: `每回合結束回復 ${percent(renewing.value)} 氣血`, rounds: renewing.roundsLeft }));
  const { edge: rule, scale } = { edge: passives.find(({ edge }) => edge)?.edge, scale: passives.find((passive) => passive.scale)?.scale };
  add(rule && unit.edge, () => ({ id: 'edge', good: true, name: unit.edge >= rule!.need ? '劍意已滿' : `劍意 x${unit.edge}`, detail: unit.edge >= rule!.need ? '下一次攻擊技法必定暴擊' : `存滿 ${rule!.need} 分後，下一次攻擊技法必定暴擊`, count: unit.edge }));
  add(scale && unit.scales, () => ({ id: 'scale', good: true, name: `護心鱗 x${unit.scales}`, detail: `單次攻擊超過氣血上限 ${percent(scale!.above)} 的部分減去 ${percent(scale!.cut)}`, count: unit.scales }));
  add(passives.some(({ rebuke }) => rebuke) && !unit.rebuked, () => ({ id: 'rebuke', good: true, name: '鎮魂', detail: '免去第一次控制或封技，並封住對手一門技法' }));
  add(momentum, () => ({ id: 'momentum', good: true, name: '蓄勢', detail: `下一門造成傷害的技法威力 ${signed(momentum!.power)}、無視 ${percent(momentum!.ignoreDefense)} 防禦、不耗靈力${momentum!.critical ? '，必定暴擊' : ''}` }));
  const [ledger, heads, crush, undo] = (['ledger', 'heads', 'crush', 'undo'] as const).map((key) => passives.find((passive) => passive[key])?.[key]) as [Unit['passives'][0]['ledger'], Unit['passives'][0]['heads'], Unit['passives'][0]['crush'], Unit['passives'][0]['undo']];
  const now = history.length;
  add(ledger && now <= ledger.rounds * 2, () => ({ id: 'ledger', good: true, name: now <= ledger!.rounds ? '記帳' : '還帳', detail: now <= ledger!.rounds ? `受的傷都記在帳上，第${ledger!.rounds + 1}回合起逐筆奉還 ${percent(ledger!.ratio)}` : `每回合奉還一筆，還剩 ${ledger!.rounds * 2 - now + 1} 筆` }));
  add(heads?.lose || unit.severed, () => ({ id: 'heads', good: true, name: heads!.lose ? `九首 x${heads!.count - unit.severed}` : `九首 x${unit.severed}`, detail: `速度 ${signed(unit.severed * heads!.speed)}，技法冷卻少 ${Math.floor(unit.severed / heads!.every)} 回合`, count: heads!.lose ? heads!.count - unit.severed : unit.severed }));
  add(crush && now <= crush.at, () => ({ id: 'crush', good: true, name: '負天', detail: crush!.ratio ? `第${crush!.at}回合結束時，奪去對手剩餘氣血的 ${percent(crush!.ratio)}` : '翻過身來，對手便當場落敗', rounds: crush!.at - Math.max(1, now) + 1 }));
  add(undo && unit.undone < undo.times, () => ({ id: 'undo', good: true, name: `悔棋 x${undo!.times - unit.undone}`, detail: `回合結束時氣血低於 ${percent(undo!.under)}，雙方退回${undo!.rounds}回合前`, count: undo!.times - unit.undone }));
  add(unit.standing === 'risen', () => ({ id: 'risen', good: true, name: '半步', detail: '只剩一口氣，出完最後一招才會倒下' }));
  add(asked, () => ({ id: 'asked', good: true, name: '問天未答', detail: `下一次出手是重擊「${asking!.answer.name}」，不耗靈力` }));
  const { guise, dream, warden, dimmed } = unit;
  add(guise === 'phantom', () => ({ id: 'phantom', good: true, name: '幻影', detail: `打向他的攻擊有 ${percent(warden!.phantom!.elude)} 會落空，下一次現形才是真身` }));
  add(guise === 'bared', () => ({ id: 'bared', good: false, name: '真身', detail: `受到的攻擊傷害 ${signed(warden!.phantom!.bare)}` }));
  add(dream === 'asleep', () => ({ id: 'slumber', good: true, name: '沉睡', detail: `不會出手，受到的攻擊傷害 -${percent(warden!.slumber!.guard)}。失去 ${percent(warden!.slumber!.stir)} 氣血就會驚醒`, rounds: Math.max(1, warden!.slumber!.rounds - Math.max(1, now) + 1) }));
  add(dream === 'waking', () => ({ id: 'waking', good: true, name: '夢醒', detail: `下一次出手是重擊「${warden!.slumber!.blow.name}」，不耗靈力` }));
  add(dimmed, () => ({ id: 'dimmed', good: false, name: '燈滅', detail: `這回合的攻擊有 ${percent(dimmed)} 會落空，以神識施展的不受影響`, rounds: 1 }));
  add(murk, () => ({ id: 'murk', good: false, name: '蝕靈煞氣', detail: `每回合流失 ${percent(murk!.drain)} 靈力，回復的靈力少 ${percent(murk!.thin)}` }));
  const { trove } = unit;
  const [boil, colossus] = [passives.find((passive) => passive.boil)?.boil, passives.find((passive) => passive.colossus)?.colossus];
  add(unit.burnout, () => ({ id: 'burnout', good: true, name: '燃盡此身', detail: `攻擊 ${signed(unit.burnout!.attack)}，誰也傷不了；期滿還沒分出勝負便落敗`, rounds: unit.burnout!.until - Math.max(1, history.length) + 1 }));
  add(boil && unit.boil, () => ({ id: 'boil', good: true, name: unit.boil >= boil!.max ? '沸騰' : `沸血 x${unit.boil}`, detail: `攻擊 ${signed(unit.boil * boil!.attack)}${unit.boil >= boil!.max ? '，普通攻擊多打一下' : ''}`, count: unit.boil }));
  add(colossus && (unit.tier || unit.growth), () => ({ id: 'colossus', good: true, name: unit.tier ? `身形 x${unit.tier}` : '身形漸長', detail: [unit.tier && `攻擊 ${signed(unit.tier * colossus!.attack)}，減傷 ${percent(unit.tier * colossus!.guard)}，不能閃避`, unit.tier >= STEADY_TIER && '不受控制', unit.tier < colossus!.tiers && `再積 ${Math.max(0, colossus!.grown - unit.growth)} 分長高一重`].filter(Boolean).join('；'), ...(unit.tier > 0 && { count: unit.tier }) }));
  // 劍、衣服與靈寶可能各有一種機制
  const holds = <T extends SignatureRule['type']>(type: T) => passives.find(({ signature }) => signature?.type === type)?.signature as Extract<SignatureRule, { type: T }> | undefined;
  add(holds('anvil') && trove.blows, () => ({ id: 'anvil', good: true, name: `鍛印 x${trove.blows}`, detail: '挨滿次數後，鐵印砸向對方並打碎他的護持', count: trove.blows }));
  add(holds('twig') && trove.growth, () => ({ id: 'twig', good: true, name: `枯枝 x${trove.growth}`, detail: '每回復一次氣血長一節，長滿便結果', count: trove.growth }));
  const tide = holds('tide');
  if (tide) {
    const high = Math.floor((Math.max(1, history.length) - 1) / tide.every) % 2 === 0;
    list.push({ id: 'tide', good: true, name: high ? '漲潮' : '退潮', detail: high ? '攻擊技法多打一段' : '對方的技法冷卻停住不走' });
  }
  const [myriad, gong, oath] = [holds('myriad'), holds('gong'), holds('oath')];
  const stances = Math.min(myriad?.max ?? 0, unit.houses ?? 0) - trove.slashes;
  add(stances > 0, () => ({ id: 'myriad', good: true, name: `劍勢 x${stances}`, detail: '每回合開始時斬出一道', count: stances }));
  add(gong && history.length < gong.round, () => ({ id: 'gong', good: true, name: '定勝鑼', detail: `第${gong!.round}回合鑼響，氣血比例低於對方時，兩人對調`, rounds: gong!.round - Math.max(1, history.length) }));
  const vow = oath && (oath.vows[unit.vow ?? 1] ?? oath.vows[0]!);
  const kept = history.length <= (vow?.rounds ?? 0);
  add(vow, () => ({ id: 'oath', good: kept, name: kept ? `誓約．${vow!.name}` : '誓言已過', detail: `攻擊 ${signed(kept ? vow!.attack : oath!.after)}`, ...(kept && { rounds: vow!.rounds - Math.max(1, history.length) + 1 }) }));
  add(holds('free'), () => ({ id: 'free', good: true, name: '無拘', detail: '對方領域裡對你不利的規則，落不到你身上' }));
  add(trove.embers >= 1, () => ({ id: 'embers', good: true, name: '鼎中火', detail: `對方剩餘氣血不高於 ${Math.round(trove.embers)} 點時，當場燒盡`, count: Math.round(trove.embers) }));
  add(trove.gate !== null && history.length <= trove.gate, () => ({ id: 'gate', good: true, name: '閉門', detail: '石門關著，誰也傷不到誰', rounds: trove.gate! - history.length + 1 }));
  add(trove.keen, () => ({ id: 'keen', good: true, name: '藏鋒', detail: '下一擊無視防禦與護盾，威力大增' }));
  add(trove.dues.some((due) => due >= 1), () => ({ id: 'dues', good: false, name: '缽中傷', detail: `接下來每回合扣 ${trove.dues.map((due) => Math.round(due)).join('、')} 點氣血，回復氣血可以抵去` }));
  add(holds('brush') && trove.rewrite === 0, () => ({ id: 'brush', good: true, name: '落筆', detail: '對方下一門技法若神識不如你，會被改寫成普通攻擊' }));
  add(trove.doom !== null && history.length <= trove.doom, () => ({ id: 'doom', good: false, name: '最後一步', detail: '期滿之前殺不了對方就會倒下，在那之前傷不了你', rounds: trove.doom! - history.length + 1 }));
  add(trove.blood >= 1, () => ({ id: 'blood', good: true, name: '碗中血', detail: `氣血見底時一口飲盡，可回復約 ${Math.round(trove.blood)} 點`, count: Math.round(trove.blood) }));
  add(holds('knot'), () => ({ id: 'knot', good: true, name: '相思', detail: '自己中的控制與負面狀態，對方同受一份；對方回復氣血時，自己也跟著回復' }));
  add(trove.rising.length, () => ({ id: 'rising', good: true, name: `棺釘 x${trove.rising.length}`, detail: '倒下的屍傀正要爬起', count: trove.rising.length }));
  add(holds('rivet') && !trove.riveted, () => ({ id: 'rivet', good: true, name: '船釘', detail: `對方施放的第一門技法會被釘住 ${holds('rivet')!.rounds} 回合` }));
  add(holds('throat'), () => (trove.gulp > now ? { id: 'throat', good: true, name: '吞嚥中', detail: '嚥下之後才能再吞', rounds: trove.gulp - Math.max(1, now) } : { id: 'throat', good: true, name: '無聲之喉', detail: '對方下一道護盾或增益會被吞下，變成你的' }));
  const shackle = holds('shackle');
  const nailsLeft = shackle ? shackle.nails - [...trove.nailed.values()].reduce((sum, nails) => sum + nails, 0) : 0;
  add(nailsLeft > 0, () => ({ id: 'shackle', good: true, name: `鎖釘 x${nailsLeft}`, detail: `對方每施放一門技法就釘上一枚，那門技法的冷卻多 ${shackle!.slow} 回合`, count: nailsLeft }));
  add(unit.possessed !== null && now <= unit.possessed, () => ({ id: 'wisp', good: true, name: '半縷', detail: '它替你出手，技法不必等冷卻，但不能回復氣血', rounds: Math.min(unit.possessed! - Math.max(1, now) + 1, passives.find(({ wisp }) => wisp)!.wisp!.rounds) }));
  add(unit.eaten.length, () => ({ id: 'eaten', good: false, name: `餵魔 x${unit.eaten.length}`, detail: `${unit.eaten.join('、')}被吃掉了，這一場不能再用`, count: unit.eaten.length }));
  const own = passives.find(({ array }) => array)?.array;
  add(own, () => ({ id: 'array', good: true, name: arrayLabel(own!, unit.array), detail: own!.description, ...(countOfArray(own!, unit.array) > 0 && { count: countOfArray(own!, unit.array) }) }));
  const passiveOf = <K extends 'augury' | 'simplicity' | 'drought'>(key: K) => passives.find((passive) => passive[key])?.[key];
  add(mirrored, () => ({ id: 'mirror', good: true, name: '鑑心', detail: `照見對方的${STAT_NAMES[mirrored!]}補足自身，負面狀態有機率映回` }));
  const plain = passiveOf('simplicity');
  add(plain && emptySlots, () => ({ id: 'simplicity', good: true, name: `歸樸 x${emptySlots}`, detail: `空著 ${emptySlots} 個技法欄位，普通攻擊威力 ${signed(plain!.power * emptySlots!)}${skills.length ? '' : '，連擊兩次'}`, count: emptySlots }));
  const drought = passiveOf('drought');
  add(drought && qi < stats.qi * drought.under, () => ({
    id: 'drought', good: true, name: qi > 0 ? '竭澤' : '乾涸', detail: `傷害 ${signed(drought!.damage)}、減傷 ${percent(drought!.guard)}${qi > 0 ? '' : `，普通攻擊威力 ${signed(drought!.power)}`}`,
  }));
  const augury = passiveOf('augury');
  add(augury && hexagram === 'lucky', () => ({ id: 'omen:lucky', good: true, name: '大吉', detail: `這回合技法不耗靈力，威力 ${signed(augury!.power)}` }));
  add(augury && hexagram === 'ill', () => ({ id: 'omen:ill', good: false, name: '大凶', detail: `這回合承受的傷害 ${signed(augury!.harm)}，下回合出手必定暴擊` }));
  add(foreseen, () => ({ id: 'omen:turn', good: true, name: '轉機', detail: '這回合出手必定暴擊' }));
  add(debts.length, () => ({ id: 'debt', good: false, name: '光陰債', detail: `${debts.map(({ amount, due }) => `第${due}回合結束損失 ${amount} 點氣血`).join('，')}；擊敗對手便不必還`, count: debts.reduce((sum, { amount }) => sum + amount, 0) }));
  add(steady, () => ({ id: 'steady', good: true, name: '不受控制', detail: '免疫暈眩、石化、凍結等控制', rounds: steady }));
  add(goesFirst, () => ({ id: 'initiative', good: true, name: '先手', detail: '下回合必定先出手' }));
  add(freeCasts, () => ({ id: 'freeCast', good: true, name: `免靈力 x${freeCasts}`, detail: `接下來 ${freeCasts} 門技法不耗靈力`, count: freeCasts }));
  add(empowered.value, () => ({ id: 'empower', good: true, name: `召喚物 +${percent(empowered.value)}`, detail: '召喚物攻擊提高', rounds: empowered.roundsLeft }));
  add(control, () => ({ id: controlId(control?.name), good: false, name: control?.name ?? '', detail: '輪到自己時無法行動', rounds: control?.turns }));
  add(exposed.value, () => ({ id: 'expose', good: false, name: '破綻', detail: `承受的攻擊傷害 ${signed(exposed.value)}`, rounds: exposed.roundsLeft }));
  add(forbidden, () => ({ id: 'forbid', good: false, name: '禁法', detail: '牢中雙方都不能施展技法', rounds: forbidden!.until - Math.max(history.length, forbidden!.from) + 1 }));
  const sha = unit.passives.find((passive) => passive.sha);
  add(sha, () => ({ id: 'sha', good: false, name: '藥煞', detail: `所有傷害 ${signed(sha!.damage ?? 0)}，每回合結束流失 ${percent(sha!.sha!)} 氣血，不會因此倒下` }));
  const bleeding = passives.reduce((sum, { selfBleedPerRound = 0 }) => sum + selfBleedPerRound, 0);
  add(bleeding, () => ({ id: 'frenzy', good: false, name: '血煞', detail: `氣血愈低傷害愈高，每回合結束自損 ${percent(bleeding)} 氣血，不會因此倒下` }));
  add(poison.stacks, () => ({
    id: 'poison', good: false, name: `中毒 x${poison.stacks}`, detail: `每回合結束損失約 ${Math.max(1, Math.round(poison.stacks * poison.amount))} 點氣血，不會自行消退`, count: poison.stacks,
  }));
  add(confused, () => ({ id: 'confuse', good: false, name: '迷亂', detail: `下一次攻擊有 ${percent(confused)} 機率打向自己` }));
  const { thunderIn, parched, inverted } = unit.field;
  add(thunderIn !== null, () => ({ id: 'thunder', good: false, name: '雷罰', detail: `劫雷此刻認定了你，${thunderIn ? `再過 ${thunderIn} 回合落下` : '這回合結束便會落下'}`, count: thunderIn! }));
  add(parched, () => ({ id: 'dearth', good: false, name: '斷流', detail: '不能回復靈力，每回合結束損失氣血' }));
  add(inverted, () => ({ id: 'inverted', good: true, name: '五行倒轉', detail: '相剋反成受制，受制反成相剋' }));
  for (const [id, rounds] of seals) {
    const sealed = skills.find((skill) => skill.id === id);
    add(sealed, () => ({ id: `seal:${id}`, good: false, name: `封．${sealed?.name}`, detail: '這門技法暫時無法施展', rounds }));
  }
  return list.sort((a, b) => Number(b.good) - Number(a.good));
}
