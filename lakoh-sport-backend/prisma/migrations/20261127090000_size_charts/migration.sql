-- Shop size charts (jersey, pants), edited in the office.
CREATE TABLE `size_charts` (
    `category` ENUM('JERSEY', 'PANTS', 'SOCKS', 'ACCESSORY') NOT NULL,
    `rows` JSON NOT NULL,
    `note` VARCHAR(500) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`category`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci ENGINE = InnoDB;
