import { addFeud, isDemonic } from './demonic';
import { ELDER } from './duty';
import { abodeRules, byId, gearItems, plates, ranks, vaultRules, type GearItem, type VaultRare } from './data';
import { gainGear, rollGear } from './gear';
import { keepsakeStage } from './keepsake';
import { addChronicle, addLog, clampAttribute, traitsOf } from './life';
import { isPillUseful, pillFor, recipeName } from './pills';
import { applyEffects } from './rewards';
import { Rng } from './rng';
import { addMerit, rivalsOf, sectOf } from './sect';
import { PASSED, requireHall } from './sect-hall';
import { LAST_STAGE, realmIndex, stageName } from './stages';
import { isHome } from './training';
import type { GearSlot, Life, LivingSave, VaultItem } from './types';
import { whyCannotDose } from './toxicity';

const { elder } = vaultRules;
const onceKey = (id: string): string => `vault:${id}`;
const topTier = vaultRules.gearMerit.length - 1;

export const vaultName = (life: Life) => vaultRules.names[sectOf(life)!.faction];

/** 現在是第幾批，與距離下一批的月數 */
export const vaultEdition = (worldMonths: number): number => Math.floor(worldMonths / vaultRules.periodMonths);
export const vaultWait = (worldMonths: number): number => vaultRules.periodMonths - (worldMonths % vaultRules.periodMonths);

/** 衝擊下一個大境界的丹藥；已到最後一境為 null */
function nextPill(life: Life) {
  const target = (realmIndex(life.stage) + 1) * 3;
  return target > LAST_STAGE ? null : pillFor(target);
}

/** 鑄器帖打造的品階 */
export const forgeTier = (life: Life): number => Math.min(topTier, realmIndex(life.stage) + 1);

/** 這個部位還有沒有東西可鑄 */
export const canForge = (life: Life, slot: GearSlot): boolean => rollGear(life, new Rng(1), slot, false, forgeTier(life)) !== null;

/** 這件珍品現在還有沒有意義；沒有的不會擺出來 */
function isWorthwhile(life: Life, rare: VaultRare): boolean {
  if (rare.once && life.training.uses[onceKey(rare.id)]) return false;
  if (rare.forge) return !traitsOf(life).noGear;
  if (rare.pill) { const pill = nextPill(life); return pill !== null && isPillUseful(life, pill); }
  if (rare.id === 'notes') return clampAttribute(life.attributes.insight + 1) > life.attributes.insight;
  return true;
}

function fill(life: Life, rng: Rng): VaultItem[] {
  const items: VaultItem[] = [];
  const add = (kind: VaultItem['kind'], id: string) => items.push({ kind, id, sold: false });
  // 逐件抽出，借一份名單避免同一批擺出兩件一樣的
  const viewer = { ...life, gear: { ...life.gear, owned: [...life.gear.owned] } };
  for (let i = 0; i < vaultRules.gearSlots && !traitsOf(life).noGear; i++) {
    const item = rollGear(viewer, rng);
    if (!item) break;
    viewer.gear.owned.push(item.id);
    add('gear', item.id);
  }
  const papers = [
    ...plates.filter(({ id, unique, retired }) => !unique && !retired && !life.plates.includes(id)).map(({ id }) => ({ kind: 'plate' as const, id })),
    ...abodeRules.recipes.filter(({ id }) => !life.recipes.includes(id)).map(({ id }) => ({ kind: 'recipe' as const, id })),
  ];
  // 少了裝備或陣盤丹方的格子，用消耗品補上
  const spare = vaultRules.gearSlots - items.length + (papers.length ? 0 : 1);
  for (const { id } of rng.sample(vaultRules.wares, Math.min(vaultRules.wares.length, vaultRules.wareSlots + spare))) add('ware', id);
  if (papers.length) {
    const { kind, id } = rng.pick(papers);
    add(kind, id);
  }
  // 階級還差一階的也會擺出來，讓人有個盼頭
  const rares = vaultRules.rares.filter((rare) => rare.minRank <= life.sect!.rank + 1 && isWorthwhile(life, rare));
  if (rares.length) add('rare', rng.pick(rares).id);
  return items;
}

/** 回到山門時，若已過了十年就擺出新的一批。另起一組亂數，不影響這一世原本的走向 */
export function stockVault({ life, worldMonths, rng }: LivingSave): void {
  const edition = vaultEdition(worldMonths);
  if (!life.sect || !isHome(life) || life.sect.vault?.edition === edition) return;
  life.sect.vault = { edition, items: fill(life, new Rng(rng ^ 0x3c6ef372)), reshuffled: false };
}

const discounted = (life: Life, merit: number): number => Math.round(merit * (isDemonic(life) ? vaultRules.demonic.discount : 1));

export interface VaultOffer {
  name: string;
  merit: number;
  /** 不能兌換的原因 */
  blocked: string | null;
}

function appraise(life: Life, { kind, id }: VaultItem): { name: string; merit: number; minRank?: number; useless?: string | null } {
  switch (kind) {
    case 'gear': {
      const item = byId(gearItems, id);
      return { name: item.name, merit: vaultRules.gearMerit[item.tier]!, useless: life.gear.owned.includes(id) ? '已有' : null };
    }
    case 'ware': {
      const { name, merit, effects } = byId(vaultRules.wares, id);
      return { name, merit, useless: whyCannotDose(life, effects) ?? (effects.some(({ type }) => type === 'mastery') && !life.loadout.skills.length ? '沒有裝備技法' : null) };
    }
    case 'plate': return { name: byId(plates, id).name, merit: vaultRules.plateMerit, useless: life.plates.includes(id) ? '已有' : null };
    case 'recipe': return { name: `${recipeName(id)}的丹方`, merit: vaultRules.recipeMerit, useless: life.recipes.includes(id) ? '已學會' : null };
    case 'rare': {
      const rare = byId(vaultRules.rares, id);
      const merit = rare.merit ?? (rare.forge ? vaultRules.gearMerit[Math.min(topTier, realmIndex(life.stage))]! * rare.forge : Math.round((nextPill(life)?.merit ?? 0) * rare.pill!));
      const useless = !isWorthwhile(life, rare) ? '目前用不上' : rare.pass && life.sect!.pass ? '已獲保送' : null;
      return { name: rare.name, merit, minRank: rare.minRank, useless };
    }
  }
}

export function vaultOffer(life: Life, item: VaultItem): VaultOffer {
  const { name, merit: full, minRank = 0, useless } = appraise(life, item);
  const merit = discounted(life, full);
  return {
    name, merit,
    blocked: item.sold ? '已換走' : useless ?? (life.sect!.rank < minRank ? `須為${ranks[minRank]!.name}` : life.sect!.merit < merit ? '貢獻不足' : null),
  };
}

/** 贓庫的裝備可能被原主認出來 */
function recognised(life: Life, rng: Rng): (string | undefined)[] {
  if (!isDemonic(life) || !rng.chance(vaultRules.demonic.feudChance)) return [];
  return [addFeud(life, rng, rng.pick(rivalsOf(sectOf(life)!)).id)];
}

export function redeem(save: LivingSave, rng: Rng, index: number, slot?: GearSlot): void {
  const { life } = save;
  requireHall(life);
  const item = life.sect!.vault?.items[index];
  if (!item) throw new Error('架上沒有這件東西');
  const { name, merit, blocked } = vaultOffer(life, item);
  if (blocked) throw new Error(blocked);
  const notes: (string | undefined)[] = [];
  if (item.kind === 'gear') notes.push(gainGear(life, byId(gearItems, item.id)), ...recognised(life, rng));
  else if (item.kind === 'rare') {
    const rare = byId(vaultRules.rares, item.id);
    if (rare.forge) {
      if (!slot) throw new Error('須選定要打造的部位');
      const forged = rollGear(life, rng, slot, false, forgeTier(life));
      if (!forged) throw new Error('這個部位已沒有更好的可鑄');
      notes.push(gainGear(life, forged), ...recognised(life, rng));
    }
    if (rare.pass) {
      life.sect!.pass = true;
      notes.push(PASSED);
    }
    if (rare.pill) notes.push(...applyEffects(save, rng, [{ type: 'pill', id: nextPill(life)!.id }]).notes);
    if (rare.effects) notes.push(...applyEffects(save, rng, rare.effects).notes);
    if (rare.once) life.training.uses[onceKey(rare.id)] = 1;
  } else notes.push(...applyEffects(save, rng, item.kind === 'ware' ? byId(vaultRules.wares, item.id).effects : [{ type: item.kind, id: item.id }]).notes);
  life.sect!.merit -= merit;
  item.sold = true;
  addLog(life, `你以 ${merit} 貢獻換得${name}。${notes.filter(Boolean).join('，')}。`, 'good');
}

/** 不能請執事換一批的原因 */
export function whyNoReshuffle(life: Life): string | null {
  if (life.sect!.vault?.reshuffled) return '這一批已換過';
  return life.sect!.merit < vaultRules.reshuffle.merit ? '貢獻不足' : null;
}

export function reshuffle({ life }: LivingSave, rng: Rng): void {
  requireHall(life);
  const reason = whyNoReshuffle(life);
  if (reason) throw new Error(reason);
  const { vault } = life.sect!;
  if (!vault) throw new Error('寶庫還沒開');
  life.sect!.merit -= vaultRules.reshuffle.merit;
  Object.assign(vault, { items: fill(life, rng), reshuffled: true });
  addLog(life, `${vaultRules.reshuffle.text}貢獻 -${vaultRules.reshuffle.merit}。`);
}

/** 自家宗門的獨特寶物；還沒定下來的宗門為 null */
export const signatureOf = (life: Life): GearItem | null => gearItems.find(({ sect, signature }) => signature && sect === life.sect?.id) ?? null;

export function whyNoSignature(life: Life): string | null {
  const { merit, minRank } = vaultRules.signature;
  const item = signatureOf(life);
  if (!item) return '本宗還沒有獨特寶物';
  if (life.gear.owned.includes(item.id)) return '已有';
  if (traitsOf(life).noGear) return '體質留不住外物';
  return life.sect!.rank < minRank ? `須為${ranks[minRank]!.name}` : life.sect!.merit < merit ? '貢獻不足' : null;
}

export function claimSignature(life: Life): void {
  requireHall(life);
  const reason = whyNoSignature(life);
  if (reason) throw new Error(reason);
  const item = signatureOf(life)!;
  life.sect!.merit -= vaultRules.signature.merit;
  addLog(life, `你以 ${vaultRules.signature.merit} 貢獻換得${item.name}。${gainGear(life, item)}。`, 'good');
  addChronicle(life, `得到${sectOf(life)!.name}的「${item.name}」。`, 'good');
}

/** 再刻一次要添上的貢獻，已到上限為 null */
export function bequestStep(life: Life): number | null {
  const carved = life.sect!.bequest?.merit ?? 0;
  const next = elder.bequest.steps.find((step) => step > carved);
  return next === undefined ? null : next - carved;
}

/** 這一份功勞留給下一世的貢獻 */
export const bequestWorth = (merit: number): number => Math.round(merit * elder.bequest.share);

export function whyCannotBequeath(life: Life): string | null {
  if (life.sect!.rank < ELDER) return `須為${ranks[ELDER]!.name}`;
  const step = bequestStep(life);
  return step === null ? '已刻滿' : life.sect!.merit < step ? '貢獻不足' : null;
}

export function bequeath(life: Life): void {
  requireHall(life);
  const reason = whyCannotBequeath(life);
  if (reason) throw new Error(reason);
  const step = bequestStep(life)!;
  addMerit(life, -step);
  const { bequest } = life.sect!;
  life.sect!.bequest = { merit: (bequest?.merit ?? 0) + step, gear: bequest?.gear ?? null };
  addLog(life, `${elder.bequest.text}貢獻 -${step}。`, 'good');
  if (!bequest) addChronicle(life, `在${sectOf(life)!.name}的祖師堂刻下名字。`, 'milestone');
}

/** 選一件裝備一併留下，隨時能換；東西仍在身上，下一世才會在庫中等著 */
export function bequeathGear(life: Life, id: string): void {
  requireHall(life);
  const { bequest } = life.sect!;
  if (!bequest) throw new Error('須先刻下功勞');
  if (!life.gear.owned.includes(id)) throw new Error('你沒有這件裝備');
  bequest.gear = id;
  addLog(life, `你在名字旁刻下「${byId(gearItems, id).name}」的樣子。`);
}

/** 還不能取回前世裝備的原因 */
export function whyCannotReclaim(life: Life): string | null {
  const { inherited } = life.sect!;
  if (!inherited) return '沒有前世留下的東西';
  if (life.gear.owned.includes(inherited)) return '已有';
  if (traitsOf(life).noGear) return '體質留不住外物';
  const stage = keepsakeStage({ kind: 'gear', id: inherited });
  return life.stage < stage ? `須達${stageName(stage)}` : null;
}

export function reclaimBequest(life: Life): void {
  requireHall(life);
  const reason = whyCannotReclaim(life);
  if (reason) throw new Error(reason);
  const item = byId(gearItems, life.sect!.inherited!);
  life.sect!.inherited = null;
  addLog(life, `管庫的人搬出一只積灰的木匣，匣上沒有名字，卻像在等你。${gainGear(life, item)}。`, 'good');
}

