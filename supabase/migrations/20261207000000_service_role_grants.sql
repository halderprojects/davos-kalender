-- Seit Mai 2026 vergibt Supabase in neuen Projekten keine automatischen Rechte mehr
-- auf Tabellen im Schema "public" – auch nicht für "service_role", mit der die
-- Edge Functions (admin-users, send-notification) arbeiten. Ohne diese Rechte meldet
-- die Benutzerverwaltung „Profil konnte nicht geladen werden“.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
