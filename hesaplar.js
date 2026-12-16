/* ReaktifTakip — giriş hesapları (kullanıcı adı + şifre) yönetimi ve oturum menüsü */
(function(){
  const A = () => window.reaktifAuth;
  const TR = {"ç":"c","ğ":"g","ı":"i","ö":"o","ş":"s","ü":"u","â":"a","î":"i","û":"u"};
  const kAdOner = ad => { const t = String(ad||"").toLocaleLowerCase("tr").replace(/[çğıöşüâîû]/g, c => TR[c]).replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/).filter(w => w.length > 1); return t.length > 1 ? t[0] + "." + t[t.length-1] : (t[0] || ""); };
  const fmtT = t => t ? new Date(t).toLocaleString("tr-TR", { dateStyle:"short", timeStyle:"short" }) : "—";
  let H = { list:null, busy:false, err:"" };

  /* ---------- üst çubuk: kullanıcı menüsü ---------- */
  function ustMenu(){
    const bar = document.querySelector("header .bar"); if (!bar || document.getElementById("kimBtn")) return;
    const me = A() && A().me(); if (!me) return;
    const w = document.createElement("div"); w.className = "kimw"; w.style.position = "relative";
    w.innerHTML = `<button class="btn" id="kimBtn" title="Oturum">${esc(me.ad)}${me.admin ? " · Yönetici" : ""}</button>
      <div id="kimMenu" hidden style="position:absolute;right:0;top:calc(100% + 6px);background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:var(--shadow);min-width:200px;z-index:50;padding:6px">
        <div class="small muted" style="padding:6px 10px">Kullanıcı adı: <b>${esc(me.username)}</b></div>
        <a href="#" id="kimPw" style="display:block;padding:8px 10px">Şifremi değiştir</a>
        <a href="#" id="kimOut" style="display:block;padding:8px 10px">Çıkış yap</a></div>`;
    bar.appendChild(w);
    const m = w.querySelector("#kimMenu");
    w.querySelector("#kimBtn").onclick = e => { e.stopPropagation(); m.hidden = !m.hidden; };
    document.addEventListener("click", () => { m.hidden = true; });
    w.querySelector("#kimPw").onclick = e => { e.preventDefault(); m.hidden = true; A().changePassword(); };
    w.querySelector("#kimOut").onclick = async e => { e.preventDefault(); if (await confirmDlg("Oturum kapatılsın mı?", "Çıkış yap")) A().logout(); };
  }
  const t0 = setInterval(() => { if (A() && A().me()) { ustMenu(); clearInterval(t0); } }, 300);

  /* ---------- Kullanıcılar › Giriş hesapları ---------- */
  async function yukle(){ H.busy = true; try{ H.list = await A().listUsers(); H.err = ""; }catch(e){ H.err = e.message; } H.busy = false; render(); }

  window.renderHesaplar = function(tabs){
    if (!isManager()){ showMain(`${tabs}<div class="notice warn">Giriş hesaplarını yalnız yönetici yönetir.</div>`); bindTabs3(); return; }
    if (!H.list && !H.busy){ yukle(); }
    const L = H.list || [];
    const bagli = new Set(L.map(u => (u.personel||"").toLocaleLowerCase("tr")));
    const P = personeller().filter(a => !bagli.has(String(a).toLocaleLowerCase("tr"))).sort((a,b) => a.localeCompare(b,"tr"));
    const rolOf = u => { const y = YETKI.get(u.id) || {}; return u.admin ? "Yönetici (tam yetki)" : y.onay ? (y.rol || "Satış Temsilcisi") : "Onay bekliyor"; };
    showMain(`${tabs}
      <div class="notice info">Her personel uygulamaya <b>kullanıcı adı ve şifre</b> ile girer. Hesabı burada açarsınız; sistem geçici bir şifre üretir, onu kişiye iletirsiniz, kişi ilk girişte kendi şifresini belirler. Hangi ekranları göreceği <b>Kullanıcılar</b> ve <b>Rol yetkileri</b> sekmelerindeki ayarlardan gelir. Şifreler kimseye görünmez; unutan olursa <b>Şifre sıfırla</b> ile yeni geçici şifre verin.</div>
      ${H.err ? `<div class="notice warn">${esc(H.err)}</div>` : ""}
      <div class="card"><h3>Yeni giriş hesabı</h3>
        <div class="cols2" style="align-items:end">
          <div class="f"><label>Personel</label><input id="h_per" list="l_hper" placeholder="Ad SOYAD" autocomplete="off">${dl("l_hper", P)}</div>
          <div class="f"><label>Kullanıcı adı</label><input id="h_ku" placeholder="ad.soyad" autocapitalize="none" spellcheck="false"></div>
          <div class="f"><label class="kchk"><input type="checkbox" id="h_adm"> <span>Yönetici (tüm ekranlar ve kullanıcı yönetimi)</span></label></div>
          <div class="f"><button class="btn primary" id="h_ekle">Hesap aç</button></div>
        </div><div class="err" id="h_err"></div></div>
      <div class="tablewrap"><table><thead><tr><th>Ad</th><th>Kullanıcı adı</th><th>Bağlı personel</th><th>Yetki</th><th>Durum</th><th>Son giriş</th><th></th></tr></thead><tbody>
      ${H.busy && !L.length ? `<tr><td colspan="7" class="empty">Yükleniyor…</td></tr>` : L.map(u => `<tr>
        <td>${esc(u.ad)}</td><td class="mono">${esc(u.username)}</td><td>${esc(u.personel||"—")}</td><td>${esc(rolOf(u))}</td>
        <td>${u.aktif ? (u.must_change_pw ? '<span class="tag plan">İlk giriş bekleniyor</span>' : '<span class="tag ok">Açık</span>') : '<span class="tag bad">Kapalı</span>'}</td>
        <td class="small">${fmtT(u.last_login)}</td>
        <td style="white-space:nowrap">
          <button class="btn sm" data-hpw="${u.id}">Şifre sıfırla</button>
          ${u.id === myId ? "" : `<button class="btn sm" data-hact="${u.id}" data-v="${u.aktif ? 0 : 1}">${u.aktif ? "Kapat" : "Aç"}</button>
          <button class="btn sm" data-hadm="${u.id}" data-v="${u.admin ? 0 : 1}">${u.admin ? "Yöneticiliği kaldır" : "Yönetici yap"}</button>`}
        </td></tr>`).join("")}
      </tbody></table></div>
      <div class="card" style="margin-top:14px"><h3>Eski sistemden veri aktarımı</h3>
        <p class="small muted" style="margin-top:0">Claude'daki ReaktifTakip'te üstteki <b>Tüm veriyi indir</b> ile aldığınız <b>ReaktifTakip_tam_yedek_….zip</b> dosyasını seçin. Ziyaretler, cariler, faturalar, ekstreler, görevler, belgeler ve diğer tüm kayıtlar buraya yazılır; aynı kayıt varsa üzerine yazılır. Bir kez yapmanız yeterli.</p>
        <input type="file" id="h_zip" accept=".zip,.json"> <button class="btn" id="h_imp">İçe aktar</button>
        <div class="small" id="h_impd" style="margin-top:8px"></div></div>`);
    bindTabs3();
    $("#h_imp").onclick = iceAktar;
    const per = $("#h_per"), ku = $("#h_ku");
    per.oninput = () => { if (!ku.dataset.el) ku.value = kAdOner(per.value); };
    ku.oninput = () => { ku.dataset.el = "1"; };
    $("#h_ekle").onclick = async () => {
      const err = $("#h_err"); err.textContent = "";
      const personel = per.value.trim(), username = ku.value.trim().toLowerCase(), admin = $("#h_adm").checked;
      if (!personel){ err.textContent = "Personel adını seçin ya da yazın."; return; }
      if (!/^[a-z0-9._-]{3,32}$/.test(username)){ err.textContent = "Kullanıcı adı 3-32 karakter; yalnız küçük harf, rakam, nokta, tire."; return; }
      const pw = A().tempPassword(); const b = $("#h_ekle"); b.disabled = true;
      try{
        const r = await A().adminCall({ action:"create", username, password: pw, ad: personel, personel, admin });
        await putDoc("kullanici/" + r.id, { personel, zaman: nowStr() });
        const p = personelKaydi(personel) || { ad: personel, rol: "Satış Temsilcisi" };
        await putDoc("yetki/" + r.id, { ...yetkiFrom(p, true), onaylayan: whoAmI() });
        H.list = null; sifreGoster(personel, username, pw, true);
      }catch(e){ err.textContent = e.message || String(e); b.disabled = false; }
    };
    $$("[data-hpw]").forEach(b => b.onclick = async () => {
      const u = L.find(x => x.id === b.dataset.hpw);
      if (!(await confirmDlg(`${u.ad} için yeni geçici şifre üretilsin mi? Eski şifresi geçersiz olur; ilk girişte yeni şifre belirler.`, "Şifre sıfırla"))) return;
      const pw = A().tempPassword();
      try{ await A().adminCall({ action:"reset", uid: u.id, password: pw }); H.list = null; sifreGoster(u.ad, u.username, pw, false); }
      catch(e){ toast(e.message); }
    });
    $$("[data-hact]").forEach(b => b.onclick = async () => {
      const u = L.find(x => x.id === b.dataset.hact), ac = b.dataset.v === "1";
      if (!ac && !(await confirmDlg(`${u.ad} hesabı kapatılsın mı? Kişi giriş yapamaz; kayıtları silinmez.`, "Kapat"))) return;
      try{ await A().adminCall({ action:"active", uid: u.id, aktif: ac }); toast(ac ? "Hesap açıldı" : "Hesap kapatıldı"); yukle(); }catch(e){ toast(e.message); }
    });
    $$("[data-hadm]").forEach(b => b.onclick = async () => {
      const u = L.find(x => x.id === b.dataset.hadm), yap = b.dataset.v === "1";
      if (!(await confirmDlg(yap ? `${u.ad} yönetici yapılsın mı? Tüm ekranları ve kullanıcı yönetimini görür.` : `${u.ad} kişisinin yöneticiliği kaldırılsın mı?`, yap ? "Yönetici yap" : "Kaldır"))) return;
      try{ await A().adminCall({ action:"admin", uid: u.id, admin: yap }); toast("Güncellendi"); yukle(); }catch(e){ toast(e.message); }
    });
  };

  /* ---------- yedekten içe aktarma ---------- */
  function unzip(buf){
    const u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), out = [];
    let i = 0;
    while (i + 30 <= u8.length && dv.getUint32(i, true) === 0x04034b50){
      const method = dv.getUint16(i + 8, true), sz = dv.getUint32(i + 18, true), nl = dv.getUint16(i + 26, true), xl = dv.getUint16(i + 28, true);
      const name = dec.decode(u8.subarray(i + 30, i + 30 + nl)); const st = i + 30 + nl + xl;
      if (method !== 0) throw new Error("Sıkıştırılmış zip desteklenmiyor; dosyayı ReaktifTakip'in kendi 'Tüm veriyi indir' düğmesiyle alın.");
      out.push({ name, data: u8.subarray(st, st + sz) }); i = st + sz;
    }
    return out;
  }
  async function iceAktar(){
    const f = $("#h_zip").files[0], d = $("#h_impd"); if (!f){ d.textContent = "Önce dosyayı seçin."; return; }
    const b = $("#h_imp"); b.disabled = true;
    try{
      let veri, dosyalar = [];
      if (/\.json$/i.test(f.name)) veri = JSON.parse(await f.text());
      else { const z = unzip(await f.arrayBuffer()); const j = z.find(x => /reaktiftakip-veri\.json$/.test(x.name)); if (!j) throw new Error("Zip içinde reaktiftakip-veri.json yok"); veri = JSON.parse(new TextDecoder().decode(j.data)); dosyalar = z.filter(x => x.name.startsWith("belgeler/") && !/OKUNAMAYANLAR/.test(x.name)); }
      const isler = [];
      const ATLA = new Set(["olusturma","olusturan","uygulama","aciklama","rakip","notlar"]);
      for (const [k, docs] of Object.entries(veri)){ if (ATLA.has(k) || !docs || typeof docs !== "object") continue; for (const [id, x] of Object.entries(docs)) isler.push([k + "/" + id, x]); }
      for (const [uid, docs] of Object.entries(veri.rakip || {})) for (const [id, x] of Object.entries(docs)) isler.push(["rakip/" + uid + "/k/" + id, x]);
      for (const [id, x] of Object.entries(veri.notlar || {})) isler.push(["data/users/" + myId + "/" + id, x]);
      let n = 0, hata = 0;
      for (const [path, x] of isler){
        try{ await window.__sb.rpc("doc_set", { p_path: path, p_data: x }).then(r => { if (r.error) throw r.error; }); n++; }
        catch(e){ hata++; console.warn(path, e); }
        if (n % 10 === 0) d.textContent = `Kayıtlar yazılıyor… ${n}/${isler.length}`;
      }
      let fn = 0, fh = 0;
      const belge = veri.belge || {};
      for (const z of dosyalar){
        const m = /^belgeler\/([^_]+)_/.exec(z.name); const x = m && belge[m[1]]; if (!x || !x.asset){ fh++; continue; }
        const { error } = await window.__sb.storage.from("dosyalar").upload(x.asset, new Blob([z.data], { type: x.tip || "application/octet-stream" }), { upsert: true, contentType: x.tip || "application/octet-stream" });
        if (error){ fh++; console.warn(z.name, error); } else fn++;
        d.textContent = `Dosyalar yükleniyor… ${fn + fh}/${dosyalar.length}`;
      }
      d.innerHTML = `<b>Tamamlandı:</b> ${n} kayıt yazıldı${hata ? `, <span style="color:#9b2c20">${hata} kayıt yazılamadı</span>` : ""}; ${fn} dosya yüklendi${fh ? `, ${fh} dosya eşleşmedi` : ""}. Sayfayı yenileyin.`;
    }catch(e){ d.textContent = "Aktarılamadı: " + (e.message || e); }
    b.disabled = false;
  }

  function sifreGoster(ad, username, pw, yeni){
    const adres = location.origin;
    const metin = `ReaktifTakip giriş bilgileriniz\nAdres: ${adres}\nKullanıcı adı: ${username}\nGeçici şifre: ${pw}\nİlk girişte kendi şifrenizi belirleyeceksiniz.`;
    openDrawer(yeni ? "Hesap açıldı · " + ad : "Şifre sıfırlandı · " + ad, `
      <div class="notice ok">Bu geçici şifre <b>yalnız şimdi</b> gösteriliyor. Kişiye iletin; ilk girişte kendi şifresini belirleyecek.</div>
      <div class="card"><div class="f"><label>Adres</label><div class="mono">${esc(adres)}</div></div>
      <div class="f"><label>Kullanıcı adı</label><div class="mono" style="font-size:16px">${esc(username)}</div></div>
      <div class="f"><label>Geçici şifre</label><div class="mono" style="font-size:18px;letter-spacing:1px">${esc(pw)}</div></div></div>`,
      `<button class="btn primary" id="h_kop">Bilgileri kopyala</button><button class="btn" id="h_kap">Kapat</button>`);
    $("#h_kop").onclick = async () => { try{ await navigator.clipboard.writeText(metin); toast("Kopyalandı"); }catch(_){ toast("Kopyalanamadı; elle seçip kopyalayın"); } };
    $("#h_kap").onclick = () => { closeDrawer(); render(); };
  }
})();
