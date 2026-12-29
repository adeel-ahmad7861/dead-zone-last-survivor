/**
 * Zero-allocation generic ObjectPool<T> for high-frequency gameplay entities,
 * projectiles, VFX particles, and enemy rigs.
 */
export interface ObjectPoolOptions<T> {
  create: () => T;
  reset?: (item: T) => void;
  initialSize?: number;
  maxSize?: number;
}

export class ObjectPool<T> {
  private readonly createFn: () => T;
  private readonly resetFn?: (item: T) => void;
  private readonly maxSize: number;
  private readonly freeList: T[] = [];
  private readonly activeSet = new Set<T>();
  private totalCreatedCount = 0;

  constructor(
    createOrOptions: (() => T) | ObjectPoolOptions<T>,
    reset?: (item: T) => void,
    initialSize = 0,
    maxSize = Number.POSITIVE_INFINITY,
  ) {
    if (typeof createOrOptions === 'function') {
      this.createFn = createOrOptions;
      this.resetFn = reset;
      this.maxSize = maxSize;
      this.prewarm(initialSize);
    } else {
      this.createFn = createOrOptions.create;
      this.resetFn = createOrOptions.reset;
      this.maxSize = createOrOptions.maxSize ?? Number.POSITIVE_INFINITY;
      this.prewarm(createOrOptions.initialSize ?? 0);
    }
  }

  /**
   * Pre-allocate `count` pooled items ahead of combat to prevent runtime GC spikes.
   */
  public prewarm(count: number): void {
    const target = Math.min(count, this.maxSize - this.freeList.length);
    for (let i = 0; i < target; i++) {
      const item = this.createFn();
      this.totalCreatedCount++;
      this.freeList.push(item);
    }
  }

  /**
   * Acquire an object from the pool, creating one only if the free list is empty.
   */
  public acquire(): T {
    let item: T;
    if (this.freeList.length > 0) {
      item = this.freeList.pop() as T;
    } else {
      item = this.createFn();
      this.totalCreatedCount++;
    }
    this.activeSet.add(item);
    return item;
  }

  /**
   * Release an object back to the pool and run its reset hook.
   * Duplicate releases of an already-free item are safely ignored.
   */
  public release(item: T): boolean {
    if (!this.activeSet.has(item)) {
      return false;
    }
    this.activeSet.delete(item);
    if (this.resetFn) {
      this.resetFn(item);
    }
    if (this.freeList.length < this.maxSize) {
      this.freeList.push(item);
    }
    return true;
  }

  /**
   * Release all currently active objects back into the free list.
   */
  public releaseAll(): void {
    if (this.activeSet.size === 0) return;
    const activeItems = Array.from(this.activeSet);
    for (let i = 0; i < activeItems.length; i++) {
      this.release(activeItems[i]);
    }
  }

  /**
   * Iterate over active items without allocating an intermediate array.
   */
  public forEachActive(callback: (item: T) => void): void {
    for (const item of this.activeSet) {
      callback(item);
    }
  }

  /**
   * Number of objects currently checked out of the pool.
   */
  public get activeCount(): number {
    return this.activeSet.size;
  }

  /**
   * Number of objects waiting in the free list ready for reuse.
   */
  public get availableCount(): number {
    return this.freeList.length;
  }

  /**
   * Total instances ever allocated by this pool.
   */
  public get totalCreated(): number {
    return this.totalCreatedCount;
  }

  /**
   * Drain both active and free lists completely.
   */
  public clear(): void {
    this.activeSet.clear();
    this.freeList.length = 0;
  }
}
