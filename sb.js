/* ReaktifTakip — Supabase bağlantı katmanı.
   Uygulamanın kullandığı window.claude.use("db"|"user"|"assets"|"downloads") arayüzünü
   Supabase (Postgres + Auth + Realtime + Storage) üzerinde sağlar; giriş ekranını gösterir. */
(function(){
  const SB_URL = "https://vppwwoqhkpulprbxlllp.supabase.co";
  const SB_KEY = "sb_publishable_Bf-0sdhiQurDzjkOGXUjsA_tKu9P6kc";
  const BUCKET = "dosyalar";
  const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "reaktif-auth" } });
  window.__sb = sb;
  let ME = null;          // app_users satırı
  const nameCache = new Map();

  /* ---------------- yardımcılar ---------------- */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rid = () => { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; let s = ""; const b = crypto.getRandomValues(new Uint8Array(20)); for (const x of b) s += a[x % a.length]; return s; };
  const collOf = p => p.includes("/") ? p.replace(/\/[^/]*$/, "") : "";
  const idOf = p => p.replace(/^.*\//, "");
  function mapErr(e){
    if (!e) return e;
    const m = String(e.message || e.details || e);
    const err = new Error(m);
    if (e.code === "42501" || /row-level security|permission denied/i.test(m)) { err.code = "permission_denied"; err.message = "Bu işlem için yetkiniz yok."; }
    else if (e.code === "P0002" || /not_found/.test(m)) { err.code = "not_found"; err.message = "Kayıt bulunamadı."; }
    else if (/fetch|network|Failed to fetch/i.test(m)) { err.code = "unavailable"; }
    else err.code = e.code || "unknown";
    return err;
  }
  const clean = o => JSON.parse(JSON.stringify(o === undefined ? null : o));

  /* ---------------- belge (doc) ---------------- */
  function snapOf(row, path){
    return { id: idOf(path), exists: !!row, ref: docRef(path), data: () => row ? row.data : undefined, version: row ? row.version : null };
  }
  function docRef(path){
    return {
      id: idOf(path), path,
      async get(){ const { data, error } = await sb.from("docs").select("data,version").eq("path", path).maybeSingle(); if (error) throw mapErr(error); return snapOf(data, path); },
      async set(d){ const { error } = await sb.rpc("doc_set", { p_path: path, p_data: clean(d) }); if (error) throw mapErr(error); },
      async update(d){ const { error } = await sb.rpc("doc_update", { p_path: path, p_patch: clean(d) }); if (error) throw mapErr(error); },
      async merge(d){ const { error } = await sb.rpc("doc_merge", { p_path: path, p_patch: clean(d) }); if (error) throw mapErr(error); },
      async delete(){ const { error } = await sb.from("docs").delete().eq("path", path); if (error) throw mapErr(error); },
      async acquire(o){ const { data, error } = await sb.rpc("doc_acquire", { p_path: path, p_holder: String((o && o.holder) || "x"), p_ttl_ms: Math.round((o && o.ttlMs) || 60000) }); if (error) throw mapErr(error); return { acquired: !!data }; },
      async release(o){ await sb.rpc("doc_release", { p_path: path, p_holder: String((o && o.holder) || "x") }); },
      collection(sub){ return collRef(path + "/" + sub); }
    };
  }

  /* ---------------- koleksiyon ---------------- */
  async function loadColl(coll, filter){
    const out = []; const PAGE = 500;
    for (let from = 0; ; from += PAGE){
      let q = sb.from("docs").select("path,data,version").eq("coll", coll).order("path").range(from, from + PAGE - 1);
      if (filter) q = q.eq("data->>" + filter.f, String(filter.v));
      const { data, error } = await q; if (error) throw mapErr(error);
      out.push(...data); if (data.length < PAGE) break;
    }
    return out;
  }
  function querySnap(rows, changes){
    const docs = rows.map(r => snapOf(r, r.path));
    return { docs, size: docs.length, empty: docs.length === 0, metadata: { fromCache: false, hasPendingWrites: false },
      docChanges: () => changes || docs.map(doc => ({ type: "added", doc })), forEach: fn => docs.forEach(fn) };
  }
  let chanSeq = 0;
  function collRef(coll, filter){
    return {
      id: idOf(coll), path: coll,
      doc(id){ return docRef(coll + "/" + (id || rid())); },
      where(f, op, v){ if (op !== "==") throw new Error("Yalnız == destekleniyor"); return collRef(coll, { f, v }); },
      async get(){ return querySnap(await loadColl(coll, filter)); },
      async add(d){ const r = docRef(coll + "/" + rid()); await r.set(d); return r; },
      onSnapshot(cb, onErr){
        let stopped = false, channel = null, pending = new Map(), timer = null, known = new Set();
        const flush = async () => {
          timer = null; const batch = [...pending.entries()]; pending.clear();
          const changes = [];
          const ups = batch.filter(([, t]) => t !== "removed").map(([p]) => p);
          let rows = [];
          for (let i = 0; i < ups.length; i += 100){
            const { data, error } = await sb.from("docs").select("path,data,version").in("path", ups.slice(i, i + 100));
            if (error) { onErr && onErr(mapErr(error)); return; }
            rows.push(...data);
          }
          const got = new Map(rows.map(r => [r.path, r]));
          for (const [p, t] of batch){
            if (t === "removed" || !got.has(p)) { if (known.has(p)) { known.delete(p); changes.push({ type: "removed", doc: snapOf(null, p) }); } }
            else { const r = got.get(p); changes.push({ type: known.has(p) ? "modified" : "added", doc: snapOf(r, p) }); known.add(p); }
          }
          if (!stopped && changes.length) cb(querySnap([], changes));
        };
        const queue = (p, t) => { pending.set(p, t); if (!timer) timer = setTimeout(flush, 150); };
        (async () => {
          try{
            channel = sb.channel("c" + (++chanSeq) + "_" + coll.replace(/[^a-zA-Z0-9]/g, "_"))
              .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "coll=eq." + coll }, pl => {
                const p = (pl.new && pl.new.path) || (pl.old && pl.old.path); if (!p) return;
                queue(p, pl.eventType === "DELETE" ? "removed" : "upsert");
              })
              .subscribe();
            const rows = await loadColl(coll, filter);
            if (stopped) return;
            rows.forEach(r => known.add(r.path));
            cb(querySnap(rows));
          }catch(e){ onErr && onErr(mapErr(e)); }
        })();
        return () => { stopped = true; if (channel) sb.removeChannel(channel); };
      }
    };
  }

  const db = { collection: p => collRef(p), doc: p => docRef(p) };

  /* ---------------- kullanıcı ---------------- */
  const user = {
    async isOwner(){ return !!(ME && ME.admin); },
    async canEdit(){ return !!(ME && ME.admin); },
    async can(){ return true; },
    async id(){ return ME ? ME.id : null; },
    async me(){ return { id: ME.id, name: ME.ad, username: ME.username }; },
    async profiles(ids){
      const need = [...new Set(ids || [])].filter(x => x && !nameCache.has(x));
      if (need.length){ const { data } = await sb.from("app_users").select("id,ad,username").in("id", need); (data || []).forEach(u => nameCache.set(u.id, { name: u.ad, username: u.username })); }
      const o = {}; for (const id of ids || []) if (nameCache.has(id)) o[id] = nameCache.get(id); return o;
    }
  };

  /* ---------------- dosyalar ---------------- */
  const assets = {
    async upload(file, o){
      const id = rid(); const type = (o && o.type) || file.type || "application/octet-stream";
      const { error } = await sb.storage.from(BUCKET).upload(id, file, { contentType: type, upsert: false });
      if (error) throw mapErr(error);
      return { id, sizeBytes: file.size, contentType: type };
    }
  };
  async function blobOf(id){
    const { data, error } = await sb.storage.from(BUCKET).download(id);
    if (error) throw mapErr(error); return data;
  }
  const _fetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const u = typeof input === "string" ? input : (input && input.url) || "";
    const m = /\/_blob\/([^/?#]+)/.exec(u);
    if (m){ try{ const b = await blobOf(decodeURIComponent(m[1])); return new Response(b, { status: 200, headers: { "Content-Type": b.type || "application/octet-stream" } }); } catch(e){ return new Response("", { status: 404 }); } }
    if (/(^|\/)(kayitlar|cariler)\.json$/.test(u)) return new Response("[]", { status: 404 });
    return _fetch(input, init);
  };
  document.addEventListener("click", async e => {
    const a = e.target.closest && e.target.closest('a[href*="/_blob/"]'); if (!a) return;
    e.preventDefault(); const id = decodeURIComponent(a.getAttribute("href").split("/_blob/")[1]);
    const w = window.open("", "_blank");
    try{ const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(id, 300); if (error) throw error; if (w) w.location = data.signedUrl; else location.href = data.signedUrl; }
    catch(err){ if (w) w.close(); alert("Dosya açılamadı: " + (err.message || err)); }
  }, true);

  /* ---------------- yapay zekâ (Supabase "ai" fonksiyonu üzerinden) ---------------- */
  const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
  async function sample(input, o){
    o = o || {};
    const images = [];
    for (const im of (o.images || []).slice(0, 8)){
      let bl = im; if (typeof im === "string" && im.startsWith("data:")) bl = await (await _fetch(im)).blob();
      let t = (bl && bl.type) || "image/jpeg"; if (!/^image\/(jpeg|png|webp|gif)$/.test(t)) t = "image/jpeg";
      images.push({ media_type: t, data: await b64(bl) });
    }
    const { data: ses } = await sb.auth.getSession();
    const r = await _fetch(SB_URL + "/functions/v1/ai", { method: "POST", signal: o.signal,
      headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + ((ses && ses.session && ses.session.access_token) || SB_KEY) },
      body: JSON.stringify({ prompt: String(input), images, max_tokens: o.maxTokens }) });
    let d = {}; try{ d = await r.json(); }catch(_){}
    if (!r.ok){ const e = new Error(d.error === "ai_key_missing" ? "Yapay zekâ anahtarı tanımlı değil (Supabase › Edge Functions › Secrets › ANTHROPIC_API_KEY)." : (d.detail || d.error || ("HTTP " + r.status)));
      e.code = d.error === "ai_key_missing" ? "sampling_disabled" : d.error === "rate_limited" ? "rate_limited" : (d.error || "ai_error"); throw e; }
    const text = d.text || ""; if (o.onText) try{ o.onText({ text }); }catch(_){}
    return { text };
  }
  sample.limits = async () => ({ images: true });

  const downloads = {
    async save({ filename, data }){
      const blob = data instanceof Blob ? data : new Blob([data]);
      const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = filename || "dosya"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  };

  /* ---------------- yönetici işlemleri (Edge Function) ---------------- */
  async function adminCall(body){
    const { data, error } = await sb.functions.invoke("admin-users", { body });
    if (error){ let msg = error.message; try{ const j = await error.context.json(); msg = j.error || msg; }catch(_){} throw new Error(msg); }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  window.reaktifAuth = {
    me: () => ME,
    adminCall,
    async listUsers(){ const { data, error } = await sb.from("app_users").select("*").order("ad"); if (error) throw mapErr(error); return data; },
    async logout(){ await sb.auth.signOut(); location.reload(); },
    changePassword: () => showPwChange(false),
    tempPassword(){ const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (const x of crypto.getRandomValues(new Uint8Array(10))) s += a[x % a.length]; return s; }
  };

  /* ---------------- giriş ekranı ---------------- */
  const CSS = `#rgate{position:fixed;inset:0;z-index:9999;background:var(--bg,#f3f2ef);display:flex;align-items:center;justify-content:center;font-family:inherit}
  #rgate .box{background:var(--panel,#fff);border:1px solid var(--line,#e2e0da);border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.08);padding:28px 28px 22px;width:340px;max-width:92vw}
  #rgate h2{margin:0 0 4px;font-size:20px} #rgate p{margin:0 0 16px;color:var(--muted,#6b7177);font-size:13px}
  #rgate label{display:block;font-size:12px;color:var(--muted,#6b7177);margin:10px 0 4px}
  #rgate input{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid var(--line,#e2e0da);border-radius:8px;font:inherit;background:var(--panel,#fff);color:var(--ink,#1d2124)}
  #rgate button{margin-top:16px;width:100%;padding:10px;border:0;border-radius:8px;background:var(--accent,#c2541b);color:#fff;font:inherit;font-weight:600;cursor:pointer}
  #rgate button[disabled]{opacity:.6} #rgate .err{color:#9b2c20;font-size:13px;margin-top:10px;min-height:1em}
  #rgate .mark{display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--accent,#c2541b);margin-right:8px}`;
  function gate(html){
    let g = document.getElementById("rgate");
    if (!g){ const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); g = document.createElement("div"); g.id = "rgate"; document.body.appendChild(g); }
    g.innerHTML = `<form class="box" autocomplete="on">${html}</form>`; return g.querySelector("form");
  }
  const closeGate = () => { const g = document.getElementById("rgate"); if (g) g.remove(); };

  function showLogin(msg){
    return new Promise(resolve => {
      const f = gate(`<h2><span class="mark"></span>ReaktifTakip</h2><p>Reaktif Beton planlama ve ziyaret sistemi</p>
        <label for="lu">Kullanıcı adı</label><input id="lu" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
        <label for="lp">Şifre</label><input id="lp" name="password" type="password" autocomplete="current-password" required>
        <button type="submit">Giriş yap</button><div class="err" id="lerr">${msg || ""}</div>
        <p style="margin:14px 0 0;font-size:12px">Şifrenizi unuttuysanız yöneticinize başvurun.</p>`);
      f.lu.focus();
      f.onsubmit = async e => {
        e.preventDefault(); const b = f.querySelector("button"), er = f.querySelector("#lerr"); b.disabled = true; er.textContent = "";
        try{
          let u = f.lu.value.trim(); let email = u;
          if (!u.includes("@")){ const { data, error } = await sb.rpc("login_email", { p_username: u }); if (error) throw error; email = data; }
          if (!email) throw new Error("Kullanıcı adı ya da şifre hatalı.");
          const { error } = await sb.auth.signInWithPassword({ email, password: f.lp.value });
          if (error) throw new Error(/invalid/i.test(error.message) ? "Kullanıcı adı ya da şifre hatalı." : /banned/i.test(error.message) ? "Hesabınız kapatılmış. Yöneticinize başvurun." : error.message);
          resolve();
        }catch(err){ er.textContent = err.message || String(err); b.disabled = false; }
      };
    });
  }
  function showPwChange(forced){
    return new Promise(resolve => {
      const f = gate(`<h2>${forced ? "Yeni şifre belirleyin" : "Şifre değiştir"}</h2><p>${forced ? "İlk girişte geçici şifrenizi değiştirmeniz gerekiyor." : "En az 8 karakter."}</p>
        <label for="p1">Yeni şifre</label><input id="p1" type="password" autocomplete="new-password" minlength="8" required>
        <label for="p2">Yeni şifre (tekrar)</label><input id="p2" type="password" autocomplete="new-password" minlength="8" required>
        <button type="submit">Kaydet</button>${forced ? "" : `<button type="button" id="pcan" style="background:transparent;color:inherit;border:1px solid var(--line,#ddd)">Vazgeç</button>`}<div class="err" id="perr"></div>`);
      f.p1.focus();
      if (!forced) f.querySelector("#pcan").onclick = () => { closeGate(); resolve(false); };
      f.onsubmit = async e => {
        e.preventDefault(); const er = f.querySelector("#perr"), b = f.querySelector("button"); er.textContent = "";
        if (f.p1.value.length < 8) { er.textContent = "Şifre en az 8 karakter olmalı."; return; }
        if (f.p1.value !== f.p2.value) { er.textContent = "Şifreler aynı değil."; return; }
        b.disabled = true;
        const { error } = await sb.auth.updateUser({ password: f.p1.value });
        if (error){ er.textContent = /same/i.test(error.message) ? "Yeni şifre eskisiyle aynı olamaz." : error.message; b.disabled = false; return; }
        await sb.rpc("pw_changed"); if (ME) ME.must_change_pw = false;
        closeGate(); if (!forced && window.toast) window.toast("Şifreniz değiştirildi"); resolve(true);
      };
    });
  }

  async function loadMe(){
    const { data: s } = await sb.auth.getSession(); if (!s.session) return null;
    const { data, error } = await sb.from("app_users").select("*").eq("id", s.session.user.id).maybeSingle();
    if (error || !data) return null; return data;
  }

  const ready = (async () => {
    let msg = "";
    for (;;){
      ME = await loadMe();
      if (ME && !ME.aktif){ await sb.auth.signOut(); ME = null; msg = "Hesabınız kapatılmış. Yöneticinize başvurun."; }
      if (ME) break;
      await sb.auth.signOut().catch(() => {});
      await showLogin(msg); msg = "";
    }
    if (ME.must_change_pw) await showPwChange(true);
    sb.rpc("touch_login").then(() => {}, () => {});
    closeGate();
    nameCache.set(ME.id, { name: ME.ad, username: ME.username });
    sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") location.reload(); });
    return true;
  })();

  window.claude = {
    async use(name){
      await ready;
      switch (name){
        case "db": return db;
        case "user": return user;
        case "assets": return assets;
        case "downloads": return downloads;
        case "sample": return sample;
        default: return null;
      }
    }
  };
})();
