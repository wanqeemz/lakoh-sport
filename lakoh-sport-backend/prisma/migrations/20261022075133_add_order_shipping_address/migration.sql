-- AlterTable
ALTER TABLE `orders` ADD COLUMN `shippingAddress` TEXT NULL,
    ADD COLUMN `shippingCity` VARCHAR(191) NULL,
    ADD COLUMN `shippingPostcode` VARCHAR(191) NULL,
    ADD COLUMN `shippingState` VARCHAR(191) NULL;
