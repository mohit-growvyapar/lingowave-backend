import { Controller, Get, Put, Post, Body, UseGuards, Request, NotFoundException } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) { }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Request() req) {
    const user = await this.usersService.findById(req.user.id);
    if (!user) throw new NotFoundException('User not found');
    const { password, ...result } = user;
    return result;
  }

  @UseGuards(JwtAuthGuard)
  @Put('profile')
  async updateProfile(@Request() req, @Body() body: { name?: string }) {
    const updated = await this.usersService.update(req.user.id, body);
    if (!updated) throw new NotFoundException('User not found');
    const { password, ...result } = updated;
    return result;
  }

  @UseGuards(JwtAuthGuard)
  @Get('leaderboard')
  getLeaderboard() {
    return this.usersService.getLeaderboard();
  }

  @UseGuards(JwtAuthGuard)
  @Post('premium')
  async setPremium(@Request() req, @Body() body: { isPremium: boolean }) {
    await this.usersService.update(req.user.id, {
      isPremium: body.isPremium,
    });
    return { success: true, isPremium: body.isPremium };
  }

  @UseGuards(JwtAuthGuard)
  @Get('premium/status')
  async getPremiumStatus(@Request() req) {
    const user = await this.usersService.findById(req.user.id);
    if (!user) throw new NotFoundException('User not found');
    return { isPremium: user.isPremium };
  }
}