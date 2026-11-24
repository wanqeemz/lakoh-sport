-- Saved designs (profile › My Designs) keep the full designer design (v3),
-- the player list and a preview. The old colour/pattern columns were never
-- used by the current designer and the table was empty.

DELETE FROM `jersey_designs`;

ALTER TABLE `jersey_designs`
    DROP COLUMN `jerseyColor`,
    DROP COLUMN `patternColor`,
    DROP COLUMN `jerseyPattern`,
    DROP COLUMN `playerName`,
    DROP COLUMN `playerNumber`,
    MODIFY `name` VARCHAR(60) NOT NULL,
    ADD COLUMN `design` JSON NOT NULL,
    ADD COLUMN `players` JSON NOT NULL,
    ADD COLUMN `previewImageUrl` VARCHAR(255) NOT NULL;
