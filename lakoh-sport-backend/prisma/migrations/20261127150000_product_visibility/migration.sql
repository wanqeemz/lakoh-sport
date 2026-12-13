-- Show / hide a product in the shop.
ALTER TABLE `products` ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true;
CREATE INDEX `products_isActive_idx` ON `products`(`isActive`);
