/**
 * Tests for src/scene-gate.js — who gets the Three.js 3D scene.
 * @vitest-environment jsdom
 */

import { describe, it, expect } from 'vitest';
import { deviceCanDo3D, shouldUse3D, is3DActive, scene3dVerdict, scene3dClownGone } from '../src/scene-gate.js';

/** Build a fake window with just the parts the gate reads. */
function fakeWin({ reduced = false, saveData = false, effectiveType, memory, cores, search = '', saved = null } = {}) {
  return {
    matchMedia: (q) => ({ matches: reduced && q.includes('reduce') }),
    navigator: {
      connection: { saveData, effectiveType },
      deviceMemory: memory,
      hardwareConcurrency: cores,
    },
    location: { search },
    localStorage: { getItem: () => saved, setItem: () => {} },
    document,
  };
}
const yesGL = { webgl: () => true };
const noGL = { webgl: () => false };

describe('deviceCanDo3D', () => {
  it('allows a strong device with WebGL2', () => {
    expect(deviceCanDo3D(fakeWin({ memory: 8, cores: 8 }), yesGL)).toBe(true);
  });
  it('says no without WebGL2', () => {
    expect(deviceCanDo3D(fakeWin({ memory: 8, cores: 8 }), noGL)).toBe(false);
  });
  it('says no when the person prefers reduced motion', () => {
    expect(deviceCanDo3D(fakeWin({ reduced: true }), yesGL)).toBe(false);
  });
  it('says no with Data Saver on', () => {
    expect(deviceCanDo3D(fakeWin({ saveData: true }), yesGL)).toBe(false);
  });
  it('says no on 2G connections', () => {
    expect(deviceCanDo3D(fakeWin({ effectiveType: '2g' }), yesGL)).toBe(false);
    expect(deviceCanDo3D(fakeWin({ effectiveType: 'slow-2g' }), yesGL)).toBe(false);
    expect(deviceCanDo3D(fakeWin({ effectiveType: '4g' }), yesGL)).toBe(true);
  });
  it('says no on low-memory or low-core phones', () => {
    expect(deviceCanDo3D(fakeWin({ memory: 2, cores: 8 }), yesGL)).toBe(false);
    expect(deviceCanDo3D(fakeWin({ memory: 8, cores: 2 }), yesGL)).toBe(false);
  });
});

describe('shouldUse3D', () => {
  it('?3d=off always turns it off', () => {
    expect(shouldUse3D(fakeWin({ memory: 8, cores: 8, search: '?3d=off' }), yesGL)).toBe(false);
  });
  it('?3d=on forces it on for a weak device that still has WebGL2', () => {
    expect(shouldUse3D(fakeWin({ memory: 2, search: '?3d=on' }), yesGL)).toBe(true);
  });
  it('?3d=on cannot override reduced motion', () => {
    expect(shouldUse3D(fakeWin({ reduced: true, search: '?3d=on' }), yesGL)).toBe(false);
  });
  it('remembers the 3D button choice', () => {
    expect(shouldUse3D(fakeWin({ memory: 8, cores: 8, saved: 'off' }), yesGL)).toBe(false);
    expect(shouldUse3D(fakeWin({ memory: 2, saved: 'on' }), yesGL)).toBe(true);
  });
});

describe('scene hooks without 3D', () => {
  it('are safe no-ops when the scene is not running', () => {
    expect(is3DActive()).toBe(false);
    expect(() => scene3dVerdict('Unmasked', null)).not.toThrow();
    expect(() => scene3dClownGone()).not.toThrow();
  });
});
