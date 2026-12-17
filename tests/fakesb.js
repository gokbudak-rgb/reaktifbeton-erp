// Bellekte çalışan sahte supabase-js (yalnız test için)
(function(){
  const docs = new Map(); // path -> {data, version}
  window.__docs = docs;
  const clone = o => JSON.parse(JSON.stringify(o));
  const dm = (a, b) => { const r = (a && typeof a === "object" && !Array.isArray(a)) ? clone(a) : {}; for (const k in b){ const v = b[k]; if (v && typeof v === "object" && !Array.isArray(v) && v.__delete__) delete r[k]; else if (v && typeof v === "object" && !Array.isArray(v) && r[k] && typeof r[k] === "object" && !Array.isArray(r[k])) r[k] = dm(r[k], v); else r[k] = clone(v); } return r; };
  const collOf = p => p.includes("/") ? p.replace(/\/[^/]*$/, "") : "";
  const chans = [];
  const notify = (path, type) => { for (const c of chans) if (c.coll === collOf(path)) setTimeout(() => c.cb({ eventType: type, new: type === "DELETE" ? {} : { path }, old: { path } }), 20); };
  let session = null;
  const users = [{ id: "u-admin", username: "yalcin", ad: "Yalçın GÖKBUDAK", personel: "Yalçın GÖKBUDAK", admin: true, aktif: true, must_change_pw: true, last_login: null }];
  window.__users = users;
  function qb(table){
    const st = { table, f: [], single: null, range: null, inPaths: null, op: "select" };
    const run = async () => {
      if (table === "app_users"){ let L = users.slice(); for (const [k, v] of st.f) L = L.filter(u => String(u[k]) === String(v)); if (st.inPaths) L = L.filter(u => st.inPaths.includes(u.id)); if (st.single) return { data: L[0] || null, error: null }; return { data: L, error: null }; }
      if (st.op === "delete"){ for (const [k, v] of st.f) if (k === "path"){ docs.delete(v); notify(v, "DELETE"); } return { error: null }; }
      let L = [...docs.entries()].map(([path, d]) => ({ path, data: d.data, version: d.version }));
      for (const [k, v] of st.f){ if (k === "coll") L = L.filter(r => collOf(r.path) === v); else if (k === "path") L = L.filter(r => r.path === v); else if (k.startsWith("data->>")) L = L.filter(r => String(r.data[k.slice(7)]) === v); }
      if (st.inPaths) L = L.filter(r => st.inPaths.includes(r.path));
      L.sort((a, b) => a.path < b.path ? -1 : 1);
      if (st.range) L = L.slice(st.range[0], st.range[1] + 1);
      L = clone(L);
      if (st.single) return { data: L[0] || null, error: null };
      return { data: L, error: null };
    };
    const o = { select(){ return o; }, eq(k, v){ st.f.push([k, v]); return o; }, order(){ return o; }, range(a, b){ st.range = [a, b]; return o; }, in(k, v){ st.inPaths = v; return o; },
      maybeSingle(){ st.single = true; return run(); }, single(){ st.single = true; return run(); }, delete(){ st.op = "delete"; return o; },
      then(res, rej){ return run().then(res, rej); } };
    return o;
  }
  const rpc = async (name, a) => {
    if (name === "login_email") return { data: users.find(u => u.username === a.p_username) ? a.p_username + "@x" : null, error: null };
    if (name === "doc_set"){ const c = docs.get(a.p_path); docs.set(a.p_path, { data: clone(a.p_data), version: c ? c.version + 1 : 1 }); notify(a.p_path, c ? "UPDATE" : "INSERT"); return { data: 1, error: null }; }
    if (name === "doc_update" || name === "doc_merge"){ const c = docs.get(a.p_path); if (!c && name === "doc_update") return { data: null, error: { code: "P0002", message: "not_found" } }; docs.set(a.p_path, { data: dm(c ? c.data : {}, a.p_patch), version: (c ? c.version : 0) + 1 }); notify(a.p_path, "UPDATE"); return { data: 1, error: null }; }
    if (name === "doc_acquire") return { data: true, error: null };
    if (name === "pw_changed"){ users[0].must_change_pw = false; return { data: null, error: null }; }
    return { data: null, error: null };
  };
  window.supabase = { createClient(){
    return {
      from: qb, rpc,
      channel(){ const c = { coll: null, cb: null }; const o = { on(_, f, cb){ c.coll = f.filter.replace(/^coll=eq\./, ""); c.cb = cb; return o; }, subscribe(){ chans.push(c); return o; } }; return o; },
      removeChannel(){},
      auth: {
        async getSession(){ return { data: { session } }; },
        async signInWithPassword({ email, password }){ if (password !== "dogru-sifre1") return { error: { message: "Invalid login credentials" } }; session = { user: { id: "u-admin" } }; return { data: { session }, error: null }; },
        async signOut(){ session = null; return {}; },
        async updateUser(){ return { error: null }; },
        onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; }
      },
      storage: { from(){ return { async upload(){ return { error: null }; }, async download(){ return { data: new Blob(["x"]) }; }, async createSignedUrl(){ return { data: { signedUrl: "about:blank" } }; } }; } },
      functions: { async invoke(n, { body }){ window.__inv = body; if (body.action === "create"){ const id = "u-" + body.username; users.push({ id, username: body.username, ad: body.ad, personel: body.personel, admin: !!body.admin, aktif: true, must_change_pw: true }); return { data: { id, username: body.username } }; } return { data: { ok: true } }; } }
    };
  } };
})();
