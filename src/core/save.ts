import { byId, consequences, elements, endings, origins } from './data';
import { newSave } from './game';
import { rootGrade } from './life';
import { LAST_STAGE } from './stages';
import type { Save } from './types';

export const SAVE_KEY = 'scroll-of-longevity.save';

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireNumbers(value: Json, keys: string[]): void {
  for (const key of keys) {
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key])) {
      throw new Error(`存檔欄位有誤：${key}`);
    }
  }
}

function requireArrays(value: Json, keys: string[]): void {
  for (const key of keys) {
    if (!Array.isArray(value[key])) throw new Error(`存檔欄位有誤：${key}`);
  }
}

function requireObject(value: unknown, label: string): Json {
  if (!isObject(value)) throw new Error(`存檔欄位有誤：${label}`);
  return value;
}

function checkEntries(value: unknown): void {
  for (const entry of value as unknown[]) {
    const item = requireObject(entry, 'entry');
    requireNumbers(item, ['age']);
    if (typeof item.text !== 'string') throw new Error('存檔欄位有誤：text');
  }
}

/** 當世與結算共用的角色欄位；查不到的 id 會由 byId 丟出錯誤 */
function checkCharacter(value: Json): void {
  if (typeof value.name !== 'string') throw new Error('存檔欄位有誤：name');
  requireNumbers(value, ['ageMonths', 'maxStage']);
  requireArrays(value, ['roots', 'chronicle']);
  byId(origins, String(value.originId));
  const roots = value.roots as string[];
  roots.forEach((id) => byId(elements, id));
  rootGrade(roots);
  checkStage(value.maxStage);
  checkEntries(value.chronicle);
}

function checkStage(stage: unknown): void {
  if (!Number.isInteger(stage) || (stage as number) < 0 || (stage as number) > LAST_STAGE) {
    throw new Error('存檔欄位有誤：stage');
  }
}

/** 驗證外來存檔的結構。日後改版時在這裡依 version 轉換舊存檔。 */
export function parseSave(text: string): Save {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('這不是有效的存檔檔案');
  }
  const save = requireObject(data, 'save');
  if (save.version !== 1) throw new Error('不支援這個存檔版本');
  requireNumbers(save, ['rng', 'worldMonths']);

  const meta = requireObject(save.meta, 'meta');
  requireNumbers(meta, ['points', 'lives']);
  requireArrays(meta, ['achievements', 'rootRealms', 'endingsSeen', 'severeSeen']);
  requireObject(meta.originCounts, 'originCounts');

  if (save.phase === 'life') {
    const life = requireObject(save.life, 'life');
    checkCharacter(life);
    requireNumbers(life, ['birthMood', 'lifespanMonths', 'stage', 'cultivation']);
    checkStage(life.stage);
    requireNumbers(requireObject(life.attributes, 'attributes'), ['insight', 'mood', 'luck']);
    requireArrays(life, ['afflictions', 'log']);
    checkEntries(life.log);
    for (const affliction of life.afflictions as unknown[]) {
      byId(consequences, String(requireObject(affliction, 'affliction').id));
    }
  } else if (save.phase === 'settlement') {
    const settlement = requireObject(save.settlement, 'settlement');
    checkCharacter(settlement);
    byId(endings, String(settlement.endingId));
    requireNumbers(settlement, ['total']);
    requireArrays(settlement, ['lines']);
  } else if (save.phase !== 'birth') {
    throw new Error('存檔欄位有誤：phase');
  }
  return data as Save;
}

export type LoadResult =
  | { status: 'ok'; save: Save }
  | { status: 'empty' }
  | { status: 'broken'; raw: string; reason: string };

export function loadSave(storage: Storage): LoadResult {
  const raw = storage.getItem(SAVE_KEY);
  if (raw === null) return { status: 'empty' };
  try {
    return { status: 'ok', save: parseSave(raw) };
  } catch (error) {
    return { status: 'broken', raw, reason: error instanceof Error ? error.message : String(error) };
  }
}

export function storeSave(storage: Storage, save: Save): void {
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function createSave(): Save {
  return newSave(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
}
