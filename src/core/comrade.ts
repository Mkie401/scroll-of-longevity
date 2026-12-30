import { balance } from './data';
import type { Fighter } from './battle';
import { hasForgotten } from './heaven-rules';
import { realmIndex } from './stages';
import type { Encounter, Life } from './types';

/** 皇族之女的並肩與召喚，以及玄溟沉淵的煞氣 */
const { abyss } = balance;
const COMRADE = 'prComrade';
const SLAIN = 'prSlain';
const ALLY_KIND = 'royalAlly';
export const COMRADE_NAME = '皇族之女';

const calledFlag = (life: Life): string => `prCalled:${realmIndex(life.stage)}`;
const isAbyss = ({ enemyId }: Encounter): boolean => enemyId === abyss.enemy;

/** 決戰那一場她本來就與你同去 */
export const fightsBeside = (life: Life, encounter: Encounter): boolean => isAbyss(encounter) && !life.flags.includes(SLAIN);

/** 吹玉哨請她來：道標強敵、倒懸古宮與天劫，每個大境界一次 */
export const canCall = (life: Life, { kind }: Encounter): boolean =>
  life.flags.includes(COMRADE) && !hasForgotten(life, 'comrade') && !life.flags.includes(calledFlag(life)) &&
  (kind === 'boss' || kind === 'tribulation' || (!kind && life.delve?.kind === 'palace'));

export const spendCall = (life: Life): void => {
  life.flags.push(calledFlag(life));
};

/** 眼前能替你擋去煞氣的東西 */
export const sheltersOf = (life: Life, encounter: Encounter): { text: string; ratio: number }[] =>
  abyss.shelters.filter(({ flag, without, gear, beside }) =>
    (!flag || life.flags.includes(flag)) && (!without || !life.flags.includes(without)) &&
    (!gear || Object.values(life.gear.worn).includes(gear)) && (!beside || fightsBeside(life, encounter)));

export const shelterOf = (life: Life, encounter: Encounter): number =>
  Math.min(abyss.most, sheltersOf(life, encounter).reduce((sum, { ratio }) => sum + ratio, 0));

/** 她來到身旁，煞氣也照身上的準備減輕；預估與實戰共用，所以不動存檔 */
export function standBeside(life: Life, encounter: Encounter, player: Fighter, called: boolean): void {
  if (isAbyss(encounter)) player.shelter = shelterOf(life, encounter);
  if (!called && !fightsBeside(life, encounter)) return;
  player.passives.push({ companion: ALLY_KIND });
  player.prologue = `${player.prologue ?? ''}${called ? abyss.texts.called : abyss.texts.beside}`;
}
