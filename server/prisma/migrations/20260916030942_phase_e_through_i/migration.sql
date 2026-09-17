-- CreateTable
CREATE TABLE `internship_configurations` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `departmentId` VARCHAR(191) NULL,
    `academicYearId` VARCHAR(191) NULL,
    `requiredReportTypes` VARCHAR(200) NOT NULL DEFAULT 'DAILY,WEEKLY',
    `reportingFrequency` VARCHAR(50) NOT NULL DEFAULT 'WEEKLY',
    `requiredDocuments` TEXT NULL,
    `clearanceRequirements` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `effectiveFrom` DATETIME(3) NOT NULL,
    `effectiveTo` DATETIME(3) NULL,
    `createdByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `internship_configurations_departmentId_idx`(`departmentId`),
    INDEX `internship_configurations_academicYearId_idx`(`academicYearId`),
    INDEX `internship_configurations_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `progress_reports` (
    `id` VARCHAR(191) NOT NULL,
    `placementId` VARCHAR(191) NOT NULL,
    `reportType` ENUM('MONTHLY', 'MILESTONE') NOT NULL,
    `monthNumber` INTEGER NULL,
    `milestoneLabel` VARCHAR(100) NULL,
    `periodStartDate` DATE NOT NULL,
    `periodEndDate` DATE NOT NULL,
    `summary` TEXT NOT NULL,
    `achievements` TEXT NULL,
    `challenges` TEXT NULL,
    `learningOutcomes` TEXT NULL,
    `hoursWorked` DOUBLE NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'RETURNED') NOT NULL DEFAULT 'DRAFT',
    `submittedAt` DATETIME(3) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedByUserId` VARCHAR(191) NULL,
    `rejectionReason` TEXT NULL,
    `mentorSignedAt` DATETIME(3) NULL,
    `mentorUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `progress_reports_placementId_idx`(`placementId`),
    INDEX `progress_reports_status_idx`(`status`),
    UNIQUE INDEX `progress_reports_placementId_reportType_monthNumber_key`(`placementId`, `reportType`, `monthNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `university_branding_configs` (
    `id` VARCHAR(191) NOT NULL,
    `universityName` VARCHAR(300) NOT NULL,
    `collegeName` VARCHAR(300) NULL,
    `address` TEXT NULL,
    `phone` VARCHAR(50) NULL,
    `email` VARCHAR(255) NULL,
    `website` VARCHAR(255) NULL,
    `logoFilePath` VARCHAR(512) NULL,
    `stampFilePath` VARCHAR(512) NULL,
    `authorizedSignaturePath` VARCHAR(512) NULL,
    `referencePrefix` VARCHAR(50) NOT NULL DEFAULT 'REF',
    `referenceStartNumber` INTEGER NOT NULL DEFAULT 1,
    `referenceCurrentNumber` INTEGER NOT NULL DEFAULT 1,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `opportunity_stipends` (
    `id` VARCHAR(191) NOT NULL,
    `opportunityId` VARCHAR(191) NOT NULL,
    `hasStipend` BOOLEAN NOT NULL DEFAULT false,
    `stipendAmount` DECIMAL(12, 2) NULL,
    `stipendCurrency` VARCHAR(10) NULL DEFAULT 'ETB',
    `stipendFrequency` VARCHAR(50) NULL,
    `stipendNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `opportunity_stipends_opportunityId_key`(`opportunityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clearance_records` (
    `id` VARCHAR(191) NOT NULL,
    `placementId` VARCHAR(191) NOT NULL,
    `clearanceType` ENUM('COMPANY', 'DEPARTMENT', 'UNIVERSITY') NOT NULL,
    `status` ENUM('PENDING', 'CLEARED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `clearedByUserId` VARCHAR(191) NULL,
    `clearedAt` DATETIME(3) NULL,
    `rejectionReason` TEXT NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `clearance_records_placementId_idx`(`placementId`),
    INDEX `clearance_records_status_idx`(`status`),
    UNIQUE INDEX `clearance_records_placementId_clearanceType_key`(`placementId`, `clearanceType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `internship_configurations` ADD CONSTRAINT `internship_configurations_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `internship_configurations` ADD CONSTRAINT `internship_configurations_academicYearId_fkey` FOREIGN KEY (`academicYearId`) REFERENCES `academic_years`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `internship_configurations` ADD CONSTRAINT `internship_configurations_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `progress_reports` ADD CONSTRAINT `progress_reports_placementId_fkey` FOREIGN KEY (`placementId`) REFERENCES `placements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `progress_reports` ADD CONSTRAINT `progress_reports_reviewedByUserId_fkey` FOREIGN KEY (`reviewedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `progress_reports` ADD CONSTRAINT `progress_reports_mentorUserId_fkey` FOREIGN KEY (`mentorUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `university_branding_configs` ADD CONSTRAINT `university_branding_configs_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `opportunity_stipends` ADD CONSTRAINT `opportunity_stipends_opportunityId_fkey` FOREIGN KEY (`opportunityId`) REFERENCES `internship_opportunities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearance_records` ADD CONSTRAINT `clearance_records_placementId_fkey` FOREIGN KEY (`placementId`) REFERENCES `placements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `clearance_records` ADD CONSTRAINT `clearance_records_clearedByUserId_fkey` FOREIGN KEY (`clearedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
