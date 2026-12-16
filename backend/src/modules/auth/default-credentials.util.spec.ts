import {
  assertDefaultCredentialsRotated,
  type CredentialVerifier,
} from './default-credentials.util';

const createVerifier = (matchedIdentifier?: string): CredentialVerifier => ({
  verifyCredentials: (identifier: string) =>
    Promise.resolve(
      matchedIdentifier && identifier === matchedIdentifier
        ? { username: identifier }
        : null,
    ),
});

describe('assertDefaultCredentialsRotated', () => {
  it('lolos jika seluruh akun default sudah tidak memakai password default', async () => {
    await expect(
      assertDefaultCredentialsRotated(createVerifier()),
    ).resolves.toBeUndefined();
  });

  it('menolak startup jika masih ada akun dengan password default', async () => {
    await expect(
      assertDefaultCredentialsRotated(createVerifier('super.admin')),
    ).rejects.toThrow('super.admin');
  });
});
