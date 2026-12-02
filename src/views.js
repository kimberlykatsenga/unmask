/**
 * Views
 * Switches between the Home, Result, History and Learn screens, and wires the
 * paste button, "Show details" and "Got it". Look-and-feel only: it never
 * reads, stores, logs or sends the text a person pastes. The paste button puts
 * the clipboard text straight into the box and nowhere else.
 */

const VIEWS = ['home', 'result', 'history', 'learn'];

/** Show one screen. The menu highlights Home, History or Learn. */
export function setView(name, doc = document) {
  if (!VIEWS.includes(name)) return;
  doc.body.dataset.view = name;
  doc.querySelectorAll('[data-nav]').forEach((btn) => {
    // The result screen belongs to Home in the menu
    const active = btn.dataset.nav === (name === 'result' ? 'home' : name);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}

/**
 * Call this BEFORE initScanner(). The scanner's submit handler places the clown
 * using the card's position on screen, so the Result screen has to be showing
 * by the time it runs. Listeners run in the order they were added.
 */
export function initViews(doc = document) {
  const form = doc.getElementById('scanner-form');
  const input = doc.getElementById('message-input');
  const errorEl = doc.getElementById('input-error');
  const container = doc.getElementById('result-container');
  const resultScreen = doc.getElementById('screen-result');
  const detailsBtn = doc.getElementById('details-btn');
  if (!form || !input) return;

  // ── Home → Result, as soon as there is something to check ──
  form.addEventListener('submit', () => {
    if (!input.value.trim()) return;
    setDetails(false);
    setView('result', doc);
    if (container) container.hidden = false;
  });

  // ── Menu ──
  doc.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.nav;
      setView(name, doc);
      if (name === 'learn') {
        // The Learn tab shows every safety checklist
        const all = doc.getElementById('show-all-checklists');
        if (all && all.getAttribute('aria-expanded') !== 'true') all.click();
      }
    });
  });

  // The "Protect your ..." buttons point at the checklists, which live on the Learn screen.
  // Capture phase: runs before the button's own handler scrolls to the checklist.
  doc.addEventListener('click', (event) => {
    if (event.target.closest && event.target.closest('.btn-protect')) setView('learn', doc);
  }, true);

  // ── Result screen buttons ──
  function setDetails(open) {
    if (!resultScreen || !detailsBtn) return;
    resultScreen.classList.toggle('show-details', open);
    detailsBtn.setAttribute('aria-expanded', String(open));
    detailsBtn.textContent = open ? 'Hide details' : 'Show details';
  }

  detailsBtn?.addEventListener('click', () => {
    setDetails(detailsBtn.getAttribute('aria-expanded') !== 'true');
  });

  doc.getElementById('result-back')?.addEventListener('click', () => {
    setView('home', doc);
    input.focus({ preventScroll: true });
  });

  doc.getElementById('got-it-btn')?.addEventListener('click', () => {
    input.value = '';
    if (container) { container.innerHTML = ''; container.hidden = true; }
    setDetails(false);
    setView('home', doc);
    input.focus({ preventScroll: true });
  });

  // ── Paste from clipboard ──
  const pasteBtn = doc.getElementById('paste-btn');
  pasteBtn?.addEventListener('click', async () => {
    const showError = (msg) => {
      if (!errorEl) return;
      errorEl.textContent = msg;
      errorEl.hidden = false;
    };
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        showError('Your clipboard is empty. Copy the message first.');
        return;
      }
      input.value = text;
      if (errorEl) { errorEl.hidden = true; errorEl.textContent = ''; }
      input.removeAttribute('aria-invalid');
      input.focus();
    } catch {
      showError('Could not paste. Press and hold in the box, then choose Paste.');
    }
  });
}
