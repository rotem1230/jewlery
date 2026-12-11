import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentPageStatus } from '@prisma/client';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateContentPageDto {
  @ApiProperty({ example: 'faq' })
  @IsString()
  @MinLength(1)
  slug!: string;

  @ApiPropertyOptional({ example: 'he', default: 'he' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  locale?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  @ApiProperty({ description: 'Structured content blocks (JSON)' })
  @IsDefined()
  body!: unknown;

  @ApiPropertyOptional({ description: 'The terms: every user accepts this version again (else they are only told)' })
  @IsOptional()
  @IsBoolean()
  requiresAcceptance?: boolean;

  @ApiPropertyOptional({ description: 'What changed, in short (shown with the new version)' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  changeSummary?: string;
}

export class UpdateContentPageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ description: 'Structured content blocks (JSON)' })
  @IsOptional()
  body?: unknown;

  @ApiPropertyOptional({ enum: ContentPageStatus })
  @IsOptional()
  @IsEnum(ContentPageStatus)
  status?: ContentPageStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresAcceptance?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  changeSummary?: string;
}
