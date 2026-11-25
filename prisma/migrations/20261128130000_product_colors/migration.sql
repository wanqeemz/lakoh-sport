-- Product colours: each colour has its own name (entered by the office), swatch,
-- photos and stock per size. "" = a product without colours.
ALTER TABLE `products` ADD COLUMN `colors` JSON NULL;

ALTER TABLE `product_variants` ADD COLUMN `color` VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE `product_variants` DROP INDEX `product_variants_productId_size_key`;
CREATE UNIQUE INDEX `product_variants_productId_color_size_key` ON `product_variants`(`productId`, `color`, `size`);

-- The colour bought (copied at order time).
ALTER TABLE `order_items` ADD COLUMN `color` VARCHAR(40) NULL;
