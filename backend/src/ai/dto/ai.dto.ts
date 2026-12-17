import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

/** What a creation makes: see AiService.createInspiration. */
export const AI_JOB_KINDS = ['DESIGN', 'WORN', 'ELEMENT', 'EDIT'] as const;
export type AiJobKind = (typeof AI_JOB_KINDS)[number];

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

  @ApiPropertyOptional({ enum: ['true'], description: 'true: also the pictures of the designer wearing it' })
  @IsOptional()
  @IsIn(['true'])
  worn?: string;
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

  @ApiPropertyOptional({
    enum: AI_JOB_KINDS,
    default: 'DESIGN',
    description: 'DESIGN: a picture of the design. WORN: the design on the designer photo. ELEMENT: the silhouette of a personal element (result.outline). EDIT: a design read from a picture (result.parameters).',
  })
  @IsOptional()
  @IsIn(AI_JOB_KINDS)
  kind?: AiJobKind;

  @ApiPropertyOptional({ description: 'DESIGN: the inspiration picture to work from, if any. WORN: the photo of the designer (deleted once the job ends). EDIT: the picture to read. An upload of the caller.' })
  @IsOptional()
  @IsUUID()
  photoUploadId?: string;

  @ApiPropertyOptional({ description: 'WORN: the designer agreed to sending this photo to the AI provider (recorded with the job)' })
  @IsOptional()
  // As it was sent: implicit conversion would turn any text, "false" too, into an agreement.
  @Transform(({ obj }: { obj: Record<string, unknown> }) => obj.photoConsent)
  @Equals(true)
  photoConsent?: true;
}
