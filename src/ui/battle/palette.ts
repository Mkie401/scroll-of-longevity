export type EffectStyle = 'fire' | 'water' | 'ice' | 'poison' | 'bolt' | 'spike' | 'vine' | 'slash' | 'spark' | 'heal'
  | 'mind' | 'soul' | 'blood' | 'charm' | 'corpse';

/** 由暗到亮：墨色邊、主色、亮色、最亮的核心 */
export interface Tone { deep: string; main: string; light: string; core: string }

const tone = (deep: string, main: string, light: string, core: string): Tone => ({ deep, main, light, core });

/** 國畫礦物色：墨、赭石、石青、石綠、硃砂、藤黃與月白，彩度一律壓低 */
export const TONES: Record<EffectStyle, Tone> = {
  slash: tone('#38342e', '#9a8f74', '#e6d9b4', '#fbf7ea'),
  fire: tone('#6e2a1c', '#b24a30', '#d79a58', '#f3dfb4'),
  water: tone('#24465a', '#4d7f94', '#a9c8cd', '#eef4f0'),
  ice: tone('#3f6272', '#86aab6', '#cfe0e2', '#f7faf7'),
  poison: tone('#3b4a26', '#748246', '#b4b983', '#e9e9cf'),
  bolt: tone('#453f62', '#8580a8', '#cfcde0', '#fbfaf0'),
  spike: tone('#4a3a28', '#8f7048', '#c6ab7e', '#ece0c4'),
  vine: tone('#2c4634', '#5a8062', '#a3b98e', '#e8ecd4'),
  spark: tone('#2f2b26', '#7a7166', '#c9bfa8', '#f4efe0'),
  heal: tone('#3a5f4c', '#7ba088', '#c3d4b4', '#f3f3df'),
  mind: tone('#3b4468', '#7480a6', '#bfc7da', '#f3f4f3'),
  soul: tone('#2a4f4d', '#5f918a', '#b0cdc4', '#eef5f0'),
  blood: tone('#4a1a18', '#93352c', '#c77e6c', '#f0d8c8'),
  charm: tone('#7a3a4c', '#b8738a', '#dfb6be', '#f7ebe8'),
  corpse: tone('#33362a', '#6a6f52', '#a6a987', '#e2e1cb'),
};

/** 飛劍：青綠劍身、金邊金鐔；夜裡改用月白勾邊 */
export const FLYING_SWORD: Record<'day' | 'night', Tone> = {
  day: tone('#23403a', '#4c7f72', '#9dbfb0', '#cfa850'),
  night: tone('#a3bdb2', '#3f7468', '#86b3a3', '#c9a552'),
};

/** 夜色中墨色會沒入背景，整組往亮處挪一階 */
export const nightTone = ({ main, light, core }: Tone): Tone => ({ deep: main, main: light, light: core, core });

const ELEMENT_STYLES: Record<string, EffectStyle> = {
  metal: 'slash', sword: 'slash', wood: 'vine', earth: 'spike', thunder: 'bolt',
  water: 'water', fire: 'fire', ice: 'ice', poison: 'poison',
  body: 'spike', alchemy: 'fire', mind: 'mind', soul: 'soul', blood: 'blood', charm: 'charm', corpse: 'corpse',
};
const MINION_STYLES: Record<string, EffectStyle> = { pillSpirit: 'fire', ninefoldSpirit: 'fire', corpse: 'corpse', wraith: 'soul', lampSpirit: 'ice', guWorm: 'poison', urnSoul: 'soul', royalAlly: 'water', stolenVoice: 'soul' };
const AILMENT_STYLES: Record<string, EffectStyle> = { burn: 'fire', chill: 'ice', poison: 'poison', sha: 'blood', blood: 'blood', tribulation: 'spark', drought: 'spark', decay: 'corpse' };

/** 沒有專屬演出的屬性、召喚物與狀態，一律用水墨氣勁 */
export const styleOf = (element: string): EffectStyle => ELEMENT_STYLES[element] ?? 'spark';
export const minionStyle = (minion: string): EffectStyle => MINION_STYLES[minion] ?? 'spark';
export const ailmentStyle = (status: string): EffectStyle => AILMENT_STYLES[status] ?? 'spark';

export interface ScenePalette {
  night: boolean;
  sky: string;
  orb: { x: number; y: number; radius: number; fill: string };
  /** 由遠到近三重山：峰頂與山腰兩色，山腳隱入霧中 */
  ridges: [peak: string, slope: string][];
  ridgeInk: string;
  mist: string;
  stone: string;
  seam: string;
  /** 人物的勾線：白日用墨、夜裡用月白 */
  line: string;
  /** 蓋在人物身上的天色，與它的濃度 */
  veil: [string, number];
  ghost: string;
  /** 落葉或墨灰 */
  ambience: 'leaves' | 'ash';
  ambient: string[];
}

const orb = { x: 566, y: 150, radius: 30 };

/** 舊絹青綠山水 */
const light: ScenePalette = {
  night: false, sky: '#e9dec2', orb: { ...orb, fill: '#bf6a52' },
  ridges: [['#9fb1b0', '#c3c9b4'], ['#6d8f96', '#a3b59a'], ['#4d7480', '#83a08a']], ridgeInk: '#33352f', mist: '#f0e7cf',
  stone: '#d8ccab', seam: '#4a4335', line: '#26231f', veil: ['#000000', 0], ghost: '#4a4a46',
  ambience: 'leaves', ambient: ['#7c8c6c', '#a98c5c', '#a86e54'],
};
/** 晚霞微沉 */
const lightDeadly: ScenePalette = {
  ...light,
  sky: '#e0c6a8', orb: { ...orb, y: 188, radius: 36, fill: '#a84a38' },
  ridges: [['#b0958a', '#cdb298'], ['#86706e', '#b5978a'], ['#62585c', '#93807a']], ridgeInk: '#3a2a26', mist: '#e8d2b6',
  stone: '#c9b596', seam: '#46362c', ambience: 'ash', ambient: ['#5a4a44', '#7a5a4c', '#8f5a48'],
};
/** 宣紙夜墨 */
const dark: ScenePalette = {
  night: true, sky: '#1f2629', orb: { ...orb, fill: '#cfccbc' },
  ridges: [['#34434a', '#273135'], ['#304148', '#242e32'], ['#2b3a40', '#202a2d']], ridgeInk: '#8d9b9b', mist: '#36444a',
  stone: '#2a3335', seam: '#7f8c8a', line: '#b4bfbd', veil: ['#1a2226', 0.26], ghost: '#8a9a9c',
  ambience: 'leaves', ambient: ['#5f6f64', '#7a7058', '#74584a'],
};
const darkDeadly: ScenePalette = {
  ...dark,
  sky: '#2a2424', orb: { ...orb, y: 188, radius: 36, fill: '#96493c' },
  ridges: [['#4a3a3a', '#332a2a'], ['#423434', '#2d2626'], ['#382d2e', '#272122']], ridgeInk: '#a08a84', mist: '#46383a',
  stone: '#332e2d', seam: '#927f79', line: '#c2b9b0', veil: ['#241c1c', 0.24], ghost: '#a08a84',
  ambience: 'ash', ambient: ['#7a6660', '#8f6a5c', '#96584a'],
};

export function scenePalette(deadly: boolean): ScenePalette {
  if (document.documentElement.dataset.theme === 'dark') return deadly ? darkDeadly : dark;
  return deadly ? lightDeadly : light;
}
