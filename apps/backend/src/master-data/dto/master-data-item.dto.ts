import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const MAX_SORT_ORDER = 100_000;
export const FOOD_CATEGORY_KINDS = ['CUISINE', 'DISH', 'PLACE'] as const;

export class CreateMasterDataItemDto {
  @IsString()
  @MaxLength(200)
  nameEn: string;

  @IsString()
  @MaxLength(200)
  nameAr: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SORT_ORDER)
  sortOrder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  icon?: string;
}

export class UpdateMasterDataItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  nameAr?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SORT_ORDER)
  sortOrder?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  icon?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}


// Food categories also have the Home cuisine circle: a photo (wins over the
// emoji) and whether the circle shows at all.
export class FoodCategoryDto extends CreateMasterDataItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  photoUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;

  @IsOptional()
  @IsIn(FOOD_CATEGORY_KINDS)
  kind?: (typeof FOOD_CATEGORY_KINDS)[number];
}

export class UpdateFoodCategoryDto extends UpdateMasterDataItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  photoUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;

  @IsOptional()
  @IsIn(FOOD_CATEGORY_KINDS)
  kind?: (typeof FOOD_CATEGORY_KINDS)[number];
}
