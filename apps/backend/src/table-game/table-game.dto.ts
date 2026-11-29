import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class TableGameSettingsDto {
  @IsBoolean()
  isActive: boolean;

  @IsIn(['FREE_ITEM', 'PERCENT_OFF'])
  prizeType: 'FREE_ITEM' | 'PERCENT_OFF';

  @IsString()
  @MaxLength(80)
  prizeItemEn: string;

  @IsString()
  @MaxLength(80)
  prizeItemAr: string;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(100)
  prizePercent: number | null;

  @IsInt()
  @Min(1)
  @Max(100)
  prizesPerDay: number;

  @IsString()
  @MaxLength(80)
  championPerkEn: string;

  @IsString()
  @MaxLength(80)
  championPerkAr: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  floors: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(500)
  tables: number | null;

  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2100)
  yearOpened: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  chairColour: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  staffColour: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  signatureDishId: string | null;
}

export class TableGameTemplatesDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  keys: string[];
}

export class TableGameQuestionDto {
  @IsString()
  @MaxLength(200)
  text: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  choices: string[];

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3)
  correctIndex: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateTableGameQuestionDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  text?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  choices?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3)
  correctIndex?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReviewTableGameQuestionDto {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class CreateTableGameGroupDto {
  @IsString()
  @MaxLength(20)
  tableLabel: string;

  @IsString()
  @MaxLength(24)
  name: string;
}

export class TableGameScanDto {
  @IsString()
  @MaxLength(200)
  code: string;
}
