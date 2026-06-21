import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class CoinsService {
  constructor(
    private usersService: UsersService,
    private notificationsService: NotificationsService,
  ) {}

  async getCoins(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return { coins: user.coins };
  }

  async addCoins(userId: number, amount: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const updated = await this.usersService.update(userId, {
      coins: user.coins + amount,
    });
    return { coins: updated?.coins };
  }

  async deductCoins(userId: number, amount: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (user.coins < amount) {
      return { success: false, message: 'Not enough coins', coins: user.coins };
    }
    const updated = await this.usersService.update(userId, {
      coins: user.coins - amount,
    });
    return { success: true, coins: updated?.coins };
  }

  async updateStreak(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const lastActive = user.lastActiveDate
      ? new Date(user.lastActiveDate)
      : null;

    if (lastActive) lastActive.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    let newStreak = user.streakDays;
    let coinsEarned = 0;

    if (!lastActive) {
      // First time
      newStreak = 1;
      coinsEarned = 10;
    } else if (lastActive.getTime() === today.getTime()) {
      // Already active today
      return {
        streakDays: user.streakDays,
        coins: user.coins,
        message: 'Already checked in today',
      };
    } else if (lastActive.getTime() === yesterday.getTime()) {
      // Consecutive day
      newStreak = user.streakDays + 1;
      coinsEarned = 10 + newStreak * 2; // bonus for longer streaks
    } else {
      // Streak broken
      newStreak = 1;
      coinsEarned = 10;
    }

    const updated = await this.usersService.update(userId, {
      streakDays: newStreak,
      lastActiveDate: new Date(),
      coins: user.coins + coinsEarned,
    });

    await this.notificationsService.sendToUser(
      userId,
      newStreak > 1 ? `🔥 ${newStreak}-day streak!` : 'Streak started! 🔥',
      newStreak > 1
        ? `You earned ${coinsEarned} coins. Keep it going tomorrow!`
        : `You earned ${coinsEarned} coins. Come back tomorrow to build your streak!`,
      { type: 'streak', streakDays: String(newStreak) },
    );

    return {
      streakDays: updated?.streakDays,
      coins: updated?.coins,
      coinsEarned,
      message: newStreak > 1 ? `${newStreak} day streak! 🔥` : 'Streak started!',
    };
  }
}