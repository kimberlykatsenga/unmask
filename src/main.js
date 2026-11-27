/**
 * Entry point
 * Wires DOM event listeners to Scanner, Checklist, Samples, and Audio modules.
 */

import { initScanner } from "./scanner.js";
import { initChecklist } from "./checklist.js";
import { nextSample } from "./samples.js";
import { initMuteButton } from "./audio.js";

initScanner();
initChecklist();
initMuteButton();

// Wire "Try an example" button to cycle through sample scam messages
const tryExampleBtn = document.getElementById('try-example-btn');
const messageInput  = document.getElementById('message-input');

if (tryExampleBtn && messageInput) {
  tryExampleBtn.addEventListener('click', () => {
    messageInput.value = nextSample();
    messageInput.focus();
  });
}
