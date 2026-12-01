/**
 * Screenshot reader (OCR).
 * Reads the words in a screenshot so they can be checked by the rules.
 *
 * Privacy: everything runs inside the person's own browser. The picture and
 * the words read from it are never uploaded, stored or logged. The reader
 * files (worker, engine, English language data) are served from our own
 * site under /ocr/, so no outside service is contacted.
 *
 * This file is loaded only when someone picks a screenshot, so it does not
 * slow down the first page load.
 */

import { createWorker } from 'tesseract.js';

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';
const OCR_ROOT = new URL(`${BASE}ocr/`, window.location.href).href;

let workerPromise = null;
let progressHandler = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1 /* LSTM only */, {
      workerPath: `${OCR_ROOT}worker.min.js`,
      corePath: `${OCR_ROOT}core`,
      langPath: `${OCR_ROOT}lang`,
      gzip: true,
      logger: (m) => {
        // Progress only — never the text itself.
        if (progressHandler && typeof m.progress === 'number') {
          progressHandler(m.status, m.progress);
        }
      },
    }).catch((err) => {
      workerPromise = null; // allow a retry next time
      throw err;
    });
  }
  return workerPromise;
}

/**
 * Turn the reader's raw output into one clean message.
 * Joins broken lines, removes stray symbols and extra spaces.
 * @param {string} raw
 * @returns {string}
 */
export function cleanOcrText(raw) {
  return String(raw || '')
    .replace(/[|_~`^]+/g, ' ')        // stray marks from borders and icons
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*\n\s*/g, '\n')   // keep paragraph breaks, once
    .replace(/([^\n.!?:])\n(?=\S)/g, '$1 ') // join lines broken mid-sentence
    .trim();
}

/**
 * Read the words in an image file.
 * @param {File|Blob} file
 * @param {(status: string, progress: number) => void} [onProgress]
 * @returns {Promise<string>} the cleaned text
 */
export async function readScreenshot(file, onProgress) {
  progressHandler = onProgress || null;
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(file);
    return cleanOcrText(data && data.text);
  } finally {
    progressHandler = null;
  }
}
