import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  Req,
  Query,
  Logger,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request as ExpressRequest } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CoinsService } from './coins.service';
import { AdmobSsvService } from './admob-ssv.service';
import { AddCoinsDto, AmountDto } from './dto/amount.dto';

@Controller('coins')
export class CoinsController {
  private readonly logger = new Logger(CoinsController.name);

  constructor(
    private coinsService: CoinsService,
    private admobSsv: AdmobSsvService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  getCoins(@Request() req) {
    return this.coinsService.getCoins(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('add')
  addCoins(@Request() req, @Body() body: AddCoinsDto) {
    return this.coinsService.addCoins(req.user.id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('deduct')
  deductCoins(@Request() req, @Body() body: AmountDto) {
    return this.coinsService.deductCoins(req.user.id, body.amount);
  }

  @UseGuards(JwtAuthGuard)
  @Post('streak')
  updateStreak(@Request() req) {
    return this.coinsService.updateStreak(req.user.id);
  }

  /**
   * AdMob server-side verification callback. Called by Google, not by the app,
   * so it is unauthenticated by design — the ECDSA signature over the query
   * string is the authentication, and an unverified callback is dropped.
   *
   * Configure this URL in the AdMob console under the rewarded ad unit's
   * "Server-side verification" setting:
   *   https://<host>/coins/admob-ssv
   *
   * Always answers 200: Google retries non-2xx, and a retry storm helps nobody.
   */
  @SkipThrottle()
  @Get('admob-ssv')
  async handleAdmobSsv(
    @Req() req: ExpressRequest,
    @Query() query: Record<string, string>,
  ) {
    const rawQuery = (req.originalUrl || req.url || '').split('?')[1] ?? '';

    if (!(await this.admobSsv.verify(rawQuery))) {
      this.logger.warn('Rejected AdMob SSV callback: bad signature');
      return { received: true };
    }

    if (!query.custom_data || !query.transaction_id) {
      this.logger.warn('Verified AdMob SSV callback missing custom_data');
      return { received: true };
    }

    await this.coinsService.recordAdmobReward({
      customData: query.custom_data,
      adUserId: query.user_id ?? null,
      transactionId: query.transaction_id,
      rewardAmount: Number(query.reward_amount) || 0,
      adUnit: query.ad_unit ?? null,
    });

    return { received: true };
  }
}
