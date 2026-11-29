-- Putaran voting ulang saat suara seri.
-- `round` menyimpan putaran berjalan (mulai 1).
ALTER TABLE `votes` ADD COLUMN `round` SMALLINT NOT NULL DEFAULT 1;

-- Tempat yang kalah pada putaran sebelumnya tidak dihapus agar hasilnya tetap
-- terlihat, tetapi ditandai tersingkir beserta jumlah suara terakhirnya.
ALTER TABLE `vote_options`
    ADD COLUMN `eliminated_round` SMALLINT NULL,
    ADD COLUMN `eliminated_vote_count` SMALLINT NULL;
