/**
 * Property-based tests for src/engine.js
 * Task 2.4 — Requirements: 2.7, 2.8, 3.1, 3.2, 3.3, 2.2–2.6, 3.6
 *
 * Property 3: Legitimate EcoCash URL is not flagged
 * Property 4: EcoCash lookalike URL is flagged
 * Property 5: Verdict correctly reflects Finding severity
 * Property 7: Span offsets correctly identify the matched substring
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { evaluate } from '../src/engine.js';

// ─── Shared arbitraries ──────────────────────────────────────────────────────

const pathArb = fc.stringOf(
  fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz/0123456789-_'.split('')),
  { minLength: 0, maxLength: 30 }
);

// Arbitrary safe filler text (no known trigger phrases)
const ALL_TRIGGERS = [
  'OTP', 'one-time', 'one time', 'verification code', 'registration code',
  'mobile money PIN', 'account PIN', 'send your PIN', 'enter your PIN',
  'share your PIN', 'confirm your PIN',
  'you have won', "you've won", 'claim your reward', 'claim your prize',
  'you are a winner', 'lucky winner',
  'instant loan', 'emergency loan', 'quick loan', 'upfront fee',
  'stranded', 'can you send me',
  'ecocash',
];

const safeTextArb = fc
  .stringOf(
    fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;!?'.split('')),
    { minLength: 0, maxLength: 60 }
  )
  .filter((s) => {
    const lower = s.toLowerCase();
    return ALL_TRIGGERS.every((t) => !lower.includes(t.toLowerCase()));
  });

// ─── Property 3: Legitimate EcoCash URL is not flagged ──────────────────────

describe('Property 3 — legitimate EcoCash URL produces no Fake_EcoCash_Link finding', () => {
  // Feature: unmask, Property 3

  const legitimateHostArb = fc.constantFrom(
    'ecocash.co.zw',
    'ecocashholdings.co.zw',
    'www.ecocash.co.zw',
    'www.ecocashholdings.co.zw'
  );

  it('https://{legit-host}/{path} never produces Fake_EcoCash_Link', () => {
    fc.assert(
      fc.property(legitimateHostArb, pathArb, (host, path) => {
        const input = `https://${host}/${path}`;
        const result = evaluate(input);
        return !result.findings.some((f) => f.trickName === 'Fake_EcoCash_Link');
      }),
      { numRuns: 100 }
    );
  });
});

// ─── Property 4: EcoCash lookalike URL is flagged ───────────────────────────

describe('Property 4 — EcoCash lookalike URL always produces Fake_EcoCash_Link finding', () => {
  // Feature: unmask, Property 4

  const lookalikeDomainArb = fc
    .tuple(
      fc.stringOf(
        fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')),
        { minLength: 2, maxLength: 10 }
      ),
      fc.constantFrom('.com', '.net', '.org', '.info', '.xyz', '.io', '.biz')
    )
    .map(([sub, tld]) => `ecocash-${sub}${tld}`)
    .filter((h) => !['ecocash.co.zw', 'ecocashholdings.co.zw'].includes(h));

  it('https://{ecocash-lookalike}/{path} always produces Fake_EcoCash_Link', () => {
    fc.assert(
      fc.property(lookalikeDomainArb, pathArb, (host, path) => {
        const input = `Visit https://${host}/${path} to verify.`;
        const result = evaluate(input);
        return result.findings.some((f) => f.trickName === 'Fake_EcoCash_Link');
      }),
      { numRuns: 100 }
    );
  });
});

// ─── Property 5: Verdict correctly reflects Finding severity ────────────────

describe('Property 5 — verdict reflects finding severity', () => {
  // Feature: unmask, Property 5

  it('No_Known_Tricks when input has no trigger phrases and no ecocash URLs', () => {
    fc.assert(
      fc.property(safeTextArb, (input) => {
        const result = evaluate(input);
        return result.verdict === 'No_Known_Tricks' && result.findings.length === 0;
      }),
      { numRuns: 100 }
    );
  });

  it('Unmasked when a known definite-severity trigger phrase is present', () => {
    // All six current tricks are "definite" per the spec
    const definitePhrases = [
      'Send your OTP now',
      'Please share your mobile money PIN',
      'You have won a free prize',
      'Apply for an instant loan today',
      'I am stranded please help',
      'Visit https://ecocash-fake.com to login',
    ];
    fc.assert(
      fc.property(fc.constantFrom(...definitePhrases), safeTextArb, safeTextArb, (phrase, pre, post) => {
        const result = evaluate(`${pre} ${phrase} ${post}`);
        return result.verdict === 'Unmasked';
      }),
      { numRuns: 100 }
    );
  });

  it('findings array is empty when verdict is No_Known_Tricks', () => {
    fc.assert(
      fc.property(safeTextArb, (input) => {
        const result = evaluate(input);
        if (result.verdict === 'No_Known_Tricks') {
          return result.findings.length === 0;
        }
        return true;
      }),
      { numRuns: 100 }
    );
  });

  it('findings array is non-empty when verdict is Unmasked or Suspicious', () => {
    fc.assert(
      fc.property(safeTextArb, (input) => {
        const result = evaluate(input);
        if (result.verdict === 'Unmasked' || result.verdict === 'Suspicious') {
          return result.findings.length > 0;
        }
        return true;
      }),
      { numRuns: 100 }
    );
  });
});

// ─── Property 7: Span offsets correctly identify matched substring ───────────

describe('Property 7 — span.start/end offsets match span.text in original input', () => {
  // Feature: unmask, Property 7

  const triggerInputs = [
    'Send your OTP immediately',
    'Please confirm your PIN now',
    'You have won a free EcoCash airtime',
    'Apply for an instant loan today',
    'I am stranded at the border please help',
    'Visit https://ecocash-scam.net/verify',
    'Can you send me $10 urgently?',
    'Share your verification code with me',
    "It's me, please help me get money",
    'You are a winner! Claim your prize now.',
  ];

  it('input.slice(span.start, span.end) === span.text for every span', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...triggerInputs),
        safeTextArb,
        safeTextArb,
        (trigger, pre, post) => {
          const input = `${pre} ${trigger} ${post}`;
          const result = evaluate(input);
          for (const finding of result.findings) {
            for (const span of finding.spans) {
              if (input.slice(span.start, span.end) !== span.text) {
                return false;
              }
            }
          }
          return true;
        }
      ),
      { numRuns: 100 }
    );
  });
});
