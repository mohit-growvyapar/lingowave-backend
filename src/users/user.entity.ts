import {
    Entity, PrimaryGeneratedColumn, Column,
    CreateDateColumn, UpdateDateColumn
} from 'typeorm';

@Entity('users')
export class User {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column({ unique: true })
    email!: string;

    @Column()
    password!: string;

    @Column({ nullable: true })
    name!: string;

    @Column({ default: 0 })
    coins!: number;

    @Column({ default: 0 })
    streakDays!: number;

    @Column({ nullable: true })
    lastActiveDate!: Date;

    @Column({ default: false })
    isPremium!: boolean;

    @Column({ default: 0 })
    xp!: number;

    @Column({ default: 1 })
    level!: number;

    @CreateDateColumn()
    createdAt!: Date;

    @UpdateDateColumn()
    updatedAt!: Date;

    @Column({ nullable: true })
    resetCode!: string;

    @Column({ nullable: true })
    resetCodeExpiry!: Date;
}