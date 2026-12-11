import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';

export const ANALYTICS_EVENT_NAMES = ['app_open', 'screen_view'] as const;

export class AnalyticsEventDto {
  @ApiProperty({ enum: ANALYTICS_EVENT_NAMES })
  @IsIn(ANALYTICS_EVENT_NAMES as unknown as string[])
  name!: (typeof ANALYTICS_EVENT_NAMES)[number];

  @ApiPropertyOptional({ description: 'screen_view: the screen name (letters and digits)' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z][A-Za-z0-9_]*$/)
  screen?: string;

  @ApiPropertyOptional({ description: 'When it happened on the phone (default: now)' })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}

export class AnalyticsBatchDto {
  @ApiProperty({ description: 'An anonymous id the app keeps per install' })
  @IsUUID()
  installId!: string;

  @ApiProperty({ type: [AnalyticsEventDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AnalyticsEventDto)
  events!: AnalyticsEventDto[];
}
