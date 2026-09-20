-- AlterTable
ALTER TABLE `placements` ADD COLUMN `internshipPeriodId` VARCHAR(191) NULL,
    ADD COLUMN `isArchived` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `season` VARCHAR(20) NULL;

-- AlterTable
ALTER TABLE `student_profiles` ADD COLUMN `batchName` VARCHAR(100) NULL,
    ADD COLUMN `batchYear` INTEGER NULL,
    ADD COLUMN `cohort` VARCHAR(50) NULL,
    ADD COLUMN `currentYear` INTEGER NULL,
    ADD COLUMN `entryYear` INTEGER NULL;

-- CreateTable
CREATE TABLE `internship_periods` (
    `id` VARCHAR(191) NOT NULL,
    `periodCode` VARCHAR(50) NOT NULL,
    `periodLabel` VARCHAR(100) NOT NULL,
    `academicYearId` VARCHAR(191) NOT NULL,
    `season` VARCHAR(20) NOT NULL,
    `startDate` DATETIME(3) NOT NULL,
    `endDate` DATETIME(3) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT false,
    `isArchived` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `internship_periods_periodCode_key`(`periodCode`),
    INDEX `internship_periods_periodCode_idx`(`periodCode`),
    INDEX `internship_periods_isActive_idx`(`isActive`),
    INDEX `internship_periods_isArchived_idx`(`isArchived`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `placements_internshipPeriodId_idx` ON `placements`(`internshipPeriodId`);

-- CreateIndex
CREATE INDEX `placements_isArchived_idx` ON `placements`(`isArchived`);

-- CreateIndex
CREATE INDEX `placements_season_idx` ON `placements`(`season`);

-- AddForeignKey
ALTER TABLE `internship_periods` ADD CONSTRAINT `internship_periods_academicYearId_fkey` FOREIGN KEY (`academicYearId`) REFERENCES `academic_years`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `placements` ADD CONSTRAINT `placements_internshipPeriodId_fkey` FOREIGN KEY (`internshipPeriodId`) REFERENCES `internship_periods`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
