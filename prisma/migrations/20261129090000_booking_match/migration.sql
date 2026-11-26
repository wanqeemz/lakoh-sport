-- A pitch booking can be a match: the customer's team and the opponent (both optional),
-- and whether it may be shown on the home page (upcoming matches).
ALTER TABLE `facility_bookings` ADD COLUMN `homeTeam` VARCHAR(60) NULL,
    ADD COLUMN `awayTeam` VARCHAR(60) NULL,
    ADD COLUMN `showOnHome` BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX `facility_bookings_showOnHome_startsAt_idx` ON `facility_bookings`(`showOnHome`, `startsAt`);
