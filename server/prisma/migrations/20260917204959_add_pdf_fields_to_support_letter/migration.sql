-- AlterTable
ALTER TABLE `support_letters` ADD COLUMN `pdfFileName` VARCHAR(255) NULL,
    ADD COLUMN `pdfFilePath` VARCHAR(500) NULL,
    ADD COLUMN `pdfFileSize` INTEGER NULL;
