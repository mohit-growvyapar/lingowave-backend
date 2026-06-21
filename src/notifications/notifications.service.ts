import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';
import { UsersService } from '../users/users.service';

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);
  private enabled = false;

  constructor(
    private configService: ConfigService,
    private usersService: UsersService,
  ) {}

  onModuleInit() {
    if (admin.apps.length) {
      this.enabled = true;
      return;
    }

    const raw = this.configService.get<string>('FIREBASE_SERVICE_ACCOUNT');
    if (!raw) {
      this.logger.warn(
        'FIREBASE_SERVICE_ACCOUNT not set — push notifications are disabled.',
      );
      return;
    }

    try {
      // Accept either raw JSON or base64-encoded JSON (Railway-friendly).
      const json = raw.trim().startsWith('{')
        ? raw
        : Buffer.from(raw, 'base64').toString('utf8');
      const serviceAccount = JSON.parse(json);

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      this.enabled = true;
      this.logger.log('Firebase Admin initialized — push notifications enabled.');
    } catch (err) {
      this.logger.error(
        `Failed to initialize Firebase Admin: ${(err as Error).message}`,
      );
    }
  }

  /**
   * Send a push notification to a single user by their stored FCM token.
   * Fails soft: returns false instead of throwing when push is unavailable.
   */
  async sendToUser(
    userId: number,
    title: string,
    body: string,
    data?: Record<string, string>,
  ): Promise<boolean> {
    if (!this.enabled) return false;

    const user = await this.usersService.findById(userId);
    if (!user?.fcmToken) {
      this.logger.debug(`User ${userId} has no FCM token — skipping push.`);
      return false;
    }

    try {
      await admin.messaging().send({
        token: user.fcmToken,
        notification: { title, body },
        data,
      });
      return true;
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Token is dead/unregistered — clear it so we stop trying.
      if (
        code === 'messaging/registration-token-not-registered' ||
        code === 'messaging/invalid-registration-token'
      ) {
        await this.usersService.update(userId, { fcmToken: undefined });
        this.logger.debug(`Cleared stale FCM token for user ${userId}.`);
      } else {
        this.logger.error(
          `Push to user ${userId} failed: ${(err as Error).message}`,
        );
      }
      return false;
    }
  }
}
