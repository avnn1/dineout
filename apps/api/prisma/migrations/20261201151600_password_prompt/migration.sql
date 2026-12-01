-- AlterTable
ALTER TABLE `users` ADD COLUMN `must_prompt_password_change` BOOLEAN NOT NULL DEFAULT false;
