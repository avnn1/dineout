-- Rekap lama yang dibuat lewat Gemini tetap disimpan sebagai rekap manual
-- sebelum nilai enum 'gemini' dihapus.
UPDATE `order_summaries` SET `source` = 'manual' WHERE `source` = 'gemini';

-- Hapus penyimpanan Gemini API key per akun.
ALTER TABLE `users`
    DROP COLUMN `gemini_key_encrypted`,
    DROP COLUMN `gemini_key_iv`,
    DROP COLUMN `gemini_key_tag`;

-- Hapus sumber rekap 'gemini'.
ALTER TABLE `order_summaries` MODIFY `source` ENUM('manual') NOT NULL;
