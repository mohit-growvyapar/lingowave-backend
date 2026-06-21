import { Controller, Get, Post, Body, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CoinsService } from './coins.service';
import { AmountDto } from './dto/amount.dto';

@Controller('coins')
export class CoinsController {
  constructor(private coinsService: CoinsService) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  getCoins(@Request() req) {
    return this.coinsService.getCoins(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('add')
  addCoins(@Request() req, @Body() body: AmountDto) {
    return this.coinsService.addCoins(req.user.id, body.amount);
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
}