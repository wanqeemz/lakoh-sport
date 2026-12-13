-- Some MySQL servers (e.g. WampServer) default to the MyISAM engine, which
-- ignores foreign keys. Tables created by the last few migrations ended up as
-- MyISAM there, so deleting a customer left their rows behind. Move them to
-- InnoDB and add the foreign keys that were skipped. Safe to run where the
-- tables are already InnoDB with their keys in place.

ALTER TABLE `jersey_fabrics` ENGINE = InnoDB;
ALTER TABLE `password_resets` ENGINE = InnoDB;
ALTER TABLE `reviews` ENGINE = InnoDB;

-- Rows whose customer no longer exists (left behind without the foreign key).
DELETE `pr` FROM `password_resets` `pr` LEFT JOIN `customers` `c` ON `c`.`id` = `pr`.`customerId` WHERE `c`.`id` IS NULL;
DELETE `r` FROM `reviews` `r` LEFT JOIN `customers` `c` ON `c`.`id` = `r`.`customerId` WHERE `c`.`id` IS NULL;

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'password_resets' AND CONSTRAINT_NAME = 'password_resets_customerId_fkey');
SET @sql := IF(@has_fk = 0,
  'ALTER TABLE `password_resets` ADD CONSTRAINT `password_resets_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'reviews' AND CONSTRAINT_NAME = 'reviews_customerId_fkey');
SET @sql := IF(@has_fk = 0,
  'ALTER TABLE `reviews` ADD CONSTRAINT `reviews_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
