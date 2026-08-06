import { Module } from '@nestjs/common';
import { RevenueCatService } from './revenuecat.service';
import { SubscriptionsController } from './subscriptions.controller';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule],
  providers: [RevenueCatService],
  controllers: [SubscriptionsController],
  exports: [RevenueCatService],
})
export class SubscriptionsModule {}
