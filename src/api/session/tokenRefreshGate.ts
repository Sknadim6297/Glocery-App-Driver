/**
 * Concurrent token-refresh protection.
 *
 * Refresh execution stays disabled until authentication contracts are confirmed.
 * Callers may prepare the gate now; `runExclusive` is a no-op while inactive.
 */

export type TokenRefreshFn = () => Promise<boolean>;

export type TokenRefreshGateOptions = {
  /** Must remain false until Phase 3 confirms the refresh contract. */
  enabled?: boolean;
  refresh?: TokenRefreshFn;
};

export class TokenRefreshGate {
  private enabled: boolean;
  private refreshFn: TokenRefreshFn | null;
  private inFlight: Promise<boolean> | null = null;

  constructor(options: TokenRefreshGateOptions = {}) {
    this.enabled = options.enabled === true;
    this.refreshFn = options.refresh ?? null;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  setRefreshFn(refresh: TokenRefreshFn | null): void {
    this.refreshFn = refresh;
  }

  /**
   * Runs at most one refresh at a time.
   * Returns false immediately when disabled or when no refresh function is set.
   */
  async runExclusive(): Promise<boolean> {
    if (!this.enabled || !this.refreshFn) {
      return false;
    }
    if (this.inFlight) {
      return this.inFlight;
    }
    const run = this.refreshFn()
      .catch(() => false)
      .finally(() => {
        if (this.inFlight === run) {
          this.inFlight = null;
        }
      });
    this.inFlight = run;
    return run;
  }

  /** Test helper — whether a refresh is currently in flight. */
  hasInFlight(): boolean {
    return this.inFlight != null;
  }
}

/** Shared gate instance — disabled until auth contract activation. */
export const driverTokenRefreshGate = new TokenRefreshGate({ enabled: false });
