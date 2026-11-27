-- Wishlist, back-in-stock alerts, low-stock alerts for the office, and share links for saved designs.
ALTER TABLE `product_variants` ADD COLUMN `lowStockNotifiedAt` DATETIME(3) NULL;

ALTER TABLE `jersey_designs` ADD COLUMN `shareToken` VARCHAR(32) NULL;
CREATE UNIQUE INDEX `jersey_designs_shareToken_key` ON `jersey_designs`(`shareToken`);

CREATE TABLE `wishlist_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `productId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wishlist_items_customerId_productId_key`(`customerId`, `productId`),
    INDEX `wishlist_items_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;

ALTER TABLE `wishlist_items` ADD CONSTRAINT `wishlist_items_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `wishlist_items` ADD CONSTRAINT `wishlist_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE `stock_alerts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `productId` INTEGER NOT NULL,
    `color` VARCHAR(40) NOT NULL DEFAULT '',
    `size` VARCHAR(191) NOT NULL,
    `notifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `stock_alerts_customerId_productId_color_size_key`(`customerId`, `productId`, `color`, `size`),
    INDEX `stock_alerts_notifiedAt_productId_idx`(`notifiedAt`, `productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;

ALTER TABLE `stock_alerts` ADD CONSTRAINT `stock_alerts_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `stock_alerts` ADD CONSTRAINT `stock_alerts_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
