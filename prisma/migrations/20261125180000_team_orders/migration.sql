-- Team (bulk) orders of shop jerseys: logo and notes on the order line.
ALTER TABLE `order_items`
    ADD COLUMN `teamLogoUrl` VARCHAR(255) NULL,
    ADD COLUMN `teamLogoName` VARCHAR(255) NULL,
    ADD COLUMN `itemNotes` VARCHAR(500) NULL;
