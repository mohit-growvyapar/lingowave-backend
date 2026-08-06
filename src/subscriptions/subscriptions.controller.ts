import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Logger,
  Post,
  Request,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RevenueCatService } from './revenuecat.service';
import { UsersService } from '../users/users.service';

interface RevenueCatWebhookBody {
  event?: { app_user_id?: string; type?: string };
}

/**
 * Owns every WRITE to `users.isPremium`. Nothing else in the codebase may set
 * that flag from a request body: `POST /users/premium` previously stored
 * whatever `isPremium` the client sent, so any authenticated user could grant
 * themselves permanent premium — and unlock all 45 paid chapters — with one
 * request. Both routes here derive the flag from RevenueCat instead.
 */
@Controller()
export class SubscriptionsController {
  private readonly logger = new Logger(SubscriptionsController.name);

  constructor(
    private revenueCat: RevenueCatService,
    private usersService: UsersService,
  ) {}

  /**
   * Re-checks the caller's entitlement with RevenueCat and stores the result.
   * The request body is ignored on purpose — the client is not a source of
   * truth about what it has paid for.
   */
  @UseGuards(JwtAuthGuard)
  @Post('users/premium')
  async syncPremium(@Request() req) {
    const isPremium = await this.revenueCat.hasPremiumEntitlement(
      String(req.user.id),
    );
    await this.usersService.update(req.user.id, { isPremium });
    return { success: true, isPremium };
  }

  /**
   * RevenueCat's server-to-server events, so an entitlement that ends outside
   * the app — expiry, refund, chargeback, cancellation — actually revokes
   * premium here instead of living on forever in the users table.
   */
  @Post('webhooks/revenuecat')
  @HttpCode(200)
  async handleRevenueCat(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: RevenueCatWebhookBody,
  ) {
    if (!this.revenueCat.isValidWebhookSecret(authorization)) {
      throw new UnauthorizedException('Invalid webhook secret');
    }

    const appUserId = body?.event?.app_user_id;
    const userId = Number(appUserId);
    if (!appUserId || !Number.isInteger(userId) || userId <= 0) {
      // Anonymous RevenueCat ids (pre-login purchases) map to no user here.
      this.logger.warn(`Webhook for unmappable app_user_id: ${appUserId}`);
      return { received: true };
    }

    // Re-read the entitlement rather than inferring it from the event type:
    // one authoritative code path, and no event-to-state mapping to get wrong.
    const isPremium = await this.revenueCat.hasPremiumEntitlement(appUserId);
    await this.usersService.update(userId, { isPremium });
    this.logger.log(
      `RevenueCat ${body?.event?.type ?? 'event'} -> user ${userId} isPremium=${isPremium}`,
    );

    return { received: true };
  }
}
