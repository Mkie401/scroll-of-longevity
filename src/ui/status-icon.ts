import type { BattleStatus } from '../core/battle-status';
import { svg } from './dom';

/** 狀態 id 冒號前的部分決定用哪個圖形 */
const shapeOf = (id: string): string => id.split(':')[0]!;

/** 各種狀態的圖形，畫在 24x24 的格子裡 */
const SHAPES: Record<string, string> = {
  attack: 'M19 3L9 13M19 3H15L7 11L11 15L19 7ZM6 12L12 18M8 15L3 21',
  defense: 'M12 3L19 5V11C19 16 16 19 12 21C8 19 5 16 5 11V5Z',
  speed: 'M4 6L11 12L4 18M12 6L19 12L12 18',
  spirit: 'M2 12Q12 2 22 12Q12 22 2 12ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9Z',
  all: 'M12 2L15 9H22L16 13L18 21L12 16L6 21L8 13L2 9H9Z',
  burn: 'M12 2C13 7 18 9 18 15A6 6 0 0 1 6 15C6 12 8 11 8 8C10 9 11 6 12 2ZM12 20C9 18 11 15 12 13C13 15 15 18 12 20Z',
  chill: 'M12 2V22M3 7L21 17M21 7L3 17M12 6L9 3M12 6L15 3M12 18L9 21M12 18L15 21',
  poison: 'M12 2C16 8 18 11 18 15A6 6 0 0 1 6 15C6 11 8 8 12 2ZM9 14H10M14 14H15M10 18H14',
  sha: 'M9 3H15M10 3V8A7 7 0 1 0 14 8V3M9 14C10 12 12 16 15 13M12 17V18',
  stun: 'M12 12C12 10 15 10 15 12C15 16 8 16 8 11C8 5 19 5 19 12C19 21 5 21 4 13',
  petrify: 'M3 20L6 10L11 5L17 7L21 14V20ZM11 5L12 12L7 15M12 12L17 15',
  freeze: 'M5 8L12 4L19 8V16L12 20L5 16ZM5 8L12 12L19 8M12 12V20',
  paralyze: 'M14 2L5 13H11L9 22L19 10H13Z',
  charm: 'M12 21C2 14 3 5 8 5C11 5 12 8 12 8S13 5 16 5C21 5 22 14 12 21Z',
  confuse: 'M8 8C8 3 17 3 17 8C17 12 12 11 12 15M12 19V20',
  seal: 'M6 11H18V21H6ZM8 11V8C8 3 16 3 16 8V11M12 15V17',
  guard: 'M12 2L20 5V11C20 17 16 20 12 22C8 20 4 17 4 11V5ZM8 12L11 15L16 9',
  ward: 'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3ZM12 8A4 4 0 1 0 12 16A4 4 0 1 0 12 8Z',
  steady: 'M4 20H20M6 20L9 11H15L18 20M12 3A3 3 0 1 0 12 9A3 3 0 1 0 12 3Z',
  initiative: 'M6 22V3L19 8L6 13',
  freeCast: 'M12 2C16 8 18 11 18 15A6 6 0 0 1 6 15C6 11 8 8 12 2ZM12 11V19M8 15H16',
  empower: 'M12 3L16 8H8ZM7 21C4 15 7 11 12 11S20 15 17 21ZM10 16H11M14 16H15',
  formation: 'M12 2L14 12H10ZM3 19L10 12L12 15ZM21 19L12 15L14 12Z',
  defiance: 'M12 21C2 14 3 5 8 5C11 5 12 8 12 8S13 5 16 5C21 5 22 14 12 21ZM13 8L9 13H14L11 18',
  shield: 'M12 2L20 5V11C20 17 16 20 12 22C8 20 4 17 4 11V5ZM12 6L14 13L12 18L10 13Z',
  sanctity: 'M12 6A6 6 0 1 0 12 18A6 6 0 1 0 12 6ZM12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M20 4L18 6M6 18L4 20',
  nullify: 'M12 3A9 9 0 1 0 12 21A9 9 0 1 0 12 3ZM6 6L18 18',
  ascend: 'M12 2L17 8H7ZM12 8L18 15H6ZM12 14L20 22H4Z',
  thrift: 'M12 2C16 8 18 11 18 15A6 6 0 0 1 6 15C6 11 8 8 12 2ZM9 13L12 16L15 13',
  hasty: 'M12 4A9 9 0 1 0 21 13M12 8V13L16 15M15 2L20 6L15 9',
  composed: 'M12 3A4 4 0 1 0 12 11A4 4 0 1 0 12 3ZM5 21C5 15 8 13 12 13S19 15 19 21ZM9 18H15',
  uphill: 'M2 21L9 10L13 15L22 3M22 3H16M22 3V9',
  frenzy: 'M12 3C15 8 17 10 17 14A5 5 0 0 1 7 14C7 10 9 8 12 3ZM4 5L7 8M20 5L17 8M4 21H20',
  undying: 'M12 22V11M12 14C5 14 4 9 4 6C9 6 12 9 12 14ZM12 11C12 6 15 3 20 3C20 8 17 11 12 11Z',
};

/** 會升也會降的，另外畫一個箭頭 */
const STATS = new Set(['attack', 'defense', 'speed', 'spirit', 'all']);

export function statusIcon({ id, good }: BattleStatus): SVGElement {
  const shape = shapeOf(id);
  return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    svg('path', { d: SHAPES[shape] ?? SHAPES.all! }),
    ...(STATS.has(shape) ? [svg('path', { class: 'trend', d: good ? 'M4 1L8 7H0Z' : 'M0 1H8L4 7Z' })] : []));
}

export const hasStatusIcon = (id: string): boolean => shapeOf(id) in SHAPES;
