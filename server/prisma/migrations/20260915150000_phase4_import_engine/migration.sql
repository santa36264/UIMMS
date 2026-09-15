-- Phase 4 — Bulk import engine (ImportJob / ImportRow)

CREATE TABLE `import_jobs` (
    `id` VARCHAR(191) NOT NULL,
    `importType` VARCHAR(30) NOT NULL,
    `fileName` VARCHAR(255) NOT NULL,
    `fileSize` INTEGER NOT NULL,
    `status` ENUM('PENDING','PROCESSING','COMPLETED','FAILED') NOT NULL DEFAULT 'PENDING',
    `dryRun` BOOLEAN NOT NULL DEFAULT false,
    `expectedCount` INTEGER NOT NULL DEFAULT 0,
    `importedCount` INTEGER NOT NULL DEFAULT 0,
    `errorCount` INTEGER NOT NULL DEFAULT 0,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `import_jobs_createdById_idx` ON `import_jobs`(`createdById`);
CREATE INDEX `import_jobs_status_idx` ON `import_jobs`(`status`);
CREATE INDEX `import_jobs_createdAt_idx` ON `import_jobs`(`createdAt`);

CREATE TABLE `import_rows` (
    `id` VARCHAR(191) NOT NULL,
    `jobId` VARCHAR(191) NOT NULL,
    `rowNumber` INTEGER NOT NULL,
    `status` ENUM('SUCCESS','ERROR') NOT NULL DEFAULT 'ERROR',
    `data` JSON NULL,
    `errors` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `import_rows_jobId_idx` ON `import_rows`(`jobId`);
CREATE INDEX `import_rows_status_idx` ON `import_rows`(`status`);

ALTER TABLE `import_jobs` ADD CONSTRAINT `import_jobs_createdById_fkey`
    FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `import_rows` ADD CONSTRAINT `import_rows_jobId_fkey`
    FOREIGN KEY (`jobId`) REFERENCES `import_jobs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;