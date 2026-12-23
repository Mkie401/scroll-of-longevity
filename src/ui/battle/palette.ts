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
  sky: [number, string][];
  orb: { x: number; y: number; radius: number; fill: string; shade: string; halo: string };
  stars: boolean;
  /** 由遠到近三重山，各為山頂、山腰、山腳 */
  ridges: [string, string, string][];
  ridgeInk: string;
  mist: string;
  stone: [string, string, string];
  seam: string;
  glint: string;
  vignette: string;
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
  sky: [[0, '#e9dcb8'], [0.45, '#f6ecd0'], [1, '#e2d3a8']],
  orb: { x: 540, y: 206, radius: 78, fill: '#d2674a', shade: '#e39a72', halo: '#f7d9a4' },
  stars: false,
  ridges: [['#7fa7ad', '#a9c2b0', '#e6dab4'], ['#3f7d95', '#6ba38c', '#d9cda0'], ['#1f5f7c', '#3f8567', '#b3a878']],
  ridgeInk: '#2a3a3c', mist: '#f8f0da',
  stone: ['#cbbd97', '#ab9a70', '#7b6c4b'], seam: '#4a3f2a', glint: '#fff8e0',
  vignette: '#4a3517', rim: null, night: ['#000000', 0], ghost: '#241f18',
  ambience: 'leaves', ambient: ['#5b8a5a', '#c28a3a', '#b8573a'],
};
const lightDeadly: ScenePalette = {
  ...light,
  sky: [[0, '#4c1a1a'], [0.4, '#a24a34'], [1, '#e0a878']],
  orb: { x: 540, y: 206, radius: 92, fill: '#a81f1a', shade: '#e0573a', halo: '#f08a4a' },
  ridges: [['#8a4a40', '#b87a5a', '#dca27a'], ['#5e2f30', '#8f5342', '#c98f68'], ['#38211f', '#61382c', '#9a6b4c']],
  ridgeInk: '#2a1414', mist: '#eab48a',
  stone: ['#b08f70', '#8a6a4e', '#4e3527'], seam: '#331d14', glint: '#ffd9a8',
  vignette: '#2a0c0a', ambience: 'embers', ambient: ['#ff8a3a', '#ffc45a', '#e0402a'],
};
const dark: ScenePalette = {
  luminous: true,
  sky: [[0, '#070d18'], [0.5, '#12253a'], [1, '#214050']],
  orb: { x: 540, y: 206, radius: 78, fill: '#eef3e6', shade: '#b9d2d8', halo: '#7fb4c8' },
  stars: true,
  ridges: [['#24465a', '#1c3a4a', '#25495a'], ['#17303f', '#132a36', '#1f3f4a'], ['#0d1f2a', '#0c1c24', '#17303a']],
  ridgeInk: '#5f93a5', mist: '#4f8494',
  stone: ['#33474c', '#1f2f34', '#0f181c'], seam: '#081014', glint: '#9fd0d8',
  vignette: '#02060a', rim: '#a9d6e6', night: ['#0b2030', 0.24], ghost: '#7fd0e6',
  ambience: 'motes', ambient: ['#9fe6e0', '#ffe2a0', '#7fc0ff'],
};
const darkDeadly: ScenePalette = {
  ...dark,
  sky: [[0, '#0c0406'], [0.5, '#2c0b10'], [1, '#5a1a18']],
  orb: { x: 540, y: 206, radius: 92, fill: '#d8382a', shade: '#8a1218', halo: '#c0281e' },
  stars: false,
  ridges: [['#451a1e', '#35141a', '#4c1d1e'], ['#2a1015', '#220d12', '#3a1618'], ['#17080c', '#14070a', '#26100f']],
  ridgeInk: '#a8483a', mist: '#7a2a24',
  stone: ['#46302e', '#2a1b1b', '#130b0c'], seam: '#0c0506', glint: '#ff9a6a',
  vignette: '#080102', rim: '#ffab8a', night: ['#2a0a10', 0.24], ghost: '#ff7a5a',
  ambience: 'embers', ambient: ['#ff7a2a', '#ffb84a', '#e03a20'],
};

export function scenePalette(deadly: boolean): ScenePalette {
  if (document.documentElement.dataset.theme === 'dark') return deadly ? darkDeadly : dark;
  return deadly ? lightDeadly : light;
}
