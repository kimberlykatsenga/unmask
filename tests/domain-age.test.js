/**
 * Tests for src/domain-age.js (website age checker)
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi } from 'vitest';
import {
  registrableDomain,
  extractDomains,
  parseRdap,
  ageLevel,
  explainDomain,
  lookupDomain,
  buildDomainAgeBox,
} from '../src/domain-age.js';
import { buildCard } from '../src/renderer.js';

const NOW = new Date('2026-12-02T12:00:00Z');

const rdapSample = (created, expires = '2027-11-28T00:00:00Z') => ({
  events: [
    { eventAction: 'registration', eventDate: created },
    { eventAction: 'expiration', eventDate: expires },
  ],
  entities: [
    { roles: ['registrar'], vcardArray: ['vcard', [['version', {}, 'text', '4.0'], ['fn', {}, 'text', 'Cheap Names Ltd']]] },
  ],
});

describe('registrableDomain', () => {
  it('keeps the registered part only', () => {
    expect(registrableDomain('login.ecocash-bonus.xyz')).toBe('ecocash-bonus.xyz');
    expect(registrableDomain('www.ecocash.co.zw')).toBe('ecocash.co.zw');
    expect(registrableDomain('Example.COM')).toBe('example.com');
  });
});

describe('extractDomains', () => {
  it('finds http, www and bare website names', () => {
    const { domains } = extractDomains(
      'Claim at https://ecocash-promo.top/win or www.free-loan.online, also visit zim-prize.xyz/claim now',
    );
    expect(domains).toEqual(['ecocash-promo.top', 'free-loan.online', 'zim-prize.xyz']);
  });

  it('ignores e-mail addresses and file names', () => {
    expect(extractDomains('Email help@bank.com and open form.pdf').domains).toEqual([]);
  });

  it('flags short links separately', () => {
    const r = extractDomains('Click https://bit.ly/abc123 now');
    expect(r.domains).toEqual([]);
    expect(r.shorteners).toEqual(['bit.ly']);
  });

  it('never returns more than three names', () => {
    expect(extractDomains('a1.com a2.com a3.com a4.com a5.com').domains).toHaveLength(3);
  });

  it('finds nothing in a message with no links', () => {
    expect(extractDomains('Hi mum, send me 20 dollars please.').domains).toEqual([]);
  });
});

describe('parseRdap', () => {
  it('reads created date, expiry date and registrar', () => {
    const info = parseRdap(rdapSample('2026-11-28T09:00:00Z'));
    expect(info.created.toISOString()).toBe('2026-11-28T09:00:00.000Z');
    expect(info.expires.getUTCFullYear()).toBe(2027);
    expect(info.registrar).toBe('Cheap Names Ltd');
  });

  it('copes with missing data', () => {
    expect(parseRdap({})).toEqual({ created: null, expires: null, registrar: null });
    expect(parseRdap(null)).toEqual({ created: null, expires: null, registrar: null });
  });
});

describe('ageLevel and explainDomain', () => {
  it('puts the danger first, then why, then what to do', () => {
    const info = parseRdap(rdapSample('2026-11-28T09:00:00Z'));
    expect(ageLevel(info.created, NOW)).toEqual({ level: 'very-new', days: 4 });
    const e = explainDomain('ecocash-promo.top', info, NOW);
    expect(e.level).toBe('very-new');
    expect(e.headline).toBe('🚨 Danger: this website is only 4 days old.');
    expect(e.why).toContain('stall that opened yesterday');
    expect(e.action).toContain('do not open this link');
  });

  it('keeps the technical facts in details', () => {
    const e = explainDomain('ecocash-promo.top', parseRdap(rdapSample('2026-11-28T09:00:00Z')), NOW);
    const d = e.details.join(' | ');
    expect(d).toContain('Made on: 28 Nov 2026');
    expect(d).toContain('Rented until: 28 Nov 2027');
    expect(d).toContain('Registered through: Cheap Names Ltd');
  });

  it('marks a 3-month-old website as new', () => {
    expect(ageLevel(new Date('2026-09-01T00:00:00Z'), NOW).level).toBe('new');
    const e = explainDomain('x.top', { created: new Date('2026-09-01T00:00:00Z'), expires: null, registrar: null }, NOW);
    expect(e.headline).toBe('⚠️ Be careful: this website is new (3 months old).');
  });

  it('never calls an old website "safe"', () => {
    const e = explainDomain('example.com', parseRdap(rdapSample('2010-01-01T00:00:00Z')), NOW);
    expect(e.level).toBe('older');
    const all = [e.headline, e.why, e.action, ...e.details].join(' ');
    expect(all.toLowerCase()).not.toMatch(/\bsafe\b/);
    expect(e.action).toContain('never share your PIN');
  });
});

describe('lookupDomain', () => {
  it('sends only the website name to rdap.org', async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200, json: async () => rdapSample('2026-11-28T09:00:00Z') }));
    const r = await lookupDomain('ecocash-promo.top', { fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe('https://rdap.org/domain/ecocash-promo.top');
    expect(r.ok).toBe(true);
  });

  it('reports not-found and network errors without crashing', async () => {
    expect(await lookupDomain('x.top', { fetchFn: async () => ({ ok: false, status: 404 }) }))
      .toEqual({ ok: false, reason: 'not-found' });
    expect(await lookupDomain('x.top', { fetchFn: async () => { throw new Error('offline'); } }))
      .toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('result card box', () => {
  it('does not look anything up until the button is pressed', async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200, json: async () => rdapSample('2026-11-28T09:00:00Z') }));
    const msg = 'Your EcoCash prize! Claim at https://ecocash-promo.top/win';
    const box = buildDomainAgeBox(msg, { fetchFn });
    expect(fetchFn).not.toHaveBeenCalled();

    box.querySelector('button').click();
    await vi.waitFor(() => expect(box.querySelector('.domain-age-item--very-new')).not.toBeNull());
    // Danger first, what to do, and details folded away until tapped
    const item = box.querySelector('.domain-age-item');
    expect(item.firstElementChild.className).toBe('domain-age-headline');
    expect(item.querySelector('.domain-age-action')).not.toBeNull();
    const details = item.querySelector('details');
    expect(details.open).toBe(false);
    expect(details.querySelector('summary').textContent).toBe('Show details');
    expect(details.textContent).toContain('Made on:');
    // The pasted message itself was never sent
    expect(JSON.stringify(fetchFn.mock.calls)).not.toContain('prize');
  });

  it('is not shown when there is no link', () => {
    expect(buildDomainAgeBox('Send me your PIN')).toBeNull();
    const card = buildCard({ verdict: 'No_Known_Tricks', findings: [] }, 'Hello there');
    expect(card.querySelector('.domain-age-box')).toBeNull();
  });

  it('is added to the result card when there is a link', () => {
    const card = buildCard({ verdict: 'No_Known_Tricks', findings: [] }, 'see www.example.com');
    expect(card.querySelector('.domain-age-box')).not.toBeNull();
  });
});
