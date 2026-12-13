-- Stripe Checkout payments (orders and pitch bookings) and photos / videos on reviews.
ALTER TABLE `payments` ADD COLUMN `stripeSessionId` VARCHAR(255) NULL, ADD COLUMN `method` VARCHAR(40) NULL;
CREATE UNIQUE INDEX `payments_stripeSessionId_key` ON `payments`(`stripeSessionId`);

ALTER TABLE `facility_bookings` ADD COLUMN `stripeSessionId` VARCHAR(255) NULL, ADD COLUMN `paymentMethod` VARCHAR(40) NULL;
CREATE UNIQUE INDEX `facility_bookings_stripeSessionId_key` ON `facility_bookings`(`stripeSessionId`);

ALTER TABLE `reviews` ADD COLUMN `media` JSON NULL;
