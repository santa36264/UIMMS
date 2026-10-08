-- Add Company Acceptance Letter Verification Fields (Task #5)
-- Track company official signature, stamp, and stipend agreement

ALTER TABLE `placements` 
  ADD COLUMN `companyOfficialName` VARCHAR(200) NULL AFTER `companySupervisorId`,
  ADD COLUMN `companyOfficialTitle` VARCHAR(200) NULL AFTER `companyOfficialName`,
  ADD COLUMN `companyOfficialEmail` VARCHAR(255) NULL AFTER `companyOfficialTitle`,
  ADD COLUMN `companyOfficialPhone` VARCHAR(30) NULL AFTER `companyOfficialEmail`,
  ADD COLUMN `companySignedAt` DATETIME(3) NULL AFTER `companyOfficialPhone`,
  ADD COLUMN `companyStampVerified` BOOLEAN NOT NULL DEFAULT FALSE AFTER `companySignedAt`,
  ADD COLUMN `companyStampVerifiedAt` DATETIME(3) NULL AFTER `companyStampVerified`,
  ADD COLUMN `companyStampVerifiedBy` VARCHAR(191) NULL AFTER `companyStampVerifiedAt`,
  ADD COLUMN `acceptanceLetterNumber` VARCHAR(100) NULL AFTER `companyStampVerifiedBy`,
  ADD COLUMN `stipendOffered` BOOLEAN NOT NULL DEFAULT FALSE AFTER `acceptanceLetterNumber`,
  ADD COLUMN `stipendAmount` DECIMAL(12, 2) NULL AFTER `stipendOffered`,
  ADD COLUMN `stipendCurrency` VARCHAR(10) NULL DEFAULT 'ETB' AFTER `stipendAmount`,
  ADD COLUMN `stipendFrequency` VARCHAR(50) NULL AFTER `stipendCurrency`,
  ADD COLUMN `stipendNotes` TEXT NULL AFTER `stipendFrequency`;

-- Add foreign key for stamp verifier
ALTER TABLE `placements`
  ADD CONSTRAINT `placements_companyStampVerifiedBy_fkey` 
    FOREIGN KEY (`companyStampVerifiedBy`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Add indexes for queries
CREATE INDEX `placements_companyStampVerified_idx` ON `placements`(`companyStampVerified`);
CREATE INDEX `placements_stipendOffered_idx` ON `placements`(`stipendOffered`);
CREATE INDEX `placements_companySignedAt_idx` ON `placements`(`companySignedAt`);
