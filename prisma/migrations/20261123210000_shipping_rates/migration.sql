-- Delivery charge by zone and parcel weight.
-- Existing orders keep shippingFee 0 (their totals do not change).

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `shippingFee` DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `shippingZone` VARCHAR(191) NULL,
    ADD COLUMN `shippingWeight` INTEGER NULL;

-- CreateTable
CREATE TABLE `shipping_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `westFirstKg` DECIMAL(10, 2) NOT NULL DEFAULT 8.00,
    `westExtraKg` DECIMAL(10, 2) NOT NULL DEFAULT 3.00,
    `eastFirstKg` DECIMAL(10, 2) NOT NULL DEFAULT 15.00,
    `eastExtraKg` DECIMAL(10, 2) NOT NULL DEFAULT 8.00,
    `freeShippingMin` DECIMAL(10, 2) NULL,
    `packagingGrams` INTEGER NOT NULL DEFAULT 100,
    `jerseyGrams` INTEGER NOT NULL DEFAULT 250,
    `pantsGrams` INTEGER NOT NULL DEFAULT 300,
    `socksGrams` INTEGER NOT NULL DEFAULT 100,
    `accessoryGrams` INTEGER NOT NULL DEFAULT 150,
    `customJerseyGrams` INTEGER NOT NULL DEFAULT 250,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Starting rates (examples: replace them with your courier's rate card in Office > Settings).
INSERT INTO `shipping_settings` (`id`, `updatedAt`) VALUES (1, CURRENT_TIMESTAMP(3));
