/**
 * Unit tests for src/storage.js
 * Covers Requirements 5.4, 5.5, 5.6
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// ─── Minimal localStorage mock ───────────────────────────────────────────────
// The test environment is Node (no browser). We install a simple in-memory
// localStorage stand-in on globalThis so that storage.js can import and use it.

class LocalStorageMock {
  constructor() { this._store = {}; }
  getItem(key) { return Object.prototype.hasOwnProperty.call(this._store, key) ? this._store[key] : null; }
  setItem(key, value) { this._store[key] = String(value); }
  removeItem(key) { delete this._store[key]; }
  clear() { this._store = {}; }
}

let mockStorage;

// Install before the module is imported so storage.js picks up globalThis.localStorage
beforeEach(() => {
  mockStorage = new LocalStorageMock();
  globalThis.localStorage = mockStorage;
  vi.restoreAllMocks();
});

// Dynamically import so each test suite gets the module with the mocked global
const { set, get } = await import('../src/storage.js');

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('storage.set', () => {
  it('stores "1" for a truthy value', () => {
    set('item1', true);
    expect(mockStorage.getItem('unmask_checklist_item1')).toBe('1');
  });

  it('stores "0" for a falsy value', () => {
    set('item1', false);
    expect(mockStorage.getItem('unmask_checklist_item1')).toBe('0');
  });

  it('uses the correct key prefix', () => {
    set('two-step-verification', true);
    expect(mockStorage.getItem('unmask_checklist_two-step-verification')).toBe('1');
  });

  it('overwrites an existing value', () => {
    set('item1', true);
    set('item1', false);
    expect(mockStorage.getItem('unmask_checklist_item1')).toBe('0');
  });

  it('does not throw when localStorage.setItem throws', () => {
    mockStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(() => set('item1', true)).not.toThrow();
  });
});

describe('storage.get', () => {
  it('returns true when stored value is "1"', () => {
    mockStorage.setItem('unmask_checklist_item1', '1');
    expect(get('item1')).toBe(true);
  });

  it('returns false when stored value is "0"', () => {
    mockStorage.setItem('unmask_checklist_item1', '0');
    expect(get('item1')).toBe(false);
  });

  it('returns null when key is absent', () => {
    expect(get('missing-key')).toBe(null);
  });

  it('uses the correct key prefix', () => {
    mockStorage.setItem('unmask_checklist_passkey', '1');
    expect(get('passkey')).toBe(true);
  });

  it('does not throw when localStorage.getItem throws', () => {
    mockStorage.getItem = () => { throw new Error('SecurityError'); };
    expect(() => get('item1')).not.toThrow();
  });

  it('returns null when localStorage.getItem throws', () => {
    mockStorage.getItem = () => { throw new Error('SecurityError'); };
    expect(get('item1')).toBe(null);
  });
});

describe('storage round-trip (Requirements 5.4, 5.5)', () => {
  it('set then get returns true for a truthy write', () => {
    set('linked-devices', true);
    expect(get('linked-devices')).toBe(true);
  });

  it('set then get returns false for a falsy write', () => {
    set('linked-devices', false);
    expect(get('linked-devices')).toBe(false);
  });

  it('toggling state is reflected correctly', () => {
    set('recovery-email', true);
    expect(get('recovery-email')).toBe(true);
    set('recovery-email', false);
    expect(get('recovery-email')).toBe(false);
  });
});
