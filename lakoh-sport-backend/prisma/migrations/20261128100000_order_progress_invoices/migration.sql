-- Order progress (Ready to Ship time), invoices and the company details printed on them.
ALTER TABLE `orders` ADD COLUMN `readyToShipAt` DATETIME(3) NULL;

-- Orders already packed / sent: use their last update as the Ready to Ship time.
UPDATE `orders` SET `readyToShipAt` = COALESCE(`shippedAt`, `updatedAt`) WHERE `shippingStatus` <> 'NOT_SHIPPED';

CREATE TABLE `invoices` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(30) NOT NULL,
    `orderId` INTEGER NOT NULL,
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `company` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `invoices_number_key`(`number`),
    UNIQUE INDEX `invoices_orderId_key`(`orderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;

ALTER TABLE `invoices` ADD CONSTRAINT `invoices_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `company_settings` (
    `id` INTEGER NOT NULL DEFAULT 1,
    `name` VARCHAR(120) NOT NULL DEFAULT 'Lakoh Sport',
    `registrationNumber` VARCHAR(60) NULL,
    `address` VARCHAR(500) NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(191) NULL,
    `website` VARCHAR(191) NULL,
    `invoiceNote` VARCHAR(1000) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;
