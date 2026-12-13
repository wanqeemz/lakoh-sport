-- Chat: several conversations per customer (open / closed history) and
-- image / file attachments on messages.

-- The foreign key needs an index on customerId: add the new one before dropping the unique key.
CREATE INDEX `chat_threads_customerId_lastMessageAt_idx` ON `chat_threads`(`customerId`, `lastMessageAt`);
DROP INDEX `chat_threads_customerId_key` ON `chat_threads`;

ALTER TABLE `chat_threads`
    ADD COLUMN `subject` VARCHAR(80) NULL,
    ADD COLUMN `status` ENUM('OPEN', 'CLOSED') NOT NULL DEFAULT 'OPEN',
    ADD COLUMN `closedAt` DATETIME(3) NULL;

ALTER TABLE `chat_messages`
    MODIFY `body` VARCHAR(1000) NOT NULL DEFAULT '',
    ADD COLUMN `attachmentUrl` VARCHAR(255) NULL,
    ADD COLUMN `attachmentName` VARCHAR(191) NULL,
    ADD COLUMN `attachmentType` VARCHAR(100) NULL,
    ADD COLUMN `attachmentSize` INTEGER NULL;
