-- ReaktifTakip · Supabase veritabanı kuralları (yetki fonksiyonları ve RLS politikaları)
-- Anlık görüntü: 17.12.2026. Proje "reaktif" (vppwwoqhkpulprbxlllp).
-- Veritabanı sıfırdan kurulacaksa: tablolar (public.docs, public.app_users, public.leases) oluşturulduktan sonra çalıştırılır.
-- Veriler burada yok; yalnız kurallar.

create schema if not exists app;

CREATE OR REPLACE FUNCTION app.root_of(c text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$ select split_part(c,'/',1) $function$;

CREATE OR REPLACE FUNCTION app.coll_of(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$ select case when position('/' in p)>0 then regexp_replace(p,'/[^/]*$','') else '' end $function$;

CREATE OR REPLACE FUNCTION app.coll_module(c text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'app'
AS $function$
  select case app.root_of(c)
    when 'kayit' then 'ziyaret'
    when 'program' then 'program' when 'rapor' then 'program'
    when 'onay' then 'onay'
    when 'cari' then 'cari'
    when 'surec' then 'surec' when 'surecRed' then 'surec'
    when 'gorev' then 'gorev' when 'talep' then 'talep'
    when 'toplanti' then 'toplanti' when 'belge' then 'belge'
    when 'ihale' then 'ihale' when 'siparis' then 'uretim'
    when 'uretimFis' then 'fis' when 'stokHareket' then 'fis'
    when 'urun' then 'urun' when 'urunAyar' then 'urun'
    when 'aktarim' then 'aktarim'
    when 'fatura' then 'fatura' when 'faturaAyar' then 'fatura'
    when 'ekstre' then 'ekstre' when 'ekstreAyar' then 'ekstre'
    when 'degerlendirme' then 'yonetim' when 'aiAnaliz' then 'yonetim'
    when 'haftaOzet' then 'ozet'
    when 'toplantiMali' then '#mali' when 'siparisMali' then '#mali' when 'urunMali' then '#mali'
    when 'gecmis' then '#gecmis'
    when 'personel' then '#kullanici' when 'rol' then '#kullanici' when 'yetki' then '#kullanici'
    when 'ayar' then '#admin'
    when 'kullanici' then '#kendi_kullanici'
    when 'rakip' then '#rakip'
    when 'data' then '#data'
    else '#ortak' end $function$;

CREATE OR REPLACE FUNCTION app.deep_merge(a jsonb, b jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO 'app'
AS $function$
declare k text; v jsonb; r jsonb := coalesce(a,'{}'::jsonb);
begin
  if jsonb_typeof(r) <> 'object' then r := '{}'::jsonb; end if;
  for k, v in select * from jsonb_each(b) loop
    if jsonb_typeof(v) = 'object' and v ? '__delete__' and (v->>'__delete__') = 'true' then
      r := r - k;
    elsif jsonb_typeof(v) = 'object' and jsonb_typeof(r->k) = 'object' then
      r := jsonb_set(r, array[k], app.deep_merge(r->k, v));
    else
      r := jsonb_set(r, array[k], v);
    end if;
  end loop;
  return r;
end $function$;

CREATE OR REPLACE FUNCTION app.rol_varsayilan() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $function$
select '{
 "Yönetici":{"kapsam":"tum","mali":true,"excel":true,"gorevAtama":true,"mod":{"benim":"duz","ziyaret":"duz","program":"duz","onay":"duz","cari":"duz","surec":"duz","asistan":"duz","gorev":"duz","talep":"duz","toplanti":"duz","belge":"duz","ihale":"duz","uretim":"duz","fis":"duz","urun":"duz","rakip":"duz","fatura":"duz","ekstre":"duz","yonetim":"duz","ozet":"duz","aktarim":"duz","gecmis":"duz","kullanici":"duz"}},
 "Satış Temsilcisi":{"kapsam":"kendi","mali":false,"excel":false,"gorevAtama":false,"mod":{"benim":"duz","ziyaret":"duz","program":"duz","onay":"yok","cari":"duz","surec":"gor","asistan":"yok","gorev":"duz","talep":"duz","toplanti":"duz","belge":"duz","ihale":"gor","uretim":"duz","fis":"yok","urun":"gor","rakip":"duz","fatura":"yok","ekstre":"yok","yonetim":"yok","ozet":"gor","aktarim":"yok","gecmis":"yok","kullanici":"yok"}},
 "Üretim / Fabrika":{"kapsam":"tum","mali":false,"excel":false,"gorevAtama":false,"mod":{"benim":"duz","ziyaret":"yok","program":"yok","onay":"yok","cari":"gor","surec":"yok","asistan":"yok","gorev":"duz","talep":"duz","toplanti":"yok","belge":"gor","ihale":"gor","uretim":"duz","fis":"duz","urun":"gor","rakip":"yok","fatura":"yok","ekstre":"yok","yonetim":"yok","ozet":"yok","aktarim":"yok","gecmis":"yok","kullanici":"yok"}},
 "Ustabaşı / Üretim işçisi":{"kapsam":"tum","mali":false,"excel":false,"gorevAtama":false,"mod":{"benim":"duz","ziyaret":"yok","program":"yok","onay":"yok","cari":"yok","surec":"yok","asistan":"yok","gorev":"yok","talep":"yok","toplanti":"yok","belge":"yok","ihale":"yok","uretim":"gor","fis":"duz","urun":"gor","rakip":"yok","fatura":"yok","ekstre":"yok","yonetim":"yok","ozet":"yok","aktarim":"yok","gecmis":"yok","kullanici":"yok"}}
}'::jsonb $function$;

CREATE OR REPLACE FUNCTION app.lvl(perms jsonb, c text, p text) RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'app'
AS $function$
declare m text := app.coll_module(c); v text;
begin
  if not coalesce((perms->>'aktif')::boolean,false) then return 0; end if;
  if coalesce((perms->>'admin')::boolean,false) then return 2; end if;
  if m = '#kendi_kullanici' then
    return case when p = 'kullanici/'||(perms->>'uid') then 2 else 1 end; end if;
  if m = '#kullanici' then
    if not coalesce((perms->>'onay')::boolean,false) then return 1; end if;
    return case perms->'mod'->>'kullanici' when 'duz' then 2 else 1 end; end if;
  if m = '#data' then
    return case when c like 'data/users/'||(perms->>'uid')||'%' then 2 else 0 end; end if;
  if m = '#rakip' then
    if c like 'rakip/'||(perms->>'uid')||'%' then return 2; end if;
    return 0; end if;
  if not coalesce((perms->>'onay')::boolean,false) then
    return case when m in ('#ortak') then 1 else 0 end; end if;
  if m = '#admin' then return 1; end if;
  if m = '#ortak' then return 2; end if;
  if m = '#gecmis' then return 2; end if;
  if m = '#mali' then return case when coalesce((perms->>'mali')::boolean,false) then 2 else 0 end; end if;
  v := perms->'mod'->>m;
  return case v when 'duz' then 2 when 'gor' then 1 else 0 end;
end $function$;

CREATE OR REPLACE FUNCTION app.my_perms() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'app'
AS $function$
declare u public.app_users; y jsonb; p jsonb; r jsonb; d jsonb; m jsonb;
begin
  select * into u from public.app_users where id = auth.uid();
  if not found or not u.aktif then return '{"aktif":false}'::jsonb; end if;
  if u.admin then return jsonb_build_object('aktif',true,'admin',true,'mali',true,'uid',u.id); end if;
  select data into y from public.docs where path = 'yetki/'||u.id::text;
  if y is null or coalesce((y->>'onay')::boolean,false) = false then
    return jsonb_build_object('aktif',true,'admin',false,'onay',false,'uid',u.id); end if;
  select data into p from public.docs where coll='personel' and coalesce((data->>'sil')::boolean,false)=false
     and lower(data->>'ad') = lower(y->>'personel') limit 1;
  if p is not null and (p->>'aktif') = 'false' then
    return jsonb_build_object('aktif',true,'admin',false,'onay',false,'uid',u.id); end if;
  d := coalesce(app.rol_varsayilan()->(y->>'rol'), app.rol_varsayilan()->'Satış Temsilcisi');
  select data into r from public.docs where coll='rol' and data->>'ad' = y->>'rol' limit 1;
  m := coalesce(d->'mod','{}'::jsonb) || coalesce(r->'mod','{}'::jsonb) || coalesce(y->'mod','{}'::jsonb);
  return jsonb_build_object('aktif',true,'admin',false,'onay',true,'uid',u.id,'mod',m,
    'mali', coalesce((y->>'mali')::boolean,(r->>'mali')::boolean,(d->>'mali')::boolean,false));
end $function$;

-- Tablolar: public.docs, public.app_users, public.leases (üçünde de RLS açık)
create policy users_read on public.app_users as PERMISSIVE for SELECT to authenticated using ((select coalesce(((app.my_perms() ->> 'aktif'))::boolean, false)));
create policy docs_del on public.docs as PERMISSIVE for DELETE to authenticated using ((app.lvl((select app.my_perms()), coll, path) >= 2));
create policy docs_ins on public.docs as PERMISSIVE for INSERT to authenticated with check ((app.lvl((select app.my_perms()), coll, path) >= 2));
create policy docs_read on public.docs as PERMISSIVE for SELECT to authenticated using ((app.lvl((select app.my_perms()), coll, path) >= 1));
create policy docs_upd on public.docs as PERMISSIVE for UPDATE to authenticated using ((app.lvl((select app.my_perms()), coll, path) >= 2)) with check ((app.lvl((select app.my_perms()), coll, path) >= 2));
create policy leases_all on public.leases as PERMISSIVE for ALL to authenticated using ((select coalesce(((app.my_perms() ->> 'aktif'))::boolean, false))) with check ((select coalesce(((app.my_perms() ->> 'aktif'))::boolean, false)));
create policy dosya_oku on storage.objects as PERMISSIVE for SELECT to authenticated using (((bucket_id = 'dosyalar') and (select coalesce(((app.my_perms() ->> 'aktif'))::boolean, false))));
create policy dosya_yaz on storage.objects as PERMISSIVE for INSERT to authenticated with check (((bucket_id = 'dosyalar') and (select coalesce(((app.my_perms() ->> 'aktif'))::boolean, false))));
