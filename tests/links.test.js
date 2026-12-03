/**
 * Tests for the brand link rules and the Throwaway_Link rule in src/rules.js.
 * All example messages are made up.
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { evaluate } from '../src/engine.js';
import { rules } from '../src/rules.js';
import { checklistsFor } from '../src/renderer.js';

const ids = (text) => evaluate(text).findings.map((f) => f.trickName);
const rule = (id) => rules.find((r) => r.id === id);

describe('brand link rules', () => {
  it('registers one rule per brand with a plain explanation', () => {
    for (const id of [
      'Fake_WhatsApp_Link',
      'Fake_Facebook_Link',
      'Fake_Econet_Link',
      'Fake_NetOne_Link',
      'Fake_OneMoney_Link',
      'Fake_InnBucks_Link',
      'Fake_ZESA_Link',
    ]) {
      expect(rule(id), id).toBeDefined();
      expect(rule(id).explanation).not.toMatch(/\bsafe\b/i);
    }
  });

  it('flags a WhatsApp lookalike on another address as definite', () => {
    const r = evaluate('Verify your account at https://whatsapp-verify.xyz/login');
    const f = r.findings.find((x) => x.trickName === 'Fake_WhatsApp_Link');
    expect(f).toBeDefined();
    expect(f.severity).toBe('definite');
    expect(r.verdict).toBe('Unmasked');
    expect(f.spans[0].text).toBe('https://whatsapp-verify.xyz/login');
  });

  it('flags a real brand name placed in front of another address', () => {
    expect(ids('Go to https://whatsapp.com.account-check.net/now')).toContain('Fake_WhatsApp_Link');
  });

  it('flags a name hidden before an @ sign', () => {
    expect(ids('Open https://whatsapp.com@evil-site.net/a')).toContain('Fake_WhatsApp_Link');
  });

  it('catches a dash inside the brand name and links with no http', () => {
    expect(ids('Visit whats-app-support.com today')).toContain('Fake_WhatsApp_Link');
  });

  it('flags lookalikes of each other brand', () => {
    expect(ids('https://facebook-login.top/x')).toContain('Fake_Facebook_Link');
    expect(ids('https://econet-airtime.com/x')).toContain('Fake_Econet_Link');
    expect(ids('https://netone-bonus.net/x')).toContain('Fake_NetOne_Link');
    expect(ids('https://onemoney-win.org/x')).toContain('Fake_OneMoney_Link');
    expect(ids('https://innbucks-loan.info/x')).toContain('Fake_InnBucks_Link');
    expect(ids('https://zesa-tokens.com/x')).toContain('Fake_ZESA_Link');
  });

  it('does not flag the real addresses or their sub-domains', () => {
    for (const url of [
      'https://www.whatsapp.com/security',
      'https://faq.whatsapp.com/123',
      'https://wa.me/263770000000',
      'https://www.facebook.com/somepage',
      'https://fb.me/abc',
      'https://www.econet.co.zw',
      'https://netone.co.zw/help',
      'https://onemoney.co.zw',
      'https://innbucks.co.zw',
      'https://www.zesa.co.zw',
    ]) {
      const found = ids('See ' + url).filter((id) => /^Fake_.*_Link$/.test(id));
      expect(found, url).toEqual([]);
    }
  });

  it('does not flag a brand word that is only in plain text', () => {
    expect(ids('Please message me on WhatsApp tonight.')).not.toContain('Fake_WhatsApp_Link');
  });

  it('leaves EcoCash links to the Fake_EcoCash_Link rule', () => {
    const found = ids('https://ecocash-promo.xyz/x');
    expect(found).toContain('Fake_EcoCash_Link');
    expect(found.filter((id) => /^Fake_(?!EcoCash)\w+_Link$/.test(id))).toEqual([]);
  });

  it('never throws on odd input', () => {
    for (const text of ['', 'http://', 'https://[', 'www.', '...', 'a@b', 'http://%zz']) {
      expect(() => evaluate(text)).not.toThrow();
    }
  });
});

describe('Throwaway_Link', () => {
  it('is a suspicious rule with a plain explanation', () => {
    const r = rule('Throwaway_Link');
    expect(r).toBeDefined();
    expect(r.severity).toBe('suspicious');
    expect(r.explanation).not.toMatch(/\bsafe\b/i);
  });

  it('flags short links, with or without http', () => {
    expect(ids('Claim here: https://bit.ly/3abcDe')).toContain('Throwaway_Link');
    expect(ids('Claim here: tinyurl.com/yx12ab')).toContain('Throwaway_Link');
    expect(ids('Claim here: shorturl.at/abc12')).toContain('Throwaway_Link');
  });

  it('flags free website hosts and cheap endings', () => {
    expect(ids('https://my-promo.weebly.com/')).toContain('Throwaway_Link');
    expect(ids('https://promo.netlify.app/')).toContain('Throwaway_Link');
    expect(ids('https://free-airtime.tk/go')).toContain('Throwaway_Link');
    expect(ids('https://win-now.xyz/go')).toContain('Throwaway_Link');
  });

  it('gives a Suspicious verdict when it is the only finding', () => {
    const r = evaluate('Look at https://bit.ly/3abcDe');
    expect(r.verdict).toBe('Suspicious');
    expect(r.findings.map((f) => f.trickName)).toEqual(['Throwaway_Link']);
  });

  it('marks the whole link and leaves out the full stop that ends the sentence', () => {
    const text = 'Open https://bit.ly/3abcDe. Then wait.';
    const span = rule('Throwaway_Link').match(text)[0];
    expect(text.slice(span.start, span.end)).toBe('https://bit.ly/3abcDe');
  });

  it('finds several links', () => {
    expect(rule('Throwaway_Link').match('bit.ly/a and https://t.co/b')).toHaveLength(2);
  });

  it('does not flag normal links or plain words', () => {
    for (const text of [
      'See https://www.ecocash.co.zw/help',
      'Read https://www.bbc.com/news',
      'Meet me at 5pm, e.g. at the shops.',
      'Nothing to see here',
      '',
    ]) {
      expect(ids(text), text).not.toContain('Throwaway_Link');
    }
  });

  it('does not match a look-alike word such as "bit.lyrics" or "notbit.ly"', () => {
    expect(ids('https://bit.lyrics.example.com/')).not.toContain('Throwaway_Link');
    expect(ids('https://notbit.ly/')).not.toContain('Throwaway_Link');
  });
});

describe('checklists for link rules', () => {
  const f = (...names) => names.map((trickName) => ({ trickName, explanation: 'x', spans: [] }));

  it('sends a fake WhatsApp link to the WhatsApp checklist', () => {
    expect(checklistsFor(f('Fake_WhatsApp_Link'), '')).toEqual(['whatsapp']);
  });

  it('sends fake mobile money links to the EcoCash checklist', () => {
    for (const t of ['Fake_Econet_Link', 'Fake_NetOne_Link', 'Fake_OneMoney_Link', 'Fake_InnBucks_Link']) {
      expect(checklistsFor(f(t), '')).toEqual(['ecocash']);
    }
  });
});

describe('source files', () => {
  it('src/rules.js is plain ASCII with no BOM', async () => {
    const { readFileSync } = await import('node:fs');
    const bytes = readFileSync('src/rules.js');
    expect(bytes[0]).not.toBe(0xef);
    expect([...bytes].filter((b) => b > 127)).toEqual([]);
  });
});
