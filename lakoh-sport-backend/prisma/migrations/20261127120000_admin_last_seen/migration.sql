-- When each admin last used the office (online dot in the store chat box).
ALTER TABLE `admins` ADD COLUMN `lastSeenAt` DATETIME(3) NULL;
