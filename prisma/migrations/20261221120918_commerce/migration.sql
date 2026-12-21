BEGIN;
-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED');

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Cart" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "restaurant_id" TEXT,
    "constraints" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "Cart_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CartItem" (
    "cart_id" UUID NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "dish_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("cart_id","dish_id")
);

-- CreateTable
CREATE TABLE "OrderPreview" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "cart_id" UUID NOT NULL,
    "cart_revision" INTEGER NOT NULL,
    "profile_revision" INTEGER NOT NULL,
    "quote" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),

    CONSTRAINT "OrderPreview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "confirmation_id" UUID NOT NULL,
    "restaurant_id" TEXT NOT NULL,
    "restaurant_name" TEXT NOT NULL,
    "delivery" JSONB NOT NULL,
    "total_paise" INTEGER NOT NULL,
    "eta_minutes" INTEGER NOT NULL,
    "high_value_ack" BOOLEAN NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PLACED',
    "created_at" TIMESTAMP(3) NOT NULL,
    "next_at" TIMESTAMP(3),
    "step_ms" INTEGER NOT NULL,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "order_id" UUID NOT NULL,
    "dish_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_paise" INTEGER NOT NULL,
    "line_total_paise" INTEGER NOT NULL,
    "details" JSONB NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("order_id","dish_id")
);

-- CreateTable
CREATE TABLE "OrderEvent" (
    "order_id" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderEvent_pkey" PRIMARY KEY ("order_id","status")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cart_user_id_key" ON "Cart"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Cart_id_restaurant_id_key" ON "Cart"("id", "restaurant_id");

-- CreateIndex
CREATE UNIQUE INDEX "Cart_id_user_id_key" ON "Cart"("id", "user_id");

-- CreateIndex
CREATE INDEX "OrderPreview_cart_id_idx" ON "OrderPreview"("cart_id");

-- CreateIndex
CREATE UNIQUE INDEX "OrderPreview_id_user_id_key" ON "OrderPreview"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Order_confirmation_id_key" ON "Order"("confirmation_id");

-- CreateIndex
CREATE INDEX "Order_user_id_created_at_idx" ON "Order"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "Order_next_at_idx" ON "Order"("next_at");

-- CreateIndex
CREATE UNIQUE INDEX "Order_confirmation_id_user_id_key" ON "Order"("confirmation_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Dish_id_restaurant_id_key" ON "Dish"("id", "restaurant_id");

-- AddForeignKey
ALTER TABLE "Cart" ADD CONSTRAINT "Cart_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_cart_id_restaurant_id_fkey" FOREIGN KEY ("cart_id", "restaurant_id") REFERENCES "Cart"("id", "restaurant_id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_dish_id_restaurant_id_fkey" FOREIGN KEY ("dish_id", "restaurant_id") REFERENCES "Dish"("id", "restaurant_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OrderPreview" ADD CONSTRAINT "OrderPreview_cart_id_user_id_fkey" FOREIGN KEY ("cart_id", "user_id") REFERENCES "Cart"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_confirmation_id_user_id_fkey" FOREIGN KEY ("confirmation_id", "user_id") REFERENCES "OrderPreview"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderEvent" ADD CONSTRAINT "OrderEvent_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Even a profile edit followed by a reversal invalidates outstanding quotes.
CREATE FUNCTION version_profile() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN
    NEW.revision := OLD.revision + 1;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER version_profile BEFORE UPDATE ON "Profile"
  FOR EACH ROW EXECUTE FUNCTION version_profile();

ALTER TABLE "CartItem" ADD CHECK (quantity BETWEEN 1 AND 99);
ALTER TABLE "Cart" ADD CHECK (revision >= 0 AND jsonb_typeof(constraints) = 'object');
ALTER TABLE "OrderPreview" ADD CHECK (consumed_at IS NULL OR consumed_at < expires_at);
ALTER TABLE "OrderItem" ADD CHECK (
  quantity BETWEEN 1 AND 99 AND unit_price_paise > 0
  AND line_total_paise = quantity::bigint * unit_price_paise
);
ALTER TABLE "Order" ADD CHECK (
  total_paise > 0 AND eta_minutes >= 0 AND step_ms > 0
  AND (total_paise <= 200000 OR high_value_ack)
  AND ((status IN ('DELIVERED', 'CANCELLED')) = (next_at IS NULL))
);

-- Snapshot lines never follow subsequent menu edits.
CREATE FUNCTION immutable_purchase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Purchase snapshots are immutable';
END;
$$;
CREATE TRIGGER freeze_line BEFORE UPDATE OR DELETE ON "OrderItem"
  FOR EACH ROW EXECUTE FUNCTION immutable_purchase();

CREATE FUNCTION guard_order_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'status' - 'next_at') <> (to_jsonb(OLD) - 'status' - 'next_at')
    OR NOT (
      (OLD.status = 'PLACED' AND NEW.status IN ('ACCEPTED','CANCELLED')) OR
      (OLD.status = 'ACCEPTED' AND NEW.status IN ('PREPARING','CANCELLED')) OR
      (OLD.status = 'PREPARING' AND NEW.status = 'OUT_FOR_DELIVERY') OR
      (OLD.status = 'OUT_FOR_DELIVERY' AND NEW.status = 'DELIVERED')
    ) THEN
      RAISE EXCEPTION 'Invalid order update';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER order_transition BEFORE UPDATE ON "Order"
  FOR EACH ROW EXECUTE FUNCTION guard_order_transition();
COMMIT;
