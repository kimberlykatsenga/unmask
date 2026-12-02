/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { recordCheck, getHistory, clearHistory, renderHistory } from '../src/history.js';

const res = (verdict, ...names) => ({ verdict, findings: names.map((trickName) => ({ trickName })) });

beforeEach(() => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
    clear: () => data.clear(),
    entries: () => [...data.entries()],
  };
  document.body.innerHTML = `
    <p id="history-empty"></p><ul id="history-list"></ul>
    <button id="clear-history-btn" hidden></button>`;
});

describe('history', () => {
  it('keeps newest first', () => {
    recordCheck(res('Unmasked', 'Fake_Prize'), new Date('2025-01-01T10:00:00Z'));
    recordCheck(res('No_Known_Tricks'), new Date('2025-01-02T10:00:00Z'));
    const h = getHistory();
    expect(h.map((e) => e.v)).toEqual(['No_Known_Tricks', 'Unmasked']);
  });

  it('never stores the pasted message or the word "safe"', () => {
    // recordCheck only receives the engine result, so the text cannot reach storage
    recordCheck(res('No_Known_Tricks'));
    recordCheck(res('Unmasked', 'PIN_Grabber'));
    const raw = JSON.stringify(localStorage.entries());
    expect(raw.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it('keeps at most 30 entries', () => {
    for (let i = 0; i < 40; i++) recordCheck(res('Unmasked', 'Fake_Prize'));
    expect(getHistory().length).toBe(30);
  });

  it('survives broken stored data', () => {
    localStorage.setItem('unmask_history', '{not json');
    expect(getHistory()).toEqual([]);
  });

  it('renders labels and shows the clear button, then clears', () => {
    recordCheck(res('Unmasked', 'Fake_Prize'));
    recordCheck(res('No_Known_Tricks'));
    renderHistory();
    const items = document.querySelectorAll('.history-item');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('No known tricks found');
    expect(items[1].textContent).toContain('Scam');
    expect(items[1].textContent).toContain('Fake Prize');
    expect(document.getElementById('clear-history-btn').hidden).toBe(false);

    clearHistory();
    renderHistory();
    expect(document.querySelectorAll('.history-item').length).toBe(0);
    expect(document.getElementById('history-empty').hidden).toBe(false);
    expect(document.getElementById('clear-history-btn').hidden).toBe(true);
  });
});
