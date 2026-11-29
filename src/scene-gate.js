/**
 * Scene Gate
 * ──────────
 * Decides whether this device gets the full Three.js 3D scene, and loads it
 * only then. The 3D code lives in its own file (scene3d.js) that is fetched
 * on demand, so cheap phones and slow data never download it.
 *
 * 3D is skipped when:
 *   • the person prefers reduced motion
 *   • Data Saver is on, or the connection is 2G / slow-2G
 *   • the phone reports under 4 GB of memory or under 4 CPU cores
 *   • WebGL2 is not available, or only a slow software renderer is
 *
 * Overrides: add ?3d=on or ?3d=off to the address, or use the 3D button.
 * The button's choice is remembered on this device (it is not personal data).
 */

const PREF_KEY = 'unmask-3d';

let scene = null;
let loading = null;

function readPref(win) {
  try {
    const q = new URLSearchParams(win.location?.search || '').get('3d');
    if (q === 'on' || q === 'off') return q;
    const saved = win.localStorage?.getItem(PREF_KEY);
    if (saved === 'on' || saved === 'off') return saved;
  } catch { /* storage can throw in private mode */ }
  return null;
}

function writePref(win, value) {
  try { win.localStorage?.setItem(PREF_KEY, value); } catch { /* ignore */ }
}

/** Can this browser draw WebGL2 at all? */
export function hasWebGL2(win = window, { requireFast = true } = {}) {
  try {
    const c = win.document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: requireFast });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Should this device get 3D by default (ignoring the user's override)?
 * @param {Window} win
 * @param {{ webgl?: (win: Window) => boolean }} [deps]  for tests
 */
export function deviceCanDo3D(win = window, deps = {}) {
  const webgl = deps.webgl || ((w) => hasWebGL2(w));
  if (typeof win === 'undefined' || !win) return false;
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const nav = win.navigator || {};
  const conn = nav.connection;
  if (conn?.saveData) return false;
  if (conn?.effectiveType && /(^|-)2g$/.test(conn.effectiveType)) return false;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return false;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency < 4) return false;
  return webgl(win);
}

/**
 * Final decision: user override first, then device check.
 * Reduced motion always wins, even over ?3d=on.
 */
export function shouldUse3D(win = window, deps = {}) {
  if (win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const pref = readPref(win);
  if (pref === 'off') return false;
  if (pref === 'on') {
    const webgl = deps.webgl || ((w) => hasWebGL2(w, { requireFast: false }));
    return webgl(win);
  }
  return deviceCanDo3D(win, deps);
}

/** Is the 3D scene running right now? */
export function is3DActive() {
  return scene !== null;
}

/** Load and start the 3D scene. Safe to call more than once. */
export function start3D() {
  if (scene || loading) return loading || Promise.resolve(scene);
  loading = import('./scene3d.js')
    .then((mod) => {
      scene = mod.mountScene(document.body);
      document.documentElement.classList.add('has-3d');
      return scene;
    })
    .catch(() => {
      // If anything fails, the normal 2D app keeps working
      scene = null;
      return null;
    })
    .finally(() => { loading = null; updateButton(); });
  return loading;
}

/** Stop and remove the 3D scene. */
export function stop3D() {
  if (!scene) return;
  scene.dispose();
  scene = null;
  document.documentElement.classList.remove('has-3d');
  updateButton();
}

/** Tell the 3D scene about a verdict (no-op without 3D). */
export function scene3dVerdict(verdict, cardRect) {
  scene?.verdict(verdict, cardRect);
}

/** Tell the 3D scene the clown has fled (no-op without 3D). */
export function scene3dClownGone() {
  scene?.spidersFlee();
}

// ─── Header button ────────────────────────────────────────────────────────────

function updateButton() {
  const btn = typeof document !== 'undefined' && document.getElementById('toggle-3d-btn');
  if (!btn) return;
  const on = scene !== null;
  btn.setAttribute('aria-pressed', String(on));
  const label = btn.querySelector('.toggle-3d-label');
  if (label) label.textContent = on ? '3D on' : '3D off';
}

/**
 * Wire the 3D button and start 3D when this device should have it.
 * The button stays hidden on devices with no WebGL2 at all.
 */
export function init3D(win = window) {
  const btn = win.document.getElementById('toggle-3d-btn');
  const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (btn) {
    if (reduced || !hasWebGL2(win, { requireFast: false })) {
      btn.hidden = true;
    } else {
      btn.hidden = false;
      btn.addEventListener('click', () => {
        if (scene) {
          writePref(win, 'off');
          stop3D();
        } else {
          writePref(win, 'on');
          start3D();
        }
      });
    }
  }
  updateButton();
  if (shouldUse3D(win)) {
    // Let the page paint first, then load 3D in the background
    const kick = () => start3D();
    if ('requestIdleCallback' in win) win.requestIdleCallback(kick, { timeout: 1200 });
    else win.setTimeout(kick, 300);
  }
}
