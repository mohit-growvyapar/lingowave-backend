import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { Chapter } from './chapter.entity';

@Entity('lessons')
export class Lesson {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  title!: string; // "Sentence Types"

  @Column({ nullable: true })
  titleHindi!: string; // "वाक्य के प्रकार"

  @Column({ nullable: true })
  description!: string;

  @Column({ default: 'lesson' })
  type!: string; // 'lesson' or 'quiz'

  @Column({ default: 0 })
  order!: number; // lesson number within chapter

  @Column({ default: 20 })
  xpReward!: number; // XP earned on completion

  @Column({ default: 0 })
  coinsReward!: number; // coins earned (mainly for quiz)

  @Column({ default: true })
  isActive!: boolean;

  @ManyToOne(() => Chapter, chapter => chapter.lessons)
  @JoinColumn({ name: 'chapterId' })
  chapter!: Chapter;

  @Column()
  chapterId!: number;

  @CreateDateColumn()
  createdAt!: Date;
}