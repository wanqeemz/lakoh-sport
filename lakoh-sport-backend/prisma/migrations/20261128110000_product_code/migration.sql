-- The office's own product code (optional, unique).
ALTER TABLE `products` ADD COLUMN `code` VARCHAR(40) NULL;
CREATE UNIQUE INDEX `products_code_key` ON `products`(`code`);
