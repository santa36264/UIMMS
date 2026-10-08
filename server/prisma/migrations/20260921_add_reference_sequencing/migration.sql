-- Add Reference Number Sequencing System (Task #3)
-- Supports Ethiopian university format: PREFIX/TYPE/COUNTER/YEAR
-- Example: KIOT/UIL/001/2018 (E.C.)

CREATE TABLE `reference_counters` (
  `id` VARCHAR(191) NOT NULL,
  `documentType` VARCHAR(50) NOT NULL,
  `year` INT NOT NULL,
  `counter` INT NOT NULL DEFAULT 1,
  `prefix` VARCHAR(50) NULL,
  `lastIssuedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  
  PRIMARY KEY (`id`),
  UNIQUE INDEX `reference_counters_documentType_year_key` (`documentType`, `year`),
  INDEX `reference_counters_documentType_idx` (`documentType`),
  INDEX `reference_counters_year_idx` (`year`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
