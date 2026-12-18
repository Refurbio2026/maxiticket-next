-- Nový stav miesta na termín: zablokované (nepredáva sa). Samostatný súbor,
-- lebo hodnotu enumu nemožno použiť v tej istej transakcii, v ktorej vznikla.
-- Rollback: hodnota enumu sa odstrániť nedá; nepoužívaná nevadí.
alter type public.seat_status add value if not exists 'blocked';
