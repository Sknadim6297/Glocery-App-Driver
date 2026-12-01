/**
 * Pluggable auth header provider.
 *
 * Intentionally inactive by default.
 * Do not assume Authorization Bearer or any header scheme until the backend
 * authentication contract is confirmed in Phase 3.
 */

export type AuthHeaderProvider = () => Promise<Record<string, string>> | Record<string, string>;

let provider: AuthHeaderProvider | null = null;

/** Register a provider only after the auth contract is verified. */
export function setAuthHeaderProvider(next: AuthHeaderProvider | null): void {
  provider = next;
}

export function getAuthHeaderProvider(): AuthHeaderProvider | null {
  return provider;
}

export function clearAuthHeaderProvider(): void {
  provider = null;
}

export function isAuthHeaderProviderConfigured(): boolean {
  return provider != null;
}

export async function resolveAuthHeaders(): Promise<Record<string, string> | null> {
  if (!provider) {
    return null;
  }
  const headers = await provider();
  return headers && typeof headers === 'object' ? headers : null;
}
