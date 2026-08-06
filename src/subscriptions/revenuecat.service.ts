import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Verifies premium entitlements against RevenueCat, which is the only party
 * that has actually seen the Play Store receipt.
 *
 * Nothing here trusts the app. `POST /users/premium` used to write whatever
 * `isPremium` the client sent, so any authenticated user could grant themselves
 * permanent premium with a single request; the flag is now derived from this
 * service instead.
 *
 * The client calls `Purchases.logIn(<our numeric user id>)`, so RevenueCat's
 * `app_user_id` is the string form of our `users.id`.
 */
@Injectable()
export class RevenueCatService {
  private readonly logger = new Logger(RevenueCatService.name);
  private static readonly API = 'https://api.revenuecat.com/v1/subscribers';
  private static readonly ENTITLEMENT = 'premium';

  constructor(private config: ConfigService) {}

  /** False when REVENUECAT_SECRET_KEY is unset — verification cannot run. */
  get isConfigured(): boolean {
    return !!this.config.get<string>('REVENUECAT_SECRET_KEY');
  }

  /**
   * Whether RevenueCat currently reports the `premium` entitlement for this
   * user. Throws rather than returning false when verification cannot be
   * performed, so an unconfigured or unreachable verifier is never mistaken
   * for a definitive "not premium" (which would strip a paying customer).
   */
  async hasPremiumEntitlement(appUserId: string): Promise<boolean> {
    const key = this.config.get<string>('REVENUECAT_SECRET_KEY');
    if (!key) {
      this.logger.error(
        'REVENUECAT_SECRET_KEY is not set — refusing to grant premium. ' +
          'Set it to your RevenueCat secret API key to enable verification.',
      );
      throw new ServiceUnavailableException(
        'Premium verification is not configured',
      );
    }

    let res: Response;
    try {
      res = await fetch(
        `${RevenueCatService.API}/${encodeURIComponent(appUserId)}`,
        {
          headers: {
            Authorization: `Bearer ${key}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        },
      );
    } catch (e) {
      this.logger.error(`RevenueCat request failed: ${String(e)}`);
      throw new ServiceUnavailableException('Premium verification unavailable');
    }

    // Unknown subscriber — they have simply never purchased.
    if (res.status === 404) return false;
    if (!res.ok) {
      this.logger.error(`RevenueCat responded ${res.status}`);
      throw new ServiceUnavailableException('Premium verification unavailable');
    }

    const body = (await res.json()) as {
      subscriber?: {
        entitlements?: Record<string, { expires_date?: string | null }>;
      };
    };

    const entitlement =
      body?.subscriber?.entitlements?.[RevenueCatService.ENTITLEMENT];
    if (!entitlement) return false;

    // A lifetime (non-subscription) purchase has no expiry.
    if (!entitlement.expires_date) return true;
    return new Date(entitlement.expires_date).getTime() > Date.now();
  }

  /**
   * Constant-time-ish check of the shared secret RevenueCat sends on webhook
   * calls in the `Authorization` header.
   */
  isValidWebhookSecret(provided: string | undefined): boolean {
    const expected = this.config.get<string>('REVENUECAT_WEBHOOK_SECRET');
    if (!expected) {
      this.logger.error('REVENUECAT_WEBHOOK_SECRET is not set');
      return false;
    }
    if (!provided || provided.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) {
      diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
    }
    return diff === 0;
  }
}
