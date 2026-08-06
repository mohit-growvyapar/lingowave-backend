import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CoinGrant } from './coin-grant.entity';
import { AdmobReward } from './admob-reward.entity';
import { AddCoinsDto } from './dto/amount.dto';

type CoinSource = 'rewarded_ad' | 'speaking_practice' | 'legacy';

@Injectable()
export class CoinsService {
  private readonly logger = new Logger(CoinsService.name);

  /**
   * What each source is worth. The client's `amount` is never trusted: it used
   * to be credited verbatim, so a replayed `POST /coins/add` minted coins
   * without limit. For 'legacy' — app builds from before attribution existed —
   * the request is honoured but clamped to the rewarded-ad value.
   */
  private static readonly REWARDS: Record<CoinSource, number> = {
    rewarded_ad: 10,
    speaking_practice: 2,
    legacy: 10,
  };

  /**
   * Per-user, per-source credits allowed each day. This is the backstop that
   * bounds abuse even for a source carrying no cryptographic proof — an
   * attacker inventing fresh reward ids still cannot mint more than this.
   */
  private static readonly DAILY_CAP: Record<CoinSource, number> = {
    rewarded_ad: 30,
    speaking_practice: 40,
    legacy: 30,
  };

  constructor(
    private usersService: UsersService,
    private notificationsService: NotificationsService,
    private config: ConfigService,
    @InjectRepository(CoinGrant)
    private grantRepo: Repository<CoinGrant>,
    @InjectRepository(AdmobReward)
    private admobRepo: Repository<AdmobReward>,
  ) {}

  /** Whether a rewarded-ad credit REQUIRES a verified AdMob SSV callback. */
  private get ssvEnforced(): boolean {
    return this.config.get<string>('ADMOB_SSV_ENFORCED') === 'true';
  }

  async getCoins(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return { coins: user.coins };
  }

  async addCoins(userId: number, dto: AddCoinsDto) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const source: CoinSource = dto.source ?? 'legacy';
    const amount = Math.min(dto.amount, CoinsService.REWARDS[source]);
    const rewardId = dto.rewardId ?? null;

    // 1. A rewarded ad must be backed by Google's signed callback.
    const verified = await this.consumeAdmobReward(userId, source, rewardId);

    // 2. Bound the damage from anything that isn't cryptographically proven.
    if (!verified && (await this.isAtDailyCap(userId, source))) {
      this.logger.warn(`Daily ${source} coin cap reached for user ${userId}`);
      return { coins: user.coins, capped: true };
    }

    // 3. Record the grant first. The unique (source, rewardId) constraint makes
    //    a replayed credit fail here instead of topping the balance up twice.
    try {
      await this.grantRepo.insert({ userId, source, rewardId, amount });
    } catch (e) {
      if (this.isUniqueViolation(e)) {
        this.logger.warn(
          `Duplicate ${source} credit ignored for user ${userId}`,
        );
        return { coins: user.coins, duplicate: true };
      }
      throw e;
    }

    // 4. Credit atomically, so concurrent grants cannot lose an update.
    const coins = await this.usersService.incrementCoins(userId, amount);
    return { coins };
  }

  async deductCoins(userId: number, amount: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    // Single conditional UPDATE: two concurrent spends can no longer both pass
    // a balance check and overdraw the account.
    const spent = await this.usersService.trySpendCoins(userId, amount);
    if (!spent) {
      const current = await this.usersService.findById(userId);
      return {
        success: false,
        message: 'Not enough coins',
        coins: current?.coins ?? user.coins,
      };
    }

    const updated = await this.usersService.findById(userId);
    return { success: true, coins: updated?.coins };
  }

  /**
   * Records a verified AdMob SSV callback. Called only after the signature has
   * been checked, so reaching here means Google vouched for the impression.
   */
  async recordAdmobReward(params: {
    customData: string;
    adUserId: string | null;
    transactionId: string;
    rewardAmount: number;
    adUnit: string | null;
  }) {
    try {
      await this.admobRepo.insert(params);
    } catch (e) {
      // Google retries callbacks; a repeat transaction id is expected.
      if (!this.isUniqueViolation(e)) throw e;
    }
  }

  /**
   * Claims the verified impression behind this reward id. Returns true when a
   * genuine, unconsumed callback was found and marked used.
   *
   * When ADMOB_SSV_ENFORCED is not 'true' a missing callback is allowed
   * through (still capped and deduplicated) so coins keep working until the
   * SSV callback URL is configured in the AdMob console.
   */
  private async consumeAdmobReward(
    userId: number,
    source: CoinSource,
    rewardId: string | null,
  ): Promise<boolean> {
    if (source !== 'rewarded_ad') return false;

    const reject = (why: string) => {
      if (this.ssvEnforced) throw new ForbiddenException(why);
      this.logger.warn(`${why} (user ${userId}) — allowed, SSV not enforced`);
      return false;
    };

    if (!rewardId) return reject('Rewarded credit without a reward id');

    const reward = await this.admobRepo.findOne({
      where: { customData: rewardId, consumed: false },
    });
    if (!reward) return reject('No verified ad impression for this reward id');
    if (reward.adUserId && reward.adUserId !== String(userId)) {
      return reject('Ad impression belongs to a different user');
    }

    // Conditional update: whichever request flips `consumed` first wins.
    const res = await this.admobRepo.update(
      { id: reward.id, consumed: false },
      { consumed: true },
    );
    if ((res.affected ?? 0) === 0) {
      return reject('Ad impression was already credited');
    }
    return true;
  }

  private async isAtDailyCap(
    userId: number,
    source: CoinSource,
  ): Promise<boolean> {
    const from = new Date();
    from.setHours(0, 0, 0, 0);
    const to = new Date(from);
    to.setDate(to.getDate() + 1);

    const used = await this.grantRepo.count({
      where: { userId, source, createdAt: Between(from, to) },
    });
    return used >= CoinsService.DAILY_CAP[source];
  }

  private isUniqueViolation(e: unknown): boolean {
    // Postgres unique_violation.
    return (e as { code?: string })?.code === '23505';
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
      message:
        newStreak > 1 ? `${newStreak} day streak! 🔥` : 'Streak started!',
    };
  }
}
