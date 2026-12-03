/**
 * Renderer
 * Builds and injects the result card DOM from an EngineResult.
 * Never uses innerHTML with user-supplied text — all user content goes through
 * textContent or is sliced into discrete text nodes to prevent XSS.
 * The word "safe" never appears in any rendered output.
 */

import { buildDomainAgeBox } from './domain-age.js';

// ─── Verdict display text (Requirement 3.1–3.3) ──────────────────────────────

const VERDICT_TEXT = {
  Unmasked:       'Unmasked: this is a scam',
  Suspicious:     'Suspicious: be careful',
  No_Known_Tricks: 'No known tricks found',
};

// Big on-screen title and one short line under it (look only).
// The h2 above stays in the page for screen readers and keeps the full wording.
const VERDICT_TITLE = {
  Unmasked:        "It's a Scam!",
  Suspicious:      'Be Careful!',
  No_Known_Tricks: 'No Known Tricks Found',
};

const VERDICT_SUMMARY = {
  Unmasked:        'This message uses tricks that scammers use. Do not reply or click.',
  Suspicious:      'This message looks odd. Check it before you do anything.',
  No_Known_Tricks: 'We did not find any tricks that we know about.',
};

// CSS modifier class applied to the verdict heading for colour-coding
const VERDICT_CLASS = {
  Unmasked:       'verdict--unmasked',
  Suspicious:     'verdict--suspicious',
  No_Known_Tricks: 'verdict--no-tricks',
};

// ─── "What to do next" steps (Requirement 3.7–3.8) ──────────────────────────

const STEPS_UNMASKED = [
  'Do not reply to this message and do not click any links in it.',
  'Report it to the police or the nearest Econet shop.',
  'Delete the message so you are not tempted to interact with it later.',
  'Warn a friend or family member who might receive the same message.',
];

const STEPS_SUSPICIOUS = [
  'Do not click any links in the message until you can verify who sent it.',
  'Do not reply — especially do not send money or share any codes.',
  'Contact the person or organisation directly through a number you already know (not the one in the message).',
  'If still unsure, report the message to your network provider.',
];

const STEPS_NO_TRICKS = [
  'Stay alert — tricks that are not yet in our list may still appear in messages.',
  'Never share a PIN, password, or one-time code with anyone, no matter who asks.',
  'If anything about the message feels wrong, trust your instinct and check with someone you trust.',
];

// Scam-specific steps: what actually helps depends on what the scammer wants.

// WhatsApp takeover: the fix happens inside WhatsApp, not at a shop.
const STEPS_WHATSAPP = [
  'Do not reply, do not send any code, and do not click links or dial any number or code in this message.',
  'Block and report the sender: open the chat, tap their name or number, then tap Block and Report.',
  'If you already sent a code: open WhatsApp and verify your number again with the new SMS code. This logs the scammer out. Then go to Settings > Linked devices and log out any device you do not know.',
  'Warn your family, friends and groups by SMS or a phone call, so nobody sends money to someone pretending to be you.',
  'If your phone suddenly shows "No service", go to an Econet shop with your ID. Someone may have swapped your SIM card.',
];

// EcoCash theft: protect the PIN, and act fast if money is gone.
const STEPS_ECOCASH = [
  'Do not reply, do not click any links, and never send your PIN or any code.',
  'If you shared your PIN, change it now in the official EcoCash app or on *151#.',
  'If money was taken, call EcoCash Customer Care on 114 (free) straight away. Then report it to the police and get a case number.',
  'Delete the message and warn a friend or family member who might get the same one.',
];

// Hacked friend asking for money: check before you pay.
const STEPS_FRIEND = [
  'Do not send any money yet, and do not reply or click any links in the message.',
  'Call the person on the number you already have to check it is really them. A voice note or a "new number" is not proof.',
  'If it is not them, their WhatsApp may have been hacked. Tell them by SMS or a call, and warn your shared groups.',
  'If you already sent money, call EcoCash Customer Care on 114 (free) straight away, then report it to the police.',
];

/**
 * Pick the steps that fit the scam that was found.
 * @param {string} verdict
 * @param {Array<'ecocash'|'whatsapp'>} kinds  from checklistsFor()
 * @returns {string[]}
 */
export function stepsFor(verdict, kinds = []) {
  if (verdict === 'No_Known_Tricks') return STEPS_NO_TRICKS;
  const eco = kinds.includes('ecocash');
  const wa = kinds.includes('whatsapp');
  if (eco && wa) return STEPS_FRIEND;
  if (wa) return STEPS_WHATSAPP;
  if (eco) return STEPS_ECOCASH;
  return STEPS_BY_VERDICT[verdict] || STEPS_NO_TRICKS;
}

const STEPS_BY_VERDICT = {
  Unmasked:        STEPS_UNMASKED,
  Suspicious:      STEPS_SUSPICIOUS,
  No_Known_Tricks: STEPS_NO_TRICKS,
};

// ─── Helper: build a highlighted excerpt from originalText + spans ────────────

/**
 * Given the full original input and an array of Span objects, build a
 * <p> element that shows plain text between spans and
 * <span class="highlight"> within spans.
 * All text is inserted as text nodes — no innerHTML — so user content
 * cannot inject markup.
 *
 * @param {string} originalText
 * @param {Array<{start: number, end: number, text: string}>} spans
 * @returns {HTMLParagraphElement}
 */
function buildHighlightedExcerpt(originalText, spans) {
  const p = document.createElement('p');
  p.className = 'finding-excerpt';

  // Sort spans by start position (engine should already return them in order,
  // but sort defensively so the slice logic below is always correct).
  const sorted = [...spans].sort((a, b) => a.start - b.start);

  let cursor = 0;
  for (const span of sorted) {
    // Guard against overlapping or out-of-range spans
    if (span.start < cursor) continue;
    if (span.start > cursor) {
      // Plain text before this span
      p.appendChild(document.createTextNode(originalText.slice(cursor, span.start)));
    }
    // Highlighted span
    const mark = document.createElement('span');
    mark.className = 'highlight';
    mark.textContent = originalText.slice(span.start, span.end);
    p.appendChild(mark);
    cursor = span.end;
  }

  // Any remaining plain text after the last span
  if (cursor < originalText.length) {
    p.appendChild(document.createTextNode(originalText.slice(cursor)));
  }

  return p;
}

// ─── Helper: build a single Finding card ────────────────────────────────────

/**
 * @param {Object} finding  - { trickName, explanation, spans }
 * @param {string} originalText
 * @returns {HTMLElement}
 */
function buildFindingCard(finding, originalText) {
  const article = document.createElement('article');
  article.className = 'finding-card';

  // Trick name
  const name = document.createElement('h3');
  name.className = 'finding-name';
  // Convert underscore names to readable form, e.g. "Code_Thief" → "Code Thief"
  name.textContent = finding.trickName.replace(/_/g, ' ');
  article.appendChild(name);

  // Explanation (one sentence from the rule — trusted app text, not user input)
  const explanation = document.createElement('p');
  explanation.className = 'finding-explanation';
  explanation.textContent = finding.explanation;
  article.appendChild(explanation);

  // Highlighted excerpt (Requirement 3.6)
  const excerptLabel = document.createElement('p');
  excerptLabel.className = 'finding-excerpt-label';
  excerptLabel.textContent = 'Triggering text:';
  article.appendChild(excerptLabel);

  article.appendChild(buildHighlightedExcerpt(originalText, finding.spans));

  return article;
}

// ─── Helper: build the "what to do next" section ────────────────────────────

/**
 * @param {string} verdict
 * @returns {HTMLElement}
 */
function buildNextSteps(verdict, kinds = []) {
  const section = document.createElement('section');
  section.className = 'next-steps';

  const heading = document.createElement('h3');
  heading.textContent = 'What to do next';
  section.appendChild(heading);

  const list = document.createElement('ol');
  const steps = stepsFor(verdict, kinds);
  for (const step of steps) {
    const li = document.createElement('li');
    li.textContent = step;
    list.appendChild(li);
  }
  section.appendChild(list);

  return section;
}

// ─── Helper: build the "no tricks" reminder (Requirement 3.5) ───────────────

/**
 * @returns {HTMLElement}
 */
function buildNoTricksReminder() {
  const p = document.createElement('p');
  p.className = 'no-tricks-reminder';
  p.textContent =
    'Remember: never share your PIN or codes with anyone, even if they claim to be from your bank or network.';
  return p;
}

// ─── "Protect yourself" links to the matching checklist ─────────────────────

// Which tricks go after money (EcoCash) and which go after WhatsApp accounts.
const ECOCASH_TRICKS = ['PIN_Grabber', 'Fake_EcoCash_Link', 'Fake_Loan', 'Loan_Bait', 'Fake_Prize',
  'Fake_Econet_Link', 'Fake_NetOne_Link', 'Fake_OneMoney_Link', 'Fake_InnBucks_Link'];
const WHATSAPP_TRICKS = ['WhatsApp_Hijack', 'Fake_WhatsApp_Link'];
const BOTH_TRICKS = ['Friend_in_Trouble'];

/**
 * Decide which checklists to point the person to, based on the tricks found.
 * Code_Thief can be a WhatsApp code or an EcoCash OTP, so the message text
 * decides; if it names neither, both are shown.
 *
 * @param {Array<{trickName: string}>} findings
 * @param {string} [text]  the pasted message
 * @returns {Array<'ecocash'|'whatsapp'>}  in display order
 */
export function checklistsFor(findings, text = '') {
  const want = new Set();
  const mentionsWhatsApp = /whats\s?app/i.test(text);
  const mentionsMoney = /eco\s?cash|wallet|\bpin\b|\$|usd|zig|money|loan|prize/i.test(text);
  for (const f of findings || []) {
    const t = f.trickName;
    if (ECOCASH_TRICKS.includes(t)) want.add('ecocash');
    if (WHATSAPP_TRICKS.includes(t)) want.add('whatsapp');
    if (BOTH_TRICKS.includes(t)) { want.add('ecocash'); want.add('whatsapp'); }
    if (t === 'Code_Thief') {
      if (mentionsWhatsApp) want.add('whatsapp');
      if (mentionsMoney || !mentionsWhatsApp) want.add('ecocash');
    }
  }
  return ['ecocash', 'whatsapp'].filter((k) => want.has(k));
}

const PROTECT_LINKS = {
  ecocash: {
    href: '#ecocash-checklist',
    text: 'Protect your EcoCash now',
    note: 'Scammers want your PIN or code to empty your wallet.',
  },
  whatsapp: {
    href: '#whatsapp-checklist',
    text: 'Lock your WhatsApp now',
    note: 'Scammers want your WhatsApp code to take over your account.',
  },
};

/**
 * Build the "Protect yourself" box with a button for each matching checklist.
 * @param {Array<'ecocash'|'whatsapp'>} kinds
 * @returns {HTMLElement}
 */
function buildProtectBox(kinds) {
  const box = document.createElement('section');
  box.className = 'protect-box';

  const heading = document.createElement('h3');
  heading.textContent = 'Protect yourself';
  box.appendChild(heading);

  for (const kind of kinds) {
    const info = PROTECT_LINKS[kind];
    const note = document.createElement('p');
    note.className = 'protect-note';
    note.textContent = info.note;
    box.appendChild(note);

    const link = document.createElement('a');
    link.className = `btn btn-protect btn-protect--${kind}`;
    link.href = info.href;
    link.textContent = `${info.text} ↓`;
    link.addEventListener('click', (event) => {
      const target = document.querySelector(info.href);
      if (!target) return;
      event.preventDefault();
      target.hidden = false;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      target.focus({ preventScroll: true });
      target.classList.remove('checklist-section--flash');
      void target.offsetWidth; // restart the glow animation
      target.classList.add('checklist-section--flash');
    });
    box.appendChild(link);
  }
  return box;
}

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Build and inject the result card into #result-section.
 * Clears any previous result first.
 *
 * @param {{ verdict: string, findings: Array }} result  EngineResult
 * @param {string} originalText  The original pasted input (for highlight rendering)
 * @returns {HTMLElement}  The inserted card element (used by animation.js)
 */
export function renderResult(result, originalText) {
  const container = document.getElementById('result-section');
  if (!container) {
    // No DOM available (e.g. unit test calling renderResult directly in a
    // non-jsdom environment); return a detached card so callers can still
    // inspect the structure.
    return buildCard(result, originalText);
  }

  // Clear previous result
  container.innerHTML = '';
  container.hidden = false;

  const card = buildCard(result, originalText);
  container.appendChild(card);
  return card;
}

/**
 * Build the full result card element without touching the DOM.
 * Extracted so it can be called in tests without a #result-section element.
 *
 * @param {{ verdict: string, findings: Array }} result
 * @param {string} originalText
 * @returns {HTMLElement}
 */
export function buildCard(result, originalText) {
  const { verdict, findings } = result;

  const card = document.createElement('div');
  card.className = `result-card result-card--${verdict.toLowerCase().replace(/_/g, '-')}`;

  // ── Verdict heading ────────────────────────────────────────────────────────
  const verdictHeading = document.createElement('h2');
  verdictHeading.className = `verdict-heading ${VERDICT_CLASS[verdict] || ''}`;
  verdictHeading.textContent = VERDICT_TEXT[verdict] || verdict;
  card.appendChild(verdictHeading);

  // Big title + one short line (shown on screen; the h2 is for screen readers)
  const title = document.createElement('p');
  title.className = 'verdict-title';
  title.setAttribute('aria-hidden', 'true');
  title.textContent = VERDICT_TITLE[verdict] || verdict;
  card.appendChild(title);

  const summary = document.createElement('p');
  summary.className = 'verdict-summary';
  summary.textContent = VERDICT_SUMMARY[verdict] || '';
  card.appendChild(summary);

  // ── No-tricks reminder (Requirement 3.5) ──────────────────────────────────
  if (verdict === 'No_Known_Tricks') {
    card.appendChild(buildNoTricksReminder());
  }

  // ── Finding cards (Requirement 3.6) ───────────────────────────────────────
  if (findings.length > 0) {
    const findingsSection = document.createElement('section');
    findingsSection.className = 'findings-section';

    const findingsHeading = document.createElement('h3');
    findingsHeading.textContent = "Why it's a trick";
    findingsSection.appendChild(findingsHeading);

    for (const finding of findings) {
      findingsSection.appendChild(buildFindingCard(finding, originalText));
    }
    card.appendChild(findingsSection);
  }

  // ── What to do next (Requirement 3.7–3.8) ─────────────────────────────────
  // Steps and checklist both depend on what the scammer is after
  const kinds = verdict === 'No_Known_Tricks' ? [] : checklistsFor(findings, originalText);
  card.appendChild(buildNextSteps(verdict, kinds));

  // ── Protect yourself: jump to the matching checklist ──────────────────────
  if (kinds.length > 0) card.appendChild(buildProtectBox(kinds));

  // ── How old is this website? (only if the message has a link) ─────────────
  const ageBox = buildDomainAgeBox(originalText);
  if (ageBox) card.appendChild(ageBox);

  return card;
}
