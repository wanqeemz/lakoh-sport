-- Sign in with Google / Facebook, email verification and email codes (OTP).
ALTER TABLE `customers`
    MODIFY `passwordHash` VARCHAR(191) NULL,
    ADD COLUMN `emailVerifiedAt` DATETIME(3) NULL,
    ADD COLUMN `googleId` VARCHAR(64) NULL,
    ADD COLUMN `facebookId` VARCHAR(64) NULL,
    ADD COLUMN `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX `customers_googleId_key` ON `customers`(`googleId`);
CREATE UNIQUE INDEX `customers_facebookId_key` ON `customers`(`facebookId`);

-- Accounts made before email codes existed count as verified.
UPDATE `customers` SET `emailVerifiedAt` = `createdAt` WHERE `emailVerifiedAt` IS NULL;

CREATE TABLE `email_codes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `ticketHash` CHAR(64) NOT NULL,
    `purpose` ENUM('SIGNUP', 'LOGIN') NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `codeHash` CHAR(64) NOT NULL,
    `payload` JSON NULL,
    `customerId` INTEGER NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `email_codes_ticketHash_key`(`ticketHash`),
    INDEX `email_codes_email_purpose_idx`(`email`, `purpose`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;
