/**
 * Tests for src/animation.js and src/audio.js
 *
 * Checks:
 *  - Clown appears only for Unmasked and Suspicious verdicts.
 *  - Sounds do not play when muted.
 *  - Nothing animates when prefers-reduced-motion is on.
 *  - Mute preference is saved and read correctly.
 *  - Mute button DOM wiring works.
 *
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// ─── Shared localStorage mock ─────────────────────────────────────────────────

class LocalStorageMock {
  constructor() { this._store = {}; }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this._store, key)
      ? this._store[key]
      : null;
  }
  setItem(key, value) { this._store[key] = String(value); }
  removeItem(key) { delete this._store[key]; }
  clear() { this._store = {}; }
}

let mockStorage;

beforeEach(() => {
  mockStorage = new LocalStorageMock();
  globalThis.localStorage = mockStorage;
});

// ─── Dynamically import modules after mocks are in place ─────────────────────

const { animateVerdict, CLOWN_VERDICTS } = await import('../src/animation.js');
const { isMuted, setMuted, initMuteButton, playPopSound, playShriekSound, playSpookySound }
  = await import('../src/audio.js');

// ─── Helper: mock matchMedia ──────────────────────────────────────────────────

function mockMatchMedia(reducedMotion) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query) => ({
      matches: reducedMotion && query.includes('reduce'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

// ─── CLOWN_VERDICTS constant ──────────────────────────────────────────────────

describe('CLOWN_VERDICTS', () => {
  it('includes Unmasked', () => {
    expect(CLOWN_VERDICTS).toContain('Unmasked');
  });

  it('includes Suspicious', () => {
    expect(CLOWN_VERDICTS).toContain('Suspicious');
  });

  it('does NOT include No_Known_Tricks', () => {
    expect(CLOWN_VERDICTS).not.toContain('No_Known_Tricks');
  });
});

// ─── animateVerdict: clown element presence ───────────────────────────────────
// The clown is appended to document.body (not inside cardEl) so it escapes
// the card's clip-path. Tests check document.body for .scam-clown.

describe('animateVerdict — clown appears only for scam/suspicious verdicts', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  function makeCard() {
    const card = document.createElement('div');
    card.className = 'result-card';
    // Give it a mock getBoundingClientRect so buildClownEl can read coords
    card.getBoundingClientRect = () => ({ left: 100, top: 200, width: 400, height: 300 });
    document.body.appendChild(card);
    return card;
  }

  it('appends a .scam-clown to body for Unmasked verdict', () => {
    mockMatchMedia(false);
    const card = makeCard();
    // runUnmaskedSequence appends the clown synchronously before its first await
    animateVerdict(card, 'Unmasked');
    expect(document.querySelector('.scam-clown')).not.toBeNull();
  });

  it('appends a .scam-clown to body for Suspicious verdict', () => {
    mockMatchMedia(false);
    const card = makeCard();
    animateVerdict(card, 'Suspicious');
    expect(document.querySelector('.scam-clown')).not.toBeNull();
  });

  it('does NOT append a .scam-clown for No_Known_Tricks verdict', async () => {
    mockMatchMedia(false);
    const card = makeCard();
    await animateVerdict(card, 'No_Known_Tricks');
    expect(document.querySelector('.scam-clown')).toBeNull();
  });
});

// ─── Finding cards always appear, even if the sequence fails ─────────────────

describe('animateVerdict — finding cards always revealed after Unmasked sequence', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  function makeCardWithFindings() {
    const card = document.createElement('div');
    card.className = 'result-card';
    card.getBoundingClientRect = () => ({ left: 50, top: 100, width: 300, height: 200 });

    const fc1 = document.createElement('article');
    fc1.className = 'finding-card';
    fc1.textContent = 'Finding 1';
    card.appendChild(fc1);

    const fc2 = document.createElement('article');
    fc2.className = 'finding-card';
    fc2.textContent = 'Finding 2';
    card.appendChild(fc2);

    document.body.appendChild(card);
    return card;
  }

  it('finding cards have finding-card--hidden applied synchronously for Unmasked', () => {
    // Before the sequence runs, animateVerdict hides the cards synchronously.
    // This test confirms the hidden class is set before any await.
    mockMatchMedia(false);
    const card = makeCardWithFindings();
    animateVerdict(card, 'Unmasked');
    const findingCards = card.querySelectorAll('.finding-card');
    findingCards.forEach((fc) => {
      expect(fc.classList.contains('finding-card--hidden')).toBe(true);
    });
  });

  it('finding cards are revealed after the full Unmasked sequence completes', async () => {
    mockMatchMedia(false);
    vi.useFakeTimers();
    const card = makeCardWithFindings();

    const p = animateVerdict(card, 'Unmasked');
    // Advance past the whole clown sequence (1500 + 150 + 700 + 500 + 700 = 3550 ms)
    // plus the per-card reveal delays (50 + 220 ms per card)
    await vi.advanceTimersByTimeAsync(5000);
    await p;

    const findingCards = card.querySelectorAll('.finding-card');
    findingCards.forEach((fc) => {
      expect(fc.classList.contains('finding-card--hidden')).toBe(false);
    });
  });

  it('revealFindingCards is called even if runUnmaskedSequence rejects', async () => {
    // Test the try/finally guarantee: even when the sequence throws mid-way,
    // the finally block must call revealFindingCards so cards never stay hidden.
    mockMatchMedia(false);
    vi.useFakeTimers();
    const card = makeCardWithFindings();

    // Patch body.appendChild to throw on the second call (the flash element),
    // simulating a mid-sequence DOM failure. The first call (clown) succeeds
    // so we can verify the clown was placed before the error.
    let appendCount = 0;
    const originalAppend = document.body.appendChild.bind(document.body);
    vi.spyOn(document.body, 'appendChild').mockImplementation((el) => {
      appendCount++;
      if (appendCount === 2) {
        throw new Error('simulated DOM failure');
      }
      return originalAppend(el);
    });

    // animateVerdict wraps the sequence in try/finally — must not throw out
    const p = animateVerdict(card, 'Unmasked').catch(() => {});

    // Advance timers past the reveal delays (50 ms + 220 ms per card)
    await vi.advanceTimersByTimeAsync(2000);
    await p;

    vi.restoreAllMocks();
    vi.useRealTimers();

    // After the forced failure the finally block ran revealFindingCards,
    // which removes --hidden from each card after a short timeout.
    const findingCards = card.querySelectorAll('.finding-card');
    findingCards.forEach((fc) => {
      expect(fc.classList.contains('finding-card--hidden')).toBe(false);
    });
  });
});



describe('animateVerdict — prefers-reduced-motion', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('adds no .scam-clown when reduced motion is on (Unmasked)', async () => {
    mockMatchMedia(true);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'Unmasked');
    expect(card.querySelectorAll('.scam-clown').length).toBe(0);
  });

  it('adds no .scam-clown when reduced motion is on (Suspicious)', async () => {
    mockMatchMedia(true);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'Suspicious');
    expect(card.querySelectorAll('.scam-clown').length).toBe(0);
  });

  it('sets opacity to 1 on the card instead of animating', async () => {
    mockMatchMedia(true);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'Unmasked');
    expect(card.style.opacity).toBe('1');
  });

  it('does NOT add verdict-reveal class when reduced motion is on', async () => {
    mockMatchMedia(true);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'Suspicious');
    expect(card.classList.contains('verdict-reveal')).toBe(false);
  });

  it('does NOT add verdict-reveal for No_Known_Tricks with reduced motion', async () => {
    mockMatchMedia(true);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'No_Known_Tricks');
    expect(card.classList.contains('verdict-reveal')).toBe(false);
  });
});

// ─── animateVerdict: adds verdict-reveal class when motion is allowed ─────────

describe('animateVerdict — verdict-reveal class', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('adds verdict-reveal for Unmasked when motion is on', () => {
    mockMatchMedia(false);
    const card = document.createElement('div');
    document.body.appendChild(card);
    // animateVerdict adds the class synchronously before any await
    // We start the promise but do not await it (the full sequence is long)
    animateVerdict(card, 'Unmasked');
    expect(card.classList.contains('verdict-reveal')).toBe(true);
  });

  it('adds verdict-reveal for Suspicious when motion is on', () => {
    mockMatchMedia(false);
    const card = document.createElement('div');
    document.body.appendChild(card);
    animateVerdict(card, 'Suspicious');
    expect(card.classList.contains('verdict-reveal')).toBe(true);
  });

  it('adds verdict-reveal for No_Known_Tricks when motion is on', async () => {
    mockMatchMedia(false);
    const card = document.createElement('div');
    document.body.appendChild(card);
    await animateVerdict(card, 'No_Known_Tricks');
    expect(card.classList.contains('verdict-reveal')).toBe(true);
  });
});

// ─── Sounds do not play when muted ───────────────────────────────────────────

describe('sounds do not play when muted', () => {
  let audioContextCalled;

  beforeEach(() => {
    audioContextCalled = false;
    // Mock AudioContext so we can detect if it was instantiated
    globalThis.AudioContext = function MockAudioContext() {
      audioContextCalled = true;
      return {
        currentTime: 0,
        destination: {},
        createOscillator: () => ({
          type: '',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          start: () => {},
          stop: () => {},
          onended: null,
        }),
        createGain: () => ({
          gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {},
                  exponentialRampToValueAtTime: () => {} },
          connect: () => {},
        }),
        close: () => Promise.resolve(),
      };
    };
    mockMatchMedia(false);
  });

  afterEach(() => {
    delete globalThis.AudioContext;
  });

  it('playPopSound does not create AudioContext when muted', () => {
    setMuted(true);
    playPopSound();
    expect(audioContextCalled).toBe(false);
  });

  it('playShriekSound does not create AudioContext when muted', () => {
    setMuted(true);
    playShriekSound();
    expect(audioContextCalled).toBe(false);
  });

  it('playSpookySound does not create AudioContext when muted', () => {
    setMuted(true);
    playSpookySound();
    expect(audioContextCalled).toBe(false);
  });

  it('playPopSound DOES create AudioContext when not muted', () => {
    setMuted(false);
    playPopSound();
    expect(audioContextCalled).toBe(true);
  });

  it('playShriekSound DOES create AudioContext when not muted', () => {
    setMuted(false);
    playShriekSound();
    expect(audioContextCalled).toBe(true);
  });
});

// ─── Sounds do not play when reduced motion is on ────────────────────────────

describe('sounds do not play when prefers-reduced-motion is on', () => {
  let audioContextCalled;

  beforeEach(() => {
    audioContextCalled = false;
    globalThis.AudioContext = function MockAudioContext() {
      audioContextCalled = true;
      return {
        currentTime: 0,
        destination: {},
        createOscillator: () => ({
          type: '',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          start: () => {},
          stop: () => {},
          onended: null,
        }),
        createGain: () => ({
          gain: { setValueAtTime: () => {}, linearRampToValueAtTime: () => {},
                  exponentialRampToValueAtTime: () => {} },
          connect: () => {},
        }),
        close: () => Promise.resolve(),
      };
    };
    setMuted(false);
    mockMatchMedia(true); // reduced motion ON
  });

  afterEach(() => {
    delete globalThis.AudioContext;
  });

  it('playPopSound skips AudioContext when reduced motion is on', () => {
    playPopSound();
    expect(audioContextCalled).toBe(false);
  });

  it('playShriekSound skips AudioContext when reduced motion is on', () => {
    playShriekSound();
    expect(audioContextCalled).toBe(false);
  });

  it('playSpookySound skips AudioContext when reduced motion is on', () => {
    playSpookySound();
    expect(audioContextCalled).toBe(false);
  });
});

// ─── Mute setting saved to localStorage ──────────────────────────────────────

describe('isMuted / setMuted', () => {
  it('defaults to unmuted when no value is stored', () => {
    expect(isMuted()).toBe(false);
  });

  it('setMuted(true) stores "1" under unmask_muted', () => {
    setMuted(true);
    expect(mockStorage.getItem('unmask_muted')).toBe('1');
  });

  it('setMuted(false) stores "0" under unmask_muted', () => {
    setMuted(false);
    expect(mockStorage.getItem('unmask_muted')).toBe('0');
  });

  it('isMuted returns true after setMuted(true)', () => {
    setMuted(true);
    expect(isMuted()).toBe(true);
  });

  it('isMuted returns false after setMuted(false)', () => {
    setMuted(true);
    setMuted(false);
    expect(isMuted()).toBe(false);
  });

  it('setMuted does not throw when localStorage throws', () => {
    mockStorage.setItem = () => { throw new Error('QuotaExceeded'); };
    expect(() => setMuted(true)).not.toThrow();
  });

  it('isMuted returns false when localStorage throws', () => {
    mockStorage.getItem = () => { throw new Error('SecurityError'); };
    expect(isMuted()).toBe(false);
  });
});

// ─── Mute button DOM wiring ───────────────────────────────────────────────────

describe('initMuteButton', () => {
  function setupButton() {
    document.body.innerHTML = `
      <button id="mute-btn" aria-pressed="false" aria-label="Mute sounds">
        <span class="mute-icon">🔊</span>
        <span class="mute-label">Mute</span>
      </button>`;
  }

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('sets aria-pressed to "true" on the button when already muted', () => {
    setMuted(true);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('sets aria-pressed to "false" on the button when not muted', () => {
    setMuted(false);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('toggling the button flips the mute state', () => {
    setMuted(false);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    btn.click();
    expect(isMuted()).toBe(true);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking twice returns to unmuted', () => {
    setMuted(false);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    btn.click();
    btn.click();
    expect(isMuted()).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('label text changes to "Unmute" when muted', () => {
    setMuted(false);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    btn.click();
    expect(btn.querySelector('.mute-label').textContent).toBe('Unmute');
  });

  it('label text changes back to "Mute" when unmuted', () => {
    setMuted(false);
    setupButton();
    initMuteButton();
    const btn = document.getElementById('mute-btn');
    btn.click(); // mute
    btn.click(); // unmute
    expect(btn.querySelector('.mute-label').textContent).toBe('Mute');
  });

  it('does nothing if the button element is absent', () => {
    document.body.innerHTML = '';
    expect(() => initMuteButton()).not.toThrow();
  });
});
