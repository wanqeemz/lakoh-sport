-- Track customer edits to a custom jersey design after ordering.

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `designUpdatedAt` DATETIME(3) NULL,
    ADD COLUMN `designVersion` INTEGER NOT NULL DEFAULT 1;
