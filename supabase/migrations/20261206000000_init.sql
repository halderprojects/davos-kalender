-- =====================================================================
--  Davos-Wohnungskalender – vollständiges Datenbankschema
--  Ausführen: Supabase → SQL Editor → gesamten Inhalt einfügen → "Run"
--  (oder automatisch über den GitHub-Workflow "Supabase deploy")
--
--  Sicherheitskonzept:
--   * Jede Tabelle hat Row Level Security (RLS).
--   * Nur aktive, durch den Administrator angelegte Benutzer (Tabelle profiles)
--     dürfen überhaupt Daten lesen. Ein Konto ohne Profil sieht NICHTS.
--   * Profile, Versandprotokolle und Zustellungen werden ausschließlich
--     serverseitig (Edge Functions mit Secret Key) geschrieben.
--   * Namensprüfung, Datumsprüfung und Änderungsverlauf laufen als Trigger in
--     der Datenbank und können vom Browser aus nicht umgangen werden.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Typen
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'user');
create type public.booking_status as enum ('angefragt', 'vorlaeufig', 'bestaetigt', 'storniert');
create type public.history_action as enum ('erstellt', 'geaendert', 'storniert', 'geloescht');
create type public.delivery_status as enum ('ausstehend', 'gesendet', 'fehlgeschlagen');

-- ---------------------------------------------------------------------
-- Hilfsfunktion: updated_at automatisch setzen
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Namensprüfung (identische Regeln wie im Frontend)
-- ---------------------------------------------------------------------
create or replace function public.normalize_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g'), '');
$$;

create or replace function public.is_valid_name_part(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p is not null
     and p = public.normalize_name(p)
     and char_length(p) <= 80
     and char_length(regexp_replace(p, '[[:space:]''’.-]', '', 'g')) >= 2
     and p !~ '[0-9_@#$%&*+=<>{}|\\/:;"!?~^§€£¥(),]'
     and position('[' in p) = 0
     and position(']' in p) = 0;
$$;

-- ---------------------------------------------------------------------
-- Profile (Benutzer)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique
              check (username ~ '^[a-z0-9][a-z0-9._-]{1,30}[a-z0-9]$'),
  first_name  text not null check (char_length(first_name) between 1 and 80),
  last_name   text not null check (char_length(last_name) between 1 and 80),
  role        public.app_role not null default 'user',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Benutzerprofile. Werden nur vom Administrator über die Edge Function admin-users angelegt.';

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Es muss immer mindestens ein aktiver Administrator existieren.
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining int;
begin
  if (tg_op = 'DELETE' and old.role = 'admin' and old.active)
     or (tg_op = 'UPDATE' and old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active)) then
    select count(*) into remaining
      from public.profiles
     where role = 'admin' and active and id <> old.id;
    if remaining = 0 then
      raise exception 'Der letzte aktive Administrator kann nicht entfernt oder deaktiviert werden.'
        using errcode = 'check_violation';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger profiles_protect_last_admin before update or delete on public.profiles
  for each row execute function public.protect_last_admin();

-- Berechtigungs-Hilfsfunktionen (SECURITY DEFINER, damit RLS-Policies sie nutzen können)
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.active and p.role = 'admin');
$$;

-- ---------------------------------------------------------------------
-- Einstellungen (genau eine Zeile)
-- ---------------------------------------------------------------------
create table public.app_settings (
  id                          smallint primary key default 1 check (id = 1),
  apartment_name              text not null default 'Ferienwohnung Davos' check (char_length(apartment_name) between 2 and 80),
  users_can_edit_all          boolean not null default false,
  users_can_notify            boolean not null default true,
  users_can_add_manual_emails boolean not null default true,
  max_manual_emails           int not null default 5 check (max_manual_emails between 0 and 20),
  notify_on_create            boolean not null default true,
  notify_on_update            boolean not null default true,
  notify_on_delete            boolean not null default true,
  attach_ics_default          boolean not null default true,
  email_enabled               boolean not null default true,
  email_from_name             text not null default 'Davos Kalender' check (char_length(email_from_name) between 2 and 60 and email_from_name !~ '[<>"\r\n]'),
  email_reply_to              text check (email_reply_to is null or email_reply_to ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$'),
  email_subject_prefix        text check (email_subject_prefix is null or (char_length(email_subject_prefix) <= 30 and email_subject_prefix !~ '[\r\n]')),
  app_url                     text check (app_url is null or app_url ~ '^https://[^\s<>"]+$'),
  daily_email_limit_per_user  int not null default 60 check (daily_email_limit_per_user between 1 and 500),
  session_timeout_minutes     int not null default 120 check (session_timeout_minutes between 5 and 10080),
  updated_at                  timestamptz not null default now(),
  updated_by                  uuid references public.profiles (id) on delete set null
);
insert into public.app_settings (id) values (1);

create or replace function public.app_settings_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.id := 1;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;
create trigger app_settings_touch before update on public.app_settings
  for each row execute function public.app_settings_before_update();

-- ---------------------------------------------------------------------
-- Aufenthalte (Bookings)
-- ---------------------------------------------------------------------
create table public.bookings (
  id                uuid primary key default gen_random_uuid(),
  title             text not null check (char_length(title) between 1 and 120),
  arrival           date not null,
  departure         date not null,
  guest_first_name  text not null check (public.is_valid_name_part(guest_first_name)),
  guest_last_name   text not null check (public.is_valid_name_part(guest_last_name)),
  guest_full_name   text generated always as (guest_first_name || ' ' || guest_last_name) stored,
  notes             text check (notes is null or char_length(notes) <= 2000),
  status            public.booking_status,
  color             text not null default '#1e4e8c' check (color ~ '^#[0-9a-fA-F]{6}$'),
  sequence          int not null default 0,
  created_by        uuid references public.profiles (id) on delete set null,
  updated_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint bookings_dates_valid check (departure > arrival),
  constraint bookings_max_length check (departure - arrival <= 365)
);
create index bookings_range_idx on public.bookings (arrival, departure);
create index bookings_guest_idx on public.bookings (lower(guest_full_name));

-- Normalisieren + Prüfen + Metadaten setzen (läuft VOR jeder Speicherung)
create or replace function public.bookings_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title            := public.normalize_name(new.title);
  new.guest_first_name := public.normalize_name(new.guest_first_name);
  new.guest_last_name  := public.normalize_name(new.guest_last_name);
  new.notes            := nullif(btrim(coalesce(new.notes, '')), '');

  if new.title is null then
    raise exception 'Bitte gib einen Titel für den Aufenthalt an.' using errcode = 'check_violation';
  end if;
  if not public.is_valid_name_part(new.guest_first_name) or not public.is_valid_name_part(new.guest_last_name) then
    raise exception 'Bitte gib den vollständigen Vor- und Nachnamen der Hauptperson an.' using errcode = 'check_violation';
  end if;
  if new.departure <= new.arrival then
    raise exception 'Das Abreisedatum muss nach dem Anreisedatum liegen.' using errcode = 'check_violation';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.updated_by := new.created_by;
    new.created_at := now();
    new.updated_at := now();
    new.sequence   := 0;
  else
    new.id         := old.id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.updated_at := now();
    new.sequence   := old.sequence + 1;
  end if;
  return new;
end;
$$;

create trigger bookings_before_write before insert or update on public.bookings
  for each row execute function public.bookings_before_write();

-- Darf der aktuelle Benutzer einen Eintrag mit diesem Ersteller bearbeiten/löschen?
create or replace function public.can_edit_booking(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (public.is_active_user()
          and (p_owner = auth.uid()
               or coalesce((select s.users_can_edit_all from public.app_settings s where s.id = 1), false)));
$$;

-- ---------------------------------------------------------------------
-- Änderungsverlauf
-- ---------------------------------------------------------------------
create table public.booking_history (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null,              -- bewusst ohne FK: Verlauf bleibt nach Löschung erhalten
  action      public.history_action not null,
  actor_id    uuid references public.profiles (id) on delete set null,
  actor_name  text not null,
  old_data    jsonb,
  new_data    jsonb,
  changes     jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);
create index booking_history_booking_idx on public.booking_history (booking_id, created_at desc);
create index booking_history_created_idx on public.booking_history (created_at desc);

create or replace function public.booking_snapshot(b public.bookings)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id, 'title', b.title, 'arrival', b.arrival, 'departure', b.departure,
    'guest_first_name', b.guest_first_name, 'guest_last_name', b.guest_last_name,
    'notes', b.notes, 'status', b.status, 'color', b.color, 'sequence', b.sequence,
    'created_by', b.created_by, 'created_at', b.created_at, 'updated_at', b.updated_at
  );
$$;

create or replace function public.bookings_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_name text;
  v_action public.history_action;
  v_changes jsonb := '[]'::jsonb;
  v_id uuid;
  v_old jsonb;
  v_new jsonb;
  f record;
begin
  select p.first_name || ' ' || p.last_name into v_name from public.profiles p where p.id = v_actor;
  v_name := coalesce(v_name, 'System');

  if tg_op = 'INSERT' then
    v_action := 'erstellt';
    v_new := public.booking_snapshot(new);
  elsif tg_op = 'DELETE' then
    v_action := 'geloescht';
    v_old := public.booking_snapshot(old);
  else
    v_old := public.booking_snapshot(old);
    v_new := public.booking_snapshot(new);
    for f in
      select * from (values
        ('title', 'Titel'), ('arrival', 'Anreisedatum'), ('departure', 'Abreisedatum'),
        ('guest_first_name', 'Vorname der Hauptperson'), ('guest_last_name', 'Nachname der Hauptperson'),
        ('notes', 'Notizen'), ('status', 'Status'), ('color', 'Farbe')
      ) as t(field, label)
    loop
      if (v_old -> f.field) is distinct from (v_new -> f.field) then
        v_changes := v_changes || jsonb_build_array(jsonb_build_object(
          'field', f.field, 'label', f.label, 'old', v_old -> f.field, 'new', v_new -> f.field));
      end if;
    end loop;
    if jsonb_array_length(v_changes) = 0 then
      return null; -- nichts Wesentliches geändert
    end if;
    if new.status = 'storniert' and old.status is distinct from 'storniert' then
      v_action := 'storniert';
    else
      v_action := 'geaendert';
    end if;
  end if;

  insert into public.booking_history (booking_id, action, actor_id, actor_name, old_data, new_data, changes)
  values (coalesce(new.id, old.id), v_action, v_actor, v_name, v_old, v_new, v_changes)
  returning id into v_id;

  perform set_config('app.last_history_id', v_id::text, true);
  return null;
end;
$$;

create trigger bookings_after_write after insert or update or delete on public.bookings
  for each row execute function public.bookings_after_write();

-- ---------------------------------------------------------------------
-- E-Mail-Empfänger
-- ---------------------------------------------------------------------
create table public.email_recipients (
  id          uuid primary key default gen_random_uuid(),
  label       text not null check (char_length(btrim(label)) between 2 and 80),
  email       text not null unique check (email ~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' and char_length(email) <= 254),
  description text check (description is null or char_length(description) <= 160),
  active      boolean not null default true,
  is_default  boolean not null default false,
  sort_order  int not null default 100,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger email_recipients_touch before update on public.email_recipients
  for each row execute function public.touch_updated_at();

create or replace function public.email_recipients_normalize()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(btrim(new.email));
  new.label := btrim(new.label);
  new.description := nullif(btrim(coalesce(new.description, '')), '');
  return new;
end;
$$;
create trigger email_recipients_normalize before insert or update on public.email_recipients
  for each row execute function public.email_recipients_normalize();

-- Normale Benutzer sehen NUR Bezeichnung/Funktion, nie die E-Mail-Adressen.
create or replace function public.list_selectable_recipients()
returns table (id uuid, label text, description text, is_default boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.label, r.description, r.is_default
    from public.email_recipients r
   where r.active and public.is_active_user()
   order by r.sort_order, r.label;
$$;

-- Persönliche Benachrichtigungs-Einstellungen
create table public.notification_preferences (
  user_id                  uuid primary key references public.profiles (id) on delete cascade,
  notify_on_create         boolean,
  notify_on_update         boolean,
  notify_on_delete         boolean,
  attach_ics               boolean,
  preselected_recipient_ids uuid[] not null default '{}',
  updated_at               timestamptz not null default now()
);
create trigger notification_preferences_touch before update on public.notification_preferences
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Zustellungen pro Aufenthalt und Versandprotokoll
-- ---------------------------------------------------------------------
create table public.booking_email_recipients (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid references public.bookings (id) on delete set null,
  history_id      uuid not null references public.booking_history (id) on delete cascade,
  recipient_id    uuid references public.email_recipients (id) on delete set null,
  manual_email    text,
  email           text not null,
  event           public.history_action not null,
  attach_ics      boolean not null default false,
  status          public.delivery_status not null default 'ausstehend',
  attempts        int not null default 0,
  last_attempt_at timestamptz,
  last_error      text,
  requested_by    uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint ber_target check (recipient_id is not null or manual_email is not null)
);
create index ber_history_idx on public.booking_email_recipients (history_id);
create index ber_booking_idx on public.booking_email_recipients (booking_id);
create index ber_requested_idx on public.booking_email_recipients (requested_by, created_at desc);

-- Protokoll: bewusst nur Adresse, Betreff, Status, Fehler – keine Inhalte/Notizen.
create table public.email_log (
  id                  uuid primary key default gen_random_uuid(),
  booking_id          uuid references public.bookings (id) on delete set null,
  history_id          uuid references public.booking_history (id) on delete set null,
  delivery_id         uuid references public.booking_email_recipients (id) on delete set null,
  recipient_email     text not null,
  subject             text not null,
  event               public.history_action not null,
  status              public.delivery_status not null,
  error_message       text,
  provider            text not null default 'resend',
  provider_message_id text,
  triggered_by        uuid references public.profiles (id) on delete set null,
  sent_at             timestamptz not null default now()
);
create index email_log_sent_idx on public.email_log (sent_at desc);

-- Alte Protokolle (Standard: älter als 365 Tage) löschen – Datensparsamkeit.
create or replace function public.purge_old_email_logs(p_days int default 365)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  delete from public.email_log where sent_at < now() - make_interval(days => greatest(p_days, 30));
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC-Funktionen für das Frontend (laufen mit den Rechten des Aufrufers → RLS greift)
-- ---------------------------------------------------------------------
create or replace function public.create_booking(
  p_title text, p_arrival date, p_departure date,
  p_first_name text, p_last_name text,
  p_notes text default null, p_status public.booking_status default null, p_color text default '#1e4e8c'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b public.bookings;
begin
  if not public.is_active_user() then
    raise exception 'Keine Berechtigung.' using errcode = 'insufficient_privilege';
  end if;
  perform set_config('app.last_history_id', '', true);
  insert into public.bookings (title, arrival, departure, guest_first_name, guest_last_name, notes, status, color)
  values (p_title, p_arrival, p_departure, p_first_name, p_last_name, p_notes, p_status, coalesce(p_color, '#1e4e8c'))
  returning * into b;
  return jsonb_build_object('booking', to_jsonb(b), 'history_id', nullif(current_setting('app.last_history_id', true), ''));
end;
$$;

create or replace function public.update_booking(
  p_id uuid, p_title text, p_arrival date, p_departure date,
  p_first_name text, p_last_name text,
  p_notes text default null, p_status public.booking_status default null, p_color text default '#1e4e8c'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b public.bookings;
begin
  perform set_config('app.last_history_id', '', true);
  update public.bookings
     set title = p_title, arrival = p_arrival, departure = p_departure,
         guest_first_name = p_first_name, guest_last_name = p_last_name,
         notes = p_notes, status = p_status, color = coalesce(p_color, color)
   where id = p_id
  returning * into b;
  if not found then
    raise exception 'Der Aufenthalt wurde nicht gefunden oder du darfst ihn nicht bearbeiten.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object('booking', to_jsonb(b), 'history_id', nullif(current_setting('app.last_history_id', true), ''));
end;
$$;

create or replace function public.delete_booking(p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted uuid;
begin
  perform set_config('app.last_history_id', '', true);
  delete from public.bookings where id = p_id returning id into v_deleted;
  if v_deleted is null then
    raise exception 'Der Aufenthalt wurde nicht gefunden oder du darfst ihn nicht löschen.' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object('id', v_deleted, 'history_id', nullif(current_setting('app.last_history_id', true), ''));
end;
$$;

-- Überschneidungen (stornierte Aufenthalte blockieren nicht; Wechseltag ist erlaubt)
create or replace function public.find_overlapping_bookings(p_arrival date, p_departure date, p_exclude uuid default null)
returns table (id uuid, title text, guest_full_name text, arrival date, departure date, status public.booking_status)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.id, b.title, b.guest_full_name, b.arrival, b.departure, b.status
    from public.bookings b
   where b.arrival < p_departure
     and p_arrival < b.departure
     and b.status is distinct from 'storniert'
     and (p_exclude is null or b.id <> p_exclude)
   order by b.arrival;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles                 enable row level security;
alter table public.app_settings             enable row level security;
alter table public.bookings                 enable row level security;
alter table public.booking_history          enable row level security;
alter table public.email_recipients         enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.booking_email_recipients enable row level security;
alter table public.email_log                enable row level security;

-- profiles: lesen für aktive Benutzer; schreiben NUR serverseitig (Edge Function)
create policy profiles_select on public.profiles
  for select to authenticated using (public.is_active_user());

-- app_settings
create policy settings_select on public.app_settings
  for select to authenticated using (public.is_active_user());
create policy settings_update on public.app_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- bookings
create policy bookings_select on public.bookings
  for select to authenticated using (public.is_active_user());
create policy bookings_insert on public.bookings
  for insert to authenticated with check (public.is_active_user() and created_by = auth.uid());
create policy bookings_update on public.bookings
  for update to authenticated using (public.can_edit_booking(created_by)) with check (public.can_edit_booking(created_by));
create policy bookings_delete on public.bookings
  for delete to authenticated using (public.can_edit_booking(created_by));

-- Verlauf: nur Administratoren
create policy history_select on public.booking_history
  for select to authenticated using (public.is_admin());

-- Empfänger: nur Administratoren (normale Benutzer nutzen list_selectable_recipients)
create policy recipients_admin_all on public.email_recipients
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Persönliche Einstellungen
create policy prefs_select on public.notification_preferences
  for select to authenticated using ((user_id = auth.uid() and public.is_active_user()) or public.is_admin());
create policy prefs_insert on public.notification_preferences
  for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());
create policy prefs_update on public.notification_preferences
  for update to authenticated using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());

-- Zustellungen & Protokoll: nur Administratoren lesen; Schreiben nur serverseitig
create policy ber_select on public.booking_email_recipients
  for select to authenticated using (public.is_admin());
create policy email_log_select on public.email_log
  for select to authenticated using (public.is_admin());
create policy email_log_delete on public.email_log
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Rechte: anonyme Besucher bekommen gar nichts
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on all functions in schema public from public;

-- Zuerst alles entziehen, dann gezielt erlauben (Supabase vergibt standardmäßig breite Rechte)
revoke all on all tables in schema public from authenticated;
grant select on public.profiles, public.app_settings, public.bookings, public.booking_history,
                public.email_recipients, public.notification_preferences,
                public.booking_email_recipients, public.email_log to authenticated;
grant insert, update, delete on public.bookings to authenticated;
grant update on public.app_settings to authenticated;
grant insert, update, delete on public.email_recipients to authenticated;
grant insert, update on public.notification_preferences to authenticated;
grant delete on public.email_log to authenticated;

grant execute on function
  public.is_active_user(), public.is_admin(), public.can_edit_booking(uuid),
  public.normalize_name(text), public.is_valid_name_part(text),
  public.list_selectable_recipients(),
  public.create_booking(text, date, date, text, text, text, public.booking_status, text),
  public.update_booking(uuid, text, date, date, text, text, text, public.booking_status, text),
  public.delete_booking(uuid),
  public.find_overlapping_bookings(date, date, uuid),
  public.booking_snapshot(public.bookings)
to authenticated;

-- Trigger-Funktionen werden vom System ausgeführt; sie brauchen keine Grants für Clients.
grant execute on function public.purge_old_email_logs(int) to service_role;

-- ---------------------------------------------------------------------
-- Realtime: Änderungen sofort an alle angemeldeten Benutzer verteilen
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.bookings;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Ersteinrichtung: ersten Administrator anlegen.
-- Nur im SQL Editor ausführbar (nicht über die API).
-- Beispiel:  select public.bootstrap_admin('sven', 'Sven', 'Halder');
-- ---------------------------------------------------------------------
create or replace function public.bootstrap_admin(
  p_username text, p_first_name text, p_last_name text,
  p_email_domain text default 'benutzer.davos.local'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_username text := lower(btrim(p_username));
begin
  select u.id into v_user from auth.users u where lower(u.email) = v_username || '@' || lower(p_email_domain);
  if v_user is null then
    raise exception 'Kein Auth-Benutzer mit der E-Mail %@% gefunden. Bitte zuerst unter Authentication → Users anlegen.', v_username, p_email_domain;
  end if;
  insert into public.profiles (id, username, first_name, last_name, role, active)
  values (v_user, v_username, btrim(p_first_name), btrim(p_last_name), 'admin', true)
  on conflict (id) do update set role = 'admin', active = true;
  return 'Administrator ' || v_username || ' ist eingerichtet.';
end;
$$;
revoke all on function public.bootstrap_admin(text, text, text, text) from public, anon, authenticated;
