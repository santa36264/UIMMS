-- AlterTable: Stage 04 schema validation corrections
-- SupervisorAssignment: remove @@unique(placementId) to allow reassignment history
-- EvaluationScore: add @@unique([evaluationId, criterionId]) to prevent duplicate criterion scores
-- WeeklyReport: add @@unique([placementId, weekNumber]) to prevent duplicate weekly reports
-- AttendanceRecord: add @@unique([placementId, attendanceDate]) to prevent duplicate attendance
-- Add missing indexes for common query patterns

-- 1. SupervisorAssignment: drop FK, drop unique index, create regular index, re-add FK
ALTER TABLE `supervisor_assignments` DROP FOREIGN KEY `supervisor_assignments_placementId_fkey`;
DROP INDEX `supervisor_assignments_placementId_key` ON `supervisor_assignments`;
CREATE INDEX `supervisor_assignments_placementId_idx` ON `supervisor_assignments`(`placementId`);
ALTER TABLE `supervisor_assignments` ADD CONSTRAINT `supervisor_assignments_placementId_fkey` FOREIGN KEY (`placementId`) REFERENCES `placements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. EvaluationScore: add unique composite index
CREATE UNIQUE INDEX `evaluation_scores_evaluationId_criterionId_key` ON `evaluation_scores`(`evaluationId`, `criterionId`);

-- 3. WeeklyReport: add unique composite index
CREATE UNIQUE INDEX `weekly_reports_placementId_weekNumber_key` ON `weekly_reports`(`placementId`, `weekNumber`);

-- 4. AttendanceRecord: add unique composite index
CREATE UNIQUE INDEX `attendance_records_placementId_attendanceDate_key` ON `attendance_records`(`placementId`, `attendanceDate`);

-- 5. PlacementStatusHistory: add index on placementId for status lookups
CREATE INDEX `placement_status_history_placementId_idx` ON `placement_status_history`(`placementId`);

-- 6. DefenseScore: add index on placementId for final-grade queries
CREATE INDEX `defense_scores_placementId_idx` ON `defense_scores`(`placementId`);

-- 7. PlacementRequest: add index on studentId for student request lookups
CREATE INDEX `placement_requests_studentId_idx` ON `placement_requests`(`studentId`);
