/**
 * History
 * Remembers recent checks on THIS device only (localStorage). Never sent anywhere.
 *
 * Safety rules (.kiro/steering/safety.md):
 *  - The pasted message is never stored. Only the verdict, the names of the
 *    tricks found (app wording, not the user's text) and the date are kept.
 *  - The word "safe" is never used. The best label is "No known tricks found".
 */

const KEY = 'unmask_history';
const MAX_ENTRIES = 30;

const VERDICT_LABEL = {
  Unmasked: 'Scam',
  Suspicious: 'Be careful',
  No_Known_Tricks: 'No known tricks found',
};

const TRICK_LABEL = (name) => String(name).replace(/_/g, ' ');

/** @returns {Array<{v: string, t: string[], d: string}>} newest first */
export function getHistory() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (e) => e && typeof e.v === 'string' && Array.isArray(e.t) && typeof e.d === 'string',
    );
  } catch {
    return [];
  }
}

/**
 * Save one check. Takes the engine result only, never the message text.
 * @param {{ verdict: string, findings: Array<{trickName: string}> }} result
 * @param {Date} [now]
 */
export function recordCheck(result, now = new Date()) {
  if (!result || !VERDICT_LABEL[result.verdict]) return;
  const tricks = [...new Set((result.findings || []).map((f) => TRICK_LABEL(f.trickName)))].slice(0, 4);
  const list = [{ v: result.verdict, t: tricks, d: now.toISOString() }, ...getHistory()].slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private browsing or full storage: History just stays empty.
  }
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Draw the list into the History screen. Uses textContent only. */
export function renderHistory(doc = document) {
  const listEl = doc.getElementById('history-list');
  const emptyEl = doc.getElementById('history-empty');
  const clearBtn = doc.getElementById('clear-history-btn');
  if (!listEl) return;

  const items = getHistory();
  listEl.innerHTML = '';
  if (emptyEl) emptyEl.hidden = items.length > 0;
  if (clearBtn) clearBtn.hidden = items.length === 0;

  for (const item of items) {
    const li = doc.createElement('li');
    li.className = `history-item history-item--${item.v.toLowerCase().replace(/_/g, '-')}`;

    const label = doc.createElement('span');
    label.className = 'history-verdict';
    label.textContent = VERDICT_LABEL[item.v] || item.v;
    li.appendChild(label);

    const what = doc.createElement('span');
    what.className = 'history-what';
    what.textContent = item.t.length ? item.t.join(', ') : 'No tricks matched';
    li.appendChild(what);

    const when = doc.createElement('span');
    when.className = 'history-date';
    when.textContent = formatDate(item.d);
    li.appendChild(when);

    listEl.appendChild(li);
  }
}

/** Wire the Clear button. */
export function initHistory(doc = document) {
  renderHistory(doc);
  doc.getElementById('clear-history-btn')?.addEventListener('click', () => {
    clearHistory();
    renderHistory(doc);
  });
}
