-- AlterTable
ALTER TABLE "OrderPreview" ADD COLUMN     "group_id" UUID,
ADD COLUMN     "participants" JSONB,
ADD COLUMN     "reviewed" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "cart_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "GroupMeal" (
    "id" UUID NOT NULL,
    "organizer_id" UUID NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "invite" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "ordered" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupMeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupMember" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "seat" INTEGER NOT NULL,

    CONSTRAINT "GroupMember_pkey" PRIMARY KEY ("group_id","user_id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "dish_id" TEXT NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("group_id","user_id","dish_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupMeal_invite_key" ON "GroupMeal"("invite");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMeal_id_organizer_id_key" ON "GroupMeal"("id", "organizer_id");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMeal_id_restaurant_id_key" ON "GroupMeal"("id", "restaurant_id");

-- CreateIndex
CREATE INDEX "GroupMember_user_id_idx" ON "GroupMember"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "GroupMember_group_id_seat_key" ON "GroupMember"("group_id", "seat");

-- AddForeignKey
ALTER TABLE "OrderPreview" ADD CONSTRAINT "OrderPreview_group_id_user_id_fkey" FOREIGN KEY ("group_id", "user_id") REFERENCES "GroupMeal"("id", "organizer_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMeal" ADD CONSTRAINT "GroupMeal_organizer_id_fkey" FOREIGN KEY ("organizer_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMeal" ADD CONSTRAINT "GroupMeal_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "Restaurant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "GroupMeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupMember" ADD CONSTRAINT "GroupMember_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_group_id_user_id_fkey" FOREIGN KEY ("group_id", "user_id") REFERENCES "GroupMember"("group_id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_group_id_restaurant_id_fkey" FOREIGN KEY ("group_id", "restaurant_id") REFERENCES "GroupMeal"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_dish_id_restaurant_id_fkey" FOREIGN KEY ("dish_id", "restaurant_id") REFERENCES "Dish"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE "Contribution" ADD CHECK (quantity BETWEEN 1 AND 12);
ALTER TABLE "GroupMember" ADD CHECK (seat BETWEEN 1 AND 8);
ALTER TABLE "GroupMeal" ADD CHECK (revision >= 0);
ALTER TABLE "OrderPreview" ADD CHECK (
  (group_id IS NULL AND cart_id IS NOT NULL AND participants IS NULL AND NOT reviewed)
  OR (group_id IS NOT NULL AND cart_id IS NULL AND participants IS NOT NULL)
);
