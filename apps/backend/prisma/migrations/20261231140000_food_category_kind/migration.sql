-- Cuisine / dish / place sections for the customer app's "See all" sheet.
CREATE TYPE "FoodCategoryKind" AS ENUM ('CUISINE', 'DISH', 'PLACE');
ALTER TABLE "food_categories" ADD COLUMN "kind" "FoodCategoryKind" NOT NULL DEFAULT 'CUISINE';

-- Sort the categories that already exist (the admin can change any of them).
UPDATE "food_categories" SET "kind" = 'DISH' WHERE lower(trim("nameEn")) IN
  ('shawarma', 'burger', 'pizza', 'kebab', 'rice and meat', 'quzi', 'masgouf', 'dolma', 'desserts', 'drinks', 'falafel');
UPDATE "food_categories" SET "kind" = 'PLACE' WHERE lower(trim("nameEn")) IN
  ('food truck', 'food stall', 'stall', 'truck');
