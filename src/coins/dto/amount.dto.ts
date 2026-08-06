import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

/** Coin sources the client may claim. The server, not the client, decides what
 *  each one is worth — see CoinsService.REWARDS. */
export const COIN_SOURCES = [
  'rewarded_ad',
  'speaking_practice',
  'legacy',
] as const;

export class AddCoinsDto {
  /**
   * What the client thinks it earned. Kept only for older app builds and as an
   * upper bound; the credited amount comes from the server's own table.
   */
  @IsInt()
  @Min(1)
  @Max(1000)
  amount!: number;

  /**
   * Defaults to 'legacy' so app versions released before attribution existed
   * keep working — they are capped and rate limited like everything else.
   */
  @IsOptional()
  @IsIn(COIN_SOURCES)
  source?: (typeof COIN_SOURCES)[number];

  /**
   * Single-use id for this credit. For a rewarded ad it is the nonce the app
   * gave AdMob as server-side-verification `custom_data`, which is what lets us
   * match the request to Google's signed callback.
   */
  @IsOptional()
  @IsString()
  @Length(8, 128)
  rewardId?: string;

  /** What AdMob told the client it paid out, for cross-checking the callback. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  adRewardAmount?: number;
}

/** Deduct still takes a plain bounded amount. */
export class AmountDto {
  @IsInt()
  @Min(1)
  @Max(1000)
  amount!: number;
}
