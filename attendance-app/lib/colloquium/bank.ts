import { createDecipheriv } from 'node:crypto';
import second from '../../private-materials/colloquium-02.encrypted.json';
import first from '../../private-materials/colloquium-01.encrypted.json';
import type { BankQuestion } from './core';
const banks = {
  'mobile-01-v1': { bundle: first, key: 'COLLOQUIUM_BANK_KEY', choices: 10 },
  'mobile-02-v1': { bundle: second, key: 'COLLOQUIUM_02_BANK_KEY', choices: 6 },
} as const;
const cached = new Map<string, BankQuestion[]>();
export function permitsSyntheticBank(environment: Record<string, string | undefined> = process.env): boolean {
  if (environment.E2E_TEST_AUTH !== "1" || environment.E2E_DISPOSABLE_DATABASE !== "1" || environment.VERCEL !== undefined)
    return false;
  try {
    const url = new URL(environment.DATABASE_URL ?? "");
    return ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) && url.pathname === "/attendance_e2e";
  }
  catch {
    return false;
  }
}
function syntheticBank(choices: number): BankQuestion[] {
  return Array.from({ length: 10 }, (_, i) => i >= choices ? {
    id: `testonly-${i + 1}`, prompt: `Pyetje tekstuale e provës ${i + 1}`,
    source: 'synthetic isolated E2E fixture', acceptedAnswers: ['provë'], options: [],
  } : ({ id: `testonly-${i + 1}`, prompt: `Pyetje vetëm për provën e izoluar ${i + 1}: zgjidh opsionin e parë sipas tekstit.`, source: "synthetic isolated E2E fixture", correctOptionId: "test-correct", options: [{ id: "test-correct", text: "Përgjigjja e provës" }, { id: "test-wrong-a", text: "Alternativa A" }, { id: "test-wrong-b", text: "Alternativa B" }] }));
}
export function getQuestionBank(version = 'mobile-01-v1'): BankQuestion[] {
  if (version !== 'mobile-01-v1' && version !== 'mobile-02-v1') {
    throw new Error('Unsupported colloquium bank version');
  }
  const spec = banks[version];
  if (permitsSyntheticBank()) return syntheticBank(spec.choices);
  const previous = cached.get(version);
  if (previous) return previous;
  const key = process.env[spec.key];
  if (!key || !/^[0-9a-f]{64}$/i.test(key)) throw new Error('Colloquium bank is unavailable');
  const { bundle } = spec;
  if (bundle.version !== version) throw new Error('Invalid colloquium bank version');
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(bundle.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(bundle.tag, 'base64'));
  const bank = JSON.parse(Buffer.concat([decipher.update(Buffer.from(bundle.data, 'base64')), decipher.final()]).toString()) as BankQuestion[];
  const valid = Array.isArray(bank) && bank.length === 10 &&
    new Set(bank.map(question => question.id)).size === 10 &&
    bank.every((question, index) => index < spec.choices
      ? !question.acceptedAnswers && question.options.length === 3 &&
        question.options.filter(option => option.id === question.correctOptionId).length === 1
      : question.options.length === 0 && Array.isArray(question.acceptedAnswers) &&
        question.acceptedAnswers.length > 0 && question.acceptedAnswers.every(value => typeof value === 'string' && value.trim()));
  if (!valid) throw new Error('Invalid colloquium bank');
  cached.set(version, bank);
  return bank;
}
