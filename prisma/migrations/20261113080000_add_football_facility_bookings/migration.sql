-- Additive football facilities and booking storage. Existing commerce tables are unchanged.
CREATE TABLE `facilities` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `name` VARCHAR(150) NOT NULL,
 `description` TEXT NOT NULL,
 `location` VARCHAR(250) NOT NULL,
 `hourlyRate` DECIMAL(10,2) NOT NULL,
 `opensAt` INTEGER NOT NULL DEFAULT 8,
 `closesAt` INTEGER NOT NULL DEFAULT 24,
 `isActive` BOOLEAN NOT NULL DEFAULT false,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `facility_bookings` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `reference` VARCHAR(50) NOT NULL,
 `customerId` INTEGER NOT NULL,
 `facilityId` INTEGER NOT NULL,
 `facilityName` VARCHAR(150) NOT NULL,
 `location` VARCHAR(250) NOT NULL,
 `startsAt` DATETIME(3) NOT NULL,
 `endsAt` DATETIME(3) NOT NULL,
 `total` DECIMAL(10,2) NOT NULL,
 `status` ENUM('PENDING','EXPIRED','CONFIRMED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
 `expiresAt` DATETIME(3) NOT NULL,
 `billplzBillId` VARCHAR(191) NULL,
 `paymentUrl` TEXT NULL,
 `paymentStatus` ENUM('UNPAID','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'UNPAID',
 `notes` VARCHAR(500) NULL,
 `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 `updatedAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `facility_bookings_reference_key` (`reference`),
 UNIQUE INDEX `facility_bookings_billplzBillId_key` (`billplzBillId`),
 INDEX `facility_bookings_customerId_createdAt_idx` (`customerId`,`createdAt`),
 INDEX `facility_bookings_facilityId_startsAt_idx` (`facilityId`,`startsAt`),
 PRIMARY KEY (`id`),
 CONSTRAINT `facility_bookings_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customers` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `facility_bookings_facilityId_fkey` FOREIGN KEY (`facilityId`) REFERENCES `facilities` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE `facility_booking_slots` (
 `id` INTEGER NOT NULL AUTO_INCREMENT,
 `facilityId` INTEGER NOT NULL,
 `bookingId` INTEGER NOT NULL,
 `startsAt` DATETIME(3) NOT NULL,
 UNIQUE INDEX `facility_booking_slots_facilityId_startsAt_key` (`facilityId`,`startsAt`),
 INDEX `facility_booking_slots_bookingId_idx` (`bookingId`),
 PRIMARY KEY (`id`),
 CONSTRAINT `facility_booking_slots_facilityId_fkey` FOREIGN KEY (`facilityId`) REFERENCES `facilities` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT `facility_booking_slots_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `facility_bookings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
