import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DesignStatus, FeasibilityStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateDesignDto {
  @ApiProperty({ description: 'ItemType id (RING|NECKLACE|BRACELET|EARRINGS)' })
  @IsUUID()
  itemTypeId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ description: 'Atelier region filter for jeweler discovery' })
  @IsOptional()
  @IsUUID()
  preferredRegionId?: string;

  @ApiPropertyOptional({ description: 'Design parameters JSON, validated against ItemTypeConfig.parametersSchema' })
  @IsOptional()
  parameters?: Record<string, unknown>;
}

export class QueryDesignsDto {
  @ApiPropertyOptional({ enum: DesignStatus })
  @IsOptional()
  @IsEnum(DesignStatus)
  status?: DesignStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  itemTypeId?: string;

  @ApiPropertyOptional({ description: 'true: finished designs only; false: those not finished' })
  @IsOptional()
  // The raw query text: implicit conversion would turn "false" into true.
  @Transform(({ obj, key }) => {
    const raw = (obj as Record<string, unknown>)[key];
    return raw === 'true' ? true : raw === 'false' ? false : raw;
  })
  @IsBoolean()
  finished?: boolean;

  @ApiPropertyOptional({ enum: ['newest', 'oldest', 'updated', 'title'], default: 'newest' })
  @IsOptional()
  @IsString()
  sort?: 'newest' | 'oldest' | 'updated' | 'title';

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;
}

export class UpdateDesignDto {
  @ApiProperty({ description: 'Current known version, used for optimistic concurrency' })
  @IsInt()
  @Min(1)
  version!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  parameters?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  jewelerNotes?: string;

  @ApiPropertyOptional({ nullable: true, description: 'Chosen rendering for targeted jewelers. Null withdraws sharing.' })
  @IsOptional()
  @IsUUID()
  jewelerVisualizationId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  preferredRegionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  thumbnailUploadId?: string;
}

export class TransitionDesignDto {
  @ApiProperty({ enum: DesignStatus })
  @IsEnum(DesignStatus)
  toStatus!: DesignStatus;

  /** Publishing: the gallery licence accepted for this design (the client's QA 03.01, message 09.18). */
  @ApiPropertyOptional({ description: 'Publishing only: the gallery licence accepted, each time' })
  @IsOptional()
  @IsBoolean()
  acceptGalleryLicense?: boolean;
}

/** Support unlocking fields a designer locked (PRD 5.3); the reason is kept in the audit log. */
export class AdminUnlockDesignDto {
  @ApiProperty({ type: [String], description: 'Locked parameter paths to unlock, e.g. ["metal"]' })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @ArrayMaxSize(50)
  @MaxLength(100, { each: true })
  fields!: string[];

  @ApiProperty({ description: 'Why support unlocked them (kept in the audit log)' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

/** The designer opens fields of their own design that were locked (an older studio offered a size lock). */
export class UnlockDesignDto {
  @ApiProperty({ type: [String], description: 'Locked parameter paths to open, e.g. ["size"]' })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @ArrayMaxSize(50)
  @MaxLength(100, { each: true })
  fields!: string[];
}

export class LockDesignDto {
  @ApiProperty({ type: [String], description: 'Parameter paths to lock, e.g. ["size","metal"]' })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  @ArrayMaxSize(50)
  @MaxLength(100, { each: true })
  fields!: string[];

  @ApiProperty({ description: 'Must be true to confirm the (irreversible-by-designer) lock action' })
  @Equals(true)
  confirm!: boolean;
}

export class AdminFeasibilityDto {
  @ApiProperty({ enum: [FeasibilityStatus.APPROVED, FeasibilityStatus.REJECTED] })
  @IsEnum(FeasibilityStatus)
  status!: FeasibilityStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
