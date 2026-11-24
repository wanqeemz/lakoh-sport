-- Each account keeps its own light / dark theme (customers and office admins separately).
ALTER TABLE `customers` ADD COLUMN `themePreference` ENUM('LIGHT', 'DARK', 'SYSTEM') NOT NULL DEFAULT 'SYSTEM';
ALTER TABLE `admins` ADD COLUMN `themePreference` ENUM('LIGHT', 'DARK', 'SYSTEM') NOT NULL DEFAULT 'SYSTEM';
