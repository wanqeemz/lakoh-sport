-- Holidays, company closures and pitch maintenance days.

-- CreateTable
CREATE TABLE `closures` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(150) NOT NULL,
    `kind` ENUM('HOLIDAY', 'CLOSED', 'MAINTENANCE') NOT NULL,
    `facilityId` INTEGER NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NOT NULL,
    `note` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `closures_startDate_endDate_idx`(`startDate`, `endDate`),
    INDEX `closures_facilityId_idx`(`facilityId`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `closures` ADD CONSTRAINT `closures_facilityId_fkey` FOREIGN KEY (`facilityId`) REFERENCES `facilities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
