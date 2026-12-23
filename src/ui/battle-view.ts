import type { BattleLine, Side } from '../core/battle';
import type { BattleStatus } from '../core/battle-status';
import { byId, elements, enemies, gearItems, heirlooms, physiques, schools, skills } from '../core/data';
import { describePassive, slotName } from '../core/gear';
import { masteryName, refineSkill } from '../core/mastery';
import { realmIndex, stageName } from '../core/stages';
import type { BattleResult } from '../core/travel';
import { h, svg } from './dom';
import { chineseNumber } from './format';
import { innateText, physiqueGrade } from './physique-view';
import { describeSkill } from './skill-text';
import { statusIcon } from './status-icon';
import { playerLook } from './battle/look';
import { finale, perform } from './battle/choreography';
import { TONES, styleOf } from './battle/palette';
import { Stage } from './battle/stage';
import { themeButton } from './theme';

const SPEEDS = [1, 2, 3];
/** 戰報一行的高度，與 style.css 的 --report-line 相同 */
const REPORT_LINE = 28;
/** 氣血低於這個比例時血條示警 */
const LOW_HP = 0.25;
/** 倍速是操作偏好，與遊戲存檔分開保存 */
const SPEED_KEY = 'scroll-of-longevity.battle-speed';

function loadSpeed(): number {
  try {
    const saved = Number(localStorage.getItem(SPEED_KEY));
    return SPEEDS.includes(saved) ? saved : 1;
  } catch {
    return 1;
  }
}

function storeSpeed(speed: number): void {
  try {
    localStorage.setItem(SPEED_KEY, String(speed));
  } catch {
    // 存不了偏好不影響這場戰鬥
  }
}

/** 被動、裝備與秘傳：次要的小標籤，說明在滑鼠停留時顯示 */
function chip(name: string, description: string): HTMLElement {
  return h('span', { class: 'chip', title: description }, name);
}

/** 技法是一枚玉簡，左側小印寫屬性，施放時依屬性發光 */
function skillCard(name: string, element: string, note: string, description: string): HTMLElement {
  const kind = [...elements, ...schools].find(({ id }) => id === element)?.name ?? '通';
  const card = h('span', { class: 'skill-card', title: description },
    h('i', {}, kind), h('b', {}, name), note && h('small', {}, note));
  card.style.setProperty('--element', TONES[styleOf(element)].main);
  return card;
}

/** 舞台四角的回紋 */
const corner = (place: string): SVGElement =>
  svg('svg', { class: `corner ${place}`, viewBox: '0 0 34 34', 'aria-hidden': 'true' },
    svg('path', { d: 'M1 33V1H33M6 26V6H26V18H14V13H20' }));

const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** 短暫的提示動作，節奏跟著戰鬥倍速 */
function pulse(element: Element, frames: Keyframe[], duration: number, speed: number): void {
  if (!calm.matches) element.animate(frames, { duration: duration / speed, easing: 'ease-out' });
}

/** 增益用底色、減益用外框區分，不只靠顏色；說明在滑鼠停留時顯示 */
function statusBadge(): { element: HTMLElement; update: (status: BattleStatus) => void } {
  const element = h('li', { tabindex: 0 });
  let drawn = '';
  return {
    element,
    update: (status) => {
      const { id, good, name, detail, rounds, count } = status;
      const lasting = rounds ? `剩${rounds}回合` : '';
      const key = `${id}|${good}|${name}|${detail}|${rounds}|${count}`;
      if (key === drawn) return;
      drawn = key;
      element.className = good ? 'buff' : 'debuff';
      element.dataset.status = id;
      const amount = count ?? rounds;
      element.replaceChildren(
        statusIcon(status),
        ...(amount === undefined ? [] : [h('small', { 'aria-hidden': 'true' }, String(amount))]),
        h('div', { class: 'status-tip' }, h('b', {}, name), h('span', {}, detail), ...(lasting ? [h('span', {}, lasting)] : [])));
    },
  };
}

function chipGroup(label: string, chips: HTMLElement[]): HTMLElement {
  return h('div', { class: 'chip-group' }, h('b', {}, label), ...(chips.length ? chips : [h('span', { class: 'none' }, '無')]));
}

/** 像格鬥遊戲般播放戰報。勝負在播放前已決定並存檔，跳過或關閉都不影響結果。 */
export function showBattle(result: BattleResult, onClose: () => void): void {
  const { report, deadly, notes } = result;
  const enemy = byId(enemies, result.enemyId);
  const stage = new Stage({ player: playerLook(result.gear), enemy: enemy.look }, {
    deadly,
    realms: { player: realmIndex(result.playerStage), enemy: realmIndex(result.enemyStage) },
    auras: { player: 'heal', enemy: styleOf(enemy.element) },
  });
  const lines = report.rounds.flatMap((round) =>
    round.lines.map((line, index) => ({ line, round: index === 0 ? round.number : null })));

  const gauges = {
    player: createGauge('player', result.playerName, stageName(result.playerStage)),
    enemy: createGauge('enemy', enemy.name, stageName(result.enemyStage)),
  };
  const roundNumber = h('b', {}, '一');
  const medal = h('div', { class: 'round' }, h('span', {}, '回合'), roundNumber);
  const reportBox = h('div', { class: 'report-lines', tabindex: 0, role: 'log', 'aria-label': '戰報' });
  const verdict = h('p', { class: 'verdict' });
  const main = h('button', { type: 'button', class: 'button primary' }, '直接看結果');
  const speedButtons = SPEEDS.map((value) =>
    h('button', { type: 'button', onClick: () => chooseSpeed(value) }, `${value}x`));
  const skillChips = new Map(result.skills.map(({ id, mastery }) => {
    const skill = refineSkill(byId(skills, id), mastery);
    return [id, skillCard(skill.name, skill.element, masteryName(mastery), describeSkill(skill))];
  }));
  const born = result.physique && byId(physiques, result.physique.id);
  const passives = [
    ...result.arts,
    ...result.talents,
    ...(born ? [{ name: born.name, description: `${physiqueGrade(born)}，${describePassive(result.physique!.passive)}` }] : []),
  ].map((passive) => chip(passive.name, passive.description));
  const learned = [...skillChips.values()];
  const divine = born && (born.innate ?? born.trait);
  if (born && divine) {
    // 有些神通是常駐的特性，不會有施放的一刻
    const innate = skillCard(divine.name, 'none', '神通', innateText(born));
    learned.push(innate);
    if (born.innate) skillChips.set(born.innate.id, innate);
  }
  const gear = result.gear.map((id) => byId(gearItems, id))
    .map((item) => chip(item.name, `${slotName(item.slot)}，${describePassive(item.passive)}`));
  const secrets = result.heirlooms.map((id) => byId(heirlooms, id)).map((item) => chip(item.name, describePassive(item.passive!)));
  const dialog = h(
    'dialog',
    { class: 'slip battle', 'aria-label': deadly ? '死鬥' : '交鋒' },
    h('div', { class: deadly ? 'stage deadly' : 'stage' },
      stage.canvas, ...['top left', 'top right', 'bottom left', 'bottom right'].map(corner),
      h('div', { class: 'hud' }, gauges.player.element, medal, gauges.enemy.element)),
    h('div', { class: 'battle-bar' },
      h('div', { class: 'skill-cards', role: 'group', 'aria-label': '技能' }, ...(learned.length ? learned : [h('span', { class: 'none' }, '尚無技能')])),
      h('div', { class: 'speeds', role: 'group', 'aria-label': '戰鬥倍速' }, ...speedButtons),
      h('div', { class: 'chips' }, chipGroup('被動', passives), chipGroup('裝備', gear), secrets.length > 0 && chipGroup('秘傳', secrets))),
    h('div', { class: 'report' }, reportBox),
    h('div', { class: 'slip-choices' }, main, verdict, themeButton()),
  );

  let finished = false;
  let next = 0;
  let hp: Record<Side, number> = { ...report.maxHp };

  function createGauge(side: Side, name: string, stageLabel: string) {
    const meter = (kind: 'hp' | 'qi') => h('div', { class: `meter ${kind}` }, h('div', { class: 'track' }, h('i', { class: 'lost' }), h('i', { class: 'fill' })));
    const [hpMeter, qiMeter] = [meter('hp'), meter('qi')];
    const meters = h('div', { class: 'meters' }, hpMeter, qiMeter);
    let shown = report.maxHp[side];
    const value = h('span', {}, String(report.maxHp[side]));
    const badges = new Map<string, ReturnType<typeof statusBadge>>();
    const statuses = h('ul', { class: 'statuses', 'aria-label': '狀態' });
    return {
      element: h('section', { class: `gauge ${side}` },
        h('div', { class: 'gauge-name' }, h('b', {}, name), h('span', {}, stageLabel), value), meters, statuses),
      setHp: (current: number) => {
        const ratio = current / report.maxHp[side];
        value.textContent = String(Math.round(current));
        hpMeter.style.setProperty('--ratio', String(ratio));
        meters.classList.toggle('low', ratio > 0 && ratio < LOW_HP);
        if (current < shown) {
          pulse(meters, [
            { transform: 'translate(0)', filter: 'brightness(2.4)' }, { transform: 'translate(-5px, 2px)' }, { transform: 'translate(4px, -2px)' },
            { transform: 'translate(-2px, 1px)' }, { transform: 'translate(0)', filter: 'brightness(1)' },
          ], 260, stage.speed);
        }
        shown = current;
      },
      setStatuses: (list: BattleStatus[]) => {
        // 還在的狀態沿用原本的圖示，滑鼠停在上面時說明才不會閃掉
        for (const id of badges.keys()) if (!list.some((status) => status.id === id)) badges.delete(id);
        const elements = list.map((status) => {
          const badge = badges.get(status.id) ?? statusBadge();
          badges.set(status.id, badge);
          badge.update(status);
          return badge.element;
        });
        // 只增減有變動的徽章：重新插入會讓其他徽章的說明閃掉，也會重播彈出動畫
        for (const element of [...statuses.children]) if (!elements.includes(element as HTMLLIElement)) element.remove();
        elements.forEach((element, i) => {
          if (statuses.children[i] !== element) statuses.insertBefore(element, statuses.children[i] ?? null);
        });
      },
      setQi: (current: number) => {
        qiMeter.style.setProperty('--ratio', String(current / report.maxQi[side]));
        stage.setQi(side, current / report.maxQi[side]);
      },
    };
  }

  function showGauges(line: BattleLine, from: Record<Side, number>, ratio: number): void {
    for (const side of ['player', 'enemy'] as const) {
      gauges[side].setHp(from[side] + (line.hp[side] - from[side]) * ratio);
      gauges[side].setQi(line.qi[side]);
    }
  }

  function showStatuses({ statuses }: Pick<BattleLine, 'statuses'>): void {
    for (const side of ['player', 'enemy'] as const) gauges[side].setStatuses(statuses[side]);
  }

  function writeLine({ line, round }: (typeof lines)[number]): void {
    if (round !== null) {
      if (!finished && round > 1) {
        pulse(medal, [{ transform: 'rotateY(0)', filter: 'brightness(1)' }, { transform: 'rotateY(180deg)', filter: 'brightness(1.9)' }, { transform: 'rotateY(360deg)', filter: 'brightness(1)' }], 460, stage.speed);
      }
      roundNumber.textContent = chineseNumber(round);
      reportBox.append(h('h4', {}, `第${chineseNumber(round)}回合`));
    }
    reportBox.append(h('p', { class: line.side ?? undefined }, line.text));
  }
  const scrollToEnd = () => {
    reportBox.scrollTop = reportBox.scrollHeight;
  };
  // 手動捲動停下後對齊整行，最上面的字才不會被切掉一半
  reportBox.addEventListener('scrollend', () => {
    reportBox.scrollTop = Math.round(reportBox.scrollTop / REPORT_LINE) * REPORT_LINE;
  });

  /** 施放技法時點亮對應的技能 */
  function highlight({ side, action }: BattleLine): void {
    for (const [id, element] of skillChips) {
      element.classList.toggle('casting', side === 'player' && action.type === 'skill' && action.skillId === id);
    }
  }

  async function play(): Promise<void> {
    stage.banner(deadly ? '死鬥' : '交鋒', deadly ? 'deadly' : 'spar', 1050);
    await stage.wait(950);
    // 跳過時舞台會清掉等待中的動作，這個迴圈就停在原處，不會再往下執行
    while (next < lines.length) {
      const item = lines[next]!;
      const before = hp;
      const { line } = item;
      writeLine(item);
      scrollToEnd();
      highlight(line);
      next += 1;
      await perform(stage, line, next, (ratio) => showGauges(line, before, ratio));
      showStatuses(line);
      hp = { ...line.hp };
    }
    await finish();
  }

  async function finish(): Promise<void> {
    if (finished) return;
    finished = true;
    stage.clear();
    while (next < lines.length) writeLine(lines[next++]!);
    scrollToEnd();
    const last = lines.at(-1)?.line;
    if (last) {
      showGauges(last, last.hp, 1);
      showStatuses(last);
      stage.muster(last);
    }
    skillChips.forEach((element) => element.classList.remove('casting'));

    const won = report.winner === 'player';
    const reason = report.timeout ? '久戰未決，以剩餘氣血論勝負。' : '';
    const ending = won ? '你勝了。' : result.slainBy ? '你倒在了這裡。' : result.rescued ? '你敗了，千鈞一髮之際，柳青禾趕來救下了你。' : '你敗了。';
    verdict.className = won ? 'verdict good' : 'verdict bad';
    verdict.textContent = `${reason}${ending}${notes.length ? `${notes.join('，')}。` : ''}`;
    main.textContent = result.slainBy ? '回首此生' : '繼續修行';
    main.onclick = () => dialog.close();
    stage.banner(won ? '勝' : '敗', won ? 'won' : 'lost', Infinity);
    await finale(stage, report.winner, !report.timeout);
  }

  function applySpeed(value: number): void {
    stage.speed = value;
    dialog.style.setProperty('--speed', String(value));
    speedButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(SPEEDS[i] === value)));
  }
  function chooseSpeed(value: number): void {
    applySpeed(value);
    storeSpeed(value);
  }
  applySpeed(loadSpeed());

  /** 技能與裝備排成多行時，以整行為單位縮短戰報，整個畫面不必捲動 */
  function fit(): void {
    for (const fewer of [0, 1, 2]) {
      reportBox.style.setProperty('--fewer', String(fewer));
      if (dialog.scrollHeight <= dialog.clientHeight) break;
    }
    scrollToEnd();
  }

  showStatuses(report.opening);
  stage.muster(report.opening);
  main.onclick = () => void finish();
  dialog.addEventListener('close', () => {
    window.removeEventListener('resize', fit);
    stage.clear();
    stage.stop();
    dialog.remove();
    onClose();
  });
  document.body.append(dialog);
  dialog.showModal();
  fit();
  window.addEventListener('resize', fit);
  main.focus();
  stage.start();
  void play();
}
