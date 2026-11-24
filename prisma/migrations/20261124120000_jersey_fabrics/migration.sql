-- Fabrics for custom jerseys (with a per-jersey surcharge), and the fabric
-- copied onto each custom jersey order item.

-- CreateTable
CREATE TABLE `jersey_fabrics` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NOT NULL,
    `surcharge` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `jersey_fabrics_code_key`(`code`),
    INDEX `jersey_fabrics_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `fabricName` VARCHAR(100) NULL,
    ADD COLUMN `fabricSurcharge` DECIMAL(10, 2) NULL;

-- Starting list (example surcharges; change them in Office > Settings).
INSERT INTO `jersey_fabrics` (`code`, `name`, `description`, `surcharge`, `sortOrder`, `updatedAt`) VALUES
('MICROFIBER', 'Microfiber', 'Light, smooth and soft. Dries fast and prints colours bright and sharp. The everyday choice for teams, clubs and events.', 0.00, 1, CURRENT_TIMESTAMP(3)),
('DRIFIT_INTERLOCK', 'Dri-Fit Interlock', 'Smooth double-knit that pulls sweat away from the skin and feels cool. A little thicker and stretchier than microfiber, comfortable for long matches.', 3.00, 2, CURRENT_TIMESTAMP(3)),
('HONEYCOMB', 'Honeycomb (Mini Eyelet)', 'Tiny honeycomb holes let air flow through the fabric. Very breathable, best for hot weather and fast, high-energy games.', 3.00, 3, CURRENT_TIMESTAMP(3)),
('JACQUARD', 'Jacquard', 'Has a woven texture pattern (lines or shapes) you can see and feel. Gives a premium, pro-team look.', 5.00, 4, CURRENT_TIMESTAMP(3)),
('MILANO', 'Milano', 'Thick, firm knit with a matt finish. Keeps its shape and is less see-through, good for corporate and casual wear.', 5.00, 5, CURRENT_TIMESTAMP(3));
