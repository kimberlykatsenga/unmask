/**
 * Tests for src/spiders.js and its use in the Unmasked sequence.
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const { addSpiderWebs, spawnSpiders } = await import('../src/spiders.js');
const { animateVerdict } = await import('../src/animation.js');

function mockMatchMedia(reducedMotion) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query) => ({
      matches: reducedMotion && query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }),
  });
}

function makeCard() {
  const card = document.createElement('div');
  card.className = 'result-card';
  document.body.appendChild(card);
  return card;
}

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { vi.useRealTimers(); });

describe('addSpiderWebs', () => {
  it('adds two decorative webs to the card', () => {
    const card = makeCard();
    addSpiderWebs(card);
    const webs = card.querySelectorAll('.spider-web');
    expect(webs.length).toBe(2);
    webs.forEach((w) => expect(w.getAttribute('aria-hidden')).toBe('true'));
  });

  it('does not add duplicate webs when called twice', () => {
    const card = makeCard();
    addSpiderWebs(card);
    addSpiderWebs(card);
    expect(card.querySelectorAll('.spider-web').length).toBe(2);
  });

  it('ignores a null card', () => {
    expect(() => addSpiderWebs(null)).not.toThrow();
  });
});

describe('spawnSpiders', () => {
  it('adds three hidden-from-screen-readers spiders with 8 legs and blinking eyes', () => {
    const card = makeCard();
    spawnSpiders(card);
    const spiders = document.querySelectorAll('.spider');
    expect(spiders.length).toBe(3);
    spiders.forEach((s) => {
      expect(s.getAttribute('aria-hidden')).toBe('true');
      expect(s.querySelectorAll('.spider__leg').length).toBe(8);
      expect(s.querySelectorAll('.spider__eye').length).toBe(4);
    });
  });

  it('crawlAway makes the spiders flee and then removes them', async () => {
    vi.useFakeTimers();
    const card = makeCard();
    const s = spawnSpiders(card);
    const p = s.crawlAway();
    expect(document.querySelectorAll('.spider--flee').length).toBe(3);
    await vi.advanceTimersByTimeAsync(1500);
    await p;
    expect(document.querySelectorAll('.spider').length).toBe(0);
  });
});

describe('spiders in animateVerdict', () => {
  it('Unmasked: webs and spiders appear, spiders are gone at the end, webs stay', async () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const card = makeCard();
    const p = animateVerdict(card, 'Unmasked');
    expect(card.querySelectorAll('.spider-web').length).toBe(2);
    expect(document.querySelectorAll('.spider').length).toBe(3);
    await vi.advanceTimersByTimeAsync(5000);
    await p;
    // Spiders finish scurrying a moment after the cards appear
    await vi.advanceTimersByTimeAsync(2000);
    expect(document.querySelectorAll('.spider').length).toBe(0);
    expect(card.querySelectorAll('.spider-web').length).toBe(2);
  });

  it('No_Known_Tricks: no spiders or webs', async () => {
    mockMatchMedia(false);
    const card = makeCard();
    await animateVerdict(card, 'No_Known_Tricks');
    expect(document.querySelectorAll('.spider, .spider-web').length).toBe(0);
  });

  it('reduced motion: no spiders or webs', async () => {
    mockMatchMedia(true);
    const card = makeCard();
    await animateVerdict(card, 'Unmasked');
    expect(document.querySelectorAll('.spider, .spider-web').length).toBe(0);
  });
});

describe('skeleton falls apart before running', () => {
  it('splits into body, head and two hands, then cleans up', async () => {
    vi.useFakeTimers();
    mockMatchMedia(false);
    const card = makeCard();
    const p = animateVerdict(card, 'Unmasked');
    // dance 1.5 s + mask 0.15 s + shocked 0.7 s + hide 0.5 s, then the split
    await vi.advanceTimersByTimeAsync(2950);
    const parts = document.querySelectorAll('.clown-part');
    expect(parts.length).toBe(4);
    expect(document.querySelector('.clown-parts--pop')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    await p;
    expect(document.querySelectorAll('.clown-part').length).toBe(0);
  });
});
