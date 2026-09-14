-- CreateTable
CREATE TABLE `evaluation_tokens` (
    `id` VARCHAR(191) NOT NULL,
    `placementId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdByUserId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `evaluation_tokens_tokenHash_key`(`tokenHash`),
    INDEX `evaluation_tokens_placementId_idx`(`placementId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `evaluation_tokens` ADD CONSTRAINT `evaluation_tokens_placementId_fkey` FOREIGN KEY (`placementId`) REFERENCES `placements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `evaluation_tokens` ADD CONSTRAINT `evaluation_tokens_createdByUserId_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;