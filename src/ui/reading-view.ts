import { type Reading } from '../core/adventure';
import { h } from './dom';

/** 線索或手稿的一頁：標題、紙張的樣子與內文 */
export const readingView = ({ title, preface, text }: Reading): HTMLElement =>
  h('article', { class: 'reading' }, h('h3', {}, title), ...(preface ? [h('p', { class: 'note' }, preface)] : []), ...text.split('\n').map((line) => h('p', {}, line)));
