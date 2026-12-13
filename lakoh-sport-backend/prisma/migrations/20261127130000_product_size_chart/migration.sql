-- Each jersey / pants product can have its own size chart (null = the standard chart).
ALTER TABLE `products` ADD COLUMN `sizeChart` JSON NULL;
