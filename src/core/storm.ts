import { addBond, isGuarded, spendGuard } from './circle';
import { hasCompanion, spendCompanion } from './companion';
import { addChronicle, addLog, traitsOf } from './life';
import { heaven } from './data';
import { gainBreach } from './heaven';
import { allied, isFlaunting, isVeiled, spendAlly } from './heaven-rules';
import { canShed } from './immortal';
import { closedMonths, hasBeast, spendBeast } from './late-rules';
import { locationOf } from './map';
import { hasDoll, spendDoll } from './pawn';
import { scaleStones } from './rewards';
import type { Rng } from './rng';
import { addMerit } from './sect';
import { isMajorStage, realmIndex } from './stages';
import { boltOf, isClear, isDoomed, storms, type BoltKind, type Storm, type StormFront } from './storm-rules';
import type { Activity } from './time';
import { isHome } from './training';
import { lifesaverOf, spendTreasure } from './treasure';
import type { BattleReport, Fighter } from './battle';
import type { CircleRole, Encounter, Life } from './types';

const { texts, layers } = storms;

/** 收場的法子：站著硬接、再拖一程、躲進坊市、躲進山門 */
export type ShelterWay = 'face' | 'strain' | 'town' | 'sect';

type Beclouded = Life & { storm: Storm };
export const hasStorm = (life: Life): life is Beclouded => life.storm !== null;

const kindsAt = (life: Pick<Life, 'stage'>): BoltKind[] => storms.kinds.filter(({ minRealm }) => realmIndex(life.stage) >= minRealm).map(({ id }) => id);

/** 體質覺醒時頭上就有一層雲；別的體質為 null */
export const freshStorm = (life: Pick<Life, 'physique' | 'bodyState'>): Storm | null =>
  (traitsOf(life).storm ? { cloud: storms.start, clear: 0, drift: 0, stayed: 0, kind: 'white', scars: 0, falling: false, shunned: {} } : null);

/** 目前境界的一步是幾個月 */
export const stepMonths = (life: Life): number =>
  Math.round(storms.stepMonths[realmIndex(life.stage)]! * (isVeiled(life) ? storms.stance.veil : isFlaunting(life) ? storms.stance.flaunt : 1));

/** 待在原地愈久，雲聚得愈快 */
const growth = (stayed: number): number => (stayed > 0 ? storms.linger : 1);

/** 每過一個月聚雲；衝擊大境界的閉關另算，秘境裡不見天日 */
export function gatherCloud(life: Life, rng: Rng, activity: Activity): void {
  if (!hasStorm(life) || life.delve || life.storm.falling || (activity === 'seclusion' && isMajorStage(life.stage + 1))) return;
  const { storm } = life;
  if (storm.clear > 0) {
    storm.clear -= 1;
    return;
  }
  storm.drift += 1;
  if (storm.drift < stepMonths(life)) return;
  storm.drift = 0;
  thicken(life, rng, growth(storm.stayed));
  storm.stayed += 1;
}

/** 雲多壓幾層，並看這一步雷會不會落 */
function thicken(life: Beclouded, rng: Rng, amount: number): void {
  const { storm } = life;
  const before = storm.cloud;
  if (before === 0) storm.kind = rng.pick(kindsAt(life));
  storm.cloud = Math.min(layers, before + amount);
  const omen = Object.keys(texts.omens).map(Number).filter((at) => at > before && at <= storm.cloud).at(-1);
  if (omen) addLog(life, texts.omens[omen]!, omen >= storms.trespass ? 'bad' : 'normal');
  storm.falling = rng.chance(storms.chance[storm.cloud]!);
}

/** 換了地方，雲要重新認人 */
export function moveOn({ storm }: Life): void {
  if (storm) storm.stayed = 0;
}

/** 從秘境或會場出來，雲在外頭等著 */
export function surface(life: Life, rng: Rng): void {
  if (!hasStorm(life) || life.storm.falling) return;
  Object.assign(life.storm, { clear: 0, drift: 0, stayed: 0 });
  addLog(life, texts.surface, 'bad');
  thicken(life, rng, storms.surface);
}

export interface Outlook { cloud: number; /** 途中落雷的機率 */ chance: number; /** 天青還剩幾個月 */ clear: number }

/** 再過這麼多個月，雲有幾層、途中落雷的機率多高 */
export function outlook(life: Life, months: number, moving = false): Outlook {
  const storm = life.storm!;
  const step = stepMonths(life);
  const clear = Math.max(0, storm.clear - months);
  let left = storm.drift + Math.max(0, months - storm.clear);
  let { cloud } = storm;
  let stayed = moving ? 0 : storm.stayed;
  let safe = 1;
  while (left >= step) {
    left -= step;
    cloud = Math.min(layers, cloud + growth(stayed));
    stayed += 1;
    safe *= 1 - storms.chance[cloud]!;
  }
  return { cloud, chance: 1 - safe, clear };
}

/** 雷已經找到頭上，眼前沒有別的事，非得收場不可 */
export const mustShelter = (life: Life): boolean =>
  hasStorm(life) && life.storm.falling && !life.encounter && !life.adventure && !life.delve && !life.treasureOffer;

export const townFee = (life: Life): number => scaleStones(life, storms.town.stones);
export const sectFee = (life: Life): number => storms.sect.merit[realmIndex(life.stage)]!;

/** 眼前有哪幾種收場的法子，不能用的附上原因 */
export function sheltersFor(life: Life): { way: ShelterWay; barred: string | null }[] {
  const { cloud } = life.storm!;
  const market = locationOf(life).kind === 'market';
  return [
    ...(market ? [{ way: 'town' as const, barred: closedMonths(life, life.location) ? '城裡不讓你進' : life.stones < townFee(life) ? '靈石不足' : null }] : []),
    ...(isHome(life) ? [{ way: 'sect' as const, barred: null }] : []),
    { way: 'strain', barred: cloud >= layers ? '雲已經壓滿了' : null },
    { way: 'face', barred: null },
  ];
}

/** 雷落了：雲散，天青幾步 */
function disperse(life: Beclouded, extra = 0): void {
  Object.assign(life.storm, { cloud: 0, drift: 0, stayed: 0, falling: false, clear: stepMonths(life) * (storms.clear.steps + extra) });
}

/** 躲過去的雷沒有散盡，只是薄了 */
function dodge(life: Beclouded, rng: Rng, cloud: number): void {
  Object.assign(life.storm, { cloud, drift: 0, stayed: 0, falling: false, kind: rng.pick(kindsAt(life)) });
}

/** 雷落在身上：多一道焦痕；已有三道就沒命，除非有人或東西替你受。傳回的 killed 為真時這一世結束 */
function burn(life: Beclouded): { killed: boolean; note: string } {
  if (!isDoomed(life)) {
    life.storm.scars += 1;
    return { killed: false, note: `${texts.scar}（共 ${life.storm.scars} 道）` };
  }
  const saved = cheatDeath(life);
  if (saved) return { killed: false, note: saved };
  addChronicle(life, texts.killedChronicle, 'bad');
  return { killed: true, note: texts.killed };
}

/** 替你受下這一道雷的人或東西；次序與死鬥落敗時相同 */
export function cheatDeath(life: Life): string | null {
  const inRealm = life.delve !== null;
  const lifesaver = lifesaverOf(life);
  const save = (note: string) => {
    addChronicle(life, '雷落三痕之身，僥倖不死。', 'milestone');
    return note;
  };
  if (canShed(life)) {
    life.bodyState.shedRealm = realmIndex(life.stage);
    return save(texts.shed);
  }
  if (hasDoll(life)) {
    spendDoll(life);
    return save(texts.doll);
  }
  if (!inRealm && allied(life)) {
    spendAlly(life);
    return save(texts.ally);
  }
  if (!inRealm && isGuarded(life)) return save(texts.guard.replace('{}', spendGuard(life)));
  if (!inRealm && hasCompanion(life)) {
    spendCompanion(life);
    return save(texts.companion);
  }
  if (!inRealm && hasBeast(life)) {
    spendBeast(life);
    return save(texts.beast);
  }
  if (lifesaver) {
    spendTreasure(life, lifesaver);
    return save(texts.pillow);
  }
  return null;
}

const ROLES: CircleRole[] = ['mentor', 'rival', 'elder'];

/** 收場；回傳是否因此喪命 */
export function shelter(life: Life, rng: Rng, way: ShelterWay): boolean {
  if (!hasStorm(life) || !mustShelter(life)) throw new Error('頭上的雷還沒有落');
  const option = sheltersFor(life).find((each) => each.way === way);
  if (!option) throw new Error('這裡沒有這種躲法');
  if (option.barred) throw new Error(option.barred);
  const { storm } = life;
  switch (way) {
    case 'strain':
      storm.cloud += 1;
      storm.falling = false;
      addLog(life, texts.strain, 'bad');
      return false;
    case 'town': {
      const fee = townFee(life);
      life.stones -= fee;
      storm.shunned[life.location] = life.ageMonths + storms.town.years * 12;
      dodge(life, rng, storms.town.cloud);
      addLog(life, `${texts.town}靈石 -${fee}。`, 'bad');
      addChronicle(life, texts.townChronicle.replace('{}', locationOf(life).name), 'bad');
      return false;
    }
    case 'sect': {
      const fee = sectFee(life);
      const short = life.sect!.merit < fee;
      const notes = [addMerit(life, -fee), ...(short ? ROLES.map((who) => addBond(life, who, storms.sect.bond)) : [])].filter((note) => note !== undefined);
      dodge(life, rng, storms.sect.cloud);
      addLog(life, `${short ? texts.sectHurt : texts.sect}${notes.length ? `${notes.join('，')}。` : ''}`, short ? 'bad' : 'normal');
      return false;
    }
    case 'face': {
      const forced = storm.cloud >= layers;
      const { killed, note } = burn(life);
      disperse(life, forced ? 0 : storms.clear.faced);
      addLog(life, `${forced ? texts.forced : texts.faced}${note}${killed || note.endsWith('。') ? '' : '。'}${killed ? '' : texts.clear}`, 'bad');
      return killed;
    }
  }
}

/** 雲夠厚時，開打會把雷引進戰場；秘境、渡劫與不必當真的比試都不算 */
export function stormFront(life: Life, encounter: Encounter): StormFront | undefined {
  const { from, base, foe, strong, self, strongKinds } = storms.battle;
  if (!hasStorm(life) || life.storm.cloud < from || life.delve || encounter.kind === 'tribulation') return undefined;
  const { cloud, kind } = life.storm;
  return { kind, round: base - cloud, foe: encounter.kind && strongKinds.includes(encounter.kind) ? strong : foe, self, fatal: isDoomed(life), holds: life.loadout.holds ?? [] };
}

/** 把雷交給上場的人 */
export function bringStorm(player: Fighter, life: Life, encounter: Encounter): void {
  const front = stormFront(life, encounter);
  if (front) player.storm = front;
}

/** 戰場上落過雷：散雲、留痕，合體起還能從旁看出天劫的破綻。fatal 的一劈由呼叫的一方決定生死 */
export function settleBolt(life: Life, { bolt }: BattleReport): string[] {
  if (!bolt || !hasStorm(life)) return [];
  disperse(life);
  if (bolt.target === 'enemy') return [texts.foe, gainBreachFrom(life)].filter((note) => note !== undefined);
  if (bolt.fatal) return [texts.self];
  life.storm.scars += 1;
  return [texts.self, `${texts.scar}（共 ${life.storm.scars} 道）`];
}

const gainBreachFrom = (life: Life): string | undefined => (life.stage >= heaven.minStage ? gainBreach(life) : undefined);

/** 衝擊大境界時關中落雷；天青時不落。傳回說明，killed 為真時人已經沒了 */
export function strikeSeclusion(life: Life): { killed: boolean; note: string } | null {
  if (!hasStorm(life) || isClear(life) || life.storm.cloud === 0) return null;
  const { killed, note } = burn(life);
  const text = `${texts.seclusion}${note}${note.endsWith('。') ? '' : '。'}`;
  addLog(life, text, 'bad');
  return { killed, note: text };
}

/** 出關時，雲已經聚了三層 */
export function gatherAfterSeclusion(life: Life, rng: Rng): void {
  if (hasStorm(life)) Object.assign(life.storm, { cloud: storms.afterSeclusion, clear: 0, drift: 0, stayed: 0, falling: false, kind: rng.pick(kindsAt(life)) });
}

/** 靜養消一道焦痕要幾個月；沒有焦痕為 0 */
export const scarRest = (life: Life): number => (life.storm?.scars ? storms.scars.restMonths[realmIndex(life.stage)]! : 0);

export function healScar(life: Life): void {
  if (!life.storm?.scars) return;
  life.storm.scars -= 1;
  addLog(life, texts.healed, 'good');
}

/** 雲裡那一道雷的說明 */
export const describeBolt = (storm: Storm): string => `${boltOf(storm).name}：${boltOf(storm).rule}`;
