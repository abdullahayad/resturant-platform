-- AlterTable
ALTER TABLE "chef_table_bookings" ADD COLUMN     "restaurantNote" TEXT;

-- AlterTable
ALTER TABLE "restaurant_events" ADD COLUMN     "deletedAt" TIMESTAMP(3);
