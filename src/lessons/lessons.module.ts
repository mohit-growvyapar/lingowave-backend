import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Chapter } from './chapter.entity';
import { Lesson } from './lesson.entity';
import { UserProgress } from './user-progress.entity';
import { SpeakingProgress } from './speaking-progress.entity';
import { LessonsService } from './lessons.service';
import { LessonsController } from './lessons.controller';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Chapter, Lesson, UserProgress, SpeakingProgress]),
    UsersModule,
  ],
  providers: [LessonsService],
  controllers: [LessonsController],
})
export class LessonsModule {}