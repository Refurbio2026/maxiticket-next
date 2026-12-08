-- Storno z pokladne zapisuje záporný riadok do `payments` (provider 'pos'),
-- rovnako ako webový refund. Vyúčtovanie odpočítava refundácie zo záporných
-- platieb — bez neho by sa stornovaný predaj organizátorovi vyplatil.
alter type public.payment_provider add value if not exists 'pos';
