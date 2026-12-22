/** 可存檔的亂數產生器（mulberry32），狀態就是一個整數。 */
export class Rng {
  constructor(public state: number) {}

  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  /**
   * 1 上下浮動 spread 的倍率。bias 為正時較常取高值、為負時較常取低值，不會放大範圍。
   */
  vary(spread: number, bias = 0): number {
    const roll = this.range(-spread, spread);
    if (!this.chance(Math.abs(bias))) return 1 + roll;
    const other = this.range(-spread, spread);
    return 1 + (bias > 0 ? Math.max(roll, other) : Math.min(roll, other));
  }

  pick<T>(items: readonly T[]): T {
    const item = items[Math.floor(this.next() * items.length)];
    if (item === undefined) throw new Error('不能從空清單抽取');
    return item;
  }

  weighted<T>(items: readonly T[], weight: (item: T) => number): T {
    const total = items.reduce((sum, item) => sum + weight(item), 0);
    let roll = this.next() * total;
    for (const item of items) {
      roll -= weight(item);
      if (roll < 0) return item;
    }
    return this.pick(items);
  }

  sample<T>(items: readonly T[], count: number): T[] {
    const pool = [...items];
    const result: T[] = [];
    while (result.length < count && pool.length > 0) {
      result.push(...pool.splice(this.int(0, pool.length - 1), 1));
    }
    return result;
  }
}
