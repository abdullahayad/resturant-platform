-- Home cuisine circles: an admin-chosen photo (wins over the emoji) and
-- whether the circle shows on the customer app's Home.
ALTER TABLE "food_categories" ADD COLUMN "photoUrl" TEXT,
ADD COLUMN "showOnHome" BOOLEAN NOT NULL DEFAULT true;
