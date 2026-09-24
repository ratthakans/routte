-- Communities and the old paid tiers are gone (decided 2026-09-23), but their
-- badges were still active: the merchant perk builder offered "Digital Nomads
-- Thailand", "Thai Programmer Assoc.", "Chiang Mai Nomads", "Microsoft" and
-- "Vanguard" as audiences, and members who held a community badge still saw it
-- on their Passport. Retire them (rows and holdings kept — nothing deleted);
-- only the two live tiers remain, with the brand name written as copy.
update public.badges set status = 'retired'
 where status = 'active'
   and (source in ('community', 'corporate') or (source = 'tier' and tier = 'vip'));

update public.badges set name = 'Routte Pro' where source = 'tier' and tier = 'pro' and name = 'ROUTTE Pro';
