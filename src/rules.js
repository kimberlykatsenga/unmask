/**
 * Rule File - sole location for all trick-detection patterns.
 * No pattern literals should appear anywhere else in the codebase.
 *
 * Each rule object:
 *   id          {string}   Trick name
 *   severity    {"definite"|"suspicious"}
 *   explanation {string}   One sentence shown in the Finding card
 *   match       {(text: string) => Span[]}  Pure function; returns matched spans
 *
 * Span: { start: number, end: number, text: string }
 */

/**
 * Build spans from all matches of a regex against the input text.
 * The regex MUST have the global flag set.
 * @param {RegExp} regex
 * @param {string} text
 * @returns {Array<{start: number, end: number, text: string}>}
 */
function spansFromRegex(regex, text) {
  const spans = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
    });
  }
  return spans;
}

/** Whitelist of legitimate EcoCash hostnames (Requirement 2.8). */
const ECOCASH_SAFE_HOSTS = new Set([
  'ecocash.co.zw',
  'ecocashholdings.co.zw',
  'www.ecocash.co.zw',
  'www.ecocashholdings.co.zw',
]);

// --- Link helpers (used by the brand link rules and the throwaway link rule) ---
// These only read the address text. They never open or fetch a link.

/** Endings that a bare address (no http, no www) must have to count as a link. */
const BARE_LINK_ENDINGS =
  'com|net|org|info|biz|xyz|top|club|online|site|website|link|live|app|dev|page|shop|store|support|help|click|icu|vip|buzz|cyou|tk|ml|ga|cf|gq|co|zw|io|ly|gl|gd|gle|at';

const LINK_REGEX_SOURCE =
  String.raw`https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+|\b(?:[a-z0-9-]+\.)+(?:` +
  BARE_LINK_ENDINGS +
  String.raw`)\b(?:\/[^\s<>"']*)?`;

/**
 * Find every web address in the text.
 * @param {string} text
 * @returns {Array<{start: number, end: number, text: string, host: string, login: string}>}
 */
function findLinks(text) {
  const links = [];
  const regex = new RegExp(LINK_REGEX_SOURCE, 'gi');
  let match;
  while ((match = regex.exec(text)) !== null) {
    // Drop punctuation that ends a sentence, not the address.
    const raw = match[0].replace(/[.,;:!?)\]}]+$/, '');
    if (!raw) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
      links.push({
        start: match.index,
        end: match.index + raw.length,
        text: raw,
        host: url.hostname.toLowerCase().replace(/\.$/, ''),
        // Text before an "@" in the address. Scammers put a real name here.
        login: url.username.toLowerCase(),
      });
    } catch {
      // Malformed address - skip it.
    }
  }
  return links;
}

/** True when host is the domain itself or one of its sub-domains. */
function isOrUnder(host, domain) {
  return host === domain || host.endsWith('.' + domain);
}

// --- Brand link rules ---
// A link that uses a well-known name but is not on that brand's real address.
// EcoCash has its own rule (Fake_EcoCash_Link), so it is not listed here.
// If a real address is missing from realHosts, add it here.
const BRAND_LINKS = [
  {
    id: 'Fake_WhatsApp_Link',
    name: 'WhatsApp',
    word: 'whatsapp',
    realHosts: ['whatsapp.com', 'whatsapp.net', 'wa.me'],
    severity: 'definite',
  },
  {
    id: 'Fake_Facebook_Link',
    name: 'Facebook',
    word: 'facebook',
    realHosts: ['facebook.com', 'fb.com', 'fb.me'],
    severity: 'definite',
  },
  {
    id: 'Fake_Econet_Link',
    name: 'Econet',
    word: 'econet',
    realHosts: ['econet.co.zw', 'econetwireless.com'],
    severity: 'suspicious',
  },
  {
    id: 'Fake_NetOne_Link',
    name: 'NetOne',
    word: 'netone',
    realHosts: ['netone.co.zw'],
    severity: 'suspicious',
  },
  {
    id: 'Fake_OneMoney_Link',
    name: 'OneMoney',
    word: 'onemoney',
    realHosts: ['onemoney.co.zw'],
    severity: 'suspicious',
  },
  {
    id: 'Fake_InnBucks_Link',
    name: 'InnBucks',
    word: 'innbucks',
    realHosts: ['innbucks.co.zw'],
    severity: 'suspicious',
  },
  {
    id: 'Fake_ZESA_Link',
    name: 'ZESA',
    word: 'zesa',
    realHosts: ['zesa.co.zw'],
    severity: 'suspicious',
  },
];

const brandLinkRules = BRAND_LINKS.map((brand) => ({
  id: brand.id,
  severity: brand.severity,
  explanation:
    'This link uses the name ' +
    brand.name +
    ', but it is not a real ' +
    brand.name +
    ' address. Scammers copy a name to make a link look real.',
  match(text) {
    try {
      const spans = [];
      for (const link of findLinks(text)) {
        if (brand.realHosts.some((real) => isOrUnder(link.host, real))) continue;
        // Ignore dashes so "whats-app" is caught too.
        const checked = (link.login + '.' + link.host).replace(/-/g, '');
        if (!checked.includes(brand.word)) continue;
        spans.push({ start: link.start, end: link.end, text: link.text });
      }
      return spans;
    } catch {
      return [];
    }
  },
}));

// --- Throwaway link rule ---
// Short links hide where they go. Free website hosts and some cheap endings
// let anyone make a page in minutes and delete it when caught.
const THROWAWAY_DOMAINS = [
  // Short links
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'v.gd', 'cutt.ly',
  'rb.gy', 'shorturl.at', 'ow.ly', 'tiny.cc', 'buff.ly', 'rebrand.ly',
  't.ly', 's.id', 'bl.ink', 'lnkd.in', 'wa.link',
  // Free website and form hosts
  'weebly.com', 'wixsite.com', 'blogspot.com', 'github.io', 'netlify.app',
  'vercel.app', 'pages.dev', 'web.app', 'firebaseapp.com', 'glitch.me',
  '000webhostapp.com', 'herokuapp.com', 'repl.co', 'sites.google.com',
  'forms.gle', 'godaddysites.com', 'webflow.io', 'carrd.co',
  // Cheap or free endings often used for throwaway sites
  'tk', 'ml', 'ga', 'cf', 'gq', 'top', 'xyz', 'icu', 'click', 'buzz', 'cyou',
];

const throwawayLinkRule = {
  id: 'Throwaway_Link',
  severity: 'suspicious',
  explanation:
    'This message has a link that hides where it goes, or sits on a free website that anyone can make in minutes. Scammers use these because they are easy to throw away. Do not open it.',
  match(text) {
    try {
      return findLinks(text)
        .filter((link) => THROWAWAY_DOMAINS.some((d) => isOrUnder(link.host, d)))
        .map((link) => ({ start: link.start, end: link.end, text: link.text }));
    } catch {
      return [];
    }
  },
};

export const rules = [
  ...brandLinkRules,
  throwawayLinkRule,
  // --- 1. Code_Thief ---
  {
    id: 'Code_Thief',
    severity: 'definite',
    explanation:
      'This message is trying to steal a one-time code or PIN used to verify your identity.',
    match(text) {
      try {
        const regex =
          /\bOTP\b|one[- ]time\s+PIN|one[- ]time|verification\s+code|registration\s+code/gi;
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 2. PIN_Grabber ---
  {
    id: 'PIN_Grabber',
    severity: 'definite',
    explanation:
      'This message is asking for your mobile money or account PIN, which scammers use to steal your money.',
    match(text) {
      try {
        const regex =
          /mobile\s+money\s+PIN|account\s+PIN|send\s+your\s+PIN|enter\s+your\s+PIN|share\s+your\s+PIN|confirm\s+your\s+PIN/gi;
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 3. Fake_Prize ---
  {
    id: 'Fake_Prize',
    severity: 'definite',
    explanation:
      'This message is a fake prize scam - no one selected you to win anything.',
    match(text) {
      try {
        const regex =
          /you\s+have\s+won|you've\s+won|congratulations[^.!?]{0,80}selected|claim\s+your\s+reward|claim\s+your\s+prize|you\s+are\s+a\s+winner|lucky\s+winner/gi;
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 4. Fake_Loan ---
  {
    id: 'Fake_Loan',
    severity: 'definite',
    explanation:
      'This message is a fake loan offer that will take your money as a fee and disappear.',
    match(text) {
      try {
        const regex =
          /instant\s+loan|emergency\s+loan|quick\s+loan|upfront\s+fee|processing\s+fee[^.!?]{0,80}loan|loan[^.!?]{0,80}fee|borrow[^.!?]{0,30}now/gi;
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 4b. Loan_Bait ---
  // Fake "EcoCash loan" pages on TikTok/Facebook. The post itself asks for no
  // fee - it pulls you into a private chat ("send us a message") where the
  // fee or your PIN is asked for later. Real EcoCash ads can use similar
  // words, so this is "suspicious", not "definite".
  {
    id: 'Loan_Bait',
    severity: 'suspicious',
    explanation:
      'This looks like a fake loan advert. Scam pages use the EcoCash name to lure you into a private chat, then ask for a "fee" or your PIN.',
    match(text) {
      try {
        const regex = new RegExp(
          [
            String.raw`\bloans?\s+(?:are\s+)?available\b`,
            String.raw`\bgiving\s+out\s+loans?\b`,
            String.raw`\bloan\s+approved\b`,
            String.raw`\bin\s+conjunction\s+with\b`,
            String.raw`\bno\s+collateral\b`,
            String.raw`\b(?:low|less|lower)\s+interest\s+rates?\b`,
            String.raw`\bloans?\s+(?:starting\s+)?from\s+\$?\s?\d[\d,]*\s*(?:to|up\s+to)\s+\$?\s?\d[\d,]*`,
            String.raw`\bstarting\s+from\s+\$\s?\d[\d,]*\s+up\s+to\s+\$\s?\d[\d,]*`,
            String.raw`\b(?:quick|fast|easy|instant)\s+access\s+to\s+(?:\w+\s+){0,2}loans?\b`,
            String.raw`\bmicro\s+loans?\b`,
            String.raw`\bloans?\s+directly\s+to\s+your\s+(?:phone|wallet)\b`,
            String.raw`\bfunds\s+sent\s+(?:directly\s+)?to\s+your\b`,
            String.raw`\b(?:send\s+us\s+a\s+message|dm\s+us|inbox\s+us|whats\s?app\s+us|message\s+us)\b[^.!?\n]{0,80}\b(?:apply|loan|eligib)`,
            String.raw`\bloans?\b[^.!?\n]{0,80}\b(?:send\s+us\s+a\s+message|dm\s+us|inbox\s+us|whats\s?app\s+us|message\s+us)\b`,
          ].join('|'),
          'gi',
        );
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 5. Friend_in_Trouble ---
  {
    id: 'Friend_in_Trouble',
    severity: 'definite',
    explanation:
      'This message pretends to be someone you know who is in trouble and needs you to send money urgently.',
    match(text) {
      try {
        const regex =
          /it['']s\s+me[\s\S]{0,80}help|stranded|emergency[\s\S]{0,80}send|urgent[\s\S]{0,80}money|in\s+trouble[\s\S]{0,80}send|can\s+you\s+send\s+me|please\s+help\s+me[\s\S]{0,80}money/gi;
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },

  // --- 6. Fake_EcoCash_Link ---
  {
    id: 'Fake_EcoCash_Link',
    severity: 'definite',
    explanation:
      'This message contains a fake EcoCash link designed to steal your login details.',
    match(text) {
      try {
        // Extract all URLs (http/https or bare www.)
        const urlRegex = /https?:\/\/[^\s<>"']+|www\.[^\s<>"']+/gi;
        const spans = [];

        let urlMatch;
        while ((urlMatch = urlRegex.exec(text)) !== null) {
          const rawUrl = urlMatch[0];

          // Only examine URLs that mention "ecocash"
          if (!/ecocash/i.test(rawUrl)) continue;

          // Normalise bare www. URLs so new URL() can parse them
          const urlToParse = rawUrl.startsWith('http')
            ? rawUrl
            : 'https://' + rawUrl;

          let hostname;
          try {
            hostname = new URL(urlToParse).hostname.toLowerCase();
          } catch {
            // Malformed URL - skip per design spec
            continue;
          }

          // Flag if the hostname is NOT on the whitelist
          if (!ECOCASH_SAFE_HOSTS.has(hostname)) {
            spans.push({
              start: urlMatch.index,
              end: urlMatch.index + rawUrl.length,
              text: rawUrl,
            });
          }
        }

        return spans;
      } catch {
        return [];
      }
    },
  },

  // --- 7. WhatsApp_Hijack ---
  // How WhatsApp accounts are stolen in Zimbabwe:
  //  - "I sent you a 6-digit code by mistake, please forward it"
  //  - fake vote / photo links that make you type a code into Linked devices
  //  - call-forwarding codes (**21*, *61*, *62*, *67*) so the WhatsApp
  //    verification call goes to the scammer
  //  - fake "WhatsApp support" saying your account will be blocked
  {
    id: 'WhatsApp_Hijack',
    severity: 'definite',
    explanation:
      'This message is trying to take over your WhatsApp account, either by getting your code or by making you link the scammer\'s device.',
    match(text) {
      try {
        const regex = new RegExp(
          [
            // "6-digit code", "six digit code", "8-digit code"
            String.raw`\b(?:6|six|8|eight)[- ]?digits?\s+code`,
            // "...code by mistake" / "by mistake ... code"
            String.raw`\bcode\s+(?:to\s+you\s+)?by\s+mistake`,
            String.raw`\bby\s+mistake\b[^.!?\n]{0,40}?\bcode\b`,
            // linking a device / pairing codes
            String.raw`\blinked\s+devices?\b`,
            String.raw`\bconnected\s+devices?\b`,
            String.raw`\blink\s+(?:a\s+|your\s+)?(?:new\s+)?device\b`,
            String.raw`\bpairing\s+code\b`,
            // fake vote links used to start the takeover
            String.raw`\bvote\s+for\s+(?:my|our)\b`,
            // call-forwarding codes
            String.raw`\*{1,2}(?:21|61|62|67|004)\*`,
            // fake WhatsApp staff / account threats
            String.raw`\bwhats\s?app\s+(?:support|security|team|admin)\b`,
            String.raw`\byour\s+whats\s?app\s+(?:account\s+)?(?:will\s+be\s+|has\s+been\s+|is\s+)?(?:suspended|blocked|deactivated|banned|deleted|closed)\b`,
          ].join('|'),
          'gi',
        );
        return spansFromRegex(regex, text);
      } catch {
        return [];
      }
    },
  },
];
