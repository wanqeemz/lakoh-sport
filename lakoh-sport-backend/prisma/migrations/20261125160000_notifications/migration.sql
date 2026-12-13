-- In-site notifications and the custom jersey production stage.

-- AlterTable
ALTER TABLE `orders`
    ADD COLUMN `productionStage` ENUM('DESIGN_SUBMITTED', 'DESIGN_UNDER_REVIEW', 'REVISION_REQUESTED', 'DESIGN_APPROVED', 'SENT_TO_PRODUCTION', 'IN_PRODUCTION', 'PRODUCTION_COMPLETED', 'READY') NULL,
    ADD COLUMN `productionNote` VARCHAR(1000) NULL;

-- CreateTable
CREATE TABLE `order_stage_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orderId` INTEGER NOT NULL,
    `stage` ENUM('DESIGN_SUBMITTED', 'DESIGN_UNDER_REVIEW', 'REVISION_REQUESTED', 'DESIGN_APPROVED', 'SENT_TO_PRODUCTION', 'IN_PRODUCTION', 'PRODUCTION_COMPLETED', 'READY') NOT NULL,
    `note` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_stage_history_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `customerId` INTEGER NULL,
    `adminId` INTEGER NULL,
    `type` VARCHAR(40) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `link` VARCHAR(255) NULL,
    `dedupeKey` VARCHAR(120) NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `notifications_dedupeKey_key`(`dedupeKey`),
    INDEX `notifications_customerId_createdAt_idx`(`customerId`, `createdAt`),
    INDEX `notifications_adminId_createdAt_idx`(`adminId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE = InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `order_stage_history` ADD CONSTRAINT `order_stage_history_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_adminId_fkey` FOREIGN KEY (`adminId`) REFERENCES `admins`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
