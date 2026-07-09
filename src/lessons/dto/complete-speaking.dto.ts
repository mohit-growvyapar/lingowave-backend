import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class CompleteSpeakingDto {
  @IsInt()
  @Min(1)
  chapterId!: number;

  @IsInt()
  @Min(1)
  lessonId!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  score?: number;
}
