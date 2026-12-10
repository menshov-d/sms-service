import { calculateSmsCount } from '../../src/services/sms-service';

describe('calculateSmsCount', () => {
  it('GSM-7: ровно 160 символов — 1 сегмент', () => {
    expect(calculateSmsCount('A'.repeat(160))).toBe(1);
  });

  it('GSM-7: 161 символ — 2 сегмента', () => {
    expect(calculateSmsCount('A'.repeat(161))).toBe(2);
  });

  it('GSM-7: многочастный расчёт по 153 символа', () => {
    expect(calculateSmsCount('A'.repeat(306))).toBe(2);
    expect(calculateSmsCount('A'.repeat(307))).toBe(3);
  });

  it('UCS-2 (кириллица): 70 символов — 1 сегмент', () => {
    expect(calculateSmsCount('П'.repeat(70))).toBe(1);
  });

  it('UCS-2 (кириллица): 71 символ — 2 сегмента', () => {
    expect(calculateSmsCount('П'.repeat(71))).toBe(2);
  });
});
