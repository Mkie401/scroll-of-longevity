import { h } from './dom';

interface Choice {
  label: string;
  primary?: boolean;
  onChoose?: () => void;
}

export interface DialogOptions {
  title: string;
  body: (Node | string)[];
  choices: Choice[];
  className?: string;
  /** 以任何方式關閉後都會執行（包含按 Esc） */
  onClose?: () => void;
}

export function openDialog({ title, body, choices, className = '', onClose }: DialogOptions): void {
  let chosen: Choice | undefined;
  const dialog = h(
    'dialog',
    { class: `slip ${className}`, 'aria-labelledby': 'dialog-title' },
    h('h2', { id: 'dialog-title' }, title),
    h('div', { class: 'slip-body' }, ...body),
    h(
      'div',
      { class: 'slip-choices' },
      ...choices.map((choice) =>
        h(
          'button',
          {
            type: 'button',
            class: choice.primary ? 'button primary' : 'button',
            autofocus: choice.primary,
            onClick: () => {
              chosen = choice;
              dialog.close();
            },
          },
          choice.label,
        ),
      ),
    ),
  );
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
    chosen?.onChoose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  // 內容較長時，焦點落在底部按鈕會把視窗捲到最下面
  dialog.scrollTop = 0;
}
