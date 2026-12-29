const SEEN_KEY = 'deadzone.introSeen.v3';
const INTRO_VIDEO_URL = '/video/intro.mp4';

export interface IntroOptions {
  /** Force playback even if already seen in localStorage (used by Replay Intro). */
  force?: boolean;
  /** Optional frame tick callback (kept for API compatibility). */
  onTick?: (elapsedSec: number) => void;
  /** Initial volume 0..1 */
  volume?: number;
  /** Initial mute flag */
  muted?: boolean;
}

/**
 * Plays public/video/intro.mp4 full-screen with sound and a Skip button.
 * Runs on first visit only unless `force: true` (e.g. Replay Intro).
 */
export function playIntroOnce(root: HTMLElement, opts: IntroOptions = {}): Promise<void> {
  if (!opts.force) {
    try {
      if (localStorage.getItem(SEEN_KEY) === '1') return Promise.resolve();
    } catch {
      // storage unavailable
    }
  }

  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'dz-intro';
    el.innerHTML = `
      <video class="dz-intro-video" src="${INTRO_VIDEO_URL}" playsinline autoplay preload="auto"></video>
      <button type="button" class="dz-intro-sound" data-intro-sound>SOUND ON</button>
      <button type="button" class="dz-intro-skip" data-intro-skip>SKIP</button>
    `;
    root.appendChild(el);

    const vid = el.querySelector<HTMLVideoElement>('video')!;
    const soundBtn = el.querySelector<HTMLButtonElement>('[data-intro-sound]')!;
    const skipBtn = el.querySelector<HTMLButtonElement>('[data-intro-skip]')!;

    vid.volume = Math.max(0, Math.min(1, opts.volume ?? 0.8));
    vid.muted = Boolean(opts.muted);

    let done = false;

    const finish = (): void => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey);
      el.removeEventListener('pointerdown', unmuteOnTap);
      try {
        localStorage.setItem(SEEN_KEY, '1');
      } catch {
        // ignore
      }
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
      el.remove();
      resolve();
    };

    const syncSoundLabel = (): void => {
      soundBtn.textContent = vid.muted ? 'CLICK FOR SOUND' : 'SOUND ON';
    };

    const unmuteOnTap = (e: Event): void => {
      if (e.target === skipBtn || e.target === soundBtn) return;
      if (vid.muted) {
        vid.muted = false;
        syncSoundLabel();
      }
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'Escape' || e.code === 'Space') {
        finish();
      } else if (vid.muted) {
        vid.muted = false;
        syncSoundLabel();
      }
    };

    vid.addEventListener('ended', finish);
    vid.addEventListener('error', finish);
    skipBtn.addEventListener('click', finish);
    el.addEventListener('pointerdown', unmuteOnTap);
    soundBtn.addEventListener('click', () => {
      vid.muted = !vid.muted;
      if (vid.paused) {
        void vid.play().catch(() => undefined);
      }
      syncSoundLabel();
    });
    window.addEventListener('keydown', onKey);

    syncSoundLabel();
    void vid
      .play()
      .then(() => {
        syncSoundLabel();
      })
      .catch(() => {
        // Browser autoplay policy blocked unmuted autoplay: start muted and let click unmute
        vid.muted = true;
        syncSoundLabel();
        void vid.play().catch(() => finish());
      });
  });
}
