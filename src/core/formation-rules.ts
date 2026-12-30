/** 各宗專屬陣法的戰鬥機制，一套一種，由 battle.ts 判讀。每多一片殘陣換一份規則，full 是三片合成後才有的效果。
 * 數值不隨陣法加成縮放，說明寫在 formations.json 的 description，改數值要連說明一起改 */
export type ArrayRule = { name: string; description: string; full?: boolean } & (
  /** 天罡裂金：每回合鑄一柄金戈，至多 max 柄；放出重招時各以 power 威力落下。full：那門重招的冷卻只剩一半 */
  | { type: 'halberds'; power: number; max: number }
  /** 萬木纏天：每 every 回合纏住對方 slots 門技法 rounds 回合，每門每回合吸回 sap 氣血。full：鬆開時重新冷卻 */
  | { type: 'vines'; every: number; slots: number; rounds: number; sap: number }
  /** 滄海無量：每命中一段漲一尺，滿 need 尺對方停手，每 3 回合至多一次。full：自己再出手一次，水位只退一半 */
  | { type: 'flood'; need: number }
  /** 九陽焚天：每 every 回合升一輪日，每輪讓灼燒多燒 share。full：三日同天後灼燒不熄 */
  | { type: 'suns'; every: number; share: number }
  /** 五嶽鎮天：對方每受控一次，一座山以 power 威力壓下 rounds 回合，壓碎護盾與增益。full：三座時鎮入地底，每場一次 */
  | { type: 'peaks'; power: number; rounds: number }
  /** 太白斷空：每命中一段留一道劍痕，至多 max 道，對方每次出手撞上一道。full：滿 max 道時斬斷他施放的技法 */
  | { type: 'scars'; power: number; max: number }
  /** 紫霄萬雷：先出手的回合積一層雷雲，滿 need 層多一個回合。full：那個回合的技法不進冷卻 */
  | { type: 'storm'; need: number }
  /** 永夜玄冰：每 every 回合，對方下一門技法凍住 rounds 回合才落下，只剩 keep 威力。full：期間凍結過他便碎掉 */
  | { type: 'delay'; every: number; rounds: number; keep: number }
  /** 大日金剛：同一門技法第二次起傷害減去 cut。full：第三次起無效，自己下一次出手必定暴擊 */
  | { type: 'diamond'; cut: number }
  /** 八荒煉天：每回合煉一樣東西，沒有可煉的就抽對方 drain 靈力，滿 need 樣成丹。full：第二、三枚丹另有效用 */
  | { type: 'crucible'; need: number; drain: number }
  /** 紫微星斗：每 every 回合比神識，勝了以 power 威力的神識傷害落下，並讓對方這回合只能放最弱的一招。full：冷卻算在他最強的一招頭上 */
  | { type: 'stars'; every: number; power: number }
  /** 萬毒噬天：對方重複施放同一門技法，先受 power 威力的毒傷，次次加重。full：第三次之後整門爛掉 */
  | { type: 'taint'; power: number }
  /** 萬象歸虛：對方施放的技法，下一回合由虛影以 share 威力打回去。full：他沒有出招時重放自己的上一招 */
  | { type: 'shadow'; share: number }
  /** 萬劍葬天：每損失兩成氣血立一座劍塚，追擊時各以 power 威力多追一劍。full：氣血首次低於 under 時全數拔出 */
  | { type: 'tombs'; power: number; under: number }
  /** 萬鬼噬魂：開戰喚一縷只有 might 威力的怨魂，每 every 回合補上；散去的附在對方身上，吃掉一半回靈，每縷每回合啃咬 gnaw。full：三縷奪舍 */
  | { type: 'ghosts'; every: number; gnaw: number; might: number }
  /** 血海滔天：獻出 pay 氣血化為血海，靈力與氣血的代價都由它付，造成的傷害流回 share。full：滿過 cap 時掀起血浪 */
  | { type: 'sea'; pay: number; share: number; cap: number }
  /** 紅塵迷天：對方每打中一次多一縷情絲，滿 need 縷下一次不出手，反而替自己回復 heal。full：另交出一項增益 */
  | { type: 'threads'; need: number; heal: number }
  /** 九幽煉屍：對方每損失 step 氣血爬出一具屍傀，不佔上限。full：致命一擊由屍傀代死，每場 saves 次 */
  | { type: 'graves'; step: number; saves: number }
);

export interface ArrayPassive {
  array?: ArrayRule;
}

/** 陣法在一場戰鬥裡的進展；各陣各取所需 */
export interface ArrayState {
  /** 金戈、水位、烈日、山、劍痕、雷雲、爐中之物、劍塚、附身的怨魂、情絲 */
  count: number;
  /** 上次算到哪裡：觸發過的回合、已計入的傷害或階段 */
  seen: number;
  /** 已發動的次數：成丹、鎮壓、拔劍、代死 */
  times: number;
  /** 各門技法用過幾次 */
  casts: Map<string, number>;
  /** 被藤蔓纏住或已爛掉的技法 */
  held: string[];
  /** 等著落下的山，與山壓到第幾回合 */
  falling: number;
  until: number;
  /** 對方下一門技法會被凍住，或這回合只能放最弱的一招 */
  cue: boolean;
  /** 凍在半空的技法：到第幾回合落下、碎了沒有 */
  ice: { skillId: string; due: number; cracked: boolean } | null;
  /** 正在陣法換來的額外回合裡 */
  swift: boolean;
  /** 下一次出手必定暴擊 */
  sure: boolean;
  /** 血海還剩多少 */
  pool: number;
  /** 虛影學到的技法與學到的回合 */
  echo: { skillId: string; round: number } | null;
}

export const freshArray = (): ArrayState => ({
  count: 0, seen: 0, times: 0, casts: new Map(), held: [], falling: 0, until: 0, cue: false, ice: null, swift: false, sure: false, pool: 0, echo: null,
});
