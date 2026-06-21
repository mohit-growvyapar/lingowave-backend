import { IsInt, Max, Min } from 'class-validator';

export class AmountDto {
  // Positive, bounded amount. Stops negative/overflow abuse of coin endpoints.
  @IsInt()
  @Min(1)
  @Max(1000)
  amount!: number;
}
