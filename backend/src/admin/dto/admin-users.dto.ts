import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole, UserStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class AdminUsersQueryDto {
  @ApiPropertyOptional({ description: 'Part of the e-mail or the name' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

export class SuspendUserDto {
  @ApiProperty({ description: 'Told to the user (message 09.45)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

export class GiftRendersDto {
  @ApiProperty({ minimum: 1, maximum: 500 })
  @IsInt()
  @Min(1)
  @Max(500)
  amount!: number;

  @ApiPropertyOptional({ description: 'Why (kept in the ledger)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class ReviewChatReportDto {
  @ApiPropertyOptional({ description: 'Also suspend the reported user' })
  @IsOptional()
  @IsBoolean()
  suspendReported?: boolean;

  @ApiPropertyOptional({ description: 'The suspension reason (default: the report)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
