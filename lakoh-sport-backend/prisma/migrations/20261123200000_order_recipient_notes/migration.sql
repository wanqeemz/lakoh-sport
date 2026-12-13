-- Recipient name and phone for the courier, and an optional customer note.

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `shippingName` VARCHAR(191) NULL,
    ADD COLUMN `shippingPhone` VARCHAR(191) NULL,
    ADD COLUMN `orderNotes` TEXT NULL;
