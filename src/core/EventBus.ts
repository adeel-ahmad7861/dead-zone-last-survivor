import type { GameEventMap } from '../types/contracts';

export type EventHandler<TPayload> = (payload: TPayload) => void;

/**
 * Strongly typed pub/sub event bus with safe snapshot iteration and zero leaks.
 */
export class EventBus<TEvents extends Record<string, unknown> = GameEventMap> {
  private readonly listeners = new Map<
    keyof TEvents,
    Set<EventHandler<unknown>>
  >();

  /**
   * Subscribe to an event and return an unsubscribe function.
   */
  public on<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
  ): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const typed = handler as EventHandler<unknown>;
    set.add(typed);
    return () => {
      this.off(event, handler);
    };
  }

  /**
   * Subscribe to an event for a single emission only.
   */
  public once<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
  ): () => void {
    const wrapper: EventHandler<TEvents[K]> = (payload) => {
      this.off(event, wrapper);
      handler(payload);
    };
    return this.on(event, wrapper);
  }

  /**
   * Unsubscribe a handler from an event.
   */
  public off<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
  ): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<unknown>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  /**
   * Emit an event synchronously to all registered listeners.
   */
  public emit<K extends keyof TEvents>(event: K, payload: TEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;
    // Snapshot listeners so handlers that unsubscribe during emit remain safe
    const snapshot = Array.from(set);
    for (let i = 0; i < snapshot.length; i++) {
      snapshot[i](payload);
    }
  }

  /**
   * Remove all listeners for a specific event, or clear the entire bus if omitted.
   */
  public clear<K extends keyof TEvents>(event?: K): void {
    if (event !== undefined) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /**
   * Return the current listener count for diagnostics/tests.
   */
  public listenerCount<K extends keyof TEvents>(event?: K): number {
    if (event !== undefined) {
      return this.listeners.get(event)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.listeners.values()) {
      total += set.size;
    }
    return total;
  }
}

export const globalEventBus = new EventBus<GameEventMap>();
