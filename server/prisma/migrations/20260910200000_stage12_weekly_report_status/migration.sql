-- Stage 12: Add WeeklyReportStatus enum and status/reviewer fields to WeeklyReport
-- This enables the DRAFT→SUBMITTED→COMPANY_REVIEW→APPROVED/RETURNED workflow.

-- CreateEnum
ALTER TABLE `weekly_reports` ADD COLUMN `status` ENUM('DRAFT','SUBMITTED','COMPANY_REVIEW','APPROVED','RETURNED') NOT NULL DEFAULT 'DRAFT';
ALTER TABLE `weekly_reports` ADD COLUMN `reviewedByUserId` VARCHAR(191) NULL;
ALTER TABLE `weekly_reports` ADD COLUMN `rejectionReason` TEXT NULL;

-- AddForeignKey
ALTER TABLE `weekly_reports` ADD CONSTRAINT `weekly_reports_reviewedByUserId_fkey`
    FOREIGN KEY (`reviewedByUserId`) REFERENCES `users`(`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
