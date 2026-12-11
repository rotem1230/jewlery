import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

/** Why a picture does not match the design (the client's images §3). */
export class ReportAiJobDto {
  @ApiProperty({ description: 'What in the picture does not match the design', maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

export class ListAiJobsQueryDto {
  @ApiProperty({ description: 'The design whose pictures to list' })
  @IsUUID()
  designId!: string;
}

export class CreateAiInspirationDto {
  @ApiPropertyOptional({ description: 'Design id to associate the generated inspiration with' })
  @IsOptional()
  @IsUUID()
  designId?: string;

  @ApiProperty({ description: 'Natural-language prompt describing the desired inspiration image' })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  prompt!: string;
}
