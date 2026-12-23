export type EffectStyle = 'fire' | 'water' | 'ice' | 'poison' | 'bolt' | 'spike' | 'vine' | 'slash' | 'spark' | 'heal'
  | 'mind' | 'soul' | 'blood' | 'charm' | 'corpse';

/** 由暗到亮：墨色邊、主色、亮色、最亮的核心 */
export interface Tone { deep: string; main: string; light: string; core: string }

const tone = (deep: string, main: string, light: string, core: string): Tone => ({ deep, main, light, core });

export const TONES: Record<EffectStyle, Tone> = {
  slash: tone('#7a5a17', '#d9a53a', '#ffe9a8', '#ffffff'),
  fire: tone('#8e2410', '#f0602a', '#ffc04d', '#fff3c9'),
  water: tone('#1b4f78', '#2f95cc', '#9fdcf2', '#f0fcff'),
  ice: tone('#33688a', '#62b4dc', '#c5ecfb', '#ffffff'),
  poison: tone('#35531c', '#6fae32', '#c3ee6a', '#f4ffd0'),
  bolt: tone('#46309a', '#8a6cf0', '#cdbcff', '#fffbe0'),
  spike: tone('#553b1e', '#b07a3a', '#e6c188', '#fff1d2'),
  vine: tone('#1d4a2e', '#3f9a58', '#a5dc78', '#f1ffd8'),
  spark: tone('#3a2f24', '#c0783a', '#f6d9a0', '#fff7e2'),
  heal: tone('#1f6242', '#45b47c', '#bff0bf', '#f7fff0'),
  mind: tone('#3d3690', '#7d78ea', '#c9c6ff', '#f6f4ff'),
  soul: tone('#1d5350', '#3fb3a4', '#a8f2e0', '#efffff'),
  blood: tone('#4a0a10', '#b81f2a', '#f0766a', '#ffd9cc'),
  charm: tone('#8a2c58', '#e06a9c', '#ffc3da', '#fff3f8'),
  corpse: tone('#2f3522', '#76824a', '#c0cc84', '#eef2cc'),
};

const ELEMENT_STYLES: Record<string, EffectStyle> = {
  metal: 'slash', sword: 'slash', wood: 'vine', earth: 'spike', thunder: 'bolt',
  water: 'water', fire: 'fire', ice: 'ice', poison: 'poison',
  body: 'spike', alchemy: 'fire', mind: 'mind', soul: 'soul', blood: 'blood', charm: 'charm', corpse: 'corpse',
};
const MINION_STYLES: Record<string, EffectStyle> = { pillSpirit: 'fire', ninefoldSpirit: 'fire', corpse: 'corpse', wraith: 'soul' };
const AILMENT_STYLES: Record<string, EffectStyle> = { burn: 'fire', chill: 'ice', poison: 'poison' };

/** 沒有專屬演出的屬性、召喚物與狀態，一律用水墨氣勁 */
export const styleOf = (element: string): EffectStyle => ELEMENT_STYLES[element] ?? 'spark';
export const minionStyle = (minion: string): EffectStyle => MINION_STYLES[minion] ?? 'spark';
export const ailmentStyle = (status: string): EffectStyle => AILMENT_STYLES[status] ?? 'spark';

export interface ScenePalette {
  /** 暗底：特效以加亮疊色呈現；亮底則先鋪濃色再點亮核心 */
  luminous: boolean;
  sky: string;
  orb: { x: number; y: number; radius: number; fill: string };
  /** 由遠到近三重山，各平塗一色 */
  ridges: string[];
  ridgeInk: string;
  mist: string;
  stone: string;
  seam: string;
  /** 人物輪廓的邊光，null 為不畫 */
  rim: string | null;
  /** 蓋在人物身上的夜色，與它的濃度 */
  night: [string, number];
  ghost: string;
  ambience: 'leaves' | 'motes' | 'embers';
  ambient: string[];
}

const light: ScenePalette = {
  luminous: false,
  sky: '#ece0c2', orb: { x: 540, y: 176, radius: 58, fill: '#b8432f' },
  ridges: ['#c3c8b4', '#8fa394', '#5f7a72'], ridgeInk: '#2a2a26', mist: '#f3ead2',
  stone: '#cdbf9b', seam: '#3a3226', rim: null, night: ['#000000', 0], ghost: '#241f18',
  ambience: 'leaves', ambient: ['#5b7a5a', '#a87a3a', '#a5523a'],
};
const lightDeadly: ScenePalette = {
  ...light,
  sky: '#dcb99a', orb: { x: 540, y: 176, radius: 72, fill: '#8e1f18' },
  ridges: ['#b98a70', '#8a574a', '#553633'], ridgeInk: '#24120f', mist: '#e6c9ab',
  stone: '#a98a70', seam: '#2e1a14', ambience: 'embers', ambient: ['#8e1f18', '#b8432f', '#3a1a14'],
};
const dark: ScenePalette = {
  luminous: true,
  sky: '#23272b', orb: { x: 540, y: 176, radius: 58, fill: '#c9c2ac' },
  ridges: ['#30383c', '#28302f', '#1c2324'], ridgeInk: '#75807c', mist: '#363d40',
  stone: '#2e2f2d', seam: '#6d6a60', rim: null, night: ['#14181a', 0.16], ghost: '#8a9a9c',
  ambience: 'leaves', ambient: ['#5a6a5c', '#7a6844', '#74503f'],
};
const darkDeadly: ScenePalette = {
  ...dark,
  sky: '#2a1c1b', orb: { x: 540, y: 176, radius: 72, fill: '#93352a' },
  ridges: ['#41292a', '#331f20', '#221516'], ridgeInk: '#94655a', mist: '#4a2e2c',
  stone: '#332624', seam: '#7c5a50', ghost: '#a87a6a',
  ambience: 'embers', ambient: ['#93352a', '#b8573a', '#7a4a34'],
};

export function scenePalette(deadly: boolean): ScenePalette {
  if (document.documentElement.dataset.theme === 'dark') return deadly ? darkDeadly : dark;
  return deadly ? lightDeadly : light;
}
