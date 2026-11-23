-- AlterTable
ALTER TABLE `admins` ADD COLUMN `role` ENUM('ADMIN', 'SALES_ADMIN') NOT NULL DEFAULT 'ADMIN';

-- CreateIndex
CREATE INDEX `admins_role_idx` ON `admins`(`role`);
