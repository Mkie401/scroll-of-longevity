import { byId, formations, sectTrials, type Plate, type SectFormation } from './data';
import { addChronicle, addLog } from './life';
import { addMerit } from './sect';
import type { Life } from './types';

/** 幾片殘陣合成完整的陣法 */
export const PIECES = 3;

export const sectFormationOf = (sect: string | undefined): SectFormation | undefined => formations.find((item) => item.sect === sect);
/** 手上有幾片 */
export const piecesOf = (life: Pick<Life, 'formations'>, id: string): number => life.formations[id] ?? 0;
/** 這個階級最多能集到第幾片：內門一片、真傳兩片、長老三片，外門沒有 */
export const pieceLimit = (rank: number): number => Math.min(PIECES, rank);
export const isComplete = (life: Pick<Life, 'formations'>, id: string): boolean => piecesOf(life, id) >= PIECES;

/** 以手上的片數佈出來的陣，用起來與陣盤一樣 */
export const assembled = (item: SectFormation, pieces: number): Plate =>
  ({ id: item.id, name: item.name, look: item.look, lore: item.lore, passive: { array: item.levels[Math.min(PIECES, Math.max(1, pieces)) - 1]! } });

export const heldFormations = (life: Pick<Life, 'formations'>): SectFormation[] => formations.filter(({ id }) => piecesOf(life, id) > 0);

/** 走完自家宗門秘境：從缺的最低一片補起；這個階級的都有了，或還是外門，改給貢獻 */
export function awardPiece(life: Life): string[] {
  const item = sectFormationOf(life.sect?.id);
  if (!item) return [];
  const held = piecesOf(life, item.id);
  if (held >= pieceLimit(life.sect!.rank)) {
    const note = addMerit(life, sectTrials.sparePiece);
    return note ? [note] : [];
  }
  const pieces = held + 1;
  life.formations[item.id] = pieces;
  life.loadout.formation ??= item.id;
  const whole = pieces === PIECES;
  addLog(life, `${item.gain}你得到「${item.name}」殘陣之${'一二三'[held]}${whole ? '，三片合一，大陣已成' : ''}。${life.loadout.formation === item.id ? '' : '可在整備中佈下。'}`, 'good');
  if (whole) addChronicle(life, `集齊三片殘陣，合成${byId(formations, item.id).name}。`, 'milestone');
  return [whole ? `合成「${item.name}」` : `得到「${item.name}」殘陣之${'一二三'[held]}`];
}
