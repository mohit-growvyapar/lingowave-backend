import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoinsService } from './coins.service';
import { CoinsController } from './coins.controller';
import { AdmobSsvService } from './admob-ssv.service';
import { CoinGrant } from './coin-grant.entity';
import { AdmobReward } from './admob-reward.entity';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CoinGrant, AdmobReward]),
    UsersModule,
    NotificationsModule,
  ],
  providers: [CoinsService, AdmobSsvService],
  controllers: [CoinsController],
})
export class CoinsModule {}
