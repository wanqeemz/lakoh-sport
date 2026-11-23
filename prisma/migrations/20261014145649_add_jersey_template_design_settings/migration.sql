-- AlterTable
ALTER TABLE `jersey_templates` ADD COLUMN `jerseyColor` VARCHAR(191) NOT NULL DEFAULT '#173B72',
    ADD COLUMN `jerseyPattern` VARCHAR(191) NOT NULL DEFAULT 'plain',
    ADD COLUMN `patternColor` VARCHAR(191) NOT NULL DEFAULT '#FFFFFF';
