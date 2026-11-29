-- AlterTable
ALTER TABLE `votes` ADD COLUMN `winner_option_id` CHAR(36) NULL,
    MODIFY `order_deadline` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `vote_options` (
    `id` CHAR(36) NOT NULL,
    `vote_id` CHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `maps_url` VARCHAR(500) NOT NULL,
    `sort_order` SMALLINT NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vote_options_vote_id_idx`(`vote_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `vote_ballots` (
    `id` CHAR(36) NOT NULL,
    `vote_id` CHAR(36) NOT NULL,
    `option_id` CHAR(36) NOT NULL,
    `user_id` CHAR(36) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `vote_ballots_option_id_idx`(`option_id`),
    UNIQUE INDEX `vote_ballots_vote_id_user_id_key`(`vote_id`, `user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `votes` ADD CONSTRAINT `votes_winner_option_id_fkey` FOREIGN KEY (`winner_option_id`) REFERENCES `vote_options`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vote_options` ADD CONSTRAINT `vote_options_vote_id_fkey` FOREIGN KEY (`vote_id`) REFERENCES `votes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vote_ballots` ADD CONSTRAINT `vote_ballots_vote_id_fkey` FOREIGN KEY (`vote_id`) REFERENCES `votes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vote_ballots` ADD CONSTRAINT `vote_ballots_option_id_fkey` FOREIGN KEY (`option_id`) REFERENCES `vote_options`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `vote_ballots` ADD CONSTRAINT `vote_ballots_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
