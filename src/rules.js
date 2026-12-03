/**
 * Rule File â€” sole location for all trick-detection patterns.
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

export const rules = [
  ...brandLinkRules,
  throwawayLinkRule,

  ...brandLinkRules,
  throwawayLinkRule,
  // â”€â”€â”€ 1. Code_Thief â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 2. PIN_Grabber â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 3. Fake_Prize â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  {
    id: 'Fake_Prize',
    severity: 'definite',
    explanation:
      'This message is a fake prize scam â€” no one selected you to win anything.',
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

  // â”€â”€â”€ 4. Fake_Loan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 4b. Loan_Bait â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Fake "EcoCash loan" pages on TikTok/Facebook. The post itself asks for no
  // fee â€” it pulls you into a private chat ("send us a message") where the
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

  // â”€â”€â”€ 5. Friend_in_Trouble â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

  // â”€â”€â”€ 6. Fake_EcoCash_Link â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
            // Malformed URL â€” skip per design spec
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

  // â”€â”€â”€ 7. WhatsApp_Hijack â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // How WhatsApp accounts are stolen in Zimbabwe:
  //  â€¢ "I sent you a 6-digit code by mistake, please forward it"
  //  â€¢ fake vote / photo links that make you type a code into Linked devices
  //  â€¢ call-forwarding codes (**21*, *61*, *62*, *67*) so the WhatsApp
  //    verification call goes to the scammer
  //  â€¢ fake "WhatsApp support" saying your account will be blocked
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
