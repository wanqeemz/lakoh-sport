-- Customer design gallery (Home page): a customer shares a saved design,
-- Lakoh Sport approves it before it is shown.
ALTER TABLE `jersey_designs`
  ADD COLUMN `galleryStatus` ENUM('PRIVATE', 'PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PRIVATE',
  ADD COLUMN `galleryAt` DATETIME(3) NULL;

CREATE INDEX `jersey_designs_galleryStatus_galleryAt_idx` ON `jersey_designs`(`galleryStatus`, `galleryAt`);
