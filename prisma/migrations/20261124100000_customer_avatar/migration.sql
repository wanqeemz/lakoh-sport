-- Profile picture shown in the storefront header and account page.

-- AlterTable
ALTER TABLE `customers` ADD COLUMN `avatarUrl` VARCHAR(255) NULL;
