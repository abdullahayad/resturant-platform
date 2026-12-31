-- New "Places" circles for the customer app's See all sheet. Skipped if a
-- category with the same English name already exists; placed after the
-- current ones so the Home row order doesn't change.
INSERT INTO "food_categories" ("id", "nameEn", "nameAr", "icon", "kind", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, v."nameEn", v."nameAr", v."icon", 'PLACE'::"FoodCategoryKind",
       (SELECT COALESCE(MAX("sortOrder"), 0) FROM "food_categories") + v.n, now()
FROM (VALUES
  (1, 'Café', 'كافيه', '☕'),
  (2, 'Juice bar', 'محل عصائر', '🥤'),
  (3, 'Coffee cart', 'عربة قهوة', '🛺'),
  (4, 'Tea stand', 'جايخانة', '🫖'),
  (5, 'Bakery', 'فرن ومعجنات', '🥖'),
  (6, 'Ice cream', 'آيس كريم', '🍦')
) AS v(n, "nameEn", "nameAr", "icon")
WHERE NOT EXISTS (
  SELECT 1 FROM "food_categories" f WHERE lower(trim(f."nameEn")) = lower(v."nameEn")
);
