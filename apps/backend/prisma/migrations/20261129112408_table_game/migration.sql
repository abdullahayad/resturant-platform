-- CreateEnum
CREATE TYPE "TableGamePrizeType" AS ENUM ('FREE_ITEM', 'PERCENT_OFF');

-- CreateEnum
CREATE TYPE "TableGameQuestionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "table_game_settings" (
    "restaurantId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "prizeType" "TableGamePrizeType" NOT NULL DEFAULT 'FREE_ITEM',
    "prizeItemEn" TEXT NOT NULL DEFAULT '',
    "prizeItemAr" TEXT NOT NULL DEFAULT '',
    "prizePercent" INTEGER,
    "prizesPerDay" INTEGER NOT NULL DEFAULT 3,
    "championPerkEn" TEXT NOT NULL DEFAULT '',
    "championPerkAr" TEXT NOT NULL DEFAULT '',
    "selectedTemplates" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "floors" INTEGER,
    "tables" INTEGER,
    "yearOpened" INTEGER,
    "chairColour" TEXT,
    "staffColour" TEXT,
    "signatureDishId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "table_game_settings_pkey" PRIMARY KEY ("restaurantId")
);

-- CreateTable
CREATE TABLE "table_game_questions" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "choices" TEXT[],
    "correctIndex" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "status" "TableGameQuestionStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "table_game_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_game_groups" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "tableLabel" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "gameDate" TEXT NOT NULL,
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "table_game_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "table_game_players" (
    "groupId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "table_game_players_pkey" PRIMARY KEY ("groupId","customerId")
);

-- CreateIndex
CREATE INDEX "table_game_questions_restaurantId_idx" ON "table_game_questions"("restaurantId");

-- CreateIndex
CREATE INDEX "table_game_questions_status_createdAt_idx" ON "table_game_questions"("status", "createdAt");

-- CreateIndex
CREATE INDEX "table_game_groups_restaurantId_gameDate_idx" ON "table_game_groups"("restaurantId", "gameDate");

-- CreateIndex
CREATE INDEX "table_game_players_customerId_idx" ON "table_game_players"("customerId");

-- AddForeignKey
ALTER TABLE "table_game_settings" ADD CONSTRAINT "table_game_settings_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_game_questions" ADD CONSTRAINT "table_game_questions_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_game_groups" ADD CONSTRAINT "table_game_groups_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_game_players" ADD CONSTRAINT "table_game_players_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "table_game_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "table_game_players" ADD CONSTRAINT "table_game_players_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The partner app's "Table Game" section. Off by default until the customer
-- game launches; switched on per restaurant (or for everyone) from the admin
-- Feature Flags page.
INSERT INTO "feature_flags" ("id", "key", "labelEn", "defaultEnabled", "updatedAt")
SELECT gen_random_uuid()::text, 'tableGame', 'Table Game (restaurant setup and Group Scan)', false, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "feature_flags" WHERE "key" = 'tableGame');
