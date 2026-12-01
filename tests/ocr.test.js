// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { cleanOcrText } from '../src/ocr.js';
import { evaluate } from '../src/engine.js';

describe('cleanOcrText', () => {
  it('joins lines broken in the middle of a sentence', () => {
    expect(cleanOcrText('Send us a message\nto apply for a loan')).toBe('Send us a message to apply for a loan');
  });
  it('removes stray border marks and extra spaces', () => {
    expect(cleanOcrText('  | Loans  available |  ')).toBe('Loans available');
  });
  it('returns an empty string for nothing', () => {
    expect(cleanOcrText(undefined)).toBe('');
  });
  it('cleaned poster text is still caught by the rules', () => {
    const r = evaluate(cleanOcrText('GIVING OUT\nLOANS\nSTARTING FROM\n$100 UP TO\n$5,000'));
    expect(r.verdict).not.toBe('No_Known_Tricks');
  });
});
