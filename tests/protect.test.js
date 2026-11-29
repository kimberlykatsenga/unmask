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
