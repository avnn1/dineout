-- AlterTable
ALTER TABLE `bills`
  ADD COLUMN `tax_type` VARCHAR(10) NOT NULL DEFAULT 'percent',
  ADD COLUMN `tax_value` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `service_charge_label` VARCHAR(100) NOT NULL DEFAULT 'Biaya lain-lain';
