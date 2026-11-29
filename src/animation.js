/**
 * Animation Module
 * Drives the clown unmasking sequence based on verdict.
 * Respects prefers-reduced-motion throughout — when on, all animation and
 * sound is skipped and the result fades in immediately.
 *
 * Verdicts:
 *   Unmasked       → Full 5-pose WebP clown sequence, then trick cards appear.
 *   Suspicious     → Clown peeks from card side for 1 s, then card appears.
 *   No_Known_Tricks → No clown, card fades straight in.
 *
 * The clown is the scammer. No language mocks or blames the user.
 *
 * POSITIONING NOTE
 * ────────────────
 * The clown is appended to <body>, not to the result card.
 * This keeps it outside the card's clip-path / overflow context, which would
 * otherwise clip it away during the mask-reveal animation. Its screen position
 * is derived from the card's getBoundingClientRect() at the moment it appears.
 *
 * IMAGES
 * ──────
 * Five pre-compressed transparent WebP files from /public/clown/:
 *   clown-dance.webp   — bouncing dance pose
 *   clown-mask.webp    — the mask overlay that pops off the dancer's face
 *   clown-shocked.webp — wide-eyed shock after the mask flies away
 *   clown-hide.webp    — hiding / covering face
 *   clown-run.webp     — running pose (kept hidden to size the clown box)
 *   clown-run-body/head/hand-back/hand-front.webp — the running skeleton cut
 *     into pieces (same canvas size) so the head and hands can pop off
 * All are decorative: alt="" and aria-hidden="true".
 */

import {
  playPopSound, playShriekSound, playCreepyTune, playBoneRattle, playSkitterSound,
} from './audio.js';
import { addSpiderWebs, spawnSpiders } from './spiders.js';
import { is3DActive, scene3dVerdict, scene3dClownGone } from './scene-gate.js';

// ─── Image paths ──────────────────────────────────────────────────────────────

const IMG = {
  dance:   '/clown/clown-dance.webp',
  mask:    '/clown/clown-mask.webp',
  shocked: '/clown/clown-shocked.webp',
  hide:    '/clown/clown-hide.webp',
  run:     '/clown/clown-run.webp',
};

// The running skeleton, cut into pieces so the head and hands can pop off.
// Each piece is the same size as clown-run.webp, so they stack perfectly.
const RUN_PARTS = ['body', 'head', 'hand-back', 'hand-front'];
const runPartSrc = (part) => `/clown/clown-run-${part}.webp`;

// ─── Clown element factory ────────────────────────────────────────────────────

/**
 * Build the clown container div. It is appended to <body> (not the card)
 * so that the card's clip-path / overflow never clips the clown.
 * Position is set via fixed coordinates derived from cardEl.getBoundingClientRect().
 *
 * The <img> is decorative: alt="" and aria-hidden="true".
 *
 * @param {string} src          URL of the initial WebP image.
 * @param {HTMLElement} cardEl  Used to work out initial screen position.
 * @returns {HTMLElement}
 */
function buildClownEl(src, cardEl) {
  const el = document.createElement('div');
  el.className = 'scam-clown';
  el.setAttribute('aria-hidden', 'true');

  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.setAttribute('aria-hidden', 'true');
  img.className = 'scam-clown__img';
  img.width  = 133;  // 240px tall * (100/180) ≈ 133 wide; JS overrides height via CSS
  img.height = 240;
  el.appendChild(img);

  // Position: horizontally centred over the card, sitting just above it.
  // Using position:fixed so scroll doesn't affect the coords.
  const rect = cardEl.getBoundingClientRect();
  const clownWidth = 133;
  el.style.position = 'fixed';
  el.style.left = `${rect.left + rect.width / 2 - clownWidth / 2}px`;
  // Start just below the top of the card (will animate upward via CSS)
  el.style.top = `${rect.top - 10}px`;
  el.style.zIndex = '9999';

  return el;
}

/**
 * Swap the image inside the clown container to a new pose.
 * @param {HTMLElement} clownEl
 * @param {string} src
 */
function setImage(clownEl, src) {
  const img = clownEl.querySelector('.scam-clown__img');
  if (img) img.src = src;
}

// ─── Timing helpers ───────────────────────────────────────────────────────────

/** Promise that resolves after `ms` milliseconds. */
const delay = (ms) => new Promise((res) => setTimeout(res, ms));

// ─── Skeleton falls apart, turns, and runs ───────────────────────────────────

/**
 * Build the stacked run pieces (body, head, two hands) inside the clown.
 * The wrapper starts mirrored, so the skeleton first faces back towards
 * the card; the body then swivels in 3D to face the exit.
 * @param {HTMLElement} clownEl
 * @returns {HTMLElement} the wrapper
 */
function buildRunParts(clownEl) {
  const wrap = document.createElement('div');
  wrap.className = 'clown-parts';
  wrap.setAttribute('aria-hidden', 'true');
  for (const part of RUN_PARTS) {
    const img = document.createElement('img');
    img.src = runPartSrc(part);
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.className = `clown-part clown-part--${part}`;
    wrap.appendChild(img);
  }
  clownEl.appendChild(wrap);
  return wrap;
}

/**
 * Head and hands pop off → body turns to face away → head and hands
 * swing round after it and snap back on → the skeleton scurries off.
 * @param {HTMLElement} clownEl
 */
async function runFallApartAndFlee(clownEl) {
  // Keep the run image (hidden) so the clown box has the right size
  setImage(clownEl, IMG.run);
  clownEl.classList.remove('clown--tremble');
  const parts = buildRunParts(clownEl);
  clownEl.classList.add('clown--split');

  // 1. Pop! Head jumps up, hands fly out a little
  await delay(16);
  parts.classList.add('clown-parts--pop');
  playBoneRattle();
  playShriekSound();
  await delay(300);

  // 2. Body swivels round to face away (3D turn)
  parts.classList.add('clown-parts--turn');
  await delay(140);

  // 3. Head and hands follow the body round and snap back on
  parts.classList.add('clown-parts--follow');
  await delay(460);

  // 4. Scurry off
  clownEl.classList.add('clown--run-off');
}

// ─── Full "Unmasked" sequence ─────────────────────────────────────────────────

/**
 * Run the full 5-pose clown sequence for the Unmasked verdict.
 * Returns a promise that resolves once the clown has left the screen.
 * Always resolves — never rejects — so the caller's finally block fires.
 *
 * @param {HTMLElement} cardEl  The result-card element.
 */
async function runUnmaskedSequence(cardEl) {
  // Clown is appended to body, not to cardEl, to avoid being clipped
  // by the card's clip-path / verdict-reveal animation.
  const clownEl = buildClownEl(IMG.dance, cardEl);
  clownEl.classList.add('clown--popup');
  document.body.appendChild(clownEl);

  // Spider webs on the card corners + 3D spiders dangling and blinking.
  // They scurry away right after the clown runs off.
  // With the Three.js scene running, its real 3D spiders and webs take over;
  // otherwise use the lightweight CSS spiders.
  let spiders;
  if (is3DActive()) {
    spiders = { crawlAway: () => scene3dClownGone(), remove: () => {} };
  } else {
    addSpiderWebs(cardEl);
    spiders = spawnSpiders(cardEl);
  }

  try {
    await runClownPoses(clownEl, spiders);
  } catch (err) {
    // Never leave spiders behind if something goes wrong.
    // (On success they remove themselves after scurrying off.)
    spiders.remove();
    throw err;
  }
}

/**
 * The clown's dance → mask pop → shocked → hide → run sequence.
 * @param {HTMLElement} clownEl
 * @param {{ crawlAway: () => Promise<void> }} spiders
 */
async function runClownPoses(clownEl, spiders) {
  // One rAF tick lets the browser register the initial transform before
  // the transition to clown--visible starts, so the pop-up spring fires.
  await delay(16);
  clownEl.classList.add('clown--visible');

  // --- Dance ~1.5 s, to a creepy music box ---
  clownEl.classList.add('clown--taunt-bounce');
  playCreepyTune();
  await delay(1500);

  // --- Golden flash ---
  const flash = document.createElement('div');
  flash.className = 'clown-flash';
  flash.setAttribute('aria-hidden', 'true');
  document.body.appendChild(flash);
  // Force a paint before toggling the active class
  flash.getBoundingClientRect(); // eslint-disable-line no-unused-expressions
  flash.classList.add('clown-flash--active');

  // Pop sound + mask flying off
  playPopSound();

  // The mask is a separate fixed element showing clown-mask.webp,
  // positioned over the dancer's face, then animated off.
  const maskEl = document.createElement('div');
  maskEl.className = 'clown-mask-off';
  maskEl.setAttribute('aria-hidden', 'true');
  const maskImg = document.createElement('img');
  maskImg.src = IMG.mask;
  maskImg.alt = '';
  maskImg.setAttribute('aria-hidden', 'true');
  maskImg.className = 'scam-clown__img';
  maskImg.width  = 133;
  maskImg.height = 240;
  maskEl.appendChild(maskImg);

  // Position the mask exactly over the dance clown
  const clownRect = clownEl.getBoundingClientRect();
  maskEl.style.position = 'fixed';
  maskEl.style.left = `${clownRect.left}px`;
  maskEl.style.top  = `${clownRect.top}px`;
  maskEl.style.zIndex = '10000';
  document.body.appendChild(maskEl);
  maskEl.getBoundingClientRect(); // force paint
  maskEl.classList.add('clown-mask-off--spin');

  await delay(150);

  // --- Shocked ~0.7 s ---
  setImage(clownEl, IMG.shocked);
  clownEl.classList.remove('clown--taunt-bounce');
  clownEl.classList.add('clown--tremble');
  await delay(700);

  // --- Hide ~0.5 s ---
  setImage(clownEl, IMG.hide);
  await delay(500);

  // --- Head + hands pop off, body turns, skeleton runs off ---
  await runFallApartAndFlee(clownEl);

  // Right after the skeleton bolts, the spiders panic and scurry off too.
  // They clean themselves up, so we don't wait for them.
  await delay(250);
  spiders.crawlAway();
  playSkitterSound();
  await delay(450);

  // Clean up
  clownEl.remove();
  maskEl.remove();
  flash.remove();
}

// ─── "Suspicious" peek sequence ───────────────────────────────────────────────

/**
 * Short peek: clown-dance.webp slides in from the left edge of the card for
 * 1 s, then hides.
 * @param {HTMLElement} cardEl
 */
async function runSuspiciousPeek(cardEl) {
  const clownEl = buildClownEl(IMG.dance, cardEl);
  clownEl.classList.add('clown--peek');
  document.body.appendChild(clownEl);

  await delay(16);
  clownEl.classList.add('clown--peek-visible');
  await delay(1000);
  clownEl.classList.remove('clown--peek-visible');
  clownEl.classList.add('clown--peek-hide');

  await delay(400);
  clownEl.remove();
}

// ─── Finding-card reveal helper ───────────────────────────────────────────────

/**
 * Reveal finding cards one by one with a quick pop-in.
 * Cards start hidden (opacity 0, scale 0.9). We remove --hidden immediately
 * and schedule --pop with a staggered delay so each card has a painted
 * opacity-0 frame before its animation starts.
 *
 * @param {HTMLElement} cardEl
 */
function revealFindingCards(cardEl) {
  const findingCards = cardEl.querySelectorAll('.finding-card');
  findingCards.forEach((fc) => {
    // Ensure initial hidden state is applied synchronously
    fc.classList.add('finding-card--hidden');
  });

  findingCards.forEach((fc, i) => {
    // Stagger: first card at 50 ms (not 0) so the browser has time to
    // paint the hidden state before the animation begins.
    const ms = 50 + i * 220;
    setTimeout(() => {
      fc.classList.remove('finding-card--hidden');
      fc.classList.add('finding-card--pop');
    }, ms);
  });
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Animate the verdict card reveal.
 * @param {HTMLElement|null} cardEl  The verdict card element.
 * @param {string} [verdict]         The verdict string from the engine.
 */
export async function animateVerdict(cardEl, verdict) {
  if (cardEl == null) return;

  // Respect reduced-motion — fade in immediately, no clown, no sound.
  if (typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    cardEl.style.opacity = '1';
    cardEl.style.visibility = 'visible';
    return;
  }

  // Standard card reveal animation
  cardEl.classList.add('verdict-reveal');

  // Let the 3D scene (if running) react: lightning, spiders drop, mood light
  if (verdict) scene3dVerdict(verdict, cardEl.getBoundingClientRect());

  if (verdict === 'Unmasked') {
    // Hide trick cards now; they will be revealed after the clown exits.
    // We do this before the sequence so the hidden state is set synchronously.
    cardEl.querySelectorAll('.finding-card').forEach((fc) => {
      fc.classList.add('finding-card--hidden');
    });

    // Run sequence; always reveal cards afterwards even if something throws.
    try {
      await runUnmaskedSequence(cardEl);
    } finally {
      revealFindingCards(cardEl);
    }

  } else if (verdict === 'Suspicious') {
    try {
      await runSuspiciousPeek(cardEl);
    } finally {
      revealFindingCards(cardEl);
    }

  }
  // No_Known_Tricks: verdict-reveal class already added above, nothing else needed.
}

// ─── Exported constants (kept for test compatibility) ────────────────────────

/**
 * Which verdicts trigger a clown appearance.
 * Tests can import this to verify behaviour without reaching into internals.
 */
export const CLOWN_VERDICTS = ['Unmasked', 'Suspicious'];
