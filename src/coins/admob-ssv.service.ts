import { Injectable, Logger } from '@nestjs/common';
import { createVerify } from 'crypto';

/**
 * Verifies AdMob server-side verification (SSV) callbacks.
 *
 * Google signs each callback with ECDSA-SHA256 over the query string, using one
 * of the public keys published at [KEYS_URL]. A callback that verifies is proof
 * that the impression really happened; one that does not is discarded. Without
 * this, `POST /coins/add` had nothing but the client's word behind it.
 *
 * Per Google's spec the signed content is the query string up to (but not
 * including) `&signature=` — `signature` and `key_id` are always the final two
 * parameters, in that order.
 */
@Injectable()
export class AdmobSsvService {
  private readonly logger = new Logger(AdmobSsvService.name);

  private static readonly KEYS_URL =
    'https://www.gstatic.com/admob/reward/verifier-keys.json';
  private static readonly KEYS_TTL_MS = 24 * 60 * 60 * 1000;

  private keys: Map<string, string> | null = null;
  private keysFetchedAt = 0;

  /**
   * True when [rawQuery] carries a signature that verifies against Google's
   * published key for its `key_id`.
   */
  async verify(rawQuery: string): Promise<boolean> {
    const sigIndex = rawQuery.indexOf('&signature=');
    if (sigIndex < 0) return false;

    const signedData = rawQuery.slice(0, sigIndex);
    const params = new URLSearchParams(rawQuery);
    const signature = params.get('signature');
    const keyId = params.get('key_id');
    if (!signature || !keyId) return false;

    const pem = await this.publicKeyFor(keyId);
    if (!pem) {
      this.logger.warn(`No AdMob verifier key for key_id=${keyId}`);
      return false;
    }

    try {
      return createVerify('SHA256')
        .update(signedData)
        .verify(pem, Buffer.from(signature, 'base64url'));
    } catch (e) {
      this.logger.warn(`AdMob signature check failed: ${String(e)}`);
      return false;
    }
  }

  private async publicKeyFor(keyId: string): Promise<string | undefined> {
    const fresh =
      this.keys &&
      Date.now() - this.keysFetchedAt < AdmobSsvService.KEYS_TTL_MS;
    if (!fresh) await this.refreshKeys();
    // A key_id we've never seen may mean Google rotated keys early; refetch
    // once before giving up.
    if (this.keys && !this.keys.has(keyId) && fresh) await this.refreshKeys();
    return this.keys?.get(keyId);
  }

  private async refreshKeys(): Promise<void> {
    try {
      const res = await fetch(AdmobSsvService.KEYS_URL, {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as {
        keys?: { keyId: number | string; pem: string }[];
      };
      const next = new Map<string, string>();
      for (const key of body.keys ?? []) next.set(String(key.keyId), key.pem);
      if (next.size === 0) throw new Error('no keys in response');
      this.keys = next;
      this.keysFetchedAt = Date.now();
    } catch (e) {
      // Keep any previously cached keys; a fetch blip must not start rejecting
      // every legitimate callback.
      this.logger.error(`Could not refresh AdMob verifier keys: ${String(e)}`);
    }
  }
}
