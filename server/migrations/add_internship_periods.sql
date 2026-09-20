-- Migration: Add Internship Periods and Batch Tracking
-- Created: 2024-09-18
-- Purpose: Enable multi-year data management with proper filtering

-- Step 1: Create internship_periods table
CREATE TABLE `internship_periods` (
  `id` VARCHAR(36) NOT NULL,
  `period_code` VARCHAR(50) NOT NULL,
  `period_label` VARCHAR(100) NOT NULL,
  `academic_year_id` VARCHAR(36) NOT NULL,
  `season` VARCHAR(20) NOT NULL,
  `start_date` DATETIME(3) NOT NULL,
  `end_date` DATETIME(3) NOT NULL,
  `is_active` BOOLEAN NOT NULL DEFAULT false,
  `is_archived` BOOLEAN NOT NULL DEFAULT false,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL,

  PRIMARY KEY (`id`),
  UNIQUE INDEX `internship_periods_period_code_key`(`period_code`),
  INDEX `internship_periods_period_code_idx`(`period_code`),
  INDEX `internship_periods_is_active_idx`(`is_active`),
  INDEX `internship_periods_is_archived_idx`(`is_archived`),
  FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Step 2: Add new fields to placements table
ALTER TABLE `placements` 
  ADD COLUMN `internship_period_id` VARCHAR(36) NULL,
  ADD COLUMN `season` VARCHAR(20) NULL,
  ADD COLUMN `is_archived` BOOLEAN NOT NULL DEFAULT false;

-- Step 3: Add indexes to placements table
ALTER TABLE `placements`
  ADD INDEX `placements_internship_period_id_idx`(`internship_period_id`),
  ADD INDEX `placements_is_archived_idx`(`is_archived`),
  ADD INDEX `placements_season_idx`(`season`);

-- Step 4: Add foreign key for internship_period_id
ALTER TABLE `placements`
  ADD CONSTRAINT `placements_internship_period_id_fkey` 
  FOREIGN KEY (`internship_period_id`) REFERENCES `internship_periods`(`id`) 
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Step 5: Add batch tracking fields to student_profiles table
ALTER TABLE `student_profiles`
  ADD COLUMN `batch_year` INT NULL,
  ADD COLUMN `batch_name` VARCHAR(100) NULL,
  ADD COLUMN `cohort` VARCHAR(50) NULL,
  ADD COLUMN `entry_year` INT NULL,
  ADD COLUMN `current_year` INT NULL;

-- Step 6: Add indexes for batch filtering
ALTER TABLE `student_profiles`
  ADD INDEX `student_profiles_batch_year_idx`(`batch_year`),
  ADD INDEX `student_profiles_batch_year_department_id_idx`(`batch_year`, `department_id`);

-- Step 7: Insert initial internship periods for 2024
-- Note: Replace academic year IDs with actual IDs from your database
INSERT INTO `internship_periods` (
  `id`, 
  `period_code`, 
  `period_label`, 
  `academic_year_id`, 
  `season`, 
  `start_date`, 
  `end_date`, 
  `is_active`, 
  `created_at`, 
  `updated_at`
) 
SELECT 
  UUID() as id,
  '2024-summer' as period_code,
  'July 2024 - August 2024' as period_label,
  ay.id as academic_year_id,
  'summer' as season,
  '2024-07-01 00:00:00' as start_date,
  '2024-08-31 23:59:59' as end_date,
  false as is_active,
  NOW() as created_at,
  NOW() as updated_at
FROM `academic_years` ay
WHERE ay.name = '2024/2025'
LIMIT 1;

INSERT INTO `internship_periods` (
  `id`, 
  `period_code`, 
  `period_label`, 
  `academic_year_id`, 
  `season`, 
  `start_date`, 
  `end_date`, 
  `is_active`, 
  `created_at`, 
  `updated_at`
) 
SELECT 
  UUID() as id,
  '2024-fall' as period_code,
  'September 2024 - December 2024' as period_label,
  ay.id as academic_year_id,
  'fall' as season,
  '2024-09-01 00:00:00' as start_date,
  '2024-12-31 23:59:59' as end_date,
  true as is_active,
  NOW() as created_at,
  NOW() as updated_at
FROM `academic_years` ay
WHERE ay.name = '2024/2025'
LIMIT 1;

-- Step 8: Update existing placements with period information
-- This is a one-time data migration
UPDATE `placements` p
INNER JOIN `internship_periods` ip 
  ON p.start_date >= ip.start_date 
  AND p.start_date <= ip.end_date
SET 
  p.internship_period_id = ip.id,
  p.season = ip.season
WHERE p.internship_period_id IS NULL;

-- Step 9: Extract batch year from student_id (assuming format like "Wxur/11101/16")
-- Adjust this based on your actual student ID format
UPDATE `student_profiles`
SET 
  `batch_year` = CASE 
    WHEN SUBSTRING_INDEX(student_id, '/', -1) IS NOT NULL 
    THEN 2000 + CAST(SUBSTRING_INDEX(student_id, '/', -1) AS UNSIGNED)
    ELSE NULL
  END,
  `batch_name` = CASE 
    WHEN SUBSTRING_INDEX(student_id, '/', -1) IS NOT NULL 
    THEN CONCAT('Batch 20', SUBSTRING_INDEX(student_id, '/', -1))
    ELSE NULL
  END
WHERE `batch_year` IS NULL;

-- Verification queries (run these to check the migration)
-- SELECT * FROM internship_periods;
-- SELECT COUNT(*) as total, internship_period_id, season FROM placements GROUP BY internship_period_id, season;
-- SELECT COUNT(*) as total, batch_year FROM student_profiles GROUP BY batch_year;
