\set ON_ERROR_STOP 1
-- Setup users
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-00000000000a','admin@benutzer.davos.local'),
 ('00000000-0000-0000-0000-000000000001','u1@benutzer.davos.local'),
 ('00000000-0000-0000-0000-000000000002','u2@benutzer.davos.local'),
 ('00000000-0000-0000-0000-000000000003','inaktiv@benutzer.davos.local'),
 ('00000000-0000-0000-0000-000000000004','fremd@benutzer.davos.local');
select public.bootstrap_admin('admin','Anna','Admin');
insert into public.profiles (id, username, first_name, last_name, role, active) values
 ('00000000-0000-0000-0000-000000000001','user1','Max','Mustermann','user',true),
 ('00000000-0000-0000-0000-000000000002','user2','Erika','Muster','user',true),
 ('00000000-0000-0000-0000-000000000003','inaktiv','Ina','Ktiv','user',false);
insert into public.email_recipients (label, email, description, is_default) values ('Haushälterin','  Haus@Example.com ','Reinigung', true);

-- Helper to assert an error
create or replace function public.t_expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm not ilike '%'||p_like||'%' then raise exception 'FALSCHER FEHLER für [%]: %', p_sql, sqlerrm; end if;
    raise notice 'OK (erwarteter Fehler): % -> %', left(p_sql,60), sqlerrm;
    return;
  end;
  raise exception 'KEIN FEHLER, obwohl erwartet: %', p_sql;
end $$;
grant execute on function public.t_expect_error(text,text) to anon, authenticated;
create or replace function public.t_assert(p_cond boolean, p_msg text) returns void language plpgsql as $$
begin if not coalesce(p_cond,false) then raise exception 'ASSERT FEHLGESCHLAGEN: %', p_msg; end if; raise notice 'OK: %', p_msg; end $$;
grant execute on function public.t_assert(boolean,text) to anon, authenticated;

-- ===== anon =====
begin; set local role anon;
select public.t_expect_error('select * from public.bookings', 'permission denied');
select public.t_expect_error('select public.create_booking(''x'',''2027-01-10'',''2027-01-15'',''Sven'',''Müller'')', 'permission denied');
rollback;

-- ===== Konto ohne Profil =====
begin; set local role authenticated; set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004"}';
select public.t_expect_error('select public.create_booking(''x'',''2027-01-10'',''2027-01-15'',''Sven'',''Müller'')', 'Keine Berechtigung');
select public.t_assert((select count(*) from public.app_settings) = 0, 'Konto ohne Profil sieht keine Einstellungen');
select public.t_assert((select count(*) from public.list_selectable_recipients()) = 0, 'Konto ohne Profil sieht keine Empfänger');
rollback;

-- ===== U1 erstellt =====
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
select public.t_assert((public.create_booking('Skiwoche','2027-01-10','2027-01-15','  Sven ','  Müller   ', null, 'bestaetigt') ->> 'history_id') is not null, 'U1 erstellt Aufenthalt, history_id zurück');
select public.t_assert((select guest_full_name from public.bookings where title='Skiwoche') = 'Sven Müller', 'Name normalisiert');
select public.t_assert((select created_by from public.bookings where title='Skiwoche') = '00000000-0000-0000-0000-000000000001', 'created_by = U1');
select public.create_booking('Familie','2027-01-20','2027-01-25','Anna   Maria','von    Berg');
select public.t_assert((select guest_first_name||'|'||guest_last_name from public.bookings where title='Familie') = 'Anna Maria|von Berg', 'Mehrfach-Leerzeichen bereinigt');
-- Namensvalidierung
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''Sven'','''')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''   '',''   '')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''S'',''Müller'')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''Sven'',''M'')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''Sven2'',''Müller'')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''Sven'',''M.'')', 'vollständigen Vor- und Nachnamen');
select public.t_expect_error('select public.create_booking(''A'',''2027-02-01'',''2027-02-03'',''Sven'',''<script>'')', 'vollständigen Vor- und Nachnamen');
-- direkter Insert umgeht RPC, Trigger greift trotzdem
select public.t_expect_error($q$insert into public.bookings (title, arrival, departure, guest_first_name, guest_last_name) values ('x','2027-02-01','2027-02-03','Sven','')$q$, 'vollständigen');
-- created_by-Spoofing
insert into public.bookings (title, arrival, departure, guest_first_name, guest_last_name, created_by) values ('Spoof','2027-03-01','2027-03-03','Zoe','Ziegler','00000000-0000-0000-0000-00000000000a');
select public.t_assert((select created_by from public.bookings where title='Spoof') = '00000000-0000-0000-0000-000000000001', 'created_by kann nicht gefälscht werden');
-- Datum
select public.t_expect_error('select public.create_booking(''A'',''2027-02-03'',''2027-02-03'',''Sven'',''Müller'')', 'Abreisedatum muss nach');
-- Überschneidung
select public.t_assert((select count(*) from public.find_overlapping_bookings('2027-01-15','2027-01-20', null)) = 0, 'Wechseltag ist keine Überschneidung');
select public.t_assert((select count(*) from public.find_overlapping_bookings('2027-01-14','2027-01-21', null)) = 2, 'Überschneidung mit 2 Aufenthalten erkannt');
-- Rechte U1
select public.t_assert((select count(*) from public.booking_history) = 0, 'U1 sieht keinen Verlauf');
select public.t_assert((select count(*) from public.email_recipients) = 0, 'U1 sieht keine Empfänger-Adressen');
select public.t_assert((select label from public.list_selectable_recipients() limit 1) = 'Haushälterin', 'U1 sieht Empfänger-Bezeichnung');
select public.t_expect_error($q$insert into public.profiles (id, username, first_name, last_name, role) values ('00000000-0000-0000-0000-000000000004','hack','Ha','Ck','admin')$q$, 'permission denied');
select public.t_expect_error($q$update public.profiles set role='admin' where id = auth.uid()$q$, 'permission denied');
update public.app_settings set users_can_edit_all = true;
select public.t_assert((select users_can_edit_all from public.app_settings) = false, 'U1 kann Einstellungen nicht ändern');
select public.t_expect_error($q$insert into public.email_log (recipient_email, subject, event, status) values ('a@b.ch','x','erstellt','gesendet')$q$, 'permission denied');
select public.t_expect_error($q$select public.bootstrap_admin('user1','Max','Mustermann')$q$, 'permission denied');
reset role; reset request.jwt.claims;

-- ===== U2: fremde Einträge =====
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public.t_assert((select count(*) from public.bookings) = 3, 'U2 sieht alle Einträge');
select public.t_expect_error($q$select public.update_booking((select id from public.bookings where title='Skiwoche'),'Hack','2027-01-10','2027-01-16','Sven','Müller')$q$, 'nicht bearbeiten');
select public.t_expect_error($q$select public.delete_booking((select id from public.bookings where title='Skiwoche'))$q$, 'nicht löschen');
reset role; reset request.jwt.claims;

-- ===== Inaktiver Benutzer =====
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003"}';
select public.t_assert((select count(*) from public.bookings) = 0, 'Inaktiver Benutzer sieht nichts');
reset role; reset request.jwt.claims;

-- ===== Admin =====
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select public.t_assert((select count(*) from public.email_recipients where email='haus@example.com') = 1, 'Admin sieht Empfänger, E-Mail normalisiert');
select public.t_assert((public.update_booking((select id from public.bookings where title='Skiwoche'),'Skiwoche','2027-01-10','2027-01-16','Sven','Müller',null,'bestaetigt') ->> 'history_id') is not null, 'Admin ändert fremden Eintrag');
select public.t_assert((select sequence from public.bookings where title='Skiwoche') = 1, 'SEQUENCE erhöht');
select public.t_assert((select changes->0->>'label' from public.booking_history where action='geaendert' limit 1) = 'Abreisedatum', 'Verlauf enthält Änderung Abreisedatum');
select public.t_assert((select changes->0->>'old' from public.booking_history where action='geaendert' limit 1) = '2027-01-15', 'Verlauf alter Wert');
select public.t_assert((select actor_name from public.booking_history where action='geaendert' limit 1) = 'Anna Admin', 'Verlauf Akteur');
select public.t_assert((public.update_booking((select id from public.bookings where title='Familie'),'Familie','2027-01-20','2027-01-25','Anna Maria','von Berg',null,'storniert')->>'history_id') is not null, 'Stornierung');
select public.t_assert((select count(*) from public.booking_history where action='storniert') = 1, 'Verlauf: storniert');
select public.t_assert((select count(*) from public.find_overlapping_bookings('2027-01-20','2027-01-25', null)) = 0, 'Stornierte blockieren nicht');
update public.app_settings set users_can_edit_all = true;
select public.t_assert((select users_can_edit_all from public.app_settings) = true, 'Admin ändert Einstellung');
select public.t_expect_error($q$update public.app_settings set app_url = 'javascript:alert(1)'$q$, 'violates check');
select public.t_assert((select count(*) from public.booking_history) >= 5, 'Admin sieht Verlauf');
reset role; reset request.jwt.claims;

-- ===== U2 darf jetzt fremde bearbeiten =====
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002"}';
select public.t_assert((public.update_booking((select id from public.bookings where title='Spoof'),'Spoof','2027-03-01','2027-03-04','Zoe','Ziegler')->>'history_id') is not null, 'U2 ändert fremden Eintrag mit Freigabe');
select public.t_assert((public.delete_booking((select id from public.bookings where title='Spoof'))->>'history_id') is not null, 'U2 löscht mit Freigabe');
reset role; reset request.jwt.claims;
select public.t_assert((select count(*) from public.booking_history where action='geloescht' and old_data->>'title'='Spoof') = 1, 'Löschung im Verlauf mit Snapshot');

-- Letzter Admin
select public.t_expect_error($q$update public.profiles set active=false where username='admin'$q$, 'letzte aktive Administrator');
-- Vorlieben
set role authenticated; set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001"}';
insert into public.notification_preferences (user_id, notify_on_create) values (auth.uid(), false);
select public.t_expect_error($q$insert into public.notification_preferences (user_id) values ('00000000-0000-0000-0000-000000000002')$q$, 'row-level security');
reset role; reset request.jwt.claims;
-- Empfänger löschen, obwohl schon an ihn versendet wurde (Fix ber_target)
insert into public.email_recipients (id,label,email) values ('99999999-0000-0000-0000-000000000001','Alt','alt@example.com');
insert into public.booking_email_recipients (history_id, recipient_id, email, event)
  select id, '99999999-0000-0000-0000-000000000001', 'alt@example.com', action from public.booking_history limit 1;
delete from public.email_recipients where id='99999999-0000-0000-0000-000000000001';
select public.t_assert((select count(*) from public.booking_email_recipients where email='alt@example.com' and recipient_id is null) = 1, 'Empfänger gelöscht, Zustellung bleibt erhalten');
\echo ALLE_DB_TESTS_OK
