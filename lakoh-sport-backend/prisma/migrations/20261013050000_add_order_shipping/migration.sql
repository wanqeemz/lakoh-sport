-- Add shipping management fields to orders.
ALTER TABLE `orders`
    ADD COLUMN `courierName` VARCHAR(191) NULL,
    ADD COLUMN `deliveredAt` DATETIME(3) NULL,
    ADD COLUMN `shippedAt` DATETIME(3) NULL,
    ADD COLUMN `shippingStatus` ENUM('NOT_SHIPPED', 'READY_TO_SHIP', 'SHIPPED', 'DELIVERED') NOT NULL DEFAULT 'NOT_SHIPPED',
    ADD COLUMN `trackingNumber` VARCHAR(191) NULL;

-- Align the provider default with the current Prisma schema.
ALTER TABLE `payments`
    MODIFY `provider` VARCHAR(191) NOT NULL DEFAULT 'MANUAL_BANK_TRANSFER';

-- Index shipping status for filtering orders.
CREATE INDEX `orders_shippingStatus_idx` ON `orders`(`shippingStatus`);
