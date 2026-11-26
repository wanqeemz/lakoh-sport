-- Team order artwork (logo, sponsors, sleeves, other), all optional.
ALTER TABLE `order_items` ADD COLUMN `teamArtwork` JSON NULL;
