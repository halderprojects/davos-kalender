-- Fix: Empfänger lassen sich wieder löschen.
--
-- Problem: Wurde an einen Empfänger schon einmal eine E-Mail verschickt, setzt
-- das Löschen des Empfängers in den Zustellungen (booking_email_recipients) die
-- Spalte recipient_id auf NULL (ON DELETE SET NULL). Die alte Prüfregel
-- „ber_target“ verlangte aber recipient_id ODER manual_email, deshalb brach das
-- Löschen mit „violates check constraint ber_target“ ab.
--
-- Lösung: Jede Zustellung speichert die Zieladresse ohnehin in der Spalte
-- „email“ (Pflichtfeld). Die Regel prüft deshalb künftig nur noch, dass diese
-- Adresse nicht leer ist. Der Versandverlauf bleibt nach dem Löschen eines
-- Empfängers vollständig erhalten (mit der damals verwendeten Adresse).

alter table public.booking_email_recipients
  drop constraint if exists ber_target;

alter table public.booking_email_recipients
  add constraint ber_target check (char_length(btrim(email)) > 0) not valid;
