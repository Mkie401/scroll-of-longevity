import { act, type Action } from '../core/game';
import { SAVE_KEY, createSave, loadSave, parseSave, storeSave } from '../core/save';
import type { Save } from '../core/types';
import { showBattle } from './battle-view';
import { birthView, destinyView } from './birth-view';
import { openDialog } from './dialog';
import { h } from './dom';
import { LifeView } from './life-view';
import { showOutcome } from './outcome';
import { showStory } from './place-view';
import { settlementView } from './settlement-view';
import { themeButton } from './theme';

export interface AppContext {
  dispatch: (action: Action) => void;
  openSaveMenu: () => void;
  currentSave: () => Save;
}

export function startApp(root: HTMLElement): void {
  let save: Save;
  let lifeView: LifeView | undefined;
  /** 剛投胎時先展示命格，再進入主畫面 */
  let revealing = false;

  const context: AppContext = { dispatch, openSaveMenu, currentSave: () => save };

  /** 命格還沒定就重新整理，回到同一個畫面，重骰的機會才不會不見 */
  const unsettled = (): boolean => save.phase === 'life' && save.life.birth !== null;

  function persist(): void {
    try {
      storeSave(localStorage, save);
    } catch {
      openDialog({
        title: '無法存檔',
        body: [h('p', {}, '瀏覽器拒絕寫入存檔。請先匯出存檔備份，再檢查瀏覽器的儲存空間或隱私設定。')],
        choices: [{ label: '匯出存檔', primary: true, onChoose: exportSave }, { label: '關閉' }],
      });
    }
  }

  function dispatch(action: Action): void {
    const result = act(save, action);
    save = result.save;
    revealing = action.type === 'reincarnate' || (revealing && ['rename', 'choosePhysique', 'redrawPhysique', 'reroll'].includes(action.type));
    persist();
    if (result.battle) showBattle(result.battle, render);
    else if (result.outcome) {
      const { outcome } = result;
      const reveal = () => showOutcome(outcome, save.meta, render);
      if (outcome.battle) showBattle(outcome.battle, reveal);
      else reveal();
    }
    else if (result.story) showStory(result.story, render);
    else render();
  }

  function render(): void {
    if (save.phase === 'life' && !revealing) {
      if (!lifeView || !lifeView.element.isConnected) {
        lifeView = new LifeView(context);
        root.replaceChildren(lifeView.element);
      }
      lifeView.update(save);
      return;
    }
    lifeView = undefined;
    // 同一個畫面重畫時（重抽體質、選飾品）停在原處，焦點也留在同一個按鈕上
    const screen = () => root.querySelector('main')?.className;
    const [before, top, focus] = [screen(), window.scrollY, (document.activeElement as HTMLElement | null)?.dataset.focus];
    if (save.phase === 'life') {
      root.replaceChildren(
        destinyView(save.life, context, () => {
          revealing = false;
          render();
        }),
      );
    } else if (save.phase === 'birth') {
      root.replaceChildren(birthView(save, context));
    } else {
      root.replaceChildren(settlementView(save, context));
    }
    window.scrollTo(0, screen() === before ? top : 0);
    if (focus) root.querySelector<HTMLElement>(`[data-focus="${focus}"]`)?.focus({ preventScroll: true });
  }

  function replaceSave(next: Save): void {
    save = next;
    revealing = unsettled();
    lifeView = undefined;
    persist();
    render();
  }

  function download(text: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const date = new Date().toISOString().slice(0, 10);
    // 檔名用英文：以 file:// 開啟時，Chromium 可能把中文檔名換成 download
    h('a', { href: url, download: `scroll-of-longevity-${date}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSave(): void {
    download(JSON.stringify(save));
  }

  function importSave(): void {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const next = parseSave(await file.text());
        openDialog({
          title: '匯入存檔',
          body: [h('p', {}, '匯入後會覆蓋目前的進度，無法復原。')],
          choices: [
            { label: '覆蓋並匯入', primary: true, onChoose: () => replaceSave(next) },
            { label: '取消' },
          ],
        });
      } catch (error) {
        openDialog({
          title: '匯入失敗',
          body: [h('p', {}, `${error instanceof Error ? error.message : '讀取失敗'}。目前的進度沒有變動。`)],
          choices: [{ label: '關閉', primary: true }],
        });
      }
    });
    input.click();
  }

  function openSaveMenu(): void {
    openDialog({
      title: '存檔',
      body: [
        h('p', {}, '每次行動後都會自動存檔，進度保存在這個瀏覽器裡。清除瀏覽資料前，請先匯出備份。'),
      ],
      choices: [
        { label: '匯出存檔', primary: true, onChoose: exportSave },
        { label: '匯入存檔', onChoose: importSave },
        { label: '全部重來', onChoose: confirmReset },
        { label: '關閉' },
      ],
    });
  }

  function confirmReset(): void {
    openDialog({
      title: '全部重來',
      body: [h('p', {}, '會清除所有輪迴點數、成就與目前這一世，無法復原。')],
      choices: [
        { label: '保留進度', primary: true },
        { label: '清除並重來', onChoose: () => replaceSave(createSave()) },
      ],
    });
  }

  function showBrokenSave(raw: string, reason: string): void {
    root.replaceChildren(
      h(
        'main',
        { class: 'hanging' },
        h('h1', {}, '存檔無法讀取'),
        h('p', {}, `${reason}。原本的存檔還在，你可以先下載保留，再匯入備份或重新開始。`),
        h(
          'div',
          { class: 'row' },
          h('button', { type: 'button', class: 'button', onClick: () => download(raw) }, '下載原存檔'),
          h('button', { type: 'button', class: 'button', onClick: importSave }, '匯入備份'),
          h('button', { type: 'button', class: 'button primary', onClick: () => replaceSave(createSave()) }, '重新開始'),
          themeButton(),
        ),
      ),
    );
  }

  function load(): void {
    const loaded = loadSave(localStorage);
    if (loaded.status === 'broken') {
      showBrokenSave(loaded.raw, loaded.reason);
      return;
    }
    save = loaded.status === 'ok' ? loaded.save : createSave();
    revealing = unsettled();
    // 沒讀到存檔時先不寫入，等玩家行動才存，避免一次讀取失誤就蓋掉原本的進度
    render();
  }

  // 另一個分頁更新進度時同步，避免舊分頁覆蓋新進度
  window.addEventListener('storage', (event) => {
    if (event.key !== SAVE_KEY || event.newValue === null) return;
    document.querySelectorAll('dialog').forEach((dialog) => dialog.remove());
    load();
  });

  load();
}
