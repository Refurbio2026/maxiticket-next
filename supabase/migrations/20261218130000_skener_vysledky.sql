-- Mobilný skener: dva nové výsledky skenu. Samostatná migrácia, lebo nová
-- hodnota enumu sa nedá použiť v tej istej transakcii, v ktorej vznikla.
--   exit        = vstupenka „odpípnutá“ pri odchode, držiteľ smie znova dnu
--   not_inside  = pokus o odchod so vstupenkou, ktorá práve nie je vnútri
alter type public.ticket_scan_result add value if not exists 'exit';
alter type public.ticket_scan_result add value if not exists 'not_inside';
