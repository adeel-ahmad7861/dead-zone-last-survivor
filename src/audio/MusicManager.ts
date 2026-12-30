export type MusicTrack = 'menu' | 'explore' | 'combat' | 'boss' | 'victory' | 'death';

const FILES: Record<MusicTrack, string> = {
  menu: './audio/music/menu1.mp3',
  explore: './audio/music/explore.mp3',
  combat: './audio/music/combat.mp3',
  boss: './audio/music/boss.mp3',
  victory: './audio/music/victory.mp3',
  death: './audio/music/death.mp3',
};

const LOOPING: ReadonlySet<MusicTrack> = new Set(['menu', 'explore', 'combat', 'boss']);
const INSTANT_TRACKS: ReadonlySet<MusicTrack> = new Set(['victory', 'death']);
const CROSSFADE_SEC = 1.5;
const QUICK_FADE_OUT_SEC = 0.2;

interface Voice {
  track: MusicTrack;
  el: HTMLAudioElement;
  level: number; // 0..1
  fadingOut: boolean;
  fadeOutSec: number;
}

/**
 * Preloaded file-based music manager.
 * - Preloads all tracks for zero-latency playback.
 * - Starts victory/death and post-intro menu music immediately (no slow fade-in lag).
 * - Crossfades smoothly over 1.5s between gameplay tracks (explore / combat / boss).
 */
export class MusicManager {
  private readonly pool = new Map<MusicTrack, HTMLAudioElement>();
  private voices: Voice[] = [];
  private current: MusicTrack | null = null;
  private unlocked = false;
  private volume = 0.65;
  private muted = false;

  constructor() {
    // Only preload menu music upfront to keep CrazyGames initial download under 20 MB;
    // victory/death tracks load lazily when needed.
    if (typeof Audio !== 'undefined') {
      const el = new Audio(FILES.menu);
      el.preload = 'auto';
      el.loop = true;
      el.load();
      this.pool.set('menu', el);
    }

    const unlock = (): void => {
      if (this.unlocked) return;
      this.unlocked = true;
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      if (this.current) {
        const active = this.voices.find((v) => !v.fadingOut && v.track === this.current);
        if (!active || active.el.paused) {
          this.start(this.current, true);
        }
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlock, true);
      window.addEventListener('keydown', unlock, true);
    }
  }

  /** Request a track; safe to call every frame. */
  public play(track: MusicTrack, immediate = false): void {
    if (this.current === track) return;
    this.current = track;
    this.start(track, immediate || INSTANT_TRACKS.has(track));
  }

  /** Lazily preload result-screen stingers once gameplay has started. */
  public preloadResultTracks(): void {
    if (typeof Audio === 'undefined') return;
    for (const track of ['victory', 'death'] as const) {
      if (this.pool.has(track)) continue;
      const el = new Audio(FILES[track]);
      el.preload = 'auto';
      el.loop = false;
      el.load();
      this.pool.set(track, el);
    }
  }

  /** Force-start the current (or given) track immediately at full volume (e.g. right after intro ends). */
  public playImmediate(track: MusicTrack): void {
    this.current = track;
    this.start(track, true);
  }

  /** Stop all background music cleanly (used when entering the combat arena for pure realistic SFX). */
  public stop(fadeSec = 0.25): void {
    if (this.current === null && this.voices.length === 0) return;
    this.current = null;
    for (const v of this.voices) {
      v.fadingOut = true;
      v.fadeOutSec = fadeSec;
    }
  }

  public update(dt: number, volume: number, muted: boolean): void {
    const wasMuted = this.muted;
    this.volume = volume;
    this.muted = muted;

    // If we just unmuted (e.g. intro video finished), make sure the current track is playing at full level
    if (wasMuted && !muted && this.current) {
      const active = this.voices.find((v) => !v.fadingOut && v.track === this.current);
      if (!active || active.el.paused) {
        this.start(this.current, true);
      } else {
        active.level = 1;
      }
    }

    for (const v of this.voices) {
      if (v.fadingOut) {
        v.level = Math.max(0, v.level - dt / Math.max(0.05, v.fadeOutSec));
      } else {
        v.level = Math.min(1, v.level + dt / CROSSFADE_SEC);
      }
      v.el.volume = this.muted ? 0 : Math.max(0, Math.min(1, v.level * this.volume));
    }

    this.voices = this.voices.filter((v) => {
      if (v.fadingOut && v.level <= 0) {
        v.el.pause();
        return false;
      }
      return true;
    });
  }

  private start(track: MusicTrack, immediate: boolean): void {
    const hasAudibleVoice = this.voices.some((v) => !v.fadingOut && v.level > 0.05 && !v.el.paused);
    const instant = immediate || !hasAudibleVoice || INSTANT_TRACKS.has(track);

    for (const v of this.voices) {
      if (v.track === track) {
        v.el.pause();
        v.level = 0;
        v.fadingOut = true;
        v.fadeOutSec = 0.05;
      } else {
        v.fadingOut = true;
        v.fadeOutSec = instant ? QUICK_FADE_OUT_SEC : CROSSFADE_SEC;
      }
    }

    const el = this.pool.get(track) ?? new Audio(FILES[track]);
    el.loop = LOOPING.has(track);
    el.currentTime = 0;
    const startLevel = instant ? 1 : 0;
    el.volume = this.muted ? 0 : Math.max(0, Math.min(1, startLevel * this.volume));

    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          this.unlocked = true;
        })
        .catch(() => {
          // Blocked by browser autoplay until first click; unlock listener will start it immediately
        });
    }

    this.voices = this.voices.filter((v) => v.track !== track);
    this.voices.push({
      track,
      el,
      level: startLevel,
      fadingOut: false,
      fadeOutSec: CROSSFADE_SEC,
    });
  }
}
