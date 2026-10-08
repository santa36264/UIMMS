-- Add Support Letter Status Enum and Workflow Fields
-- Migration: Document Workflow State Machine (Task #2)

-- Add new columns to support_letters table for workflow tracking
ALTER TABLE `support_letters` 
  ADD COLUMN `approvedAt` DATETIME(3) NULL AFTER `generatedAt`,
  ADD COLUMN `approvedByUserId` VARCHAR(191) NULL AFTER `approvedAt`,
  ADD COLUMN `signedAt` DATETIME(3) NULL AFTER `approvedByUserId`,
  ADD COLUMN `signedByUserId` VARCHAR(191) NULL AFTER `signedAt`,
  ADD COLUMN `stampedAt` DATETIME(3) NULL AFTER `signedByUserId`,
  ADD COLUMN `stampedByUserId` VARCHAR(191) NULL AFTER `stampedAt`,
  ADD COLUMN `issuedAt` DATETIME(3) NULL AFTER `stampedByUserId`,
  ADD COLUMN `revokedAt` DATETIME(3) NULL AFTER `issuedAt`,
  ADD COLUMN `revokedByUserId` VARCHAR(191) NULL AFTER `revokedAt`,
  ADD COLUMN `revocationReason` TEXT NULL AFTER `revokedByUserId`;

-- Add foreign key constraints for the new user ID columns
ALTER TABLE `support_letters`
  ADD CONSTRAINT `support_letters_approvedByUserId_fkey` 
    FOREIGN KEY (`approvedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `support_letters_signedByUserId_fkey` 
    FOREIGN KEY (`signedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `support_letters_stampedByUserId_fkey` 
    FOREIGN KEY (`stampedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `support_letters_revokedByUserId_fkey` 
    FOREIGN KEY (`revokedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Create indexes for performance
CREATE INDEX `support_letters_approvedByUserId_idx` ON `support_letters`(`approvedByUserId`);
CREATE INDEX `support_letters_signedByUserId_idx` ON `support_letters`(`signedByUserId`);
CREATE INDEX `support_letters_stampedByUserId_idx` ON `support_letters`(`stampedByUserId`);
CREATE INDEX `support_letters_status_idx` ON `support_letters`(`status`);
