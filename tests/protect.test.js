/**
 * Tests for the "Protect yourself" box that links each scam to the right
 * checklist (EcoCash money theft vs WhatsApp account takeover).
 * @vitest-environment jsdom
 */

import { describe, it, expect } from 'vitest';
import { buildCard, checklistsFor } from '../src/renderer.js';

const f = (...names) => names.map((trickName) => ({ trickName, explanation: 'x', spans: [] }));

describe('checklistsFor', () => {
  it('sends PIN, fake link, loan and prize scams to the EcoCash checklist', () => {
    for (const t of ['PIN_Grabber', 'Fake_EcoCash_Link', 'Fake_Loan', 'Fake_Prize']) {
      expect(checklistsFor(f(t), 'anything')).toEqual(['ecocash']);
    }
  });

  it('sends a WhatsApp code theft to the WhatsApp checklist', () => {
    expect(checklistsFor(f('Code_Thief'), 'Send me the 6-digit WhatsApp code you just got')).toEqual(['whatsapp']);
  });

  it('sends an EcoCash OTP theft to the EcoCash checklist', () => {
    expect(checklistsFor(f('Code_Thief'), 'Reply with the OTP to unlock your EcoCash wallet')).toEqual(['ecocash']);
  });

  it('code scam naming no app goes to EcoCash; naming both shows both', () => {
    expect(checklistsFor(f('Code_Thief'), 'send the code now')).toEqual(['ecocash']);
    expect(checklistsFor(f('Code_Thief'), 'WhatsApp me your EcoCash PIN and code')).toEqual(['ecocash', 'whatsapp']);
  });

  it('shows both for a friend-in-trouble scam (hacked account asking for money)', () => {
    expect(checklistsFor(f('Friend_in_Trouble'), 'help me')).toEqual(['ecocash', 'whatsapp']);
  });

  it('returns nothing when there are no findings', () => {
    expect(checklistsFor([], 'hello')).toEqual([]);
    expect(checklistsFor(undefined)).toEqual([]);
  });
});

describe('Protect yourself box in the result card', () => {
  it('appears for a scam with a link to the EcoCash checklist', () => {
    const card = buildCard({ verdict: 'Unmasked', findings: f('PIN_Grabber') }, 'send your pin');
    const links = card.querySelectorAll('.protect-box a');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('#ecocash-checklist');
  });

  it('appears for a suspicious message too', () => {
    const card = buildCard({ verdict: 'Suspicious', findings: f('Code_Thief') }, 'whatsapp code please');
    expect(card.querySelector('.protect-box a').getAttribute('href')).toBe('#whatsapp-checklist');
  });

  it('does not appear when no known tricks are found', () => {
    const card = buildCard({ verdict: 'No_Known_Tricks', findings: [] }, 'hi');
    expect(card.querySelector('.protect-box')).toBeNull();
  });

  it('never uses the word "safe"', () => {
    const card = buildCard({ verdict: 'Unmasked', findings: f('Friend_in_Trouble') }, 'help');
    expect(card.querySelector('.protect-box').textContent.toLowerCase()).not.toMatch(/\bsafe\b/);
  });
});

// ─── Checklists pop up only for the matching scam ────────────────────────────

import { showChecklists, initShowAllButton } from '../src/checklist.js';
import { beforeEach } from 'vitest';

function setupPage() {
  document.body.innerHTML = `
    <button id="show-all-checklists" aria-expanded="false">See all safety steps</button>
    <section id="ecocash-checklist" hidden></section>
    <section id="whatsapp-checklist" hidden></section>`;
}
const eco = () => document.getElementById('ecocash-checklist');
const wa = () => document.getElementById('whatsapp-checklist');

describe('showChecklists', () => {
  beforeEach(setupPage);

  it('starts with both checklists hidden', () => {
    expect(eco().hidden).toBe(true);
    expect(wa().hidden).toBe(true);
  });

  it('an EcoCash scam pops up only the EcoCash checklist', () => {
    showChecklists(['ecocash']);
    expect(eco().hidden).toBe(false);
    expect(wa().hidden).toBe(true);
  });

  it('a WhatsApp hack pops up only the WhatsApp checklist, and hides the EcoCash one again', () => {
    showChecklists(['ecocash']);
    showChecklists(['whatsapp']);
    expect(eco().hidden).toBe(true);
    expect(wa().hidden).toBe(false);
  });

  it('a clean message hides both', () => {
    showChecklists(['ecocash', 'whatsapp']);
    showChecklists([]);
    expect(eco().hidden).toBe(true);
    expect(wa().hidden).toBe(true);
  });

  it('"See all safety steps" shows both, and they stay shown after a scan', () => {
    initShowAllButton();
    document.getElementById('show-all-checklists').click();
    expect(eco().hidden).toBe(false);
    expect(wa().hidden).toBe(false);
    showChecklists(['whatsapp']);
    expect(eco().hidden).toBe(false);
  });
});

describe('WhatsApp hack examples point to the WhatsApp checklist', () => {
  it('maps every WhatsApp sample to the WhatsApp checklist', async () => {
    const { samples } = await import('../src/samples.js');
    const { evaluate } = await import('../src/engine.js');
    const waSamples = samples.filter((s) => evaluate(s).findings.some((f) => f.trickName === 'WhatsApp_Hijack'));
    expect(waSamples.length).toBe(3);
    for (const s of waSamples) {
      expect(checklistsFor(evaluate(s).findings, s)).toContain('whatsapp');
    }
  });
});

// ─── "What to do next" matches the scam ──────────────────────────────────────

import { stepsFor } from '../src/renderer.js';

describe('stepsFor', () => {
  it('WhatsApp hack steps talk about WhatsApp, not EcoCash', () => {
    const text = stepsFor('Unmasked', ['whatsapp']).join(' ').toLowerCase();
    expect(text).toMatch(/linked devices/);
    expect(text).toMatch(/block and report/);
    expect(text).not.toMatch(/114/);
  });

  it('WhatsApp steps only send people to an Econet shop for a SIM swap', () => {
    const shopStep = stepsFor('Unmasked', ['whatsapp']).find((s) => /econet shop/i.test(s));
    expect(shopStep).toMatch(/no service/i);
  });

  it('EcoCash steps cover changing the PIN and calling 114', () => {
    const text = stepsFor('Unmasked', ['ecocash']).join(' ');
    expect(text).toMatch(/\*151#/);
    expect(text).toMatch(/114/);
  });

  it('friend-in-trouble steps say to call the person first', () => {
    const text = stepsFor('Unmasked', ['ecocash', 'whatsapp']).join(' ').toLowerCase();
    expect(text).toMatch(/call the person/);
  });

  it('every scam step list still says not to reply and not to click links', () => {
    for (const kinds of [['whatsapp'], ['ecocash'], ['ecocash', 'whatsapp']]) {
      const text = stepsFor('Unmasked', kinds).join(' ').toLowerCase();
      expect(text).toMatch(/do not reply/);
      expect(text).toMatch(/link/);
    }
  });

  it('a WhatsApp hack result card shows the WhatsApp steps', () => {
    const card = buildCard({ verdict: 'Unmasked', findings: f('WhatsApp_Hijack') }, 'I sent you a 6-digit code by mistake');
    expect(card.querySelector('.next-steps').textContent).toMatch(/Linked devices/);
  });
});
