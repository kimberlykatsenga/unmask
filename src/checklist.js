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
