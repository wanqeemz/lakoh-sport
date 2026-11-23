-- Customer-designed jerseys: uploaded images, per-player rows, design snapshot.

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `customDesign` JSON NULL,
    ADD COLUMN `previewImageUrl` VARCHAR(255) NULL;

-- CreateTable
CREATE TABLE `custom_jersey_uploads` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `kind` ENUM('ARTWORK', 'PREVIEW') NOT NULL DEFAULT 'ARTWORK',
    `fileUrl` VARCHAR(255) NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(50) NOT NULL,
    `width` INTEGER NOT NULL,
    `height` INTEGER NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `custom_jersey_uploads_customerId_createdAt_idx`(`customerId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_item_players` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderItemId` INTEGER NOT NULL,
    `name` VARCHAR(15) NOT NULL,
    `number` VARCHAR(2) NOT NULL,
    `size` VARCHAR(5) NOT NULL,

    INDEX `order_item_players_orderItemId_idx`(`orderItemId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `custom_jersey_uploads` ADD CONSTRAINT `custom_jersey_uploads_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_item_players` ADD CONSTRAINT `order_item_players_orderItemId_fkey` FOREIGN KEY (`orderItemId`) REFERENCES `order_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
