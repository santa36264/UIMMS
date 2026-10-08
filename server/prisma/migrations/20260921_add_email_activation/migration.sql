-- Migration: Add email activation fields to User model
-- Date: 2026-09-21
-- Description: Add activation token, expiry, and isActivated flag for email-based account activation

-- Add activation fields to users table
ALTER TABLE `users` 
ADD COLUMN `isActivated` BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN `activationToken` VARCHAR(64) NULL,
ADD COLUMN `activationTokenExpiry` DATETIME(3) NULL;

-- Add unique constraint on activationToken
ALTER TABLE `users`
ADD CONSTRAINT `users_activationToken_key` UNIQUE (`activationToken`);

-- Create index on activationToken for faster lookup
CREATE INDEX `idx_users_activation_token` ON `users` (`activationToken`);

-- Note: Existing users should be marked as activated since they already have accounts
UPDATE `users` SET `isActivated` = true WHERE `createdAt` < NOW();
