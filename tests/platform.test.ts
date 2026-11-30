import { describe, expect, test } from 'bun:test';
import { buildLabel, wordsFor } from '@shared/platform';

test('the build is named with its OS', () => {
  expect(buildLabel('mac', 'arm64')).toBe('macOS Apple silicon');
  expect(buildLabel('mac', 'x64')).toBe('macOS Intel');
  expect(buildLabel('windows', 'x64')).toBe('Windows x64');
  expect(buildLabel('windows', 'arm64')).toBe('Windows ARM64');
  expect(buildLabel('linux', 'x64')).toBe('Linux x64');
  expect(buildLabel('linux', 'arm64')).toBe('Linux ARM64');
  expect(buildLabel('mac', '')).toBe('');
});

describe('secret-store sentences read right on every OS (DBCatz TODO §29)', () => {
  test('no doubled or misplaced article', () => {
    for (const os of ['mac', 'windows', 'linux'] as const) {
      const w = wordsFor(os);
      const lines = [
        `Kept only on ${w.thisComputer} ${w.inSecretStore}, shared with Catzoid apps.`,
        `Saved ${w.inSecretStoreFull} (Catzoid AI)`,
        `Passwords are encrypted ${w.withSecretStoreFull}.`,
        `Removes DBCatz, its saved connections and the secrets it keeps ${w.inSecretStore} from ${w.thisComputer}.`,
        `Theme, AI connection and the AI keys ${w.inSecretStore}.`,
      ];
      for (const l of lines) expect(l).not.toMatch(/\bthe the\b|\bthe Windows'|\bin Keychain\b/);
    }
    expect(wordsFor('linux').inSecretStore).toBe('in the system keyring');
    expect(wordsFor('mac').withSecretStoreFull).toBe('with the macOS Keychain');
  });
});
