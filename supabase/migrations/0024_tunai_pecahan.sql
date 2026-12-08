-- Zaky, 8 Des 2026: staff hitung uang laci per pecahan (jumlah lembar/keping), sistem menjumlahkan.
-- Rincian disimpan di sini, contoh {"100000": 3, "50000": 2, "500": 4}. tunai_aktual tetap berisi totalnya.
-- Laporan lama tidak berubah. Aman dijalankan dua kali.
alter table daily_reports add column if not exists tunai_pecahan jsonb;
