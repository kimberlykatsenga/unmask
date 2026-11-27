/**
 * Audio Module
 * Synthesises a short spooky "whooo" sound with the Web Audio API.
 * No external files, no downloads, no copyright concerns.
 *
 * Safety rules:
 *  - No user input is recorded or stored here.
 *  - Mute preference is saved to localStorage under the key 'unmask_muted'.
 *  - Sound only plays when explicitly triggered by a user action.
 */

const MUTE_KEY = 'unmask_muted';

// ─── Mute preference ─────────────────────────────────────────────────────────

/**
 * Read the saved mute preference.
 * Returns true if muted, false otherwise (defaults to unmuted).
 * @returns {boolean}
 */
export function isMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Save the mute preference to localStorage.
 * @param {boolean} muted
 */
export function setMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Fail silently — private browsing, quota, security policy.
  }
}

// ─── Sound synthesis ──────────────────────────────────────────────────────────

/** Shared guard: returns false if sound should be suppressed. */
function soundAllowed() {
  if (isMuted()) return false;
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (!window.AudioContext && !window.webkitAudioContext) return false;
  return true;
}

/** Create a fresh AudioContext. Returns null on failure. */
function makeCtx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    return new AudioCtx();
  } catch {
    return null;
  }
}

/**
 * Play a short "pop" sound — mask flying off.
 * A quick high-frequency burst with a sharp decay.
 */
export function playPopSound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const duration = 0.18;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.35, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Play a short "shriek" sound — clown running away.
 * A rising then falling squeal.
 */
export function playShriekSound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const duration = 0.5;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    // Rises then falls sharply
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.15);
    osc.frequency.exponentialRampToValueAtTime(200, now + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.05);
    env.gain.setValueAtTime(0.22, now + 0.2);
    env.gain.linearRampToValueAtTime(0, now + duration);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Play a short spooky "whooo" sound built from oscillators.
 * Kept for backwards compatibility with any callers outside animation.js.
 * Does nothing if muted or if Web Audio API is not available.
 * Does nothing if prefers-reduced-motion is active.
 */
export function playSpookySound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const duration = 1.8;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + duration);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(8, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.15);
    env.gain.setValueAtTime(0.28, now + duration - 0.5);
    env.gain.linearRampToValueAtTime(0, now + duration);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(330, now);
    osc2.frequency.exponentialRampToValueAtTime(225, now + duration);

    const env2 = ctx.createGain();
    env2.gain.setValueAtTime(0, now);
    env2.gain.linearRampToValueAtTime(0.1, now + 0.2);
    env2.gain.setValueAtTime(0.1, now + duration - 0.6);
    env2.gain.linearRampToValueAtTime(0, now + duration);

    osc.connect(env);
    osc2.connect(env2);
    env.connect(ctx.destination);
    env2.connect(ctx.destination);

    lfo.start(now);
    osc.start(now);
    osc2.start(now);
    lfo.stop(now + duration);
    osc.stop(now + duration);
    osc2.stop(now + duration);

    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    ctx.close().catch(() => {});
  }
}

// ─── Mute button ─────────────────────────────────────────────────────────────

/**
 * Wire up the mute/unmute button (#mute-btn) in the DOM.
 * Updates the button label and persists the preference.
 */
export function initMuteButton() {
  const btn = document.getElementById('mute-btn');
  if (!btn) return;

  function updateButton(muted) {
    if (muted) {
      btn.setAttribute('aria-pressed', 'true');
      btn.setAttribute('aria-label', 'Unmute sounds');
      btn.querySelector('.mute-label').textContent = 'Unmute';
      btn.querySelector('.mute-icon').textContent = '🔇';
    } else {
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Mute sounds');
      btn.querySelector('.mute-label').textContent = 'Mute';
      btn.querySelector('.mute-icon').textContent = '🔊';
    }
  }

  // Initialise from saved preference
  updateButton(isMuted());

  btn.addEventListener('click', () => {
    const next = !isMuted();
    setMuted(next);
    updateButton(next);
  });
}
