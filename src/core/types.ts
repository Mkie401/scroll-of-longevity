import type { Soul } from './signature-rules';
import type { BoonEffects, DomainId, LawId, MazeContent, SkillConditionId } from './data';

export type AttributeId = 'insight' | 'mood' | 'luck';
export type CombatId = 'hp' | 'qi' | 'attack' | 'defense' | 'speed' | 'spirit';
export type Tier = 'light' | 'medium' | 'severe';
export type EnemyKind = 'beast' | 'human';
export type DeathCause = 'lifespan' | 'daoDeath' | 'retire' | 'secretRealm' | 'sectWar' | 'tribulation' | FinalChoice | EnemyKind;
/** 擊碎處決陣靈後，在斷橋前的抉擇 */
export type FinalChoice = 'breakBound' | 'carveNight';
/** 大乘期籌備護道的兩條路 */
export type GuardWay = 'sect' | 'array';
export type EntryKind = 'normal' | 'good' | 'bad' | 'milestone';

export interface Entry {
  /** 事件發生時的年齡（月） */
  age: number;
  text: string;
  kind: EntryKind;
}

export interface Affliction {
  id: string;
  /** 隨時間消退的剩餘月數 */
  monthsLeft?: number;
  /** 只有靜養才會減少的剩餘月數 */
  restMonthsLeft?: number;
  /** 回到此階段時解除（修為盡廢） */
  untilStage?: number;
}

/** 劇情戰鬥勝敗各接哪一段奇遇；避而不戰算敗 */
export interface Sequel {
  won?: string;
  lost?: string;
}

/** 遊歷遇上、尚未決定迎戰或避開的敵人 */
/** 宗門帶來的戰鬥：戰爭、大比、離宗比試與追殺 */
export type EncounterKind = 'war' | 'tournament' | 'leaving' | 'pursuit' | 'heirloom' | 'prison' | 'quota' | 'blood' | 'usurper' | 'writ' | 'writClaim' | 'feud' | 'boss' | 'tribulation' | 'arena' | 'tithe' | 'enforcer' | 'scourge' | 'assembly' | 'breakout' | 'crime' | 'quarry' | 'siege'
  /** 後期強敵：隱世老祖、上古兇獸、渡劫殘魂 */
  | 'elder' | 'hunt' | 'remnant'
  /** 懸賞榜上的妖獸、逃犯，與盯上貨箱的劫修 */
  | 'bounty'
  /** 壓低境界與後輩比試 */
  | 'lesson';

/** 師門三人組：師父、同期的同門、掌權長老 */
export type CircleRole = 'mentor' | 'rival' | 'elder';

export interface Encounter {
  enemyId: string;
  stage: number;
  /** 個體強弱，乘在全屬性上 */
  strength: number;
  /** 死鬥：落敗則這一世直接結束 */
  deadly: boolean;
  /** 奇遇引發的戰鬥，得勝後額外給予的戰利品 */
  spoils?: string;
  sequel?: Sequel;
  kind?: EncounterKind;
  /** 宗門任務，得勝後給予的貢獻 */
  merit?: number;
  /** 得勝後找到裝備的機率 */
  gearChance?: number;
  /** 對手是三人組的哪一位，顯示他的名字 */
  who?: CircleRole;
  /** 對手的名字；三人組以 who 為準 */
  name?: string;
  /** 開打時對手與自己剩餘氣血的比例，沒寫就是全滿 */
  foeHealth?: number;
  ownHealth?: number;
  /** 得勝後增加的惡名，與結下仇家的機率 */
  infamy?: number;
  feudChance?: number;
  /** 對手展開的領域，與這個地方的殘界法則 */
  domain?: DomainId;
  laws?: LawId[];
  /** 法則不同時生效，每滿幾回合輪到下一條 */
  lawCycle?: number;
  /** 論道會本屆的規矩，雙方都要守 */
  rule?: string;
  /** 開場的第一條戰報 */
  prologue?: string;
  /** 與兇獸的第幾次交手，與自己剩餘的靈力比例 */
  bout?: number;
  ownQi?: number;
  /** 與老祖的賭注，與交給女冠的那門技法 */
  stake?: Stake;
  lent?: string;
  /** 站在眼前的是敗在天劫下的前世 */
  past?: Fallen;
}

/** 押給老祖的東西 */
export type Stake = { kind: 'years' } | { kind: 'stones' } | { kind: 'gear'; id: string };

/** 還沒分出勝負的兇獸：下一次是第幾次交手，雙方剩餘的比例，與上次交手時的年齡（月） */
export interface Hunt {
  id: string;
  bout: number;
  foe: number;
  health: number;
  qi: number;
  since: number;
}

/** 敗在天劫下的那一世，留在落雷原的樣子 */
export interface Fallen {
  name: string;
  roots: string[];
  art: string | null;
  skills: { id: string; level: number; branch?: string }[];
}

/** 獵名榜上的人；tier 為 raids.json 的 marks，gear 是他身上的裝備，沒有就換成靈石 */
export interface Mark {
  tier: string;
  sect: string;
  name: string;
  gear: string | null;
  /** 已經死了，或躲了起來 */
  gone: boolean;
}

/** 魔宗長老的獵名榜與血洗山門 */
export interface Raids {
  /** 揭榜時的年紀，還沒揭過是 -1 */
  listedAt: number;
  marks: Mark[];
  /** 正在對付榜上的第幾人，與所用的手法 */
  chasing: { index: number; way: string } | null;
  siege: { sect: string; wins: number; health: number } | null;
  /** 上一次攻打山門的年紀，沒有過是 -1 */
  lastSiege: number;
  /** 正在尋仇的那一宗，與到幾歲為止 */
  grudge: { sect: string; until: number } | null;
}

/** 後期強敵在這一世的紀錄 */
export interface LegendState {
  /** 已分出勝負的，不論輸贏；其中勝過的 */
  met: string[];
  beaten: string[];
  hunts: Hunt[];
  /** 向老祖學來的看家本領，一世一門 */
  craft: string | null;
  /** 還沒嵌進裝備的獸核，與已嵌好的（裝備 id 對獸核） */
  spare: string[];
  cores: Record<string, string>;
}

/** 斂息或張揚 */
export type Stance = 'veil' | 'flaunt';
/** 會被天痕抹去記憶的舊識；ally 是柳青禾 */
export type Acquaintance = CircleRole | 'ally';

/** 天道在這一世留下的痕跡 */
export interface Heaven {
  /** 0 到 100，過了門檻就加深一級 */
  trace: number;
  stance: Stance | null;
  /** 上次改換姿態、有人忘記你與落下試雷時的年齡（月），沒有過為 -1 */
  stanceAge: number;
  lastForgot: number;
  lastThunder: number;
  /** 各地被坐空的月數 */
  drained: Record<string, number>;
  /** 洞府多養了一道靈脈 */
  vein: boolean;
  forgotten: Acquaintance[];
  kept: Acquaintance[];
  /** 看出的天劫破綻 */
  breaches: number;
}

export type BreachWay = 'sight' | 'order' | 'miss';

/** 魔令：升階前要完成的一件事 */
export interface Writ {
  task: string;
  /** 目標所屬的正派與名字 */
  sect: string;
  name: string;
  /** 已選定的手法，還沒動身為 null */
  approach: string | null;
}

/** 記著你的人，日後會來尋仇 */
export interface Feud {
  sect: string;
  name: string;
}

/** 進內門時定下、這段宗門歲月都圍繞著他們的三個人。關係的走向另記在 life.flags */
export interface Circle {
  /** 可拜的師父都先有名字，選定後看 flags；舊存檔沒有 strict 與 weary，一律用 circle.ts 的 mentorName 讀 */
  names: { hermit: string; magnate: string; strict?: string; weary?: string; rival: string; elder: string };
  bond: Record<CircleRole, number>;
  /** 上次與他們有事發生、以及上次探望各人時的年齡（月） */
  lastMet: number;
  visited: Partial<Record<CircleRole, number>>;
  /** 隱脈師父出過手的大境界，每個境界只有一次 */
  guarded: number[];
}

/** 師父的類型：隱脈、實權、嚴師、倦世 */
export type Mentor = 'hermit' | 'magnate' | 'strict' | 'weary';

export type HallId = 'elixir' | 'justice' | 'affairs';

/** 長老執掌的堂口 */
export interface Duty {
  hall: HallId;
  /** 接掌與上次結算季數時的年齡（月） */
  since: number;
  countedAt: number;
  /** 丹堂的份例，或執法堂積下的案子 */
  stock: number;
  dispatch: { id: string; sentAt: number } | null;
  /** 上次把功勞折成貢獻時的年齡（月） */
  paidAt: number;
}

/** 寶庫架上的一件東西；兌換後留著空位 */
export interface VaultItem {
  kind: 'gear' | 'ware' | 'plate' | 'recipe' | 'rare';
  id: string;
  sold: boolean;
}

/** 寶庫目前擺出的一批，還沒看過為 null */
export interface Vault {
  /** 第幾批 */
  edition: number;
  items: VaultItem[];
  /** 這一批已請執事換過 */
  reshuffled: boolean;
}

/** 刻在祖師堂、留給下一世的貢獻與裝備 */
export interface Bequest {
  merit: number;
  gear: string | null;
}

export interface Membership {
  id: string;
  /** 0 起算：外門、內門、真傳、長老 */
  rank: number;
  /** 可用來兌換的貢獻 */
  merit: number;
  /** 累計貢獻，決定能否晉升，兌換不會減少 */
  totalMerit: number;
  /** 入門時的年齡（月） */
  joinedAge: number;
  /** 還是外門時為 null */
  circle: Circle | null;
  /** 在門中的聲望 */
  renown: number;
  duty: Duty | null;
  /** 秘境名額之爭進行到第幾場，與最近一次參加的屆數（沒參加過為 -1） */
  quota: number | null;
  lastQuota: number;
  /** 保送進下一次宗門秘境，最近一次進去的屆數（沒去過為 -1），以及集到的祖師印記 */
  pass: boolean;
  lastTrial: number;
  marks: number;
  /** 魔道：領下的魔令，最近一次發起血鬥與被人挑戰時的年齡（月，沒有過為 -1） */
  writ: Writ | null;
  lastDuel: number;
  lastUsurped: number;
  /** 正派：最近一次領月俸時的年齡（月，沒領過為 -1，從入門起算） */
  lastStipend: number;
  /** 魔道：正在打的血擂，沒有為 null */
  arena: ArenaRun | null;
  /** 魔道：最近一次繳清血稅（長老為收帳）與收到帳紙時的年齡（月，沒有過為 -1） */
  lastTithe: number;
  titheNoted: number;
  vault: Vault | null;
  /** 長老：請出來、還沒用掉的鎮宗之寶，與這一世刻下的功勞 */
  regalia: string | null;
  bequest: Bequest | null;
  /** 前世刻下、還沒取回的裝備 */
  inherited: string | null;
}

/** 一趟血擂：碗裡的彩頭在收手時才到手，落敗則歸對手 */
export interface ArenaRun {
  wins: number;
  merit: number;
  /** 還沒依境界換算的靈石 */
  stones: number;
  /** 折算成打坐月數的修為 */
  months: number;
  /** 帶進下一場的氣血比例 */
  health: number;
  /** 剛倒下、等你處置的人；處置過為 null */
  fallen: string | null;
}

/** 在宗門的設施裡練出來、這一世有效的東西 */
export interface Training {
  /** 開過鋒的裝備與剩餘月數 */
  tempered: { id: string; monthsLeft: number }[];
  /** 氣血與防禦的永久增減（比例） */
  body: { hp: number; defense: number };
  /** 在劍塚悟得的天賦 */
  insights: string[];
  /** 御劍追擊強化過幾次 */
  pursuit: number;
  /** 收著的清毒散 */
  antidotes: number;
  /** 有次數限制的事各做過幾次 */
  uses: Record<string, number>;
  /** 在各宗門的大比中，單屆最多勝過幾場 */
  bouts: Record<string, number>;
}

/** 叛門後的追殺 */
export interface Pursuit {
  sect: string;
  huntersLeft: number;
}

/** 雲夢古洞：逐層擊敗守關者 */
export interface CaveDelve {
  kind: 'cave';
  /** 0 起算的樓層 */
  floor: number;
  /** 這一層的守關者已被擊敗 */
  cleared: boolean;
}

/** 高塔：每層三選一，氣力用盡便跌落 */
export type BountyKind = 'hunt' | 'capture' | 'escort' | 'search';

/** 一張懸賞；酬勞在貼出時就定下 */
export interface Bounty {
  kind: BountyKind;
  /** 貼榜的城鎮，與要去的地方 */
  town: string;
  target: string;
  /** 事情相當於哪個階段的難度，酬勞由此而定 */
  stage: number;
  stones: number;
  /** 另給的東西，沒有則為 null */
  extra: string | null;
  enemyId?: string;
  name?: string;
  /** 揭榜後才有：到這個年紀（月）為止 */
  deadline?: number;
  done?: boolean;
}

/** 舊貨攤上的一件東西；depth 是看穿它要多好的眼力 */
export interface StallItem {
  look: string;
  ware: string;
  depth: number;
  sold: boolean;
}

export interface BarterOffer {
  ask: string;
  give: string;
  done: boolean;
}

/** 一座城鎮這一期的存貨與榜文 */
export interface TownStock {
  edition: number;
  board: Bounty[];
  stall: StallItem[];
  barter: BarterOffer[];
  /** 這一期買過、下一期才會再到貨的商品 */
  bought: string[];
}

export interface TownState {
  /** 到過的城鎮 */
  stocks: Record<string, TownStock>;
  /** 揭下的榜文 */
  bounties: Bounty[];
  /** 打聽到、還沒遇上的事 */
  rumors: { adventure: string; location: string }[];
  /** 買過情報的秘境 */
  intel: string[];
}

export interface TowerDelve {
  kind: 'tower';
  /** 已經登上的層數 */
  floor: number;
  vigor: number;
  /** 眼前三條路的 id */
  options: string[];
  /** 正在交戰的那條路 */
  chosen: string | null;
  /** 收進行囊的東西，離開時才到手 */
  haul: string[];
  /** 事先買過情報 */
  informed?: boolean;
}

export interface MazeCell {
  kind: MazeContent;
  /** 不是真的就是海市蜃樓 */
  real: boolean;
  /** 曾走到相鄰處，看得見這裡的景象 */
  near: boolean;
  /** 已看破是幻象 */
  exposed: boolean;
  visited: boolean;
}

/** 沙海迷宮：在水用盡前找到唯一一座真的宮殿 */
export interface MazeDelve {
  kind: 'maze';
  cells: MazeCell[];
  /** 相通的兩處 */
  links: [number, number][];
  at: number;
  water: number;
  /** 正在進行的戰鬥；from 是敗退後回到的地方 */
  fight: { from: number; loot: string[]; boss: boolean } | null;
  haul: string[];
}

/** 迷霧航程：燈火耗盡就會死 */
export interface VoyageDelve {
  kind: 'voyage';
  leagues: number;
  lamp: number;
  /** 以修為續過幾次燈 */
  kindled: number;
  options: string[];
  fight: { loot: string[]; boss: boolean } | null;
  haul: string[];
}

/** 宗門秘境的三種試煉 */
export type TrialKind = 'arena' | 'vein' | 'stele';

export interface TrialOption {
  /** 屬於哪一類，本宗獨有的收尾為 final */
  tier: string;
  /** 用哪一段描述 */
  way: number;
  loot: string[];
}

/** 同門看中同一件東西 */
export interface Dispute {
  name: string;
  /** 就是同期入門的那個人 */
  rival: boolean;
  loot: string;
  /** 對方已經採到的東西 */
  carried: string[];
  fighting: boolean;
}

export interface TrialDelve {
  kind: TrialKind;
  sect: string;
  /** 已勝的場數，或看過的碑數 */
  step: number;
  /** 演武為剩餘氣血的比例，採掘為剩餘步數，殘碑為心神 */
  vigor: number;
  options: TrialOption[];
  /** 正在交戰的那條路 */
  chosen: number | null;
  dispute: Dispute | null;
  /** 每趟只會與同門相爭一次 */
  disputed: boolean;
  haul: string[];
}

/** 倒懸古宮：每推進一層都要燃去壽元 */
export interface PalaceDelve {
  kind: 'palace';
  /** 已經通過幾層 */
  floor: number;
  haul: string[];
  /** 事先買過情報 */
  informed?: boolean;
}

/** 渡劫：三劫連戰，敗於任何一劫這一世便到此為止 */
export interface TribulationDelve {
  kind: 'tribulation';
  /** 眼前是第幾劫 */
  step: 1 | 2 | 3;
  /** 帶進下一劫的氣血與靈力，都是比例 */
  health: number;
  qi: number;
  /** 處決陣靈已碎，等著在斷橋前作出抉擇 */
  deciding?: boolean;
  /** 這一劫用掉的破綻；撥動輪次時先行的是第幾條法則 */
  breach?: { way: BreachWay; first?: LawId };
}

/** 論道會籤表上的一席 */
export interface Entrant {
  /** 所屬宗門，散修為 null */
  sect: string | null;
  name: string;
  enemyId: string;
  stage: number;
  /** 個人強弱的偏差，另加上輪次的強度 */
  edge: number;
  /** 喬裝成散修的皇族之女，與她對你的態度 */
  heir?: 'stranger' | 'friend' | 'foe';
  /** 煉虛以上的對手會展開的領域 */
  domain?: DomainId;
  /** 這一世在低階組交過手的人，與上回是贏過他還是輸給他 */
  past?: 'won' | 'lost';
}

/** 低階組最後交手的那個人，到了元嬰組會再遇一次 */
export type OldFoe = Pick<Entrant, 'sect' | 'name' | 'enemyId'> & { past: 'won' | 'lost' };

/** 天衍論道會：五天的賽程，白天上臺、夜裡見人 */
/** 魔修易容潛入論道會 */
export interface DisguiseDelve {
  kind: 'disguise';
  group: number;
  day: number;
  /** 今晚還能做幾件事 */
  acts: number;
  /** 旁人的疑心，0 到 100 */
  suspicion: number;
  /** 各樁勾當多出來的把握 */
  prep: Record<string, number>;
  seen: string[];
  health: number;
  prize: string;
  /** 已經得手的那一樁 */
  job: string | null;
  /** 被識破之後，眼前是第幾道關卡 */
  gate: number | null;
  /** 事情已經了結，只剩離開 */
  over: boolean;
}

export interface AssemblyDelve {
  kind: 'assembly';
  /** assembly.json 的第幾組；元嬰以上的高階組白天辦事、夜裡上臺 */
  group: number;
  /** 第幾天，1 起算 */
  day: number;
  /** 自由活動的時段：低階組是夜裡，高階組是白天 */
  night: boolean;
  /** 這段時間還能做幾件事 */
  acts: number;
  /** 還沒爭到名額、在籤表上、比完了，或名額給了別人 */
  seat: 'open' | 'held' | 'done' | 'out';
  entrants: Entrant[];
  /** 自己在籤表上的位置 */
  self: number;
  /** 每一輪還在臺上的人，第一項是全部席次 */
  rounds: number[][];
  /** 剩餘氣血的比例 */
  health: number;
  /** 兩場之間還能做一件事 */
  breather: boolean;
  /** 已經看過練招的人 */
  scouted: number[];
  /** 這一屆遇過的場外事 */
  seen: string[];
  rule: string;
  prize: string;
  /** 押給當主的技法 */
  stake?: string;
}

export type Delve = CaveDelve | TowerDelve | MazeDelve | VoyageDelve | PalaceDelve | TrialDelve | TribulationDelve | AssemblyDelve | DisguiseDelve;

export interface Loadout {
  art: string | null;
  /** 元嬰起可輔修的第二門功法，效果打折 */
  second: string | null;
  /** 佈下的陣法 */
  formation: string | null;
  /** 煉虛後展開的領域；null 為依主修功法自動決定 */
  domain: DomainId | null;
  /** 依施放優先順序排列 */
  skills: string[];
  /** 各門技法的施放條件，沒有記下的為就緒即放 */
  conditions: Record<string, SkillConditionId>;
  /** 三刻斬天劍立下的誓：第幾種時限，沒選就是中間那一種 */
  vow?: number;
}

export type GearSlot = 'sword' | 'robe' | 'treasure';

export interface Gear {
  /** 這一世得到的裝備，每件只會有一份 */
  owned: string[];
  worn: Record<GearSlot, string | null>;
}

export type AbodeFacilityId = 'array' | 'furnace' | 'chamber';
/** 洞府各設施的等級，0 為尚未修建 */
export type Abode = Record<AbodeFacilityId, number>;

/** 體質在這一世累積的變化 */
export interface BodyState {
  /** 距離上次取勝幾個月，只有噬道之體會挨餓 */
  hungry: number;
  /** 吞噬過幾名死鬥中的對手 */
  devoured: number;
  /** 回溯過幾次死劫 */
  rewound: number;
  /** 越階取勝過，下一次大境界突破不受體質拖累 */
  overcame: boolean;
  /** 從上一世帶來的技法，不拘靈根都能施展 */
  inherited: string | null;
  /** 仙體解開了幾道封印，與還封著的天生靈根 */
  unsealed: number;
  sealedRoots: string[];
  /** 每解一道封印選定的仙人能力，依封印的次序 */
  powers: string[];
  /** 奪歲用過的次數與蛻殼最近用在哪個大境界 */
  reaped: { realm: number; used: number };
  shedRealm: number;
  /** 雙域的第二座領域；null 為自動 */
  secondDomain: DomainId | null;
}

/** 飾品在這一世的狀態 */
export interface RelicState {
  /** 上一世的死因，投胎時記下 */
  past: string | null;
  /** 在同一處連續打坐了幾個月 */
  satMonths: number;
  /** 納元珠存下的修為 */
  pearl: number;
  /** 長明燈芯：還沒用、正在燃、已燃盡 */
  wick: 'unlit' | 'lit' | 'spent';
  demonRetried: boolean;
  /** 含靈玉蟬已免去過一次走火入魔 */
  warded: boolean;
  /** 逐風鈴與前塵銅錢在哪個大境界用了幾次 */
  bells: { realm: number; used: number };
  coins: { realm: number; used: number };
  /** 羅盤所指的奇遇類別 */
  compass: string | null;
  /** 抄在玉簡裡的技法，與上一名落敗對手可抄的技法 */
  copied: string | null;
  seen: string[];
}

export type RerollKind = 'roots' | 'attributes' | 'origin';

export interface Birth {
  /** 各項重骰過幾次 */
  used: Record<RerollKind, number>;
  /** 悟性、心境、運氣未加成前的骰值 */
  rolls: Record<AttributeId, number>;
  /** 投胎時取的名字，用來分辨玩家改過沒有 */
  name: string;
  /** 出身是以輪迴點指定的 */
  destined: boolean;
  /** 這次投胎才第一次拜入的宗門，換掉時要一併撤回 */
  joined: string | null;
}

export interface Life {
  name: string;
  originId: string;
  /** 身上全部的靈根，附生的也在內 */
  roots: string[];
  /** 秘境異寶附生的特殊靈根 */
  graft: string | null;
  /** 唯一的本命靈根已淬成天靈根 */
  heavenly: boolean;
  attributes: Record<AttributeId, number>;
  birthMood: number;
  ageMonths: number;
  lifespanMonths: number;
  /** 0 起算的小階段：0 練氣前期、3 築基前期 */
  stage: number;
  maxStage: number;
  cultivation: number;
  /** 修為圓滿後繼續打坐的月數，提高下一次突破的成功率，突破後不論成敗都歸零 */
  settledMonths: number;
  afflictions: Affliction[];
  lifespanWarned: boolean;
  knownArts: string[];
  knownSkills: string[];
  /** 各門技法累積的熟練度，沒施放過的不列 */
  mastery: Record<string, number>;
  /** 各門技法選定的化境，選定後這一世不能更改 */
  masteryBranches: Record<string, string>;
  /** 各門鎮派功法第三層選定的道統 */
  artBranches: Record<string, string>;
  /** 每門功法主修過多少個月 */
  artMonths: Record<string, number>;
  /** 從心魔手中竊得的靈根天賦，記的是靈根 */
  stolenTalents: string[];
  loadout: Loadout;
  gear: Gear;
  /** 收魂甕裡的魂，與在甕口等著換進去的 */
  urn: { held: Soul | null; found: Soul | null };
  /** 體質，尚未覺醒為 null */
  physique: string | null;
  bodyState: BodyState;
  /** 等待選擇的體質；選定後為 null */
  physiqueDraw: { options: string[]; redraws: number } | null;
  /** 剛投胎、還沒踏入仙途時，重骰要用的底稿；選定體質或做了別的事就沒了 */
  birth: Birth | null;
  encounter: Encounter | null;
  /** 目前所在地點 */
  location: string;
  stones: number;
  town: TownState;
  /** 等待玩家選擇的奇遇 */
  adventure: string | null;
  /** 這一世遇過的奇遇 */
  adventures: string[];
  /** 奇遇連鎖留下的線頭 */
  flags: string[];
  /** 收著的破境丹藥，同一種可有多枚 */
  pills: string[];
  /** 收著的其他丹藥，隨時可以服用 */
  medicines: string[];
  /** 體內的丹毒 */
  toxicity: number;
  /** 到這個年齡（月）才能再服清毒散 */
  antidoteAge: number;
  /** 收著的丹藥中哪些是極品，同一種可有多枚；服用時先用極品 */
  superb: string[];
  /** 學會的丹方與手邊的靈材 */
  recipes: string[];
  ingredients: number;
  /** 洞府跨世保留，內容與 meta.abode 相同；還沒開闢為 null */
  abode: Abode | null;
  delve: Delve | null;
  /** 上次赴論道會是第幾屆；沒去過就沒有這一項 */
  lastAssembly?: number;
  /** 聽說過哪一屆論道會開鑼 */
  assemblyNoted?: number;
  /** 低階組最後交手的人 */
  oldFoe?: OldFoe;
  /** 這一世勝過哪些宗門的人 */
  beatenSects?: string[];
  /** 這一世進去過的秘境（地點 id），每個只能去一次 */
  realmsVisited: string[];
  /** 這一世擊敗過的道標強敵 */
  defeatedBosses: string[];
  legends: LegendState;
  heaven: Heaven;
  /** 從強敵身上得來、還沒用掉的道韻（強敵 id），下一次衝擊大境界時用掉 */
  rhymes: string[];
  sect: Membership | null;
  /** 離開過的宗門，這一世不再收留 */
  formerSects: string[];
  /** 離宗後，鎮派功法停留在當時的層數 */
  artLimits: Record<string, number>;
  pursuit: Pursuit | null;
  /** 魔道行事累積的惡名，離宗後仍在 */
  infamy: number;
  feuds: Feud[];
  /** 剛敗在手下、還沒決定怎麼處置的正派弟子 */
  captive: Feud | null;
  /** 在各處作惡時的年紀，以月計，鍵為「惡行:地點」 */
  crimes: Record<string, number>;
  raids: Raids;
  /** 做下日後會有餘波的事時的年紀，以月計 */
  deeds: Record<string, number>;
  /** 用過的人名，由舊到新，含自己與前幾世見過的 */
  metNames: string[];
  training: Training;
  /** 這一世得到的宗門秘傳 */
  heirlooms: string[];
  /** 這一世得到的陣盤，佈下一個才生效 */
  plates: string[];
  /** 各宗專屬陣法集到幾片殘陣，三片為完整 */
  formations: Record<string, number>;
  /** 還沒湊齊的功法殘頁 */
  fragments: number;
  /** 這一世新得到的主線線索，結算時計點 */
  clues: string[];
  /** 宗門大比進行到第幾場，0 起算 */
  tournament: number | null;
  /** 最近一次參加的是第幾屆大比，沒參加過為 -1 */
  lastTournament: number;
  /** 金丹品級，結丹前為 null */
  goldenCore: string | null;
  /** 這一世曾擊敗高一個大境界的敵人 */
  overcameRealm: boolean;
  /** 這一世生效的輪迴樹等級與情境，投胎時鎖定，之後的調整只影響下一世 */
  upgrades: Record<string, number>;
  scenarios: string[];
  /** 改版前投胎的一世沿用當時的加成 */
  carried?: BoonEffects[];
  /** 上一世最熟練的技法，再學會時不從一重開始 */
  remembered: string | null;
  /** 暗中習得的敵對陣營技法 */
  crossSkill: string | null;
  /** 帶在身上的飾品 */
  relics: string[];
  relicState: RelicState;
  /** 這一世得到的秘境異寶，用掉的不列 */
  treasures: string[];
  /** 異寶之中，已煉入肉身的靈根寶物 */
  embodied: string[];
  /** 擺在眼前、等著取捨的異寶 */
  treasureOffer: string[] | null;
  /** 殘界法印刻下的法則，只對敵人生效 */
  imprint: LawId | null;
  chronicle: Entry[];
  log: Entry[];
}

/** 前塵遺物：一件裝備或一門非宗門技法 */
export interface Keepsake {
  kind: 'gear' | 'skill';
  id: string;
}

/** 澄雲替你保管到下一世的東西 */
export interface KeptItem {
  kind: 'gear' | 'pill';
  id: string;
}

export interface PointLine {
  label: string;
  points: number;
}

export interface Settlement {
  name: string;
  originId: string;
  roots: string[];
  graft: string | null;
  heavenly: boolean;
  ageMonths: number;
  maxStage: number;
  endingId: string;
  /** 結局文字後面補上的段落，記的是對應的線頭 */
  asides: string[];
  lines: PointLine[];
  total: number;
  chronicle: Entry[];
  /** 可以刻上印記帶往下一世的東西 */
  keepsakes: Keepsake[];
}

/** 圖鑑：歷世得到過的東西，用掉或失去後仍在 */
export interface Collection {
  arts: string[];
  skills: string[];
  gear: string[];
  heirlooms: string[];
  plates: string[];
  /** 集齊過三片的宗門陣法 */
  formations: string[];
  /** 破境丹藥與其他丹藥 */
  pills: string[];
  /** 秘境異寶 */
  treasures: string[];
}

export interface Meta {
  points: number;
  lives: number;
  achievements: string[];
  /** 已領過的「靈根首次達境界」獎勵，格式為 靈根id:境界id */
  rootRealms: string[];
  originCounts: Record<string, number>;
  endingsSeen: string[];
  severeSeen: string[];
  /** 累計死於死鬥的次數 */
  timesSlain: number;
  /** 輪迴樹節點的等級，沒點亮的不列 */
  upgrades: Record<string, number>;
  /** 已解鎖的情境，與下一世要開啟的 */
  scenarios: string[];
  scenariosOn: string[];
  /** 加入過的宗門 */
  sectsJoined: string[];
  /** 成就商店買到的等級 */
  shop: Record<string, number>;
  /** 奇遇圖鑑 */
  adventuresSeen: string[];
  /** 得到過的飾品，與下一世要帶的 */
  relics: string[];
  equipped: string[];
  /** 上一世結束時剩下的靈石，與留在玉簡裡的技法 */
  purse: number;
  slip: string | null;
  /** 刻上印記、等著取回的東西 */
  marked: Keepsake | null;
  /** 以輪迴點指定的下一世出身，與付出的點數 */
  destined: { id: string; paid: number } | null;
  /** 上一世最熟練的技法 */
  lastSkill: string | null;
  /** 得到過的主線線索，拆開的線索以碎片計 */
  clues: string[];
  /** 讀過的人物手稿 */
  pages: string[];
  /** 上一世對劇情人物的重大選擇，只影響台詞 */
  echoes: string[];
  /** 上一世怎麼結束的：結局的 flag，沒有則為死因 */
  lastCause: string | null;
  keptByPainter: KeptItem | null;
  /** 開闢過的洞府 */
  abode: Abode | null;
  /** 歷世到過的最高小階段，結算時更新 */
  highestStageReached?: number;
  /** 歷世得過的野外功法與野外技法 */
  unlockedWildArts?: string[];
  unlockedWildSkills?: string[];
  /** 曾引動過天劫 */
  tribulationSeen?: boolean;
  /** 偏門承緒選定、投胎時帶上的野外功法 */
  heirArt: string | null;
  /** 下一世要走的本命道途 */
  route: string | null;
  /** 上一世以真傳或長老之身終老的宗門 */
  lineage: string | null;
  /** 上一世得過的丹方 */
  lastRecipes: string[];
  /** 前幾世用過的人名，由舊到新，結算時更新；取名時避開 */
  pastNames: string[];
  /** 走到秘境最深處卻沒遇上異寶的次數，遇上後歸零 */
  treasureMisses: number;
  /** 連續幾世沒有遇上仙體，遇上後歸零 */
  immortalMisses: number;
  collection: Collection;
  /** 最近一次敗在天劫下的那一世，沒有過為 null */
  past: Fallen | null;
  /** 刻在某一宗祖師堂的功勞，再拜入同一宗時取回 */
  bequest: (Bequest & { sect: string }) | null;
}

interface SaveBase {
  version: 43;
  /** 亂數狀態一併存檔，重新整理也無法改變結果 */
  rng: number;
  worldMonths: number;
  meta: Meta;
}

export type Save =
  | (SaveBase & { phase: 'birth' })
  | (SaveBase & { phase: 'life'; life: Life })
  | (SaveBase & { phase: 'settlement'; settlement: Settlement });

export type LivingSave = Extract<Save, { phase: 'life' }>;
