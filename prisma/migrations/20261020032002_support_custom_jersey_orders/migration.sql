-- DropForeignKey
ALTER TABLE `order_items` DROP FOREIGN KEY `order_items_productId_fkey`;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `itemName` VARCHAR(191) NULL,
    ADD COLUMN `jerseyColor` VARCHAR(191) NULL,
    ADD COLUMN `jerseyTemplateId` INTEGER NULL,
    ADD COLUMN `textureUrl` VARCHAR(191) NULL,
    MODIFY `productId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `order_items_jerseyTemplateId_idx` ON `order_items`(`jerseyTemplateId`);

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_jerseyTemplateId_fkey` FOREIGN KEY (`jerseyTemplateId`) REFERENCES `jersey_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
