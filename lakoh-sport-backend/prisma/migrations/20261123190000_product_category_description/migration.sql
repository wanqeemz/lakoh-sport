-- Shop categories (jerseys, pants, socks, accessories) and a product description.
-- Existing products are jerseys.

-- AlterTable
ALTER TABLE `products` ADD COLUMN `category` ENUM('JERSEY', 'PANTS', 'SOCKS', 'ACCESSORY') NOT NULL DEFAULT 'JERSEY',
    ADD COLUMN `description` TEXT NULL;

-- CreateIndex
CREATE INDEX `products_category_idx` ON `products`(`category`);
