# Demo catalogue

300 fictional Chiang Mai venues for keynotes, the launch night and App Store
screenshots. **None of them exist.** Names, hosts and stories are invented and
were checked against the city's real OpenStreetMap places and the live POI table.

## How it is kept away from members

- Rows are `source = 'demo'` in the city `Demo Chiang Mai`. Every member-facing
  read keys on `Chiang Mai%`, which that city does not match.
- The `pois` read policy hides demo rows from anyone who is not an admin or has
  the `demo` role (`public.can_see_demo()`).
- The route engine only builds a route in a `Demo …` city for admin/demo
  accounts (checked before the cache), and never tops it up with Google.

## Using it

Account → **Demo mode** (visible to admin and demo accounts only) switches the
city to `Demo Chiang Mai`; switch it off to return to the real city. To let a
presenter's account use it:

```sql
insert into public.user_roles (user_id, role)
select id, 'demo' from auth.users where email = '<presenter email>';
```

## Rebuilding

```bash
node scripts/demo-seed/build-sql.mjs photo-map.json > demo-seed.sql
npx supabase db query --linked -f demo-seed.sql
```

The SQL deletes every `source = 'demo'` row first. Photos live in the public
`poi-photos` bucket under `demo/`; all are CC0 or public domain from Openverse,
with each photo's source kept in `photo-credits.json` and in `source_data.photo`.

Remove everything: `delete from public.pois where source = 'demo';` and delete
`poi-photos/demo/`.
