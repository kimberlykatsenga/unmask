/**
 * Website Age Checker
 *
 * Scam websites are usually rented for a short time. They are often only
 * a few days or weeks old, and they disappear once the scammer has the money.
 * This module finds the website names in a message and looks up their public
 * registration record (RDAP, the modern version of WHOIS) to see:
 *   - when the website name was created
 *   - when it expires
 *   - which company it was registered through (the registrar)
 *
 * Privacy: ONLY the website name (e.g. "ecocash-bonus.xyz") is ever sent,
 * and only after the person presses the "Check website age" button.
 * The message text itself never leaves the phone.
 */

// Website names where the registrable part has three labels, e.g. "shop.co.zw".
const SECOND_LEVEL = new Set([
  'co.zw', 'org.zw', 'ac.zw', 'gov.zw',
  'co.za', 'org.za', 'gov.za',
  'co.uk', 'org.uk', 'ac.uk',
  'com.ng', 'co.ke', 'co.tz', 'co.ug', 'com.au', 'co.in',
]);

// Link shorteners hide the real website, so their age tells us nothing.
const SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at',
  'tiny.cc', 'ow.ly', 'rebrand.ly', 'goo.gl', 'wa.me', 'shorturl.asia',
]);

const DAY = 24 * 60 * 60 * 1000;
const VERY_NEW_DAYS = 30;   // under a month old: big warning
const NEW_DAYS = 180;       // under six months old: be careful
const MAX_DOMAINS = 3;      // never look up more than three per message

/**
 * Cut a hostname down to the part people actually register,
 * e.g. "login.ecocash-bonus.xyz" → "ecocash-bonus.xyz".
 * @param {string} hostname
 * @returns {string}
 */
export function registrableDomain(hostname) {
  const parts = hostname.toLowerCase().replace(/\.$/, '').split('.');
  if (parts.length <= 2) return parts.join('.');
  const lastTwo = parts.slice(-2).join('.');
  return SECOND_LEVEL.has(lastTwo) ? parts.slice(-3).join('.') : lastTwo;
}

/**
 * Find the website names in a message (pure function, no network).
 * Picks up "https://…", "www.…" and bare names like "ecocash-win.top/claim".
 * @param {string} text
 * @returns {{ domains: string[], shorteners: string[] }}
 */
export function extractDomains(text) {
  const found = new Set();
  const shorteners = new Set();
  const regex =
    /\b(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})(?=[\/:?#\s"'<>)\],.!]|$)/gi;

  let m;
  while ((m = regex.exec(text || '')) !== null) {
    const host = m[1].toLowerCase();
    // Ignore e-mail addresses (the character before the name is "@").
    if (m.index > 0 && text[m.index - 1] === '@') continue;
    // Ignore things like "file.pdf" or "v1.2" that only look like websites:
    // a bare name (no http/www) must end in a real-looking ending.
    const hasScheme = /^https?:\/\//i.test(m[0]) || host.startsWith('www.');
    const tld = host.split('.').pop();
    if (!hasScheme && /^(pdf|jpg|jpeg|png|gif|txt|doc|docx|apk|exe|zip|mp4|mp3)$/.test(tld)) continue;

    const domain = registrableDomain(host);
    if (SHORTENERS.has(domain) || SHORTENERS.has(host)) {
      shorteners.add(host);
      continue;
    }
    found.add(domain);
  }

  return {
    domains: [...found].slice(0, MAX_DOMAINS),
    shorteners: [...shorteners],
  };
}

/**
 * Pull the useful facts out of an RDAP answer (pure function).
 * @param {object} rdap  JSON from an RDAP server
 * @returns {{ created: Date|null, expires: Date|null, registrar: string|null }}
 */
export function parseRdap(rdap) {
  const events = Array.isArray(rdap && rdap.events) ? rdap.events : [];
  const dateOf = (action) => {
    const e = events.find((ev) => ev && ev.eventAction === action);
    const d = e ? new Date(e.eventDate) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  };

  let registrar = null;
  const entities = Array.isArray(rdap && rdap.entities) ? rdap.entities : [];
  const reg = entities.find((en) => Array.isArray(en.roles) && en.roles.includes('registrar'));
  if (reg && Array.isArray(reg.vcardArray) && Array.isArray(reg.vcardArray[1])) {
    const fn = reg.vcardArray[1].find((row) => Array.isArray(row) && row[0] === 'fn');
    if (fn && typeof fn[3] === 'string') registrar = fn[3];
  }

  return {
    created: dateOf('registration'),
    expires: dateOf('expiration'),
    registrar,
  };
}

/**
 * Decide how worrying the age is (pure function).
 * @param {Date|null} created
 * @param {Date} [now]
 * @returns {{ level: 'very-new'|'new'|'older'|'unknown', days: number|null }}
 */
export function ageLevel(created, now = new Date()) {
  if (!created) return { level: 'unknown', days: null };
  const days = Math.max(0, Math.floor((now.getTime() - created.getTime()) / DAY));
  if (days < VERY_NEW_DAYS) return { level: 'very-new', days };
  if (days < NEW_DAYS) return { level: 'new', days };
  return { level: 'older', days };
}

/** "4 days", "3 months", "2 years" — plain words for an age. */
export function describeAge(days) {
  if (days === 0) return 'today';
  if (days < 1) return 'less than a day ago';
  if (days < 60) return `${days} day${days === 1 ? '' : 's'} ago`;
  if (days < 730) return `${Math.floor(days / 30)} months ago`;
  return `${Math.floor(days / 365)} years ago`;
}

function formatDate(d) {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Everyday example used for new websites, so anyone can understand why age matters.
const STALL_EXAMPLE =
  'Think of it like a stall that opened yesterday but says it is your bank. ' +
  'Real banks have had their websites for many years. Scammers rent a website ' +
  'for a few days, take people\'s money, then shut it down so nobody can find them.';

const DO_NOT_OPEN = 'What to do: do not open this link. Do not enter your PIN or any code.';

/**
 * Turn the facts into a plain-words explanation for the result card (pure).
 * Order: danger first (headline), then why (everyday example), then what to do.
 * The technical facts go in `details`, shown only when the person asks.
 * Never uses the word "safe".
 *
 * @param {string} domain
 * @param {{ created: Date|null, expires: Date|null, registrar: string|null }} info
 * @param {Date} [now]
 * @returns {{ level: string, headline: string, why: string, action: string, details: string[] }}
 */
export function explainDomain(domain, info, now = new Date()) {
  const { level, days } = ageLevel(info.created, now);

  const details = [`Website name: ${domain}`];
  if (info.created) details.push(`Made on: ${formatDate(info.created)}`);
  if (info.expires) details.push(`Rented until: ${formatDate(info.expires)}`);
  if (info.registrar) details.push(`Registered through: ${info.registrar}`);
  details.push('Source: the public website record (RDAP / WHOIS).');

  if (level === 'unknown') {
    return {
      level,
      headline: '⚠️ Be careful: we could not find when this website was made.',
      why: 'Real banks and big companies have a clear public record. A website with no clear record could be fake.',
      action: DO_NOT_OPEN,
      details,
    };
  }

  const age = describeAge(days);
  const ageWords = age === 'today' ? 'made today' : `only ${age.replace(' ago', '')} old`;

  if (level === 'very-new') {
    return {
      level,
      headline: `🚨 Danger: this website is ${ageWords}.`,
      why: STALL_EXAMPLE,
      action: DO_NOT_OPEN,
      details,
    };
  }
  if (level === 'new') {
    return {
      level,
      headline: `⚠️ Be careful: this website is new (${age.replace(' ago', '')} old).`,
      why: STALL_EXAMPLE,
      action: DO_NOT_OPEN,
      details,
    };
  }
  return {
    level,
    headline: `This website has been around for ${age.replace(' ago', '')}.`,
    why: 'That is a good sign, but scammers can still copy old websites or hack them.',
    action: 'What to do: never share your PIN or codes with anyone, even on a website you know.',
    details,
  };
}

/**
 * Look up one website name. Only the name is sent, nothing else.
 * Uses rdap.org, a free public service that forwards the question to the
 * official registry for that ending (.com, .xyz, .top …).
 *
 * @param {string} domain
 * @param {{ fetchFn?: typeof fetch, timeoutMs?: number }} [opts]
 * @returns {Promise<{ ok: true, info: object } | { ok: false, reason: 'not-found'|'unavailable' }>}
 */
export async function lookupDomain(domain, { fetchFn = globalThis.fetch, timeoutMs = 8000 } = {}) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchFn(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: 'application/rdap+json, application/json' },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller ? controller.signal : undefined,
    });
    if (res.status === 404) return { ok: false, reason: 'not-found' };
    if (!res.ok) return { ok: false, reason: 'unavailable' };
    const json = await res.json();
    return { ok: true, info: parseRdap(json) };
  } catch {
    return { ok: false, reason: 'unavailable' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ─── Result-card section ────────────────────────────────────────────────────

function para(text, className) {
  const p = document.createElement('p');
  if (className) p.className = className;
  p.textContent = text;
  return p;
}

/**
 * Lay out one website's result: danger, why, what to do, then hidden details.
 * @param {{ headline: string, why: string, action: string, details: string[] }} e
 * @returns {DocumentFragment}
 */
export function buildExplanation(e) {
  const frag = document.createDocumentFragment();
  frag.appendChild(para(e.headline, 'domain-age-headline'));
  frag.appendChild(para(e.why, 'domain-age-why'));
  frag.appendChild(para(e.action, 'domain-age-action'));

  // Technical facts are always there, but folded away until someone taps.
  const more = document.createElement('details');
  more.className = 'domain-age-details';
  const summary = document.createElement('summary');
  summary.textContent = 'Show details';
  more.appendChild(summary);
  const list = document.createElement('ul');
  for (const d of e.details) {
    const li = document.createElement('li');
    li.textContent = d;
    list.appendChild(li);
  }
  more.appendChild(list);
  more.addEventListener('toggle', () => {
    summary.textContent = more.open ? 'Hide details' : 'Show details';
  });
  frag.appendChild(more);
  return frag;
}

/**
 * Build the "How old is this website?" box for the result card.
 * Returns null when the message has no website names in it.
 * @param {string} text  the pasted message (never sent anywhere)
 * @param {{ fetchFn?: typeof fetch }} [opts]
 * @returns {HTMLElement|null}
 */
export function buildDomainAgeBox(text, opts = {}) {
  const { domains, shorteners } = extractDomains(text);
  if (domains.length === 0 && shorteners.length === 0) return null;

  const box = document.createElement('section');
  box.className = 'domain-age-box';

  const heading = document.createElement('h3');
  heading.textContent = 'How old is this website?';
  box.appendChild(heading);

  if (shorteners.length > 0) {
    box.appendChild(para(
      `This message uses a short link (${shorteners.join(', ')}). Short links hide the real website, so be extra careful.`,
      'domain-age-note',
    ));
  }

  if (domains.length === 0) return box;

  box.appendChild(para(
    'Scam websites are often rented for just a few days, then they vanish. We can check when this website was made.',
    'domain-age-note',
  ));
  box.appendChild(para(
    `Only the website name (${domains.join(', ')}) is checked. Your message is not sent anywhere.`,
    'domain-age-privacy',
  ));

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-secondary btn-small domain-age-btn';
  btn.textContent = 'Check website age';
  box.appendChild(btn);

  const results = document.createElement('div');
  results.className = 'domain-age-results';
  results.setAttribute('aria-live', 'polite');
  box.appendChild(results);

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Checking…';
    results.innerHTML = '';

    for (const domain of domains) {
      const item = document.createElement('div');
      item.className = 'domain-age-item';
      results.appendChild(item);

      const answer = await lookupDomain(domain, opts);
      let explained;
      if (answer.ok) {
        explained = explainDomain(domain, answer.info);
      } else if (answer.reason === 'not-found') {
        explained = {
          level: 'very-new',
          headline: '🚨 Danger: this website has no public record.',
          why: 'Every real website has a public record. This one may have expired already after a scam, or it may be fake.',
          action: DO_NOT_OPEN,
          details: [`Website name: ${domain}`, 'Public record: not found.'],
        };
      } else {
        explained = {
          level: 'unknown',
          headline: '⚠️ Be careful: we could not check this website right now.',
          why: 'Some country endings like .co.zw cannot be checked, or the internet may be slow.',
          action: DO_NOT_OPEN,
          details: [`Website name: ${domain}`, 'Public record: could not be checked.'],
        };
      }
      item.classList.add(`domain-age-item--${explained.level}`);
      item.appendChild(buildExplanation(explained));
    }

    btn.textContent = 'Checked';
  });

  return box;
}
