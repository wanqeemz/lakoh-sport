-- CreateTable
CREATE TABLE `jersey_designs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL DEFAULT 'My Jersey Design',
    `jerseyColor` VARCHAR(191) NOT NULL DEFAULT '#173B72',
    `patternColor` VARCHAR(191) NOT NULL DEFAULT '#FFFFFF',
    `jerseyPattern` VARCHAR(191) NOT NULL DEFAULT 'plain',
    `playerName` VARCHAR(191) NOT NULL DEFAULT '',
    `playerNumber` VARCHAR(191) NOT NULL DEFAULT '10',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `jersey_designs_customerId_updatedAt_idx`(`customerId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `jersey_designs` ADD CONSTRAINT `jersey_designs_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
