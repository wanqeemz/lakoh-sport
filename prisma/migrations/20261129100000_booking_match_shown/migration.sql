-- Every paid booking is listed on the home page; showOnHome is now only the
-- office's switch to take one off (e.g. an unsuitable team name).
ALTER TABLE `facility_bookings` ALTER COLUMN `showOnHome` SET DEFAULT true;
UPDATE `facility_bookings` SET `showOnHome` = true;
