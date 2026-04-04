import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { User } from '../users/user.entity';
import { Lesson } from './lesson.entity';
import { Chapter } from './chapter.entity';

@Entity('user_progress')
export class UserProgress {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  userId!: number;

  @Column()
  lessonId!: number;

  @Column()
  chapterId!: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user!: User;

  @ManyToOne(() => Lesson)
  @JoinColumn({ name: 'lessonId' })
  lesson!: Lesson;

  @ManyToOne(() => Chapter)
  @JoinColumn({ name: 'chapterId' })
  chapter!: Chapter;

  @Column({ default: false })
  completed!: boolean;

  @Column({ default: 0 })
  score!: number; // 0-100 for quiz, 100 for lesson

  @Column({ default: 0 })
  xpEarned!: number;

  @Column({ default: 0 })
  coinsEarned!: number;

  @Column({ default: 0 })
  timesAttempted!: number;

  @CreateDateColumn()
  completedAt!: Date;
}