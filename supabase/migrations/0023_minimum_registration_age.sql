create or replace function public.enforce_minimum_registration_age()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  birth_date date;
  birth_date_text text;
begin
  birth_date_text := new.raw_user_meta_data->>'birth_date';

  if birth_date_text is null or birth_date_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'registration_invalid_birth_date' using errcode = '22023';
  end if;

  begin
    birth_date := birth_date_text::date;
  exception
    when invalid_datetime_format or datetime_field_overflow then
      raise exception 'registration_invalid_birth_date' using errcode = '22023';
  end;

  if birth_date > current_date then
    raise exception 'registration_invalid_birth_date' using errcode = '22023';
  end if;

  if age(current_date, birth_date) < interval '16 years' then
    raise exception 'registration_under_16' using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_minimum_registration_age() from public, anon, authenticated;

drop trigger if exists enforce_minimum_registration_age on auth.users;
create trigger enforce_minimum_registration_age
before insert on auth.users
for each row execute function public.enforce_minimum_registration_age();
