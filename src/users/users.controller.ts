import { Controller, Get, Put, Post, Body, UseGuards, Request, NotFoundException, BadRequestException } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';
import { sanitizeUser } from './user.entity';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) { }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@Request() req) {
    const user = await this.usersService.findById(req.user.id);
    if (!user) throw new NotFoundException('User not found');
    return sanitizeUser(user);
  }

  @UseGuards(JwtAuthGuard)
  @Put('profile')
  async updateProfile(@Request() req, @Body() body: { name?: string }) {
    // Only allow the user to change their own display name.
    const updated = await this.usersService.update(req.user.id, {
      name: body.name,
    });
    if (!updated) throw new NotFoundException('User not found');
    return sanitizeUser(updated);
  }

  @UseGuards(JwtAuthGuard)
  @Get('leaderboard')
  getLeaderboard() {
    return this.usersService.getLeaderboard();
  }

  // NOTE: `POST /users/premium` deliberately lives in SubscriptionsController.
  // It must verify the entitlement with RevenueCat rather than store whatever
  // the client claims, and keeping the only writer in one place stops the
  // trusting version from being reintroduced here.

  @UseGuards(JwtAuthGuard)
  @Get('premium/status')
  async getPremiumStatus(@Request() req) {
    const user = await this.usersService.findById(req.user.id);
    if (!user) throw new NotFoundException('User not found');
    return { isPremium: user.isPremium };
  }

  @UseGuards(JwtAuthGuard)
  @Post('fcm-token')
  async saveFcmToken(
    @Request() req,
    @Body() body: { token?: string; fcmToken?: string },
  ) {
    const token = body.token ?? body.fcmToken;
    if (!token) throw new BadRequestException('Missing FCM token');
    await this.usersService.update(req.user.id, { fcmToken: token });
    return { success: true };
  }
}