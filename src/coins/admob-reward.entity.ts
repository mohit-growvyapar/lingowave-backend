import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * A rewarded-ad impression that Google itself told us about, via the AdMob
 * server-side verification (SSV) callback, with the signature verified.
 *
 * This is the only trustworthy evidence that an ad was really watched. The app
 * cannot forge one: it never talks to this table, and the callback arrives
 * directly from Google signed with their ECDSA key.
 */
@Entity('admob_rewards')
@Unique('UQ_admob_reward_transaction', ['transactionId'])
export class AdmobReward {
  @PrimaryGeneratedColumn()
  id!: number;

  /** SSV `custom_data` — the nonce the app generated for this impression. */
  @Index()
  @Column()
  customData!: string;

  /** SSV `user_id` — our numeric user id, as set by the app before showing. */
  @Column({ type: 'varchar', nullable: true })
  adUserId!: string | null;

  /** Google's unique id for the impression; makes the callback idempotent. */
  @Column()
  transactionId!: string;

  @Column({ default: 0 })
  rewardAmount!: number;

  @Column({ type: 'varchar', nullable: true })
  adUnit!: string | null;

  /** Set once these coins have been credited, so one view pays out once. */
  @Column({ default: false })
  consumed!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
