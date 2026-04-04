import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, OneToMany } from 'typeorm';

@Entity('chapters')
export class Chapter {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  title!: string;

  @Column({ nullable: true })
  titleHindi!: string;

  @Column({ nullable: true })
  description!: string;

  @Column({ default: 1 })
  order!: number;

  @Column({ default: 0 })
  xpReward!: number;

  @Column({ default: true })
  isActive!: boolean;

  @OneToMany('Lesson', 'chapter')
  lessons!: any[];

  @CreateDateColumn()
  createdAt!: Date;
  
}