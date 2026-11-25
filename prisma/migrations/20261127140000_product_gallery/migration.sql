-- Several pictures per product (gallery). The first one stays in `image` as the main picture.
ALTER TABLE `products` ADD COLUMN `images` JSON NULL;
UPDATE `products` SET `images` = JSON_ARRAY(`image`) WHERE `image` IS NOT NULL;
