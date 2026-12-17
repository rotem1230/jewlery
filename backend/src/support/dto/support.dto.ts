import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

/** On one line: a line break in a name could pass for another line of the mail. */
const oneLine = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateSupportRequestDto {
  @ApiProperty({ example: 'דנה לוי' })
  @Transform(oneLine)
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiProperty({ example: '+972501234567' })
  @Transform(trimmed)
  @IsString()
  @Matches(/^\+?[0-9][0-9 -]{6,18}$/, { message: 'phone must be a phone number' })
  phone!: string;

  @ApiProperty({ example: 'dana@example.com' })
  @Transform(trimmed)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ description: 'What the request is about' })
  @Transform(trimmed)
  @IsString()
  @Length(2, 4000)
  message!: string;
}
