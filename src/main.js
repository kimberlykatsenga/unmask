/**
 * Entry point
 * Wires DOM event listeners to Scanner, Checklist, Samples, and Audio modules.
 */

import { initScanner } from "./scanner.js";
import { initChecklist, initShowAllButton } from "./checklist.js";
import { nextSample } from "./samples.js";
import { initMuteButton } from "./audio.js";
import { init3D } from "./scene-gate.js";
import { initViews } from "./views.js";
import { initHistory } from "./history.js";

// Must come before initScanner(): it switches to the Result screen first,
// so the clown is placed in the right spot.
initViews();
initHistory();
initScanner();
initChecklist();
initShowAllButton();
initMuteButton();
init3D();

// Wire "Try an example" button to cycle through sample scam messages
const tryExampleBtn = document.getElementById('try-example-btn');
const messageInput  = document.getElementById('message-input');

if (tryExampleBtn && messageInput) {
  tryExampleBtn.addEventListener('click', () => {
    messageInput.value = nextSample();
    messageInput.focus();
  });
}

// ─── Upload screenshot → read the words on the phone (OCR) ──────────────────
const screenshotInput = document.getElementById('screenshot-input');
const screenshotBtn   = document.getElementById('screenshot-btn');
const screenshotStatus = document.getElementById('screenshot-status');
const unmaskBtn = document.getElementById('unmask-btn');

function setShotStatus(text, isError = false) {
  if (!screenshotStatus) return;
  screenshotStatus.textContent = text;
  screenshotStatus.hidden = !text;
  screenshotStatus.classList.toggle('is-error', isError);
}

if (screenshotBtn && screenshotInput) {
  // Let keyboard users open the picker with Enter or Space.
  screenshotBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      screenshotInput.click();
    }
  });
}

if (screenshotInput && messageInput) {
  screenshotInput.addEventListener('change', async () => {
    const file = screenshotInput.files && screenshotInput.files[0];
    screenshotInput.value = ''; // allow picking the same picture again
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setShotStatus('Please pick a picture (a screenshot or photo).', true);
      return;
    }

    screenshotBtn && screenshotBtn.setAttribute('aria-disabled', 'true');
    screenshotBtn && screenshotBtn.classList.add('is-busy');
    setShotStatus('Getting the reader ready… (only slow the first time)');

    try {
      const { readScreenshot } = await import('./ocr.js');
      const text = await readScreenshot(file, (status, progress) => {
        if (status === 'recognizing text') {
          setShotStatus(`Reading your screenshot… ${Math.round(progress * 100)}%`);
        }
      });

      if (!text || text.replace(/\W/g, '').length < 4) {
        setShotStatus('I could not find any words in that picture. Try a clearer screenshot, or type the message.', true);
        return;
      }

      messageInput.value = text;
      setShotStatus('Done! Check the words in the box (fix any mistakes), then press Unmask.');
      unmaskBtn && unmaskBtn.focus();
    } catch {
      setShotStatus('Sorry, the screenshot could not be read. Check your internet for the first use, or type the message instead.', true);
    } finally {
      screenshotBtn && screenshotBtn.removeAttribute('aria-disabled');
      screenshotBtn && screenshotBtn.classList.remove('is-busy');
    }
  });
}
