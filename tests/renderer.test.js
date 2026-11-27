/**
 * Tests for src/renderer.js
 * Uses jsdom so createElement, textContent, etc. are available.
 * @vitest-environment jsdom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { buildCard, renderResult } from '../src/renderer.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeResult(verdict, findings = []) {
  return { verdict, findings };
}

function makeFindings(...tricks) {
  return tricks.map((trickName) => ({
    trickName,
    explanation: `Explanation for ${trickName}.`,
    spans: [{ start: 5, end: 8, text: 'OTP' }],
  }));
}

// ─── Verdict heading text (Requirements 3.1–3.3) ─────────────────────────────

describe('verdict heading', () => {
  it('shows "Unmasked: this is a scam" for Unmasked', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'sendOTPnow');
    const h2 = card.querySelector('h2');
    expect(h2.textContent).toBe('Unmasked: this is a scam');
  });

  it('shows "Suspicious: be careful" for Suspicious', () => {
    const card = buildCard(makeResult('Suspicious', makeFindings('Code_Thief')), 'sendOTPnow');
    const h2 = card.querySelector('h2');
    expect(h2.textContent).toBe('Suspicious: be careful');
  });

  it('shows "No known tricks found" for No_Known_Tricks', () => {
    const card = buildCard(makeResult('No_Known_Tricks'), 'hello world');
    const h2 = card.querySelector('h2');
    expect(h2.textContent).toBe('No known tricks found');
  });
});

// ─── "safe" never appears (Requirement 3.4) ──────────────────────────────────

describe('word "safe" is never rendered', () => {
  it('Unmasked result contains no "safe"', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'send OTP now');
    expect(card.textContent.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it('No_Known_Tricks result contains no "safe"', () => {
    const card = buildCard(makeResult('No_Known_Tricks'), 'hello world');
    expect(card.textContent.toLowerCase()).not.toMatch(/\bsafe\b/);
  });

  it('Suspicious result contains no "safe"', () => {
    const card = buildCard(makeResult('Suspicious', makeFindings('Code_Thief')), 'send otp now');
    expect(card.textContent.toLowerCase()).not.toMatch(/\bsafe\b/);
  });
});

// ─── No-tricks reminder (Requirement 3.5) ────────────────────────────────────

describe('No_Known_Tricks reminder', () => {
  it('renders a reminder about not sharing PIN or codes', () => {
    const card = buildCard(makeResult('No_Known_Tricks'), 'hi there');
    const reminder = card.querySelector('.no-tricks-reminder');
    expect(reminder).not.toBeNull();
    expect(reminder.textContent.toLowerCase()).toMatch(/pin|code/);
    expect(reminder.textContent.toLowerCase()).toMatch(/never|never share/);
  });

  it('does NOT render the reminder for Unmasked', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('PIN_Grabber')), 'share your pin');
    expect(card.querySelector('.no-tricks-reminder')).toBeNull();
  });
});

// ─── Finding cards (Requirement 3.6) ─────────────────────────────────────────

describe('finding cards', () => {
  it('renders a card for each finding', () => {
    const result = makeResult('Unmasked', makeFindings('Code_Thief', 'Fake_Prize'));
    const card = buildCard(result, 'You have won OTP');
    const findingCards = card.querySelectorAll('.finding-card');
    expect(findingCards.length).toBe(2);
  });

  it('renders the trick name in each card', () => {
    const result = makeResult('Unmasked', makeFindings('Code_Thief'));
    const card = buildCard(result, 'Send OTP now');
    const name = card.querySelector('.finding-name');
    expect(name.textContent).toBe('Code Thief');
  });

  it('renders the explanation in each card', () => {
    const result = makeResult('Unmasked', [
      {
        trickName: 'Code_Thief',
        explanation: 'Stealing your one-time code.',
        spans: [{ start: 5, end: 8, text: 'OTP' }],
      },
    ]);
    const card = buildCard(result, 'Send OTP now');
    const explanation = card.querySelector('.finding-explanation');
    expect(explanation.textContent).toBe('Stealing your one-time code.');
  });

  it('renders highlighted excerpt with correct .highlight spans', () => {
    const input = 'Send OTP now';
    const result = makeResult('Unmasked', [
      {
        trickName: 'Code_Thief',
        explanation: 'Stealing your code.',
        spans: [{ start: 5, end: 8, text: 'OTP' }],
      },
    ]);
    const card = buildCard(result, input);
    const highlights = card.querySelectorAll('.highlight');
    expect(highlights.length).toBe(1);
    expect(highlights[0].textContent).toBe('OTP');
  });

  it('highlighted text matches the span offsets in the original input', () => {
    const input = 'Please send your OTP to us immediately.';
    const result = makeResult('Unmasked', [
      {
        trickName: 'Code_Thief',
        explanation: 'Code theft.',
        spans: [{ start: 17, end: 20, text: 'OTP' }],
      },
    ]);
    const card = buildCard(result, input);
    const highlight = card.querySelector('.highlight');
    expect(highlight).not.toBeNull();
    expect(highlight.textContent).toBe(input.slice(17, 20));
  });

  it('renders no finding cards when findings array is empty', () => {
    const card = buildCard(makeResult('No_Known_Tricks'), 'all good');
    expect(card.querySelectorAll('.finding-card').length).toBe(0);
  });
});

// ─── "What to do next" section (Requirements 3.7–3.8) ───────────────────────

describe('what to do next', () => {
  it('renders the section heading', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'send OTP');
    const heading = card.querySelector('.next-steps h3');
    expect(heading.textContent).toBe('What to do next');
  });

  it('renders at least three steps for Unmasked', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'send OTP');
    const items = card.querySelectorAll('.next-steps li');
    expect(items.length).toBeGreaterThanOrEqual(3);
  });

  it('Unmasked steps include advice to report the message', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'send OTP');
    const stepsText = card.querySelector('.next-steps').textContent.toLowerCase();
    expect(stepsText).toMatch(/report/);
  });

  it('Unmasked steps include advice not to reply or click links', () => {
    const card = buildCard(makeResult('Unmasked', makeFindings('Code_Thief')), 'send OTP');
    const stepsText = card.querySelector('.next-steps').textContent.toLowerCase();
    expect(stepsText).toMatch(/do not reply|don't reply/);
    expect(stepsText).toMatch(/link/);
  });

  it('renders at least three steps for Suspicious', () => {
    const card = buildCard(makeResult('Suspicious', makeFindings('Code_Thief')), 'send otp');
    const items = card.querySelectorAll('.next-steps li');
    expect(items.length).toBeGreaterThanOrEqual(3);
  });

  it('Suspicious steps include advice to report and not click links', () => {
    const card = buildCard(makeResult('Suspicious', makeFindings('Code_Thief')), 'send otp');
    const stepsText = card.querySelector('.next-steps').textContent.toLowerCase();
    expect(stepsText).toMatch(/report/);
    expect(stepsText).toMatch(/link/);
  });

  it('renders at least three steps for No_Known_Tricks', () => {
    const card = buildCard(makeResult('No_Known_Tricks'), 'hi');
    const items = card.querySelectorAll('.next-steps li');
    expect(items.length).toBeGreaterThanOrEqual(3);
  });
});

// ─── renderResult inserts into #result-section ───────────────────────────────

describe('renderResult', () => {
  beforeEach(() => {
    document.body.innerHTML = '<section id="result-section" hidden></section>';
  });

  it('inserts the card into #result-section', () => {
    const result = makeResult('Unmasked', makeFindings('Code_Thief'));
    renderResult(result, 'Send OTP now');
    const section = document.getElementById('result-section');
    expect(section.children.length).toBe(1);
    expect(section.querySelector('h2').textContent).toBe('Unmasked: this is a scam');
  });

  it('un-hides #result-section', () => {
    renderResult(makeResult('No_Known_Tricks'), 'hi');
    expect(document.getElementById('result-section').hidden).toBe(false);
  });

  it('replaces a previous result on a second call', () => {
    renderResult(makeResult('Unmasked', makeFindings('Code_Thief')), 'otp');
    renderResult(makeResult('No_Known_Tricks'), 'nothing');
    const section = document.getElementById('result-section');
    // Only one card should be present
    expect(section.querySelectorAll('.result-card').length).toBe(1);
    expect(section.querySelector('h2').textContent).toBe('No known tricks found');
  });

  it('returns the inserted card element', () => {
    const card = renderResult(makeResult('Unmasked', makeFindings('Fake_Prize')), 'you have won');
    expect(card).not.toBeNull();
    expect(card.classList.contains('result-card')).toBe(true);
  });
});
