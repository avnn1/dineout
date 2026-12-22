-- AlterTable
ALTER TABLE `bills`
  ADD COLUMN `service_charge_type` VARCHAR(10) NOT NULL DEFAULT 'percent',
  ADD COLUMN `service_charge_value` DOUBLE NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `bill_user_totals`
  ADD COLUMN `service_charge_amount` BIGINT NOT NULL DEFAULT 0;
