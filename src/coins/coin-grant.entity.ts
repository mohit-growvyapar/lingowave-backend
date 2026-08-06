import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * One row per coin credit. Two jobs:
 *
 *  - Replay protection. `(source, rewardId)` is unique, so a client that
 *    re-sends the same rewarded-ad credit gets the insert rejected by the
 *    database rather than the balance topped up again.
 *  - A daily cap and an audit trail, so abuse is bounded and visible even for
 *    sources that carry no cryptographic proof.
 */
@Entity('coin_grants')
@Unique('UQ_coin_grant_source_reward', ['source', 'rewardId'])
@Index(['userId', 'source', 'createdAt'])
export class CoinGrant {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  userId!: number;

  /** Why the coins were granted: 'rewarded_ad', 'speaking_practice', 'legacy'. */
  @Column()
  source!: string;

  /**
   * Single-use id for this credit. For a rewarded ad it is the nonce the app
   * also handed to AdMob as server-side-verification `custom_data`. Null for
   * sources that have no per-event id.
   */
  @Column({ type: 'varchar', nullable: true })
  rewardId!: string | null;

  /** Amount actually credited — decided by the server, never by the client. */
  @Column()
  amount!: number;

  @CreateDateColumn()
  createdAt!: Date;
}
