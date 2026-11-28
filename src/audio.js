/**
 * Audio Module
 * Synthesises spooky sounds with the Web Audio API: a creepy music box,
 * a hollow mask "thunk", rattling bones, a ghostly wail, and skittering
 * spider legs.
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

// ─── Spooky sound helpers ─────────────────────────────────────────────────────

/** Close the context once the sound (plus its echo tail) has finished. */
function closeLater(ctx, seconds) {
  setTimeout(() => ctx.close().catch(() => {}), Math.ceil(seconds * 1000) + 100);
}

/** A buffer of random noise — the raw material for rattles, clicks and breath. */
function noiseBuffer(ctx, seconds) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/**
 * An echo (like a dark, empty room). Returns the node to connect sounds into.
 * @param {AudioContext} ctx
 * @param {number} time      seconds between echoes
 * @param {number} feedback  0–0.7, how long the echo rings
 */
function makeEcho(ctx, time = 0.23, feedback = 0.4) {
  const input = ctx.createGain();
  const delayNode = ctx.createDelay(1);
  delayNode.delayTime.value = time;
  const fb = ctx.createGain();
  fb.gain.value = feedback;
  const wet = ctx.createGain();
  wet.gain.value = 0.45;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 1800;

  input.connect(ctx.destination);           // dry sound
  input.connect(delayNode);
  delayNode.connect(tone);
  tone.connect(fb);
  fb.connect(delayNode);                    // echo repeats
  tone.connect(wet);
  wet.connect(ctx.destination);
  return input;
}

/** Schedule a short bony "click" (filtered noise tick) at `when`. */
function boneClick(ctx, out, when, freq, level) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.05);
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq;
  band.Q.value = 6;
  const env = ctx.createGain();
  env.gain.setValueAtTime(level, when);
  env.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
  src.connect(band);
  band.connect(env);
  env.connect(out);
  src.start(when);
  src.stop(when + 0.05);
}

/**
 * Creepy carnival music box — plays while the clown dances.
 * A slightly out-of-tune minor tune with a soft echo.
 */
export function playCreepyTune() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const out = makeEcho(ctx, 0.27, 0.35);
    const now = ctx.currentTime;
    // A minor, music-box style: A5 C6 E6 D#6 E6 C6 A5 B5 (the D# makes it eerie)
    const notes = [880, 1046.5, 1318.5, 1244.5, 1318.5, 1046.5, 880, 987.8];
    const step = 0.18;

    notes.forEach((freq, i) => {
      const t = now + i * step;
      // Two slightly detuned bells = "old, warped music box"
      for (const detune of [-14, 9]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime(detune, t);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.09, t + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        osc.connect(env);
        env.connect(out);
        osc.start(t);
        osc.stop(t + 0.55);
      }
    });
    closeLater(ctx, notes.length * step + 1.8);
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Mask flying off — a hollow "thunk" plus a breathy whoosh.
 */
export function playPopSound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const out = makeEcho(ctx, 0.19, 0.3);
    const now = ctx.currentTime;

    // Hollow thunk
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.25);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.5, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(env);
    env.connect(out);
    osc.start(now);
    osc.stop(now + 0.32);

    // Whoosh: noise sweeping upwards as the mask flies away
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer(ctx, 0.5);
    const sweep = ctx.createBiquadFilter();
    sweep.type = 'bandpass';
    sweep.Q.value = 1.5;
    sweep.frequency.setValueAtTime(400, now);
    sweep.frequency.exponentialRampToValueAtTime(3500, now + 0.45);
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, now);
    nEnv.gain.exponentialRampToValueAtTime(0.25, now + 0.08);
    nEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    noise.connect(sweep);
    sweep.connect(nEnv);
    nEnv.connect(out);
    noise.start(now);
    noise.stop(now + 0.5);

    closeLater(ctx, 1.6);
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Skeleton falling apart — a clatter of bones.
 */
export function playBoneRattle() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const out = makeEcho(ctx, 0.15, 0.25);
    const now = ctx.currentTime;
    let t = now;
    for (let i = 0; i < 14; i++) {
      boneClick(ctx, out, t, 1800 + Math.random() * 2200, 0.5 - i * 0.025);
      t += 0.025 + Math.random() * 0.035;
    }
    closeLater(ctx, 1.4);
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Skeleton running away — a ghostly, wobbling wail that fades into echo.
 */
export function playShriekSound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const out = makeEcho(ctx, 0.28, 0.45);
    const now = ctx.currentTime;
    const duration = 1.1;

    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 2200;
    soften.connect(out);

    // Wobble (vibrato) shared by both voices
    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(6.5, now);
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.setValueAtTime(18, now);
    lfo.connect(lfoAmt);

    for (const [type, mult, level] of [['sine', 1, 0.22], ['triangle', 1.498, 0.08]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(520 * mult, now);
      osc.frequency.exponentialRampToValueAtTime(880 * mult, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(230 * mult, now + duration);
      lfoAmt.connect(osc.frequency);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(level, now + 0.08);
      env.gain.setValueAtTime(level, now + 0.4);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(env);
      env.connect(soften);
      osc.start(now);
      osc.stop(now + duration);
    }
    lfo.start(now);
    lfo.stop(now + duration);

    closeLater(ctx, duration + 2);
  } catch {
    ctx.close().catch(() => {});
  }
}

/**
 * Spiders scurrying away — fast, tiny, fading leg clicks.
 */
export function playSkitterSound() {
  if (!soundAllowed()) return;
  const ctx = makeCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    let t = now;
    const end = now + 0.9;
    while (t < end) {
      const fade = 1 - (t - now) / 0.9;
      boneClick(ctx, ctx.destination, t, 4000 + Math.random() * 3000, 0.22 * fade + 0.01);
      t += 0.012 + Math.random() * 0.02;
    }
    closeLater(ctx, 1.1);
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
