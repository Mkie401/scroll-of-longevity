import { sectRules } from './data';
import { realmIndex } from './stages';

const { realm, junior, senior } = sectRules.seniority;

/** 對手的稱呼：化神以上的宗門中人是長老，不再叫弟子。只用在指稱這個境界的對手的文字 */
export const addressed = (text: string, stage: number): string => (realmIndex(stage) >= realm ? text.replaceAll(junior, senior) : text);
