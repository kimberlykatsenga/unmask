/**
 * Storage Module
 * Thin wrapper around localStorage with graceful silent fallback.
 * Used exclusively for checklist tick state.
 */

const PREFIX = 'unmask_checklist_';

/**
 * Persist a checklist tick value to localStorage.
 * Silently ignores errors (private browsing, quota, security policy).
 * @param {string} key
 * @param {*} value  Truthy → stores "1", falsy → stores "0"
 */
export function set(key, value) {
  try {
    localStorage.setItem(PREFIX + key, value ? '1' : '0');
  } catch (_) {
    // Fail silently — private browsing, quota exceeded, security policy, etc.
  }
}

/**
 * Retrieve a checklist tick value from localStorage.
 * Returns true if stored value is "1", false if "0", null on any failure or missing key.
 * @param {string} key
 * @returns {boolean|null}
 */
export function get(key) {
  try {
    const stored = localStorage.getItem(PREFIX + key);
    if (stored === '1') return true;
    if (stored === '0') return false;
    return null;
  } catch (_) {
    return null;
  }
}
