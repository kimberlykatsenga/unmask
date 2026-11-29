/**
 * Checklist Component
 * Manages the "Protect your EcoCash" and "Lock your WhatsApp" checklists.
 * Restores persisted tick state on load and saves changes via storage.
 */

import { get, set } from './storage.js';

/**
 * Initialise the checklist.
 * Selects all checkbox elements that carry a data-id attribute,
 * restores their saved state from storage, and wires up change listeners.
 */
export function initChecklist() {
  const checkboxes = document.querySelectorAll('input[type="checkbox"][data-id]');

  checkboxes.forEach((checkbox) => {
    const id = checkbox.dataset.id;

    // Restore persisted state; null means no stored value — leave unchecked
    const saved = get(id);
    if (saved === true) {
      checkbox.checked = true;
    }

    // Persist state whenever the user toggles the checkbox
    checkbox.addEventListener('change', () => {
      set(id, checkbox.checked);
    });
  });
}

// ─── Show the checklists that match a scan ────────────────────────────────────

const SECTION_IDS = { ecocash: 'ecocash-checklist', whatsapp: 'whatsapp-checklist' };

/**
 * After a scan, show only the checklists that match the scam that was found
 * (e.g. an EcoCash PIN scam shows "Protect your EcoCash"). The others are
 * hidden again, unless the person pressed "See all safety steps".
 *
 * @param {Array<'ecocash'|'whatsapp'>} kinds
 * @param {Document} [doc]
 */
export function showChecklists(kinds, doc = document) {
  const showAll = doc.getElementById('show-all-checklists')?.getAttribute('aria-expanded') === 'true';
  for (const [kind, id] of Object.entries(SECTION_IDS)) {
    const section = doc.getElementById(id);
    if (!section) continue;
    const match = kinds.includes(kind);
    section.hidden = !(match || showAll);
    section.classList.toggle('checklist-section--popup', match);
  }
}

/**
 * Wire the "See all safety steps" button: toggles every checklist on or off.
 * @param {Document} [doc]
 */
export function initShowAllButton(doc = document) {
  const btn = doc.getElementById('show-all-checklists');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Hide safety steps' : 'See all safety steps';
    for (const id of Object.values(SECTION_IDS)) {
      const section = doc.getElementById(id);
      if (!section) continue;
      // Keep a checklist that a scan just opened
      if (open) section.hidden = false;
      else if (!section.classList.contains('checklist-section--popup')) section.hidden = true;
    }
  });
}
