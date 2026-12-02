/**
 * Scanner Component
 * Owns the input area and "Unmask" button.
 * Reads input, calls the detection engine, hands the result to the renderer,
 * and triggers the reveal animation.
 */

import { evaluate } from './engine.js';
import { buildCard, checklistsFor } from './renderer.js';
import { showChecklists } from './checklist.js';
import { animateVerdict } from './animation.js';
import { recordCheck, renderHistory } from './history.js';

/**
 * Initialise the scanner: attach a submit handler to the scanner form.
 * Safe to call before the DOM is fully parsed only if called from a
 * deferred/module script (which runs after parsing).
 */
export function initScanner() {
  const form        = document.getElementById('scanner-form');
  const inputEl     = document.getElementById('message-input');
  const errorEl     = document.getElementById('input-error');
  const resultContainer = document.getElementById('result-container');

  if (!form || !inputEl || !errorEl || !resultContainer) return;

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const text = inputEl.value.trim();

    if (!text) {
      // Show inline error; do not call the engine (Requirement 1.3)
      errorEl.textContent = 'Please paste a message or link first.';
      errorEl.hidden = false;
      inputEl.setAttribute('aria-invalid', 'true');
      return;
    }

    // Clear any previous error
    errorEl.hidden = true;
    errorEl.textContent = '';
    inputEl.removeAttribute('aria-invalid');

    // Run detection
    const result = evaluate(text);

    // Remember the verdict on this device (never the message itself)
    recordCheck(result);
    renderHistory();

    // Build the result card and inject it into the result container
    resultContainer.innerHTML = '';
    const card = buildCard(result, text);
    resultContainer.appendChild(card);
    resultContainer.hidden = false;

    // Pop up the safety checklist that matches this scam (if any)
    showChecklists(
      result.verdict === 'No_Known_Tricks' ? [] : checklistsFor(result.findings, text),
    );

    // Animate the reveal (ghosts + sound are triggered inside animateVerdict)
    animateVerdict(card, result.verdict);

    // Scroll the result into view on small screens (Requirement 1.6)
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}
