import { endBout, exploreAssembly, inAssembly, leaveAssembly } from './assembly';
import { dropLoot, exploreDisguise, inDisguise, leaveDisguise, passGate } from './disguise';
import { begin, isEligible, type Story } from './adventure';
import { boonSum } from './boons';
import { adventures, byId, expeditions, locations, map, texts, townRules } from './data';
import { meetEnemy } from './foes';
import { leaveWith } from './haul';
import { addChronicle, addLog, conqueredFlag } from './life';
import { locationOf } from './map';
import { crossMaze, enterMaze, retreatInMaze, winInMaze } from './maze';
import { ascend, enterPalace, retreatInPalace, winInPalace } from './palace';
import { applyEffects, enrich } from './rewards';
import type { Rng } from './rng';
import { advanceMonth } from './time';
import { climbTower, enterTower, isLanding, retreatInTower, winInTower } from './tower';
import type { CaveDelve, Delve, Life, LivingSave } from './types';
import { mappedRealms } from './pawn';
import { offerTreasure } from './treasure-offer';
import { isTrial, leaveTrial, retreatInTrial, tryWay, winInTrial } from './sect-trial';
import { embark, kindle, retreatAtSea, sail, sailHome, winAtSea } from './voyage';

const caveFloor = ({ floor }: CaveDelve) => map.secretRealm.floors[floor]!;

function meetWarden({ life }: LivingSave, rng: Rng, delve: CaveDelve): void {
  const floor = caveFloor(delve);
  const enemy = meetEnemy(life, rng, floor.offset, floor.strength, floor.deadly, floor.enemyId);
  addLog(life, `${locationOf(life).name}，${floor.name}。${floor.text ?? `${enemy.name}守在路中央。`}`, floor.deadly ? 'bad' : 'normal');
}

/** 每個秘境一世只能去一次；塵緣未盡能挑一座再去 */
export function canEnterRealm({ realmsVisited, ...life }: Life, id: string): boolean {
  if (locations.find((place) => place.id === id)?.sealed) return false;
  const visits = realmsVisited.filter((other) => other === id).length;
  const repeats = realmsVisited.length - new Set(realmsVisited).size;
  return visits === 0 || (visits === 1 && repeats < boonSum(life, 'extraRealms') + mappedRealms(life));
}

/** 踏入秘境時的隱藏敘事 */
function glimpse(save: LivingSave, rng: Rng): Story | undefined {
  const vision = adventures.find((a) => isEligible(save, a, { during: 'delve' }));
  return vision && begin(save, rng, vision);
}

/** 事先問到的情報，踏進去就派上用場 */
function applyIntel(delve: Delve, rng: Rng): void {
  if (delve.kind === 'tower' || delve.kind === 'palace') delve.informed = true;
  if (delve.kind === 'voyage') delve.leagues += townRules.intel.realms.voyage!.leagues!;
  if (delve.kind === 'maze') {
    const [mirage] = rng.sample(delve.cells.filter(({ kind, real, exposed }) => kind === 'palace' && !real && !exposed), 1);
    if (mirage) mirage.exposed = true;
  }
}

/** 進入所在地的秘境，每個秘境一世只能進去一次，中途離開也算。帶著異寶的人另會看見旁人看不見的東西 */
export function enterRealm(save: LivingSave, rng: Rng, oil = 0): { died: boolean; story?: Story } {
  const { life } = save;
  const { realm, name, id, sealed } = locationOf(life);
  if (life.delve) throw new Error('已經身在秘境');
  if (!realm) throw new Error('這裡沒有秘境');
  if (sealed) throw new Error(sealed);
  if (!canEnterRealm(life, id)) throw new Error('這一世已經進去過了');
  if (realm === 'cave') life.delve = { kind: 'cave', floor: 0, cleared: false };
  else if (realm === 'tower') life.delve = enterTower(life, rng);
  else if (realm === 'maze') life.delve = enterMaze(life, rng);
  else if (realm === 'palace') life.delve = enterPalace();
  else life.delve = embark(life, rng, oil);
  if (life.town.intel.includes(id)) applyIntel(life.delve, rng);
  life.realmsVisited.push(id);
  if (life.delve.kind === 'cave') {
    const story = glimpse(save, rng);
    meetWarden(save, rng, life.delve);
    return { died: false, story };
  }
  addLog(life, `你踏入${name}。${realm === 'palace' ? expeditions.palace.texts.enter : ''}`);
  for (let i = 0; i < expeditions.months; i++) {
    if (advanceMonth(save, rng, 'travel')) return { died: true };
  }
  return { died: false, story: glimpse(save, rng) };
}

/** 在秘境中往前一步：古洞深入一層，其餘依各自的選項 */
export function explore(save: LivingSave, rng: Rng, index: number): { died: boolean; story?: Story } {
  const { life } = save;
  const { delve } = life;
  if (inAssembly(delve)) return { died: false, story: exploreAssembly(save, rng, delve, index) };
  if (inDisguise(delve)) return { died: false, story: exploreDisguise(save, rng, delve, index) };
  if (isTrial(delve)) return { died: false, story: tryWay(save, rng, delve, index, (offset, strength) => meetEnemy(life, rng, offset, strength, false)) };
  return { died: advance(save, rng, index) };
}

/** 五座大秘境裡的一步，回傳是否身死 */
function advance(save: LivingSave, rng: Rng, index: number): boolean {
  const { delve } = save.life;
  switch (delve?.kind) {
    case 'cave':
      if (!delve.cleared || delve.floor + 1 >= map.secretRealm.floors.length) throw new Error('不能再往深處走');
      Object.assign(delve, { floor: delve.floor + 1, cleared: false });
      meetWarden(save, rng, delve);
      return false;
    case 'tower':
      climbTower(save, rng, delve, index);
      return false;
    case 'maze':
      crossMaze(save, rng, delve, index);
      return false;
    case 'palace':
      ascend(save, delve);
      return false;
    case 'voyage':
      return sail(save, rng, delve, index);
    default:
      throw new Error('不在秘境之中');
  }
}

export function kindleLamp({ life }: LivingSave): void {
  if (life.delve?.kind !== 'voyage') throw new Error('這裡用不著燈');
  kindle(life, life.delve);
}

export function leaveRealm(save: LivingSave, rng: Rng): void {
  const { life } = save;
  const { delve } = life;
  if (inAssembly(delve)) {
    leaveAssembly(life);
    return;
  }
  if (inDisguise(delve)) {
    leaveDisguise(life);
    return;
  }
  if (isTrial(delve)) {
    leaveTrial(save, rng, delve);
    return;
  }
  switch (delve?.kind) {
    case 'cave':
      if (!delve.cleared) throw new Error('現在不能離開秘境');
      life.delve = null;
      addLog(life, texts.realmLeave);
      return;
    case 'tower':
      leaveWith(save, rng, isLanding(delve)
        ? { text: expeditions.tower.texts.leave }
        : { text: expeditions.tower.texts.leap, half: true });
      return;
    case 'maze':
      leaveWith(save, rng, { text: expeditions.maze.texts.leave });
      return;
    case 'palace':
      leaveWith(save, rng, { text: expeditions.palace.texts.leave });
      return;
    case 'voyage':
      sailHome(save, rng, delve);
      return;
    default:
      throw new Error('不在秘境之中');
  }
}

/** 在秘境中得勝後的收穫 */
export function winInRealm(save: LivingSave, rng: Rng): string[] {
  const { life } = save;
  const { delve } = life;
  if (inAssembly(delve)) return endBout(save, rng, delve, 'won');
  if (inDisguise(delve)) return passGate(save, rng, delve);
  if (isTrial(delve)) return winInTrial(save, rng, delve);
  switch (delve?.kind) {
    case 'cave': {
      const { notes } = applyEffects(save, rng, enrich(life, caveFloor(delve).rewards));
      delve.cleared = true;
      if (delve.floor === map.secretRealm.floors.length - 1) {
        life.delve = null;
        life.flags.push(conqueredFlag(life.location));
        addChronicle(life, `走到${byId(map.locations, life.location).name}最深處，全身而退。`, 'milestone');
        notes.push(...offerTreasure(save, rng));
      }
      return notes;
    }
    case 'tower': return winInTower(save, rng, delve);
    case 'maze': return winInMaze(save, rng, delve);
    case 'palace': return winInPalace(save, rng, delve);
    case 'voyage': return winAtSea(save, rng, delve);
    default: return [];
  }
}

/** 在秘境中戰敗或避開後的代價。古洞會直接退出，另外照一般的敗戰處理，因此回傳 null */
export function retreatInRealm(save: LivingSave, rng: Rng, fled: boolean): { notes: string[]; died: boolean } | null {
  const { life } = save;
  const { delve } = life;
  if (inAssembly(delve)) return { notes: endBout(save, rng, delve, fled ? 'yielded' : 'beaten'), died: false };
  if (inDisguise(delve)) return { notes: dropLoot(save, rng), died: false };
  if (isTrial(delve)) return { notes: retreatInTrial(save, rng, delve, fled), died: false };
  switch (delve?.kind) {
    case 'tower': return { notes: retreatInTower(save, rng, delve, fled), died: false };
    case 'maze': return { notes: retreatInMaze(save, rng, delve, fled), died: false };
    case 'palace': return { notes: retreatInPalace(save, rng, fled), died: false };
    case 'voyage': return retreatAtSea(save, delve, fled);
    default:
      life.delve = null;
      return null;
  }
}
