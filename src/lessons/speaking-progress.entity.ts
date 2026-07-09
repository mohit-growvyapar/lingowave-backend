import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { User } from '../users/user.entity';

// Speaking-practice completion per lesson. Deliberately NO FK to the
// lessons/chapters tables: the app's lesson ids are authored client-side and
// may not exist as rows here (completeLesson creates placeholders for quiz
// progress, but speaking progress shouldn't depend on that).
@Entity('speaking_progress')
@Index(['userId', 'chapterId', 'lessonId'], { unique: true })
export class SpeakingProgress {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  userId!: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column()
  chapterId!: number;

  @Column()
  lessonId!: number;

  @Column({ default: true })
  completed!: boolean;

  @Column({ default: 0 })
  bestScore!: number; // 0-100 similarity percent, best attempt

  @Column({ default: 0 })
  timesPracticed!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
