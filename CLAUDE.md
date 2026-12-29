# 長生卷

單人網頁修仙文字遊戲，核心是輪迴。純前端，沒有後端與帳號。

設計文件（遊戲內容與數值的依據）：https://claude.ai/artifact/WjxyKBu8Vo8wDEUMm2G5Jf
實作前先讀最新版。設計內容不要抄進這份檔案。文件標「決定」的照做，標「建議」的可調整。

## 指令

- `npm install`：安裝套件（Node 22 以上）
- `npm run dev`：開發伺服器
- `npm test`：測試；單檔用 `npx vitest run tests/game.test.ts`
- `npm run typecheck`：型別檢查
- `npm run build`：產生單一檔案 `dist/index.html`，雙擊即可玩
- `npm run simulate`：自動玩數千世，改數值後用它檢查平衡；加 `-- --origins` 只跑無靈根與六個特殊出身，加 `-- --physiques` 比較各體質的戰力，加 `-- --relics` 比較飾品，加 `-- --without=trades,ways,demonic` 從滿級輪迴樹拿掉幾頁來比較

## 結構

- `src/data/*.json`：所有內容與數值（境界、出身、靈根、後果、技法、功法、靈根天賦、體質、輪迴樹、地圖、奇遇、秘境、坊市、破境丹藥、丹藥與丹毒、洞府與丹方、宗門、宗門秘傳、宗門內部地圖與設施、宗門秘境、陣盤、主輔共鳴、正魔規矩、主線線索、劇情人物、召喚物、敵人、施放條件、裝備、飾品、結局、成就、文案）
- `src/core/`：遊戲規則，不碰 DOM。`game.ts` 的 `act(save, action)` 是改變狀態的唯一入口；`battle.ts` 是不碰存檔的戰鬥模擬，`fighter.ts` 把角色整理成戰鬥單位，`travel.ts` 處理移動、遊歷、遇敵與坊市；`expedition.ts` 是秘境的入口；`adventure.ts` 處理奇遇的觸發與選擇；`rewards.ts` 的 `applyEffects` 統一套用奇遇、商品與戰利品的效果
- 宗門（`sects.json`）：`sect.ts` 是身份、入門、晉升與離開，`sect-hall.ts` 是差事、兌換、大比與敵宗。鎮派功法用 `layers`，每層寫當時的完整效果；`arts.ts` 決定目前生效的功法與能用的技法。十八宗都已開放。新增宗門只加資料：宗門、地點、功法、三門技法、弟子、內部地圖，圖示在 `place-icons.ts`，景色在 `sect-scenery.ts` 與 `landmarks.ts`
- 宗門內部（`sect-grounds.json`）：`places` 是各宗共用的設施，`facilities` 是專屬設施，`customs` 是宗風，`grounds` 是十八宗的內部地圖。設施由 `facility.ts` 的 `applyFacility`（action `useFacility`）使用，宗風用 `training.ts` 的 `customOf` 讀取，成果記在 `life.training`，不跨世保留。目前只有七宗有專屬設施與宗風，其餘十一宗等使用者決定，不要自行補。畫面在 `ground-view.ts`，各宗景色是同一套山水：`sect-scenery.ts` 是地勢與構圖，`landmarks.ts` 是一宗一座的巨大主景，`ink-land.ts` 是共用筆法（遠峰、浮岩、石柱、山崖、霧），太白劍宮的巨劍插山另在 `sword-peak.ts`（使用者決定的風格，不要飛劍、不要像十字架）；深淺兩套顏色是 `style.css` 的 `--t-*`，不用濾鏡壓暗。建築的樣子在 `ground-icons.ts`（住處各宗不同），建築避開畫面中央的主景，高度在六成以上的會自動墊浮岩或石柱，由 `life-view.ts` 與各州地圖切換，對話框在 `sect-view.ts`
- 師門三人組（`circle.ts`、`circle-story.ts`、`sects.json` 的 `circle`）：升內門時由 `formCircle` 定下可拜的師父、同期同門與掌權長老，記在 `life.sect.circle`（名字、情誼、隱脈師父出手過的大境界），關係走向記在 `life.flags`（`mentor:`、`rival:`、`elder:` 開頭），離宗一併清除。劇情放在 `adventures.json`，`during: "circle"`，只在自家山門度過時間後由 `stirCircle` 觸發，條件可用 `bonds`、`maxRank`；文案用 `{mentor}`、`{rival}`、`{elder}`、`{hermit}`、`{magnate}` 代名字，凡顯示都要經過 `fillNames`（提示文字 `hint` 不代換）。文案要正派魔道都通用。敵人加 `who` 就會顯示那個人的名字
- 師父類型（`types.ts` 的 `Mentor`）：隱脈 `hermit`、實權 `magnate`、嚴師 `strict`、倦世 `weary`，說明與沒有名字時的稱號在 `circle.mentors`，探望在 `circle.visit`；後兩位在舊存檔沒有名字，一律用 `mentorName` 讀。通用拜師只有前兩位，宗門可用 `mentorStory` 換成自己的拜師奇遇（要寫 `without` 排除四種 `mentor:`），用 `joinGear` 在入門時發裝備。太白劍宮是範本（`taibaiChooseMentor` 三劍三師），烈陽谷是 `lieyangChooseMentor`（嚴師與實權二選一），凌霜閣是 `lingshuangChooseMentor`（隱脈與實權二選一），庚金宗是 `gengjinChooseMentor`（實權與嚴師二選一），太清神宮是 `taiqingChooseMentor`（嚴師與隱脈二選一）。鎮嶽門是 `zhenyueTakeWatch`，兩種守門方式定下嚴師或隱脈的取向，`mentorName` 讓師父固定是聽印長老；他目盲且不離石門，擋災改用 `mentorGuard` 的說法。宗門可用 `circleVisit` 換掉探望師父的文案與效果，沒寫的類型或效果沿用 `circle.visit`；師門頁的說明用 `mentorAbout`，沒寫的沿用 `circle.mentors`。丹鼎閣不拜活人，`mentorBook` 以《試藥殘札》為師，`dandingInheritNotes` 定下隱脈或實權的取向；一律用 `mentorBookOf` 判斷，書不會離去也不能替人擋災，寫活人師父的五則共用劇情（`masterGuidance`、`masterLegacy`、`hermit` 開頭三則）以 `except` 跳過，新增這類劇情要比照。金剛寺不立個別師父，`jingangFirstLesson` 只定下嚴師或隱脈的取向，`nameOf` 一律稱師父為苦行方丈，不合方丈的共用師父劇情以 `except` 排除（使用者決定），只留「師父的茶」。實權師父的奪舍線（`magnate` 開頭的五則）依使用者決定全遊戲暫停，以 `paused` 停用並保留原文，不要刪也不要自行恢復；`except` 讓烈陽谷、凌霜閣、庚金宗與丹鼎閣在恢復後仍跳過，五則要一致
- 各階日常：差事用 `minRank`、`maxRank` 限定階級；傳功堂、靈脈等十八宗共用的設施寫在 `sect-grounds.json` 的 `commons`；晉升條件一律由 `sect.ts` 的 `promotionNeeds` 產生；真傳爭奪名額是 `sect-hall.ts` 的 `contendQuota`；長老的堂口在 `duty.ts`，案子是 `during: "court"` 的奇遇
- 各宗共用的劇情（`sects.json` 的 `sharedStories`）：使用者決定每宗都要有自己的奇遇與宗門內容，不再共用。`mentor` 是師父劇情、`daily` 是山門日常，列在 `retiredBy` 的宗門就不會遇到；某宗補齊專屬拜師或日常奇遇後，把它加進去，不要再逐則寫 `except`。先前替金剛寺與鎮嶽門留下的「師父的茶」也一併停用。師兄弟、長老、戰事與堂口還沒有任何一宗有專屬版，暫時沿用。《失約的師弟》與《只有一個真傳名額》只給正派（`sect: "righteous"`）：`@rival` 在魔道會變成正派弟子，不要讓正派做出囚禁、擄人這類事，魔道也沒有推舉。文案由使用者提供，不要代寫
- 宗門秘境（`sect-trials.json`、`sect-trial.ts`、`ui/trial-view.ts`）：十八宗共用三種模板 `arena`、`vein`、`stele`，各宗只寫 `ways`（每類一段專屬文案）、`final`、`drops` 與 `words`；進度也在 `life.delve`，不佔 `realmsVisited`，每十年一次（`life.sect.lastTrial`），保送記在 `life.sect.pass`。演武的剩餘氣血由 `Fighter.health` 帶進下一場。同門爭奪是 `delve.dispute`，滅口只有魔道能選。戰利品與五大秘境共用 `expeditions.json` 的 `loot`。祖師遺刻只埋懸念、不說破主線，讀過記在 `meta.pages`
- 正派與魔道（`factions.json`、`demonic.ts`、`discipline.ts`）：魔道不能用貢獻直接晉升，只能血鬥（`challenge`，只看境界，死鬥）或魔令（`writ`，貢獻達標，記在 `life.sect.writ`），兩者最後都走 `sect.ts` 的 `raise`。目標倒下後由 `during: "writ"` 的奇遇決定下場，六個魔宗各一則（id 為 `writ_宗門`），第二個選項是該宗特色；文案用 `{target}`、`{prey}` 代目標與其宗門。惡名 `life.infamy`、仇家 `life.feuds` 離宗後仍在，奇遇可用 `minInfamy`。真傳以上由 `stirUsurper` 引來挑戰，讓位或落敗降一階。正派有月俸、`refuge` 退回山門，犯門規（`offenseOf`）者在山門會遇上 `during: "cliff"` 的思過崖。差事用 `faction` 分正魔
- 血擂與血稅（`factions.json` 的 `arena`、`tithe`，`blood-arena.ts`、`tithe.ts`）：六個魔宗不辦大比，改開血擂，屆數沿用 `lastTournament`。彩頭留在 `life.sect.arena`，收手（`leaveArena`）才到手，落敗全失；勝後等待處置或抉擇時一律用 `arenaPause` 判斷，其他行動都擋住。不給一般取勝的所得，也不致死。血稅每十年一次，從 `lastTithe` 起算，只在自家山門由 `stirTithe` 送帳紙（記在 `titheNoted`，會打斷打坐），過了寬限執法弟子上門；血與壽元的兌換率和無相魔宗的血祭相同，改一邊要兩邊一起改。長老改為收帳。玩法與帶情節的文案經使用者同意，數值是 Claude 先定。大比只有正派，`finishBout` 仍要能結算舊存檔裡魔道還沒比完的大比
- 宗主（`sects.json` 的 `leader`）：目前只有六個魔宗、太白劍宮、烈陽谷、凌霜閣、金剛寺、庚金宗、太清神宮、丹鼎閣與鎮嶽門有，文案由使用者寫定，不要改字，也不要自行替其他正派補。大殿依階級漸進揭露（`sect-view.ts` 的 `leaderLine`）：外門與內門只見傳聞，真傳知其名，長老才見理念與語錄。晉升、離宗與立護道大陣時各有一句寫進日誌（`acquainted` 讓經歷過某則奇遇的人晉升時改看另一句）；護道那句與花費同一則，因為大殿只顯示最後一則。各宗一則元嬰奇遇，id 為 `leader宗門`
- 陣盤（`plates.json`）：通用陣法系統完成前的暫行做法，只留這一世（`life.plates`），與陣法類秘傳共用 `loadout.formation`，能不能佈下一律用 `canLay`
- 流派（`roots.json` 的 `schools`：體、丹、神識、魂、血、魅、屍、無相）：借用技法的 `element` 欄位但不是靈根，不參與相剋；流派技法學會就能用，只由宗門傳授。`anyRoot` 的技法不看靈根
- 召喚物（`minions.json`）：丹靈、屍傀、怨魂，跟在主人之後出手；沒有 `ethereal` 的會替主人擋招。回復氣血一律經過 `battle.ts` 的 `mend` 或 `absorb`，新的負面狀態要讓承受者的 `afflictions` 加一。新增戰鬥效果要同時改 `battle.ts`、`mastery.ts` 的 `strengthen`、`skill-text.ts` 與 `choreography.ts`；會持續的效果還要在 `battle-status.ts` 的 `statusesOf` 加一項，並在 `status-icon.ts` 畫圖示，血條下方的狀態框才看得到
- 裝備（`gear.json`、`gear.ts`）：劍、衣服、靈寶各一格，效果沿用 `Passive`，說明由 `describePassive` 產生。來源只有奇遇的 `gear` 效果（可用 `id` 指定某一件）、遊歷與宗門差事；寫了 `sect` 的是宗門專屬，不會隨機得到；戰鬥是否掉落看 `encounter.gearChance`。不跨世保留
- 熟練度（`balance.mastery`、`mastery.ts`）：技法分五重，記在 `life.mastery`，依實戰施放次數累積，不跨世保留。戰鬥一律使用 `ownSkill`／`refineSkill` 算出的技法；敵人的重數隨大境界提高
- 宗門出身（`bornInSect`）從練氣期就住在山門；修為還到不了自家山門的弟子由 `map.ferry` 的宗門飛舟接送，見 `map.ts` 的 `ferryHome`
- 破境丹藥（`pills.json`、`pills.ts`）：收在 `life.pills`，突破時選一枚服用，每次限一枚。來源只有奇遇、秘境、宗門與煉丹，坊市不賣；`target` 為 `major` 的任何大境界都能用，只由極品成丹附帶得到。成功率上限在 `balance.breakthrough.maxRate`
- 洞府（`abode.json`、`abode.ts`）：固定在 `site`，結丹後開闢，跨世保留。等級記在 `meta.abode`，並複製一份到 `life.abode` 供規則讀取，兩者只由 `abode.ts` 一起改。設施一律用 `facilityValue`、`facilityLevel` 讀，人不在洞府就是 0。在洞府打坐時，奇遇的 `kinds` 算 `abode`。畫面在 `abode-view.ts`，景色與設施畫在 `abode-scene.ts`（石門落日，筆法與各宗相同），設施的樣子隨等級改變，顏色是 `style.css` 的 `.land.abode-land`
- 丹毒（`elixirs.json`、`toxicity.ts`）：使用者寫定的三段（40 濁氣積鬱、80 丹毒攻心），只有打坐與靜養會消退。服丹一律走 `takeElixir` 或 `swallow`，丹毒、極品與「不假外物」才會一致。清毒散收在 `life.training.antidotes`，坊市丹藥買下當場服用
- 煉丹（`abode.json` 的 `recipes`、`alchemy.ts`）：洞府丹房或自家宗門的丹房（依階級）都能開爐，丹爐等級不夠時要有丹方（`life.recipes`）。煉成的收在 `life.medicines` 與 `life.pills`，其中極品另記在 `life.superb`，取出丹藥一律用 `takeOut`。靈材只有一種，記數量（`life.ingredients`），不做草藥背包。清單畫面 `alchemy-view.ts` 由洞府與宗門共用
- 心魔戰（`inner-demon.ts`、`balance.innerDemon`）：大境界突破在閉關後先打一場，對手是自己的複製體，心境 5 時與本人相當，愈穩愈弱（雙方只差一成就幾乎分出勝負，調整時每次只動一兩個百分點）；輪迴樹的心魔強度是整體戰力，攤到六項屬性；打滿回合比剩餘氣血，平手算守住；落敗即突破失敗，大敗走火入魔。戰報放在突破結果的 `battle`，畫面先演戰鬥再揭曉
- 金丹品級（`golden-core.ts`、`balance.goldenCore`）：百分制評分與五品由使用者寫定，效果到元嬰才生效。功法熟練度（`life.artMonths`、`balance.artYears`）依主修年月累積，目前只影響這項評分。聚靈陣每級 2 分，要在洞府裡結丹才算
- 施放條件（`conditions.json`）：七種，每格一個，記在 `loadout.conditions`，沒寫就是就緒即放。`battle.ts` 的 `meetsCondition` 判定，不符就看下一格。敵人的技法不帶條件
- 五重化境：每門技法在 `skills.json` 的 `branches` 各有兩條，`change` 依效果的 `type` 改既有欄位，`add` 附加新效果；新增技法一定要寫兩條，不能只是加傷害。選定記在 `life.masteryBranches`，本世不能改（`chooseMasteryBranch`），由 `masteredSkill` 併進技法。敵人沒有化境
- 雙道統（`arts.json` 第三層的 `branches`、`arts.ts` 的 `artBranch`）：十八宗鎮派功法修到第三層二選一，記在 `life.artBranches`，本世不能改（`chooseArtBranch`）。`passive` 寫完整效果並取代第三層，沒選之前、敵人與被壓回低層的人用原本那一層。輔修照樣折算
- 主輔共鳴（`resonances.json`）：功法各有 `tags`，主修與輔修各佔一邊就生效，`sect` 代表任何鎮派功法。一律用 `activeResonances` 讀取；共鳴的被動不折算。輔修係數只由 `arts.ts` 的 `secondFactor` 決定：五成、道心不移、共鳴相生、散道歸元取最高的一項，不相乘也不相加；合體起固定為 1
- 失傳功法（`arts.json` 有 `lost` 的六門）：不屬宗門、不看靈根，只由秘境與奇遇取得，帶著秘卷的出身也抽不到。學過的再遇上會化為修為
- 道統、共鳴與失傳功法專用的戰鬥被動在 `art-rules.ts`，說明寫在 JSON 的 `description`，改數值要連說明一起改。門檻用 `under`，輔修折算時不縮放（`passive.ts` 的 `COUNTS`）。負面狀態落定的地方都要呼叫 `battle.ts` 的 `reflect`，鑑心鏡法才映得回去
- 會花靈石的技法（散財陣雨）：戰鬥只回報 `stonesSpent`，由 `fighter.ts` 的 `payStones` 在戰後扣
- 內門與真傳技法只由宗門傳授，`rank: "wander"` 的技法只由奇遇與秘境取得
- 宗門秘傳（`heirlooms.json`、`heirloom.ts`）：每宗一件，取得條件寫在 `requires` 與 `trial`，物品本身依 `kind` 沿用陣法、技法（`rank: "secret"`）、功法或被動。只留這一世（`life.heirlooms`）。目前只有五宗有，其餘等使用者決定，不要自行補
- 特殊出身（`origins.json` 有 `special` 的六種、`origins.ts`）：使用者寫定種類與代價，不要自行增減，也不放肉身詞條。投胎時以 `balance.specialOriginChance` 隨機，或用輪迴點指定下一世（`meta.destined`，投胎前可退）。長處與代價寫在 `effects`，與輪迴樹共用 `BoonEffects`；天生神通是 `innate`，與體質神通並存（`Fighter.innates`）；專屬奇遇用 `origins` 限定。`pending` 是尚未開放的部分（白尾）
- 特殊出身的奇遇 `during`：`fate` 前世仇家（遊歷與打坐都可能找上門，機率在 `balance.fate`）、`delve` 踏入秘境時的遺骨敘事、`kin` 人妖混血遇上妖獸。地點的 `ruin` 標記傳說時代遺跡，上古遺族在那裡的奇遇檢定放寬
- 無靈根：`life.roots` 是空陣列，一律用 `life.ts` 的 `isRootless` 判斷，讀 `roots[0]` 前要先想到它。修練倍率用 `balance.tempering`（依大境界），`auraOf` 固定為 1；技法只能用 `anyRoot` 與流派的，宗門只收 `element: null` 的；不受相剋所制，也不會靈根受損
- 主線線索（`clues.json`、`clues.ts`）：共八條主線（`data.ts` 的 `mainClues`），另有 `side: true` 的旁證《凡軀之證》，只有無靈根與上古遺族拿得到，不列入《破界》的門檻；記在 `meta.clues` 永久保留，每條只給一次輪迴點，一律用 `gainClue` 取得。`fragments` 是拆開分別取得的碎片（五宗秘傳各一片，`meta.clues` 記的是碎片 id），湊齊才顯示全文。文本是使用者寫定的，不要改字；「凡軀之證」（文件第七條）已提前開放：無靈根結嬰必得，上古遺族另有元嬰奇遇；《高空餘響》（`skyEcho`）在突破化神時機率感悟，或在無聲殘殿取得，《墜落者遺骨》（`fallenBones`）走完倒懸古宮必得，《斷橋之證》（`brokenBridge`）由合體期的定點事件 `sealedGuest` 取得，敗了或沒說動他可以再去；這三條是 Claude 依使用者的要點撰寫
- 劇情人物（`characters.json`、`characters.ts`）：每個人有數段 `beats`，條件與選項沿用奇遇的格式並併入 `adventures`（`during: "story"`），（`beatAt` 會找所有 `during: "story"` 的奇遇，不限人物）抵達或遊歷到 `locations` 且境界、`flags` 符合就必定發生，過了 `maxStage` 就錯過。`asides` 依先前選擇補句子，結果可用 `flags`／`without` 分支；`pages` 是人物留下的文字，讀過記在 `meta.pages`。`echoes` 列出會帶到下一世的重大選擇，原則上只能改台詞，不能影響劇情；澄雲是使用者寫定的例外，上一世的約定會多出選項、取回寄物。新增人物只加資料。手稿原文由使用者撰寫，不要改字
- 無名當主（`pawn.ts`、`balance.pawn`、`characters.json` 的 `pawnbroker`）：事件大綱由使用者寫定，文字是 Claude 撰寫。選項的代價寫在 `price`（`years` 壽元、`luck` 運氣、`renown` 聲望達標後連貢獻與情誼一併交出）與 `stoneShare`（手上靈石的比例），能不能付一律用 `whyCannotAfford`。`pawnDoll` 是替死木偶，死鬥落敗時最先用掉，秘境裡也有用，渡劫除外；`pawnFaded` 讓遊歷的奇遇變少，`pawnMap` 能再入一座秘境，`pawnBroken` 之後不再出現。贖回的東西寫在 `spoils`，並清掉對應的旗標。跨世帳本是輪迴樹「塵緣未盡」一級（`pawnLedger`），是 `echoes` 只改台詞的另一個例外：練氣時可贖回上一世當過的一樣，上一世決裂或掀桌則不能。寫了 `unique` 的裝備與陣盤不會隨機得到
- 條件過濾（`adventure.ts`）：`Choice`、`Outcome`、`Aside` 共用 `Condition`（`flags`、`without`、`echoes`、`withoutEchoes`、宗門階級的 `minRank` 與 `maxRank`、跨世加成 `boon`、還沒得到的線索 `withoutClues`）；`retellings` 是奇遇開場的另一種說法，第一則相符的取代 `text`，例如已是長老的人遇到殘札原主；`Aside` 另可用 `lastCause`、`withoutLastCause` 看上一世怎麼結束（`meta.lastCause`，結局的 `flag`，沒有則為 `cause`）。畫面與模擬器一律用 `openChoices` 取看得到的選項，送出的 `index` 是資料中的原次序；全部不符時保留最後一項，所以最後一項要是抽身離開
- 澄雲（`companion.ts`、`balance.chengyun`、`texts.json` 的 `chengyunSeclusionNotes` 與 `chengyun`）：劇情照一般人物寫在 `characters.json`。`keepItem` 自動挑最高階的裝備或破境丹記在 `meta.keptByPainter`，`retrieveKeptItem` 在下一世初見取回，不含技法；結為道侶後的一次護道用 `hasCompanion` 判斷，出手用 `spendCompanion`，排在柳青禾與隱脈師父之後；定界殘圖是一次性的：`unfoldScroll` 在第一場有敵方領域或法則的戰鬥開場抹平領域，沒有領域才抵消一條法則，戰報寫在 `Fighter.prologue`，勝算預估照算但不消耗。閉關留字只在打坐滿 `worldlyMonths` 且沒被打斷時擲骰，抽中就取代 `worldlyChanges`（以上三項是使用者寫定的）。`cyFinalCompanion` 在第二劫壓下敵方領域與衰朽界域，並替《破界》補一段結尾
- 境界與時間尺度：共八境二十四小階段，按境界索引的陣列都要有八項（設施的 `years` 也是）；裝備止於六階古寶，換算品階時要封頂。各境界打坐、沉澱與遊歷一次花多少月寫在 `balance.pace`，用 `pace.ts` 的 `paceOf` 讀，沒寫的境界沿用前一段；平靜遊歷的所得按月數縮放。單次閉關滿 `worldlyMonths` 且沒被打斷，日誌加一則 `texts.json` 的 `worldlyChanges`（道侶可能改成留字）
- 化神以上：低一個大境界的尋常對手可用威壓遣退（`travel.ts` 的 `canIntimidate`，action `intimidate`；死鬥、有名字的、秘境裡的與宗門場合都不行）。神識探查是 `divine-sense.ts` 的 `probe`，神識不低於對方才看得到完整技法與被動
- 領域與殘界法則（`domains.json`、`domains.ts`）：規則由使用者寫定。五座領域煉虛解鎖，可選的由 `openDomains` 決定（主修功法 `tags` 相合的，有「萬法隨心」才五座全開），`loadout.domain` 為 null 時依主修對應，用 `domainOf` 讀；四種法則不受神識壓制，只綁在道標強敵與倒懸古宮。規則寫在 `rules`，由 `battle.ts` 的 `domainRule`、`lawOf` 讀取，開場對撞是 `clashDomains`。直接攻擊一律經過 `smite`（因果鏡面）、回復一律經過 `mend`（枯榮、衰朽），否則規則會漏掉。本場生效的規則在 `BattleReport.field`，戰鬥畫面在回合章下方列出
- 合體與大乘：技法四格，輔修由 `arts.ts` 的 `secondFactor`／`isWhole` 完整生效。這兩境沒有相當的尋常敵人，遊歷取勝的所得會遞減
- 渡劫（`tribulation.json`、`tribulation.ts`、`ui/tribulation-view.ts`）：大乘圓滿後 `startTribulation`，進度在 `life.delve`（`TribulationDelve`），全程不花時間，只能迎戰、整備或在第三劫前收劍。三劫的法則、領域、強度與護道寫在 `steps`，眼前這一劫一律由 `tribulationEncounter` 產生，`wards` 依旗標扣掉法則並把文字放進戰報開頭（`Encounter.prologue`）。傷勢以比例帶進下一劫（`health`、`qi`，過劫回復 `recover`）。`lawCycle` 讓法則輪替，生效的是哪一條一律用 `battle.ts` 的 `lawsAt`。落敗直接是《道消劫下》，任何保命手段都不適用。護道（`prepareGuard`）記在 `life.flags` 的 `sectGuard`、`arrayGuard`，離宗會失去前者
- 結局（`endings.json`）：`minStage` 限定境界，`asides` 依旗標補段落，結算時把符合的旗標記在 `settlement.asides`
- 道標強敵（`bosses.json`、`bosses.ts`）：四名，固定守在天外古域，action `challengeBoss`，`kind: "boss"` 的死鬥，不能威壓，動手前暫退沒有代價。勝過的記在 `life.defeatedBosses`，道韻記在 `life.rhymes`，列入大境界突破的「道韻」因子，衝擊大境界後不論成敗歸零（有「道韻長存」時失敗會保留）
- 陣法是 `loadout.formation` 的獨立欄位，不佔技法格，出手在主人之後
- 地圖分州（`regions`），每州對應一個大境界（`realm`），州內的 `foes` 與門檻都落在其中；例外是宗門與寒關城，築基就能去；天外古域（`outerVoid`）的敵人橫跨化神與煉虛。地點寫了 `sealed` 就還不能進入，內容是顯示的說明。道路第三項是月數。遊歷的地點用 `foes` 寫敵人境界的上下限，敵人以玩家修為加減後不超出它（`map.ts` 的 `foeStage`），地圖標籤與難易也由此而來；打太弱的對手所得遞減（`balance.travel.gapReward`）。新增地點要有自己的敵人、奇遇，圖示在 `place-icons.ts`（圓章裡的小景，與宗門建築共用 `ink-props.ts` 的筆法，器物的顏色是 `.place-icon` 的 `--t-*`）、州的底圖在 `map-terrain.ts`、一州一座的主景在 `region-marks.ts`（與宗門同一套山水筆法 `ink-land.ts`，顏料是 `.land.州名` 的 `--t-*`，介面顏色才用 `--m-*`；地點腳下的浮岩、石柱、山丘由座標自動產生），且 `foes` 下限的境界至少要有一種敵人出得來
- 靈根（`roots.json`）：單靈根的 `purity` 只加在自己本屬性的出手，敵人沒有；特殊靈根主修相合的功法才有 `matchedMultiplier`（`life.ts` 的 `rootMultiplier`、`arts.ts` 的 `isAttuned`），本屬性技法另有 `ownDamage` 加成，代價寫在各元素的 `drawback`。特殊靈根不參與相剋，投胎時只單獨出現，附生是例外
- 殘軀（`consequences.json`、`crippled.ts`）：癱瘓與筋脈俱損，一世只會有其中一種，向死而生等增益也寫在後果裡。一落下就強制觸發 `during: "crisis"` 的破局奇遇，選項的 `relearn` 給基礎功法與技法並轉化熟練度（`balance.relearn`）。能不能修習一律用 `canStudy` 判斷。`basic` 功法從練氣就有第一層，只由破局奇遇取得
- 體質（`physiques.json`、`physique-rules.ts`、`physique.ts`）：共 26 種，清單、敘述與玩法由使用者寫定，不要自行增減；敘述 `lore` 的風格由使用者選定：混沌用史冊傳聞（像前人留下的紀錄，帶一點故事），其餘用古籍典雅（四字起頭的短句）；數值依模擬調過，再改要跑 `npm run simulate -- --physiques`（只有體質不同的對打）與 `--physique=<id> --lives=48`（固定體質過完整世，留空為沒有體質）。資料的欄位名稱照使用者的原稿，由 `readPhysique` 翻譯：`passive` 路線相合時乘 `matchFactor`，代價與常駐神通放 `fixed` 不放大，修行規則放 `traits`，一律用 `life.ts` 的 `traitsOf` 讀。沒有寫 `routes` 的不拘路線，也不放大。先天劍骨、天生道體、真龍寶體、通明靈體已移入體質，不要再做成出身。抽三選一的待選清單在 `life.physiqueDraw`，選定後寫進 `life.physique`，天忌劫體的 `trespassStages` 放寬地點門檻（`map.ts` 的 `isTrespassing`，秘境除外），這一世累積的變化（饑渴、吞噬、回溯、越階、承襲的技法）在 `life.bodyState`。神通的時機除了開戰與瀕死，還有每隔幾回合（`cycle`）、召喚物倒下或對手陷入負面狀態（`feast`）、開戰前獻出壽元（`vow`，由 `fight` 的 `offer` 發動）。沒有作用的效果寫在 `pending`。`legacy` 與 `renamed` 是舊體質的對照，轉換舊存檔用，不要刪
- 秘境（`expeditions.json`、`expedition.ts`）：地點的 `realm` 決定玩法，每個一世只能去一次（`life.realmsVisited`）。`cave` 雲夢古洞逐層戰鬥（樓層在 `map.secretRealm`）、`tower.ts` 高塔三選一（頂層固定是使用者選定的問天人，`answers` 是三種回答，打法寫在 `enemies.json` 的 `asking`；要指定守關者就在 `fight` 寫 `enemyId`，沒寫會從當地敵人隨機抽）、`maze.ts` 沙海迷宮、`voyage.ts` 燈火航程、`palace.ts` 倒懸古宮（每上一層燃壽 15 年，有「燃壽無悔」時 8 年，用 `burnYears` 讀，守關戰不致死，戰敗或逃離遺落一半行囊，走完必得線索《墜落者遺骨》）；進度在 `life.delve`。途中所得先進行囊 `haul`，離開時才由 `haul.ts` 套用。畫面在 `realm-view.ts`，遠景與動效在 `realm-art.ts`（只畫一次並沿用節點）；五座秘境各有深淺兩套顏色變數，在 `style.css` 的秘境段落。改數值後用 `npm run simulate` 看圓滿率
- 秘境異寶（`treasures.json`、`treasure.ts`、`treasure-offer.ts`、`ui/treasure-text.ts`）：九件，種類與效果由使用者寫定，不要自行增減；機率、天靈根與燈靈的數值是 Claude 先定。附生不了的人煉入肉身，得到該寶物 `body` 寫的專屬能力（記在 `life.embodied`，用 `treasurePassive` 讀；使用者要有大獎的份量，不要只加數值），本命同種靈根則淬成天靈根（`canRefine`）。`body` 的說明寫在 JSON，改數值要一起改。走完秘境時由 `offerTreasure` 判定，落空記在 `meta.treasureMisses`，下次機率更高；遇上後擺在 `life.treasureOffer`，取捨之前只能送 `claimTreasure`。只留這一世（`life.treasures`），圖鑑記在 `meta.collection.treasures`。新增秘境的收尾要記得呼叫 `offerTreasure`，宗門秘境不給。物品類型的 id 用 `curio`，因為 `treasure` 是靈寶
- 附生靈根與天靈根：附生的特殊靈根在 `life.roots` 裡，另記在 `life.graft`，所以會用技法、能入宗門；品級、純度、相剋與結算只看 `naturalRoots`。讀靈根等級一律用 `gradeOf(life)`，不要直接用 `rootGrade(life.roots)`。單靈根以海市靈泉淬成天靈根時 `life.heavenly` 為真，等級在 `roots.json` 的 `heavenly`，投胎抽不到；靈根受損就失去
- 殘界法印（`life.imprint`、`Fighter.imprint`）：法則只落在對手身上，`battle.ts` 一律用 `lawOn(unit, id)` 判斷某人是否受某條法則影響，場上的 `lawOf` 只管輪替與雷罰認定。心魔不帶法印
- 飾品（`relics.json`、`relics.ts`）：秘境最深處的獎勵，每件只會得到一次，收藏在 `meta.relics`；每世選帶幾件（`meta.equipped`，格數 `relicSlots`），投胎時鎖定到 `life.relics`。使用者決定一件一個特殊機制，不要做成純數值，另有八組成對效果（`pairs`，兩件都帶著才生效），跨世養成不做；數值與成對的內容是 Claude 先定。戰鬥機制寫在 `passive`（型別在 `relic-rules.ts` 的 `RelicPassive`，由 `battle.ts` 判讀），戰鬥外的寫在 `rules`，一律用 `relic-effects.ts` 的 `relicSum` 讀，飾品與成對效果相加；`past` 是含靈玉蟬依上一世死因給的能力。這一世的進展（連坐月數、納元珠、燈芯、鈴與銅錢的次數、羅盤、玉簡）在 `life.relicState`，跨世的是 `meta.purse` 與 `meta.slip`。說明寫在 JSON 的 `description`，改數值要連說明一起改，畫面用 `describeRelic`。抄進玉簡的技法只算借來的，不能刻成前塵遺物；從正途學會同一門時要呼叫 `masterCopied`。修為增加與封頂一律走 `life.ts` 的 `addCultivation`，納元珠才存得到溢出的部分；打坐加成用 `pace.ts` 的 `streakFactor`；前往一地的月數用 `map.ts` 的 `journeyMonths`（歸舟燈為 0，相鄰與否仍看 `travelMonths`）。改數值後跑 `npm run simulate -- --relics`（對打）與 `--wear=auraRing,rivulet --lives=40`（帶著過完整世，留空為不帶）
- 跨世加成（`boons.ts`）：輪迴樹的節點與情境、特殊出身共用 `BoonEffects`，飾品不在內，規則一律用 `boonSum`、`boonFactor` 讀取，不要分開算；開關或擇優而不該相加的（提早輔修、輔修係數）用 `boonBest`
- 輪迴樹（`perks.json`、`perks.ts`）：內容是使用者寫定的，不要自行增減或改價格。`upgrades` 是強化節點，`valuesByLevel` 每一項是該級的總值，不逐級相加；`scenarios` 是情境，解鎖後每世選擇開關，結算點數加成在 `pointBonusPct`。資料的效果 `type` 由 `perks.ts` 翻譯成 `BoonEffects`。`note` 是補充說明，`pending` 是部分效果未開放，`unavailable` 是整個不能買、也不擋後面的節點；系統做好後拿掉並補上翻譯。投胎時鎖定到 `life.upgrades`、`life.scenarios`，之後的調整只影響下一世。介面上「天賦」專指戰鬥中的靈根天賦，不要用來稱呼輪迴樹節點
- 輪迴樹的「道途」頁（`perks.json` 的 `pages`、分支的 `page`）：十三個中後期節點，種類與效果由使用者寫定，價格是 Claude 先定。`minStageReached` 對 `meta.highestStageReached`、`requireTribulationSeen` 對 `meta.tribulationSeen`，未達成的由 `isRevealed` 判定，畫面只畫剪影，不能透露名稱與效果；`requireUnlocked` 是看得到但還不能買
- 輪迴樹的「百業」「本命」「魔途」三頁：前兩頁的方向由使用者選定，節點內容、數值與價格是 Claude 先定，可以調整，沒有境界門檻。本命的分支寫 `route`（對應 `physiques.json` 的 `routes`），每世只走 `meta.route` 那一條，投胎時由 `perks.ts` 的 `lockedUpgrades` 濾掉其餘，規則裡不必再判斷；戰鬥被動在 `way-rules.ts`。看處境才生效的加成（佩劍、秘境交手、血鬥與魔令、位階、惡名）由 `fighter.ts` 的 `situational` 換成被動。`meta.lineage` 是上一世以真傳或長老之身終老的宗門，`meta.lastRecipes` 是上一世的丹方，都在結算時更新。追兵批數用 `huntersFor`，秘境的起始資源用 `fullVigor`、`fullWater`、`fullLamp`，失手遺落的比例用 `lossRate`（畫面用 `lostShare`），不要直接讀設定
- 野外功法與技法（`wild.ts`）：不屬宗門、不是秘傳的功法與 `rank: "wander"` 的技法，結算時併入 `meta.unlockedWildArts`、`unlockedWildSkills`；偏門承緒選定的記在 `meta.heirArt`，投胎時由 `inheritWild` 帶上。「殘卷眼力」要加權的奇遇與戰利品由 `lore.ts` 的 `isLore` 判斷，秘境戰利品的權重經過 `haul.ts` 的 `lootFavor`。`lore.ts` 不能引用其他規則模組，否則會循環載入
- 圖鑑（`collection.ts`、`ui/codex-view.ts`、`ui/collection-view.ts`）：歷世得到過的功法、技法、裝備、秘傳、陣盤與丹藥記在 `meta.collection`，由 `act` 在每次行動後比對這一世的持有物統一記錄，新增取得途徑不必另外寫；當場用掉、不進持有物的（`takeElixir`）才要自己呼叫 `addToCollection`。飾品直接讀 `meta.relics`。「收藏」分頁直接列出資料檔的全部內容，未取得只顯示問號、類型、品階與屬性，不透露名稱與效果；「見聞」分頁是書架（`ui/bookshelf-view.ts`，使用者要求一個項目一本書）：線索、人物、祖師遺刻與每一類奇遇各一冊，新增奇遇類別會自動多一冊，翻開後以 CSS 分欄排成一頁頁。見聞跨世保留，查不到當時的人名，奇遇文字一律經過 `core/hearsay.ts` 的 `recall` 把 `{elder}` 等換成通用稱呼；讀起來不通順的在 `hearsay.json` 的 `fits` 另外指定，新增代名字的奇遇要讀過一遍。品階的算法在 `ui/item-grade.ts`，與整備畫面共用
- 成就（`achievements.json`、`achievements.ts`、`ui/achievement-view.ts`）：圖鑑的「成就」分頁，未達成的也直接列出條件與進度。`condition` 由 `measure` 換算成進度與所需。`act` 每次行動後以 `noteAchievements` 比對，達成當下就記進 `meta.achievements` 並寫進日誌，之後失去條件也算數；結算時才算得出的由 `settleAchievements` 寫進大事紀。走完秘境記 `conqueredFlag`。成就不給輪迴點（使用者決定），獎勵形式由使用者決定中，不要自行補。新增成就只加資料；除原有十二個以外，種類與名稱是 Claude 先定
- 劫前餘裕：渡劫的劫後回復一律用 `tribulation.ts` 的 `recoveryAfter`，它在原有三成之外再加，只加在第一劫之後；引動天劫時由 `startTribulation` 記下 `meta.tribulationSeen`
- 化境重參：`mastery.ts` 的 `recast` 是唯一能改掉已定化境或道統的地方，每世一次，記在 `life.recastUsed`
- 改版前的輪迴樹（`perks-v13.json`）：只用來替舊存檔退還點數，以及讓當時進行中的一世保有加成（`life.carried`），不要刪
- 前塵遺物（`keepsake.ts`）：結算時刻印一件裝備或非宗門技法，記在 `meta.marked`，下一世以 `during: "keepsake"` 的奇遇取回
- 奇遇（`adventures.json`）：連鎖以 `flags` 串接，宗門專屬的用 `only` 限定，不適合某些宗門的用 `except` 排除，`paused` 是暫時停用（不會遇到、不列入圖鑑，停在其中的存檔由 `save.ts` 的 `leavePaused` 放行），每個有選項的奇遇至少要有一個不花靈石的選項。主線真相未定，主線類只埋懸念
- 打坐事件：也放在 `adventures.json`，以 `during`（`sit` 打坐、`settle` 沉澱）與遊歷的奇遇分開，條件可用 `kinds`、`regions`、`minSitMonths`；機率在 `balance.sitting`，由 `game.ts` 的 `sit` 逐月判定。有選項的會打斷打坐，沒有選項的在坐完後合成一則。敵人寫 `@local` 會取當地的敵人。場景在自家山門的宗門奇遇（有 `only` 的專屬奇遇，與藏經閣的燈、山門烽火等各宗共用的）寫 `during: "sit"`、`kinds: ["sect"]`，只在自家山門打坐時遇到；山門內不能遊歷，不要寫成遊歷的奇遇；會重複的權重要壓低，免得打坐一直被打斷
- `src/ui/`：畫面，只讀取狀態並送出 action
- 整備畫面（`loadout-view.ts`）：左邊人物與欄位，右邊格狀物品欄，裝備、丹藥、技法與功法共用同一種格子；圖示在 `item-icon.ts`，品階顏色用 `--grade-*`
- 色系：深淺兩套都用 `style.css` 開頭的 CSS 變數，新增畫面不要寫死顏色。切換與記憶在 `theme.ts`
- `src/ui/battle/`：戰鬥畫面，全部掛在 `stage.ts` 的同一個時鐘上（倍速、慢動作、頓幀）。`rig.ts` 是姿勢表、骨架與 `drawFigure`（整備頁也用），修士畫在 `cultivator.ts`、六種異獸畫在 `beasts.ts`、靈寶在 `treasure.ts`，共用 `ink.ts` 的筆觸；`palette.ts` 是各屬性與四套布景（深淺、死鬥）的顏色；`scene.ts` 布景、`camera.ts` 鏡頭、`vfx.ts` 粒子與地面痕跡、`schools.ts` 各屬性的飛行物與命中、`lettering.ts` 招式名與傷害數字；`choreography.ts` 把戰報逐行演成動作。敵人造型在 `enemies.json` 的 `look`
- 戰鬥動作：`cloth.ts` 的 `hang` 讓衣襬、廣袖、髮絲與獸尾慢半拍跟上，與畫法無關，換成分層人物圖也能沿用；`rig.ts` 的 `flow` 讓腰腿先動、手腕最後到；近身出招一律先蓄勢（`coil`），命中的停頓、震動與擊退寫在 `choreography.ts` 的 `BLOW`。施法（使用者決定不要劍往前指、法術從手裡發出；以下演法是 Claude 參考《覓長生》先定）：修士一手背劍、一手劍指豎在胸前（`seal`），法術由 `conjure` 在身周的 `orbit` 成形，再以劍指號令（`bid`）射出；天雷、地突、靈藤用 `invoke`。手的畫法在 `hands.ts`（握劍、劍指、握拳、放鬆）。目前只有狐形異獸有專屬的伏身、躍擊與尾巴慣性，其餘異獸等使用者看過再補。特效要克制，墨暈（`bleed`）只用在重擊
- 各宗技法的演出：`repertoire.ts` 以技法 id 對應十八宗的技法（水箭連珠、火球術、地刺、冰錐術與宗門以外的技法沿用 `choreography.ts` 依屬性的通用演法），大件圖像（鐘、浪、山、冰、鼎、幡、鎖鍊等）畫在 `forms.ts`，起手與號令在 `cue.ts`，近身、揮劍、連發等共用身法在 `moves.ts`。真傳絕招在 `ultimates.ts`（滄海狂濤在 `repertoire.ts`），巨象畫在 `spectacle.ts`：使用者要每宗絕招都有大場面，節奏是天地變色（`dusk`）、巨象成形、停一息、一擊、餘勢，要動到整個場地，各宗不用同一種巨象；內外門技法刻意收斂，才襯得出絕招。石化、鐵骨、冰封用 `stage.coat` 直接染在人物身上；大塊填色在夜裡用 `solidTone`，否則會亮成一片。每招的構想是 Claude 先定。新增宗門技法沒有寫演出也能播，會走通用演法；演出要兼顧徒手、異獸與站在右邊的一方，段數一律用 `land` 結算。同一宗的三招要是三種不同的構想，不能只把前一招放大；雷要粗、有份量（使用者決定）
- 戰鬥畫面是古風水墨（使用者決定）：雅正、清冷、克制、留白。墨暈過渡只用在衣襬、袖口、獸毛、遠山薄霧與題字的底，血條、玉牌等介面一律平塗；不用發光、加亮疊色、全屏閃白與螢光色。動畫中不用 `shadowBlur`、`filter`，粒子上限 120。傷害平常白字、暴擊紅字，不加大字；戰報不顯示回合。深色由 `palette.ts` 換一套顏色與月白線條，不用濾鏡壓暗。飛劍（`flyingSword`、`stage.ts` 的 `BLADE_SLOTS`）橫列在主人身旁，劍尖一律朝向對手（使用者決定），不要環繞或指向天空。新增屬性要在 `palette.ts` 對應樣式並在 `schools.ts` 補演出，沒有對應的一律用水墨氣勁 `qi`
- 字體是霞鶩文楷（`src/ui/fonts/wenkai.woff2`，OFL），只收遊戲用到的字。新增文案後若有字變成系統楷體，照 `scripts/subset-font.py` 開頭的說明重跑
- `tests/`：規則與存檔的測試

技術：TypeScript、Vite、Vitest，不使用前端框架。戰鬥畫面用 Canvas 2D。

## 規則

- 內容與數值一律放 JSON，不寫死在程式裡。
- 會花時間的行動都經過 `advanceMonth`，壽元與狀態才會一致。
- 亂數只用 `Rng`，不用 `Math.random`。亂數狀態跟著存檔，重新整理不能改變結果。
- 修改存檔結構時提高 `version`，並在 `save.ts` 轉換舊存檔，同時更新驗證。
- 不要在載入途中讀 `localStorage`：以 `file://` 開啟時 Chromium 可能讀到空的，`main.ts` 會等兩個畫面更新後才啟動。
- 顯示的數字一律不寫小數（使用者決定）：用 `core/numbers.ts` 的 `whole`、`percent`、`signedPercent`，累積量用不進位的 `tally`；倍率寫成百分比，例如 1.3 倍寫 130%。只改顯示，規則裡的數值照舊。JSON 文案也不寫小數。
- 畫面文字用 `h()` 以文字節點加入，不用 `innerHTML`。
- 介面與文案用繁體中文，任何地方都不使用 emoji。
