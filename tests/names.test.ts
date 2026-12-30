import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formCircle } from '../src/core/circle';
import { names, origins } from '../src/core/data';
import { addFeud } from '../src/core/demonic';
import { createLife } from '../src/core/birth';
import { newSave } from '../src/core/game';
import { newcomer, pickName, rememberNames } from '../src/core/names';
import { Rng } from '../src/core/rng';
import { parseSave } from '../src/core/save';
import { freshStanding } from '../src/core/sect';
import { settle } from '../src/core/settlement';
import type { LivingSave } from '../src/core/types';
import { born, living } from './helpers';

const inSect = (seed: number): LivingSave => {
  const save = born(seed);
  save.life.sect = { ...freshStanding(), id: 'wuxiang', rank: 1, merit: 0, totalMerit: 0, joinedAge: 0, lastTournament: -1 } as unknown as LivingSave['life']['sect'];
  return save;
};

describe('人名', () => {
  it('名單沒有重複，也有單名', () => {
    for (const list of [names.surnames, names.given, names.singles]) expect(new Set(list).size).toBe(list.length);
    expect(names.singles.every((name) => name.length === 1)).toBe(true);
    const picked = Array.from({ length: 300 }, (_, seed) => pickName(new Rng(seed), []));
    expect(picked.filter((name) => name.length === 2).length).toBeGreaterThan(50);
  });

  it('不會撞上劇情裡寫定的人名與詞語', () => {
    const folder = new URL('../src/data/', import.meta.url);
    const text = readdirSync(folder).filter((file) => file !== 'names.json').map((file) => readFileSync(new URL(file, folder), 'utf8')).join('\n');
    const all = names.surnames.flatMap((surname) => [...names.given, ...names.singles].map((given) => surname + given));
    expect(all.filter((name) => text.includes(name))).toEqual([]);
  });

  it('連續兩百個人都不同名，相近的人連名字也不同', () => {
    const { life } = born(1);
    const met = [life.name, ...Array.from({ length: 199 }, (_, i) => newcomer(life, new Rng(i % 5)))];
    expect(new Set(met).size).toBe(200);
    newcomer(life, new Rng(1));
    expect(life.metNames).toHaveLength(200);
  });

  it('姓氏固定的出身名字用盡時仍取得出名字', () => {
    const { surnames } = origins.find(({ id }) => id === 'ancientClan')!;
    let used: string[] = [];
    for (let i = 0; i < 300; i++) used = rememberNames(used, pickName(new Rng(i), used, surnames));
    expect(used.every((name) => surnames!.includes(name[0]!))).toBe(true);
  });

  it('師門、仇家與主角彼此不同名，下一世也避開', () => {
    const save = inSect(3);
    formCircle(save.life, new Rng(1));
    for (let i = 0; i < 3; i++) addFeud(save.life, new Rng(1), 'taibai');
    const people = [save.life.name, ...Object.values(save.life.sect!.circle!.names), ...save.life.feuds.map(({ name }) => name)];
    expect(new Set(people).size).toBe(people.length);
    settle(save.life, save.meta, 'lifespan');
    expect(save.meta.pastNames).toEqual(expect.arrayContaining(people));
    const next = createLife(new Rng(save.rng), save.meta);
    expect(people).not.toContain(next.name);
    expect(next.metNames).toEqual([...save.meta.pastNames, next.name]);
  });

  it('第 33 版的存檔從還認得的人記起，壞掉的欄位會被拒絕', () => {
    const save = born(1);
    save.life.feuds = [{ sect: 'taibai', name: '沈長生' }];
    const old = JSON.parse(JSON.stringify(save));
    old.version = 33;
    delete old.meta.pastNames;
    delete old.life.metNames;
    const loaded = living(parseSave(JSON.stringify(old)));
    expect(loaded).toMatchObject({ version: 40, meta: { pastNames: [] }, life: { metNames: [save.life.name, '沈長生'] } });
    loaded.life.metNames = [3 as unknown as string];
    expect(() => parseSave(JSON.stringify(loaded))).toThrow('names');
    expect(parseSave(JSON.stringify(newSave(1))).meta.pastNames).toEqual([]);
  });
});
