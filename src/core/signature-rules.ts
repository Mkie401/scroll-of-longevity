/** 各宗獨特寶物的戰鬥機制，一件一種，由 battle.ts 判讀。數值不隨開鋒、出身等倍率縮放，說明寫在各件的 description */
export type SignatureRule = { description: string } & (
  /** 百鍊鐵印：每挨滿 need 下，打碎對方的護盾與增益，並以自身防禦的 power 倍砸下 */
  | { type: 'anvil'; need: number; power: number }
  /** 不凋枝：每回復 need 次氣血，回復 heal 並洗去負面狀態 */
  | { type: 'twig'; need: number; heal: number }
  /** 聽潮螺：每 every 回合漲退輪替。漲潮時攻擊技法多打一段 power 威力，退潮時對方技法冷卻不走 */
  | { type: 'tide'; every: number; power: number }
  /** 赤陽焚獄鼎：灼燒奪去的氣血存下 share，對方剩餘氣血不高於它時當場燒盡 */
  | { type: 'cauldron'; share: number }
  /** 鎮嶽閉天門：每場一次，氣血低於 below 時關門 rounds 回合，期間誰也傷不到誰，自己每回合回復 rest */
  | { type: 'gate'; below: number; rounds: number; rest: number }
  /** 太白藏鋒石：第一回合不出手，之後第一擊威力 power 倍，無視防禦與護盾 */
  | { type: 'whetstone'; power: number }
  /** 引雷鐵針：對方每施放一門技法，落下一道 power 威力的雷 */
  | { type: 'needle'; power: number }
  /** 霜紋手爐：第 round 回合凍住對方 rounds 回合；凍結期間受的傷，解凍時再受 share */
  | { type: 'frost'; round: number; rounds: number; share: number }
  /** 渡厄金缽：直接傷害有 share 分 rounds 回合慢慢扣，回復氣血時抵去同樣多 */
  | { type: 'alms'; share: number; rounds: number }
  /** 祖師藥匙：第 cleanse、qi、minions 回合各服一匙 */
  | { type: 'spoon'; cleanse: number; heal: number; qi: number; minions: number }
  /** 無墨玉筆：每 every 回合一次，神識不如自己的對手施放的技法變成普通攻擊 */
  | { type: 'brush'; every: number }
  /** 養蠱竹筒：對方身上的毒每滿 per 層孵出一隻蠱蟲，每場至多 max 隻 */
  | { type: 'brood'; per: number; max: number }
  /** 無面面具：對方主修功法的效果這一場也歸自己用 */
  | { type: 'mask' }
  /** 萬人斷刃：每場一次，氣血耗盡時再戰 rounds 回合，攻擊提高 attack */
  | { type: 'laststep'; rounds: number; attack: number }
  /** 收魂甕：收來的魂每回合替主人出手，威力為他生前的 share */
  | { type: 'urn'; share: number }
  /** 血玉碗：對方損失的氣血存下 share，自己低於 under 時飲盡，每場 times 次 */
  | { type: 'bowl'; share: number; under: number; times: number }
  /** 相思結：自己中的控制與負面狀態對方同受，對方回復氣血時自己回復 share 倍 */
  | { type: 'knot'; share: number }
  /** 鎮棺釘：開戰就有一具屍傀，倒下 rounds 回合後重新爬起 */
  | { type: 'nail'; rounds: number }
  /** 萬象絕劍：這一世勝過幾宗的人就有幾道劍勢，至多 max 道，每回合斬出一道，威力 power */
  | { type: 'myriad'; max: number; power: number }
  /** 千戰不侵袍：這回合打出的傷害高過所受的，就把所受的還回 share */
  | { type: 'tally'; share: number }
  /** 震嶽定勝鑼：第 round 回合開始時，氣血比例低於對方便對調 */
  | { type: 'gong'; round: number }
  /** 三刻斬天劍：立誓在 vows 其中一種時限內取勝，期間攻擊提高 attack，過了時限改為 after */
  | { type: 'oath'; vows: { name: string; rounds: number; attack: number }[]; after: number }
  /** 天外無拘袍：對方的領域不利於自己的規則落不到身上；對方沒有領域時，他的陣法不轉 */
  | { type: 'free' }
  /** 碧落不歸盞：雙方每回合出手兩次、冷卻快一倍，由自己先動 */
  | { type: 'twice' }
  /** 生鏽船釘：對方施放的第一門技法被釘住 rounds 回合 */
  | { type: 'rivet'; rounds: number }
  /** 無聲之喉：對方的護盾或增益被吞下，變成自己的；每 every 回合至多一次 */
  | { type: 'throat'; every: number }
  /** 七釘鎖：對方每施放一門技法就釘上一枚，共 nails 枚；每一枚讓那門技法的冷卻多 slow 回合 */
  | { type: 'shackle'; nails: number; slow: number }
);

export interface SignaturePassive {
  signature?: SignatureRule;
}

/** 收進甕中的魂：生前的名字、修為與出手的份量 */
export interface Soul {
  name: string;
  stage: number;
  might: number;
}

/** 獨特寶物在一場戰鬥裡的進展 */
export interface SignatureState {
  /** 鐵印挨過幾下、枯枝長了幾節 */
  blows: number;
  growth: number;
  /** 鼎中存下的火 */
  embers: number;
  /** 關門到第幾回合；沒關過為 null */
  gate: number | null;
  /** 藏鋒石：磨好了、還沒出的那一擊 */
  keen: boolean;
  whetted: boolean;
  /** 冰封開始時對方累計承受的傷害 */
  ice: number | null;
  /** 金缽裡之後各回合要扣的傷 */
  dues: number[];
  /** 玉筆還要幾回合才能再改寫 */
  rewrite: number;
  hatched: number;
  /** 斷刃撐到第幾回合結束；沒用過為 null */
  doom: number | null;
  /** 碗中的血，與算到對方哪裡為止 */
  blood: number;
  counted: number;
  drunk: number;
  /** 棺釘：上次見到幾具屍傀，與各要在第幾回合爬起 */
  corpses: number;
  rising: number[];
  /** 萬象絕劍斬出幾道 */
  slashes: number;
  /** 船釘釘出去了 */
  riveted: boolean;
  /** 無聲之喉下一次能吞的回合 */
  gulp: number;
  /** 七釘鎖：對方各門技法身上釘了幾枚 */
  nailed: Map<string, number>;
}

export const freshSignature = (): SignatureState => ({
  blows: 0, growth: 0, embers: 0, gate: null, keen: false, whetted: false, ice: null, dues: [], rewrite: 0, hatched: 0, doom: null, blood: 0, counted: 0, drunk: 0, corpses: 0, rising: [], slashes: 0, riveted: false, gulp: 0, nailed: new Map(),
});
