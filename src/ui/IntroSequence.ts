const SEEN_KEY = 'deadzone.introSeen.v3';
const INTRO_VIDEO_URL = './video/intro.mp4';

export interface IntroOptions {
  /** Force playback even if already seen in localStorage (used by Replay Intro). */
  force?: boolean;
  /** Optional frame tick callback (kept for API compatibility). */
  onTick?: (elapsedSec: number) => void;
  /** Initial volume 0..1 */
  volume?: number;
  /** Initial mute flag (ignored for intro: intro always starts with sound ON) */
  muted?: boolean;
}

/**
 * Plays public/video/intro.mp4 full-screen with SOUND ON by default and a Skip button.
 * If browser autoplay policy blocks unmuted playback on a fresh tab before the first click,
 * shows a clean "PLAY WITH SOUND" prompt on frame 1 so the video never plays silently.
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
      <video class="dz-intro-video" src="${INTRO_VIDEO_URL}" playsinline preload="auto"></video>
      <button type="button" class="dz-intro-play-gate dz-hidden" data-intro-play>
        <span>&#9654; PLAY INTRO WITH SOUND</span>
      </button>
      <button type="button" class="dz-intro-skip" data-intro-skip>SKIP</button>
    `;
    root.appendChild(el);

    const vid = el.querySelector<HTMLVideoElement>('video')!;
    const playGate = el.querySelector<HTMLButtonElement>('[data-intro-play]')!;
    const skipBtn = el.querySelector<HTMLButtonElement>('[data-intro-skip]')!;

    // Always sound ON by default
    vid.muted = false;
    vid.volume = Math.max(0.85, Math.min(1, opts.volume ?? 1.0));

    let done = false;

    const finish = (): void => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey);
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

    const startWithSound = (): void => {
      vid.muted = false;
      vid.currentTime = 0;
      playGate.classList.add('dz-hidden');
      void vid.play().catch(() => finish());
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'Escape' || e.code === 'Space') {
        finish();
      } else if (!playGate.classList.contains('dz-hidden')) {
        startWithSound();
      }
    };

    vid.addEventListener('ended', finish);
    vid.addEventListener('error', finish);
    skipBtn.addEventListener('click', finish);
    playGate.addEventListener('click', startWithSound);
    window.addEventListener('keydown', onKey);

    // Attempt immediate unmuted playback; if browser blocks unmuted autoplay before first click,
    // pause on frame 1 with the Play-With-Sound button so the intro never plays muted.
    void vid.play().catch(() => {
      if (done) return;
      vid.muted = false;
      playGate.classList.remove('dz-hidden');
    });
  });
}
