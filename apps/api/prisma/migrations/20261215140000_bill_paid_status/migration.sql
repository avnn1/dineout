-- AlterTable
ALTER TABLE `bill_user_totals`
  ADD COLUMN `is_paid` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `paid_at` DATETIME(3) NULL;
