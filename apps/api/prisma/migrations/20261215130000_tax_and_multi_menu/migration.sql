-- AlterTable
ALTER TABLE `bills` ADD COLUMN `tax_percent` DOUBLE NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `bill_user_totals` ADD COLUMN `tax_amount` BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `vote_menu_files` (
    `id` CHAR(36) NOT NULL,
    `vote_id` CHAR(36) NOT NULL,
    `file_path` VARCHAR(255) NOT NULL,
    `file_type` VARCHAR(20) NOT NULL,
    `file_name` VARCHAR(200) NOT NULL,
    `sort_order` SMALLINT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vote_menu_files_vote_id_idx`(`vote_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `place_request_menu_files` (
    `id` CHAR(36) NOT NULL,
    `place_request_id` CHAR(36) NOT NULL,
    `file_path` VARCHAR(255) NOT NULL,
    `file_type` VARCHAR(20) NOT NULL,
    `file_name` VARCHAR(200) NOT NULL,
    `sort_order` SMALLINT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `place_request_menu_files_place_request_id_idx`(`place_request_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `vote_menu_files` ADD CONSTRAINT `vote_menu_files_vote_id_fkey` FOREIGN KEY (`vote_id`) REFERENCES `votes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `place_request_menu_files` ADD CONSTRAINT `place_request_menu_files_place_request_id_fkey` FOREIGN KEY (`place_request_id`) REFERENCES `place_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
