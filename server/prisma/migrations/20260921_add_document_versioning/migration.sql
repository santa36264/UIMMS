-- Add Document Versioning System (Task #4)
-- Track document resubmissions with version chain

-- Add versioning columns to documents table
ALTER TABLE `documents` 
  ADD COLUMN `version` INT NOT NULL DEFAULT 1 AFTER `fileSize`,
  ADD COLUMN `versionOfId` VARCHAR(191) NULL AFTER `version`,
  ADD COLUMN `replacedAt` DATETIME(3) NULL AFTER `versionOfId`,
  ADD COLUMN `isCurrentVersion` BOOLEAN NOT NULL DEFAULT TRUE AFTER `replacedAt`;

-- Add self-referential foreign key for version chain
ALTER TABLE `documents`
  ADD CONSTRAINT `documents_versionOfId_fkey` 
    FOREIGN KEY (`versionOfId`) REFERENCES `documents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Add indexes for version queries
CREATE INDEX `documents_versionOfId_idx` ON `documents`(`versionOfId`);
CREATE INDEX `documents_version_idx` ON `documents`(`version`);
CREATE INDEX `documents_isCurrentVersion_idx` ON `documents`(`isCurrentVersion`);

-- Composite index for finding latest version of a document
CREATE INDEX `documents_placementId_type_isCurrentVersion_idx` ON `documents`(`placementId`, `type`, `isCurrentVersion`);
