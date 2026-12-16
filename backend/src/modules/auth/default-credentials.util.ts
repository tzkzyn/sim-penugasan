export interface CredentialVerifier {
  verifyCredentials(
    identifier: string,
    plainPassword: string,
  ): Promise<unknown>;
}

export const DEFAULT_DEMO_CREDENTIALS = [
  { identifier: 'admin.demo', password: 'password123' },
  { identifier: 'super.admin', password: 'password123' },
  { identifier: 'taryadi', password: 'password123' },
  { identifier: 'admin', password: 'password123' },
  { identifier: 'anita.purnamasari', password: 'password123' },
  { identifier: 'mulyadi', password: 'password123' },
  { identifier: 'siti.nurhaliza', password: 'password123' },
  { identifier: 'rahmat.hidayat', password: 'password123' },
  { identifier: '1985010100000001', password: 'password123' },
  { identifier: '1985010100000002', password: 'password123' },
  { identifier: '198106142006042011', password: 'password123' },
] as const;

export async function assertDefaultCredentialsRotated(
  verifier: CredentialVerifier,
): Promise<void> {
  for (const credential of DEFAULT_DEMO_CREDENTIALS) {
    const match = await verifier.verifyCredentials(
      credential.identifier,
      credential.password,
    );
    if (match) {
      throw new Error(
        `Akun "${credential.identifier}" masih menggunakan password default. Ganti password seluruh akun default sebelum menjalankan production.`,
      );
    }
  }
}
