/* ================= Günlük üretim fişleri, ürün veritabanı ve üretim paneli (ReaktifTakip) =================
   Veri (Supabase docs):
     urun/<id>          ürün: {kod, ad, tip (ürün ailesi), birim, alanlar:{anahtar:değer}, aktif, sil}
     urunAyar/genel     {alanlar:[{k,ad,tip,secenek,fis}], hatlar, birimler, durus}
     urunMali/liste     {f:{urunId: liste fiyatı}}     (yalnız mali yetkisi olanlar)
     uretimFis/<id>     {tarih, hat, fisNo, ustabasi, ekip, satirlar:[{urun, ad, alanlar, adet, siparis, kalem}],
                         calisma:{bas, bit, dk} (çalışma saati), duruslar:[{neden, bas, bit, aciklama}], not, fotolar:[assetId], kaynak, sil}
   Proje fiyatı = sipariş kaleminin birim fiyatı (siparisMali). Satırda proje yoksa ürünün liste fiyatı kullanılır.
   Siparişe bağlı satırların adedi, siparişin "Üretilen" rakamına index.html › sipKalem içinde eklenir. */
(function(){
"use strict";

const FIRE_NEDEN=["Kırık","Çatlak","Ölçü hatası","Yüzey / döküm hatası","Kalıp hatası","Kür / priz sorunu","Diğer"];
const AYAR0 = {
  alanlar:[{k:"olcu",ad:"Ölçü",tip:"metin",fis:true},{k:"renk",ad:"Renk",tip:"metin",fis:true},{k:"kalinlik",ad:"Kalınlık",tip:"metin",fis:true}],
  hatlar:["Reaktif hattı","Taş hattı"],
  birimler:["adet","m","m²","m³","ton","kg"],
  durus:["Elektrik arıza","Mekanik arıza","Malzeme yok","Kalıp yok","Palet yok","Forklift bekleme","Malzeme kurumadı","Diğer"]
};
const ayar = () => { const a=URUNAYAR.get("genel")||{}; return {alanlar:a.alanlar||AYAR0.alanlar, hatlar:a.hatlar||AYAR0.hatlar, birimler:a.birimler||AYAR0.birimler, durus:a.durus||AYAR0.durus}; };
const fisAlanlar = () => ayar().alanlar.filter(a=>a.fis!==false);
const sayi = n => (Number(n)||0).toLocaleString("tr");
const nrm = s => trLow(s).replace(/[⌀Øø]/g,"ø").replace(/[^a-z0-9çğıöşüø]/g,"");
const fmtDk = dk => !dk ? "—" : dk>=60 ? `${Math.floor(dk/60)} sa ${dk%60?dk%60+" dk":""}`.trim() : dk+" dk";
function dkOf(bas, bit){ if(!bas||!bit) return 0; const a=bas.split(":").map(Number), b=bit.split(":").map(Number); let d=(b[0]*60+b[1])-(a[0]*60+a[1]); if(d<0) d+=1440; return d; }
const mali = () => maliOk();

/* ---------- ürünler ---------- */
const aktifUrun = () => [...URUN.values()].filter(u=>!u.sil).sort((a,b)=>(a.ad||"").localeCompare(b.ad||"","tr") || (a.kod||"").localeCompare(b.kod||"","tr"));
function urunEtiket(u){ if(!u) return ""; const ek=fisAlanlar().map(a=>(u.alanlar||{})[a.k]).filter(Boolean); return [u.kod?u.kod+" ·":"", u.ad, ek.length?"("+ek.join(", ")+")":""].filter(Boolean).join(" "); }
function urunBulEtiket(t){ t=(t||"").trim(); if(!t) return null; for(const u of URUN.values()) if(!u.sil && urunEtiket(u)===t) return u; const n=nrm(t); return aktifUrun().find(u=>nrm(u.ad)===n || nrm(urunEtiket(u))===n) || null; }
function listeFiyat(id){ const L=URUNMALI.get("liste"); const v=L&&L.f?L.f[id]:null; return v==null||v===""?null:Number(v); }
/** Ürüne uyan sipariş kalemleri */
function urunKalemleri(u, yalnizAcik){
  const out=[]; if(!u) return out;
  for(const s of SIPARIS.values()){ if(s.sil||s.iptal) continue; if(yalnizAcik && !sipAcik(s)) continue;
    (s.kalemler||[]).forEach((k,i)=>{ if(k.urunId===u._id || (k.urun && nrm(k.urun)===nrm(u.ad))) out.push({s,k,i}); }); }
  return out;
}
const sipAd = s => { const c=s.cari&&D.byKod.get(s.cari); return `${s._id} · ${c?c.unvan:(s.baslik||"")}`; };
function projeFiyat(sid, i){ const M=SMALI.get(sid); const v=M&&M.fiyatlar?M.fiyatlar[i]:null; return v==null||v===""?null:Number(v); }
/** Satırın birim fiyatı. degerProje: panelde seçilen proje (siparişin tüm kalemleri) */
function satirFiyat(r, degerProje){
  if(degerProje){ const s=SIPARIS.get(degerProje); const u=URUN.get(r.urun);
    if(s && u){ const i=(s.kalemler||[]).findIndex(k=>k.urunId===u._id || (k.urun&&nrm(k.urun)===nrm(u.ad))); if(i>=0){ const f=projeFiyat(s._id,i); if(f!=null) return {f, k:"proje"}; } } }
  else if(r.siparis!=null && r.kalem!=null && r.kalem!==""){ const f=projeFiyat(r.siparis, Number(r.kalem)); if(f!=null) return {f, k:"proje"}; }
  const l=listeFiyat(r.urun); return l!=null ? {f:l, k:"liste"} : {f:null, k:null};
}

/* ---------- fişler ---------- */
const fisler = () => [...UFIS.values()].filter(f=>!f.sil&&!f.taslak);
const taslaklar = () => [...UFIS.values()].filter(f=>!f.sil&&f.taslak).sort((a,b)=>(a.tarih||"").localeCompare(b.tarih||"")||(a.fisNo||"").localeCompare(b.fisNo||""));
const fisAdet = f => (f.satirlar||[]).reduce((a,r)=>a+(Number(r.adet)||0),0);
const fisDurus = f => (f.duruslar||[]).reduce((a,d)=>a+dkOf(d.bas,d.bit),0);

const css=document.createElement("style");
css.textContent=`
.ufs{border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--bg)}
.ufs .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
.ufs .g .wide{grid-column:1/-1}
.ufs .h{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.ufs .h b{flex:1}
.ufs label{font-size:12px;color:var(--muted);display:block;margin-bottom:2px}
.ufs input,.ufs select{width:100%}
.ufd{display:grid;grid-template-columns:minmax(140px,1.3fr) 92px 92px minmax(120px,2fr) 54px auto;gap:6px;align-items:center;margin-bottom:6px}
@media (max-width:640px){.ufd{grid-template-columns:1fr 1fr}.ufd .dsel,.ufd .dack{grid-column:1/-1}}
.ufoto{display:flex;gap:8px;flex-wrap:wrap}
.ufoto a{display:inline-block;border:1px solid var(--line);border-radius:8px;padding:4px 8px;font-size:12px}
.ubar{display:flex;align-items:flex-end;gap:4px;height:150px;padding:8px 0 0;border-bottom:1px solid var(--line)}
.ubar>div{flex:1;min-width:6px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;cursor:pointer}
.ubar i{display:block;width:100%;max-width:38px;background:var(--acc,#c2410c);border-radius:4px 4px 0 0;min-height:2px}
.ubar span{font-size:10.5px;color:var(--muted);margin-bottom:2px}
.ubarl{display:flex;gap:4px}.ubarl>div{flex:1;min-width:6px;text-align:center;font-size:10px;color:var(--muted);overflow:hidden;white-space:nowrap}
.umap td{padding:4px 6px}.umap select{max-width:180px}
:root{--us1:#2a78d6;--us2:#eb6834;--us3:#1baf7a;--us4:#eda100;--us5:#e87ba4;--us6:#008300;--us7:#6250d6;--us8:#e34948;--us0:#a3a8ad}
:root[data-theme=dark]{--us1:#3987e5;--us2:#d95926;--us3:#199e70;--us4:#c98500;--us5:#d55181;--us6:#0ca30c;--us7:#9085e9;--us8:#e66767;--us0:#6b7177}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--us1:#3987e5;--us2:#d95926;--us3:#199e70;--us4:#c98500;--us5:#d55181;--us6:#0ca30c;--us7:#9085e9;--us8:#e66767;--us0:#6b7177}}
.uvwrap{overflow-x:auto;margin-top:6px}
.uvsvg{display:block;font-family:inherit}
.uvsvg .gl{stroke:var(--line2);stroke-width:1}.uvsvg .bl{stroke:var(--line);stroke-width:1}
.uvsvg .ax{font-size:11px;fill:var(--muted)}.uvsvg .ax.lab{fill:var(--ink);font-size:12px}.uvsvg .ax.vl{fill:var(--ink);font-size:10.5px}
.uvsvg .wk{fill:var(--line2);opacity:.6}
.uvsvg .avg{stroke:var(--ink);stroke-dasharray:4 4;stroke-width:1;opacity:.55}.uvsvg .avgt{fill:var(--ink);opacity:.75}
.uvsvg .hit{fill:transparent;cursor:pointer}.uvsvg .hit:hover{fill:var(--ink);fill-opacity:.05}
.uleg{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--muted);margin:2px 0 4px}
.uleg i,#uvtt i,.usw{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
#uvtt{position:fixed;z-index:1000;display:none;pointer-events:none;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;line-height:1.5;box-shadow:0 6px 20px rgba(0,0,0,.15);max-width:300px}
#uvtt .tt1{color:var(--muted);margin-bottom:2px}
.udlt{font-size:12px;white-space:nowrap}.udlt.up{color:#1a7f37}.udlt.dn{color:#c62828}
:root[data-theme=dark] .udlt.up{color:#7ee2a0}:root[data-theme=dark] .udlt.dn{color:#f3a59a}
.uchips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
.uchips label{border:1px solid var(--line);border-radius:999px;padding:4px 10px;cursor:pointer;font-size:12.5px;background:var(--panel)}
.uchips label.on{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
.uchips input{display:none}
.usub{display:flex;gap:6px;margin:0 0 10px}
.usec h4{margin:14px 0 6px;font-size:13px}
.uht input[type=number]{width:96px}.uht input[type=date]{width:140px}.uhc+.uhc{margin-top:8px}
.ubg{padding:10px 12px}.ubg+.ubg{margin-top:8px}
.ubgh{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.ubgh>div{flex:1;min-width:220px}
.ubgs{max-width:420px;min-width:220px}
.ubg details{margin-top:6px}.ubgl{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:2px 16px;margin-top:6px}
tr.sel td{background:var(--accent-soft)}
.card+.card{margin-top:12px}
.uocg{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:4px 24px;margin-top:8px}
.uoc h4{margin:12px 0 6px;font-size:13px}
.uocr{display:grid;grid-template-columns:18px 150px 1fr auto;grid-template-rows:auto auto;gap:0 8px;align-items:center;padding:5px 4px;border-radius:6px}
.uocr:hover{background:var(--line2)}
.uocn{color:var(--muted);font-size:12px}.uocd{font-size:13px}
.uocb{height:8px;background:var(--line2);border-radius:4px;overflow:hidden}.uocb i{display:block;height:100%;background:var(--us1);border-radius:4px}
.uoct{grid-column:2/-1}
.kpi .small{display:block;margin-top:2px}
`;
document.head.appendChild(css);

/* ================= ekranlar ================= */
const U = { sira:"tarih", donem:"hafta", bas:null, bit:null, hat:"", q:"", ptab:"genel", deger:"", utab:"liste", uq:"", uaktif:"aktif" };
function donemAraligi(){
  const t=todayStr();
  switch(U.donem){
    case "bugun": return [t,t];
    case "dun": { const d=addDays(t,-1); return [d,d]; }
    case "hafta": return [mondayOf(t), addDays(mondayOf(t),6)];
    case "gecenhafta": { const m=addDays(mondayOf(t),-7); return [m, addDays(m,6)]; }
    case "ay": return [t.slice(0,8)+"01", t];
    case "gecenay": { const d=new Date(t.slice(0,8)+"01T00:00:00Z"); d.setUTCDate(0); const s=d.toISOString().slice(0,10); return [s.slice(0,8)+"01", s]; }
    case "30": return [addDays(t,-29), t];
    case "90": return [addDays(t,-89), t];
    case "yil": return [t.slice(0,4)+"-01-01", t];
    case "gecenyil": { const y=Number(t.slice(0,4))-1; return [y+"-01-01", y+"-12-31"]; }
    case "12ay": return [addDays(t,-364), t];
    case "ceyrek": { const q=Math.floor((Number(t.slice(5,7))-1)/3); return [t.slice(0,4)+"-"+String(q*3+1).padStart(2,"0")+"-01", t]; }
    case "gecenceyrek": { let y=Number(t.slice(0,4)), q=Math.floor((Number(t.slice(5,7))-1)/3)-1; if(q<0){ q=3; y--; } const bs=y+"-"+String(q*3+1).padStart(2,"0")+"-01"; const d=new Date(Date.UTC(y,q*3+3,0)); return [bs, d.toISOString().slice(0,10)]; }
    case "tum": { const T=[...UFIS.values()].filter(f=>!f.sil&&f.tarih).map(f=>f.tarih).sort(); return [T[0]&&T[0]<t?T[0]:t, T.length&&T[T.length-1]>t?T[T.length-1]:t]; }
    case "ozel": return [U.bas||t, U.bit||t];
  }
  return [t,t];
}
const DONEMLER=[["bugun","Bugün"],["dun","Dün"],["hafta","Bu hafta"],["gecenhafta","Geçen hafta"],["ay","Bu ay"],["gecenay","Geçen ay"],["30","Son 30 gün"],["90","Son 90 gün"],["ceyrek","Bu çeyrek"],["gecenceyrek","Geçen çeyrek"],["12ay","Son 12 ay"],["yil","Bu yıl"],["gecenyil","Geçen yıl"],["tum","Tümü"],["ozel","Tarih aralığı"]];
const SIRALAR=[["tarih","Sırala: Tarih (yeniden eskiye)"],["tarihE","Sırala: Tarih (eskiden yeniye)"],["cok","Sırala: En çok üretilenden en aza"],["az","Sırala: En az üretilenden en çoğa"]];
/** a, b: {tarih, adet} — seçili sıralamaya göre karşılaştır */
function siraCmp(ta, aa, tb, ab){ switch(U.sira){ case "tarihE": return (ta||"").localeCompare(tb||""); case "cok": return ab-aa || (tb||"").localeCompare(ta||""); case "az": return aa-ab || (tb||"").localeCompare(ta||""); default: return (tb||"").localeCompare(ta||""); } }
const adetSira = (a,b) => U.sira==="az" ? a-b : b-a;
function donemFiltre(){
  const [b,e]=donemAraligi();
  return `<select id="u_donem">${DONEMLER.map(([k,l])=>`<option value="${k}"${U.donem===k?" selected":""}>${l}</option>`).join("")}</select>
    ${U.donem==="ozel"?`<input type="date" id="u_bas" value="${b}"> – <input type="date" id="u_bit" value="${e}">`:`<span class="muted small">${fmtD(b)}${b!==e?" – "+fmtD(e):""}</span>`}
    <select id="u_hat"><option value="">Tüm hatlar</option>${ayar().hatlar.map(h=>`<option${U.hat===h?" selected":""}>${esc(h)}</option>`).join("")}</select>
    <select id="u_sira" title="Sıralama">${SIRALAR.map(([k,l])=>`<option value="${k}"${U.sira===k?" selected":""}>${l}</option>`).join("")}</select>`;
}
function bindDonem(){
  if($("#u_donem")) $("#u_donem").onchange=e=>{ U.donem=e.target.value; if(U.donem==="ozel"&&!U.bas){ U.bas=addDays(todayStr(),-6); U.bit=todayStr(); } render(); };
  if($("#u_bas")) $("#u_bas").onchange=e=>{ U.bas=e.target.value; render(); };
  if($("#u_bit")) $("#u_bit").onchange=e=>{ U.bit=e.target.value; render(); };
  if($("#u_hat")) $("#u_hat").onchange=e=>{ U.hat=e.target.value; render(); };
  if($("#u_sira")) $("#u_sira").onchange=e=>{ U.sira=e.target.value; render(); };
}
function donemFisleri(){ const [b,e]=donemAraligi(); return fisler().filter(f=>f.tarih>=b && f.tarih<=e && (!U.hat || f.hat===U.hat)); }

window.UR = { fisler:()=>fisler(), fisAdet:f=>fisAdet(f), fisDurus:f=>fisDurus(f), tipOf:r=>tipOf(r), aileRenk:()=>aileRenk(), satirFiyat:(r,d)=>satirFiyat(r,d), listeFiyat:id=>listeFiyat(id), urunEtiket:u=>urunEtiket(u), fisAlanlar:()=>fisAlanlar(), openFis:(id,p)=>openFis(id,p), fotoOku:()=>{ const i=document.createElement("input"); i.type="file"; i.accept="image/*"; i.capture="environment"; i.onchange=()=>{ if(i.files[0]) fotoOku(i.files[0]); }; i.click(); }, svgYigin:(c,k,r,o)=>svgYigin(c,k,r,o), svgYatay:(r,c,o)=>svgYatay(r,c,o), efsane:L=>efsane(L), ttBagla:()=>ttBagla(), sayi:n=>sayi(n), ond:(v,n)=>ond(v,n), fmtDk:d=>fmtDk(d), dkOf:(a,b)=>dkOf(a,b), ozet:L=>ozet(L), isGunuEkle:(d,n)=>isGunuEkle(d,n), hedefGunu:d=>hedefGunu(d), donemFiltre:()=>donemFiltre(), bindDonem:()=>bindDonem(), donemAraligi:()=>donemAraligi(), U, FIRE_NEDEN, durumTag:p=>durumTag(p), degisim:(a,b)=>degisim(a,b), ayAd:k=>ayAd(k), kisaSayi:v=>kisaSayi(v), mali:()=>mali() };
window.renderUretimModul = function(v){
  resetTiles();
  if(v==="uretimfis") renderFisler();
  else if(v==="uretimpanel") renderPanel();
  else renderUrunler();
};

/* ---------- Günlük üretim fişleri listesi ---------- */
function renderFisler(){
  const q=trLow(U.q).trim();
  const L=donemFisleri().filter(f=>!q || trLow([f.hat,f.fisNo,f.ustabasi,f.ekip,f.not,...(f.satirlar||[]).map(r=>r.ad)].join(" ")).includes(q))
    .sort((a,b)=>siraCmp(a.tarih,fisAdet(a),b.tarih,fisAdet(b)) || (b.olusturma||"").localeCompare(a.olusturma||""));
  const M=mali();
  const top=L.reduce((a,f)=>a+fisAdet(f),0), dur=L.reduce((a,f)=>a+fisDurus(f),0);
  const deger=M?L.reduce((a,f)=>a+(f.satirlar||[]).reduce((b,r)=>{ const x=satirFiyat(r); return b+(x.f!=null?x.f*(Number(r.adet)||0):0); },0),0):0;
  const ed=canWrite;
  showMain(`${roNote()}<div class="filters">${donemFiltre()}<input class="search" id="u_q" placeholder="Ara: ürün, hat, ekip, fiş no…" value="${esc(U.q)}">
      <span class="spacer"></span>${ed?`<label class="btn" style="cursor:pointer">📷 Fotoğraftan fiş<input type="file" id="u_foto" accept="image/*" multiple hidden></label><button class="btn primary" id="u_yeni">+ Yeni fiş</button>`:""}</div>
    ${(()=>{ const T=taslaklar(); return T.length?`<div class="card" style="margin-bottom:12px;border-color:var(--warn,#d4a017)"><h3>Onay bekleyen taslak fişler <span class="tag warn">${T.length}</span></h3>
      <p class="small muted" style="margin-top:0">Fotoğraflardan okunan fişler. Her birini açıp fotoğrafla karşılaştırın ve kaydedin; kaydedilene kadar panele ve siparişlere yansımaz.</p>
      <div class="tablewrap"><table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Hat</th><th class="nosort">Fiş no</th><th class="nosort">Okunan ürünler</th><th class="nosort">Durum</th></tr></thead><tbody>${T.map(f=>{ const eks=(f.satirlar||[]).filter(r=>!r.urun).length;
        return `<tr class="click" data-utas="${esc(f._id)}"><td>${f.tarih?fmtD(f.tarih):'<span class="muted">?</span>'}</td><td>${esc(f.hat||"")}</td><td class="mono small">${esc(f.fisNo||"")}</td><td class="small">${(f.satirlar||[]).map(r=>`${esc(r.ad||"?")} <b>${sayi(r.adet)}</b>`).join("<br>")||'<span class="muted">okunamadı</span>'}</td><td class="small">${f.okumaHata?'<span class="tag bad">Okunamadı</span>':eks?`<span class="tag warn">${eks} ürün listede yok</span>`:'<span class="tag info">Kontrol bekliyor</span>'}</td></tr>`; }).join("")}</tbody></table></div></div>`:""; })()}
    <div class="kpis">${tile("Fiş",L.length)}${tile("Üretilen adet",sayi(top))}${tile("Duruş süresi",fmtDk(dur),dur?()=>{ location.hash="uretimpanel"; U.ptab="durus"; }:null,dur?"warnk":"")}${M?tile("Üretim değeri",tl(Math.round(deger*100)/100)):""}</div>
    <div class="tablewrap">${L.length?`<table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Hat</th><th class="nosort">Fiş no</th><th class="nosort">Ürünler</th><th class="nosort num">Adet</th><th class="nosort">Ekip</th><th class="nosort">Duruş</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort">Giren</th></tr></thead><tbody>${L.map(f=>{
      const dg=M?(f.satirlar||[]).reduce((b,r)=>{ const x=satirFiyat(r); return b+(x.f!=null?x.f*(Number(r.adet)||0):0); },0):0;
      return `<tr class="click" data-ufis="${esc(f._id)}"><td style="white-space:nowrap">${fmtD(f.tarih)} <span class="muted small">${esc(gunOf(f.tarih).slice(0,3))}</span></td><td>${esc(f.hat||"")}</td><td class="mono small">${esc(f.fisNo||"")}</td>
        <td class="small">${(f.satirlar||[]).map(r=>`${esc(r.ad||"")} <b>${sayi(r.adet)}</b>${r.siparis?` <span class="tag info">${esc(r.siparis)}</span>`:""}`).join("<br>")}</td><td class="num"><b>${sayi(fisAdet(f))}</b></td>
        <td class="small">${esc([f.ustabasi,f.ekip].filter(Boolean).join(" · "))}</td><td class="small">${fisDurus(f)?`<span class="tag warn">${fmtDk(fisDurus(f))}</span>`:(f.duruslar||[]).length?'<span class="tag warn">var</span>':""}</td>
        ${M?`<td class="num">${dg?tl(Math.round(dg*100)/100):""}</td>`:""}<td class="small muted">${esc(f.kaynak==="foto"?"📷 ":"")}${esc(f.girenAd||"")}</td></tr>`; }).join("")}</tbody></table>`:'<div class="empty">Bu dönemde üretim fişi yok.</div>'}</div>
    <p class="small muted">Siparişe bağlanan satırlar, siparişin “Üretilen” rakamına kendiliğinden eklenir. Kâğıt fişin fotoğrafını yüklerseniz yapay zekâ okuyup formu doldurur; kontrol edip kaydedersiniz.</p>`);
  bindDonem(); bindTiles();
  const q2=$("#u_q"); q2.oninput=()=>{ U.q=q2.value; clearTimeout(q2._t); q2._t=setTimeout(render,200); };
  if($("#u_yeni")) $("#u_yeni").onclick=()=>openFis(null);
  if($("#u_foto")) $("#u_foto").onchange=e=>{ const fs=[...e.target.files]; e.target.value=""; if(fs.length===1) fotoOku(fs[0]); else if(fs.length>1) topluFoto(fs); };
  $$("[data-utas]").forEach(tr=>tr.onclick=()=>openFis(tr.dataset.utas));
  $$("[data-ufis]").forEach(tr=>tr.onclick=()=>openFis(tr.dataset.ufis));
}

/* ---------- fiş formu ---------- */
let FE=null;   // düzenlenen fiş
function bosSatir(){ return {urun:null, ad:"", alanlar:{}, adet:"", siparis:null, kalem:null}; }
function openFis(id, preset){
  const isNew=!id; const f=isNew?{tarih:todayStr(), hat:ayar().hatlar[0]||"", ustabasi:"", ekip:"", fisNo:"", satirlar:[bosSatir()], duruslar:[], fotolar:[], ...(preset||{})}:UFIS.get(id);
  if(!f) return;
  const ro=!canEd("fis")||f.sil, dis=ro?"disabled":"";
  FE={id, isNew, ro, f, satirlar:(f.satirlar||[]).map(r=>({...r, alanlar:{...(r.alanlar||{})}})), duruslar:(f.duruslar||[]).map(d=>({...d})), fotolar:[...(f.fotolar||[])], kaynak:f.kaynak||"form", okunan:(preset&&preset._okunan)||(f.taslak?f.okunanNot:null), taslak:!!f.taslak};
  if(!FE.satirlar.length) FE.satirlar.push(bosSatir());
  const A=ayar();
  openDrawer(isNew?"Yeni üretim fişi":f.taslak?"Taslak fiş · kontrol edip kaydedin":"Üretim fişi · "+fmtD(f.tarih), `
    ${FE.okunan?`<div class="notice info small">${esc(FE.okunan)}</div>`:""}
    <div class="grid">
      <div class="f"><label>Tarih <span class="req">*</span></label><input type="date" id="uf_tarih" value="${esc(f.tarih||"")}" ${dis}></div>
      <div class="f"><label>Hat <span class="req">*</span></label><select id="uf_hat" ${dis}>${opt(uniq(A.hatlar.concat(f.hat?[f.hat]:[])),f.hat,"Hat seçin")}</select></div>
      <div class="f"><label>Kâğıt fiş no</label><input id="uf_no" value="${esc(f.fisNo||"")}" placeholder="Ör. 000090" ${dis}></div>
      <div class="f"><label>Ustabaşı / dolduran</label><input id="uf_usta" list="l_uper" value="${esc(f.ustabasi||(isNew?(myPersonel()||""):""))}" ${dis} autocomplete="off"></div>
      <div class="f"><label>Çalışma başlangıç</label><input type="time" id="uf_cb" value="${esc((f.calisma&&f.calisma.bas)||"")}" ${dis}></div>
      <div class="f"><label>Çalışma bitiş</label><input type="time" id="uf_ce" value="${esc((f.calisma&&f.calisma.bit)||"")}" ${dis}></div>
      <div class="f span2"><label>Söküm elemanları</label><input id="uf_ekip" value="${esc(f.ekip||"")}" placeholder="Ör. Yaşar, Ergün, Arda, Ergin" ${dis}></div>
    </div>
    <div class="sect"><h3>Üretilen ürünler <span class="req">*</span> ${ro?"":`<button class="btn sm" id="uf_sadd">+ Ürün satırı</button>`}</h3><div id="uf_sat"></div><div class="small" id="uf_top"></div></div>
    <div class="sect"><h3>Duruşlar ${ro?"":`<button class="btn sm" id="uf_dadd">+ Duruş</button>`}</h3><div id="uf_dur"></div></div>
    <div class="f" style="margin-top:10px"><label>Not</label><textarea id="uf_not" style="min-height:56px" ${dis}>${esc(f.not||"")}</textarea></div>
    <div class="sect"><h3>Fiş fotoğrafı ${ro?"":`<label class="btn sm" style="cursor:pointer">Fotoğraf ekle<input type="file" id="uf_fadd" accept="image/*" capture="environment" hidden></label>`}</h3><div id="uf_foto" class="ufoto"></div></div>
    <datalist id="l_uurun">${aktifUrun().filter(u=>u.aktif!==false).map(u=>`<option value="${esc(urunEtiket(u))}">`).join("")}</datalist>${dl("l_uper",personeller())}
    <div class="meta" id="e_who"></div><div class="err" id="e_err"></div>`,
    f.sil ? `<span class="tag bad">Silinenler'de</span><span class="spacer"></span>${canEd("fis")?`<button class="btn primary" id="uf_geri">Geri al</button>`:""}`
    : ro ? `<span class="muted">Yalnız görüntüleme.</span>`
    : `<button class="btn primary" id="uf_kaydet">Kaydet</button><button class="btn" id="uf_vazgec">Vazgeç</button>${isNew?"":`<button class="btn danger" id="uf_sil">Sil</button>`}<span class="spacer"></span>`);
  cizSatirlar(); cizDurus(); cizFoto();
  if($("#uf_sadd")) $("#uf_sadd").onclick=()=>{ okuSatirlar(); FE.satirlar.push(bosSatir()); cizSatirlar(); const L=$$("#uf_sat [data-su]"); if(L.length) L[L.length-1].focus(); };
  if($("#uf_dadd")) $("#uf_dadd").onclick=()=>{ okuDurus(); FE.duruslar.push({neden:"",bas:"",bit:"",aciklama:""}); cizDurus(); };
  if($("#uf_vazgec")) $("#uf_vazgec").onclick=closeDrawer;
  if($("#uf_kaydet")) $("#uf_kaydet").onclick=kaydetFis;
  if($("#uf_sil")) $("#uf_sil").onclick=async()=>{ if(!(await confirmDlg("Üretim fişi Silinenler'e taşınsın mı? Siparişlere işlenen adetler de geri alınır.","Sil"))) return;
    try{ await updDoc("uretimFis/"+id,{sil:true,silen:myId,silZaman:nowStr()}); toast("Fiş Silinenler'e taşındı"); closeDrawer(); }catch(e){ toast(writeErr(e)); } };
  if($("#uf_geri")) $("#uf_geri").onclick=async()=>{ try{ await updDoc("uretimFis/"+id,{sil:false,silen:null,silZaman:null}); toast("Fiş geri alındı"); closeDrawer(); }catch(e){ toast(writeErr(e)); } };
  if($("#uf_fadd")) $("#uf_fadd").onchange=async e=>{ const fl=e.target.files[0]; e.target.value=""; if(!fl) return;
    try{ toast("Fotoğraf yükleniyor…"); const b=await raResim(fl); const up=await assets.upload(new File([b], fl.name||"fis.jpg", {type:b.type||"image/jpeg"}),{type:b.type||"image/jpeg"}); FE.fotolar.push(up.id); cizFoto(); }catch(err){ toast(writeErr(err)); } };
  if(!isNew) whoLine(f);
}
function cizFoto(){ const el=$("#uf_foto"); if(!el) return;
  el.innerHTML=FE.fotolar.length?FE.fotolar.map((a,i)=>`<span><a href="/_blob/${esc(a)}" target="_blank">📷 Fotoğraf ${i+1}</a>${FE.ro?"":` <button class="btn sm danger" data-ufx="${i}" aria-label="Fotoğrafı çıkar">×</button>`}</span>`).join(""):'<span class="muted small">Fotoğraf yok.</span>';
  $$("[data-ufx]").forEach(b=>b.onclick=()=>{ FE.fotolar.splice(Number(b.dataset.ufx),1); cizFoto(); }); }
function projeSecenek(r, u){
  const sec=r.siparis!=null&&r.kalem!=null&&r.kalem!==""?r.siparis+"|"+r.kalem:"";
  const uy=urunKalemleri(u, true); const uyk=new Set(uy.map(x=>x.s._id+"|"+x.i));
  const diger=[]; for(const s of SIPARIS.values()){ if(s.sil||!sipAcik(s)) continue; (s.kalemler||[]).forEach((k,i)=>{ if(!uyk.has(s._id+"|"+i)) diger.push({s,k,i}); }); }
  if(sec && !uyk.has(sec) && !diger.some(x=>x.s._id+"|"+x.i===sec)){ const s=SIPARIS.get(r.siparis); if(s&&s.kalemler&&s.kalemler[r.kalem]) diger.unshift({s,k:s.kalemler[r.kalem],i:Number(r.kalem)}); }
  const o=x=>{ const K=sipKalem(x.s)[x.i]; const v=x.s._id+"|"+x.i; return `<option value="${esc(v)}"${v===sec?" selected":""}>${esc(sipAd(x.s))} · ${esc(x.k.urun||"")}${K?` (kalan ${sayi(K.kalanUretim)})`:""}</option>`; };
  return `<option value="">— Projesiz (stok · liste fiyatı) —</option>${uy.length?`<optgroup label="Bu ürünün sipariş kalemleri">${uy.map(o).join("")}</optgroup>`:""}${diger.length?`<optgroup label="Diğer açık sipariş kalemleri">${diger.map(o).join("")}</optgroup>`:""}`;
}
function cizSatirlar(){
  const el=$("#uf_sat"); if(!el) return; const dis=FE.ro?"disabled":""; const AL=fisAlanlar(); const M=mali();
  el.innerHTML=FE.satirlar.map((r,i)=>{ const u=r.urun&&URUN.get(r.urun); const yok=!u&&r.ad;
    const fy=M&&u?satirFiyat(r):null;
    return `<div class="ufs"><div class="h"><b>${i+1}. satır</b>${fy&&fy.f!=null?`<span class="small muted">${fy.k==="proje"?"Proje":"Liste"} fiyatı ${tl(fy.f)}${Number(r.adet)?` · ${tl(Math.round(fy.f*Number(r.adet)*100)/100)}`:""}</span>`:""}${FE.ro||FE.satirlar.length<2?"":`<button class="btn sm danger" data-sx="${i}" aria-label="Satırı sil">×</button>`}</div>
      <div class="g">
        <div class="wide"><label>Ürün <span class="req">*</span></label><input data-su="${i}" list="l_uurun" value="${esc(u?urunEtiket(u):(r.ad||""))}" placeholder="Ürün adı veya kodu yazıp seçin" autocomplete="off" ${dis}>
          ${yok?`<div class="small" style="margin-top:3px"><span class="err" style="display:inline">“${esc(r.ad)}” ürün listesinde yok.</span> ${canEd("urun")&&!FE.ro?`<a href="#" data-sekle="${i}">Ürünlere ekle</a>`:"Yöneticiye bildirin."}</div>`:""}</div>
        ${AL.map(a=>{ const v=(r.alanlar||{})[a.k]??(u&&u.alanlar?u.alanlar[a.k]:"")??""; return `<div><label>${esc(a.ad)}</label>${a.tip==="secim"&&(a.secenek||[]).length?`<select data-sa="${i}|${esc(a.k)}" ${dis}>${opt(uniq((a.secenek||[]).concat(v?[v]:[])),v,"—")}</select>`:`<input data-sa="${i}|${esc(a.k)}" ${a.tip==="sayi"?'type="number" step="any"':""} value="${esc(v)}" ${dis}>`}</div>`; }).join("")}
        <div><label>Adet <span class="req">*</span>${u&&u.birim&&u.birim!=="adet"?` (${esc(u.birim)})`:""}</label><input type="number" min="0" step="any" data-sn="${i}" value="${esc(r.adet??"")}" ${dis}></div>
        <div><label>Fire / hatalı adet</label><input type="number" min="0" step="1" data-sf="${i}" value="${esc(r.fire??"")}" placeholder="0" ${dis}></div>
        <div><label>Fire nedeni</label><select data-sfn="${i}" ${dis}>${opt(uniq(FIRE_NEDEN.concat(r.fireNeden?[r.fireNeden]:[])),r.fireNeden||"","—")}</select></div>
        <div class="wide"><label>Proje / sipariş kalemi</label><select data-sp="${i}" ${dis}>${projeSecenek(r,u)}</select></div>
      </div></div>`; }).join("");
  const top=FE.satirlar.reduce((a,r)=>a+(Number(r.adet)||0),0); $("#uf_top").innerHTML=top?`Toplam: <b>${sayi(top)}</b>`:"";
  $$("#uf_sat [data-su]").forEach(x=>x.onchange=()=>{ okuSatirlar(); const i=Number(x.dataset.su); const u=urunBulEtiket(x.value); const r=FE.satirlar[i];
    if(u){ r.urun=u._id; r.ad=u.ad; r.alanlar={...(u.alanlar||{})}; const uy=urunKalemleri(u,true); if(r.siparis==null && uy.length===1){ r.siparis=uy[0].s._id; r.kalem=uy[0].i; } }
    else { r.urun=null; r.ad=x.value.trim(); }
    cizSatirlar(); });
  $$("#uf_sat [data-sn]").forEach(x=>x.oninput=()=>{ FE.satirlar[Number(x.dataset.sn)].adet=x.value===""?"":Number(x.value); const top=FE.satirlar.reduce((a,r)=>a+(Number(r.adet)||0),0); $("#uf_top").innerHTML=top?`Toplam: <b>${sayi(top)}</b>`:""; });
  $$("#uf_sat [data-sp]").forEach(x=>x.onchange=()=>{ okuSatirlar(); cizSatirlar(); });
  $$("#uf_sat [data-sx]").forEach(b=>b.onclick=()=>{ okuSatirlar(); FE.satirlar.splice(Number(b.dataset.sx),1); cizSatirlar(); });
  $$("#uf_sat [data-sekle]").forEach(a=>a.onclick=e=>{ e.preventDefault(); okuSatirlar(); const i=Number(a.dataset.sekle);
    hizliUrun(i); });
}
function okuSatirlar(){
  $$("#uf_sat [data-sa]").forEach(x=>{ const [i,k]=x.dataset.sa.split("|"); const r=FE.satirlar[Number(i)]; if(r){ r.alanlar=r.alanlar||{}; r.alanlar[k]=x.value.trim(); } });
  $$("#uf_sat [data-sn]").forEach(x=>{ const r=FE.satirlar[Number(x.dataset.sn)]; if(r) r.adet=x.value===""?"":Number(x.value); });
  $$("#uf_sat [data-sf]").forEach(x=>{ const r=FE.satirlar[Number(x.dataset.sf)]; if(r) r.fire=x.value===""?null:Number(x.value); });
  $$("#uf_sat [data-sfn]").forEach(x=>{ const r=FE.satirlar[Number(x.dataset.sfn)]; if(r) r.fireNeden=x.value||null; });
  $$("#uf_sat [data-sp]").forEach(x=>{ const r=FE.satirlar[Number(x.dataset.sp)]; if(!r) return; if(x.value){ const [s,k]=x.value.split("|"); r.siparis=s; r.kalem=Number(k); } else { r.siparis=null; r.kalem=null; } });
}
function cizDurus(){
  const el=$("#uf_dur"); if(!el) return; const dis=FE.ro?"disabled":""; const N=ayar().durus;
  el.innerHTML=FE.duruslar.length?FE.duruslar.map((d,i)=>`<div class="ufd"><select class="dsel" data-dn="${i}" ${dis}>${opt(uniq(N.concat(d.neden?[d.neden]:[])).sort((a,b)=>N.indexOf(a)-N.indexOf(b)),d.neden,"Duruş nedeni")}</select>
      <input type="time" data-db="${i}" value="${esc(d.bas||"")}" title="Başlangıç" ${dis}><input type="time" data-de="${i}" value="${esc(d.bit||"")}" title="Bitiş" ${dis}>
      <input class="dack" data-da="${i}" value="${esc(d.aciklama||"")}" placeholder="Açıklama" ${dis}><span class="small muted" data-dk="${i}">${fmtDk(dkOf(d.bas,d.bit))}</span>
      ${FE.ro?"":`<button class="btn sm danger" data-dx="${i}" aria-label="Duruşu sil">×</button>`}</div>`).join("")
    :'<div class="muted small">Duruş yok. Hat durduysa “+ Duruş” ile nedenini ve saatlerini girin.</div>';
  $$("#uf_dur [data-db],#uf_dur [data-de]").forEach(x=>x.onchange=()=>{ okuDurus(); const i=Number(x.dataset.db??x.dataset.de); const d=FE.duruslar[i]; const s=$(`[data-dk="${i}"]`); if(s) s.textContent=fmtDk(dkOf(d.bas,d.bit)); });
  $$("#uf_dur [data-dx]").forEach(b=>b.onclick=()=>{ okuDurus(); FE.duruslar.splice(Number(b.dataset.dx),1); cizDurus(); });
}
function okuDurus(){
  $$("#uf_dur [data-dn]").forEach(x=>{ FE.duruslar[Number(x.dataset.dn)].neden=x.value; });
  $$("#uf_dur [data-db]").forEach(x=>{ FE.duruslar[Number(x.dataset.db)].bas=x.value; });
  $$("#uf_dur [data-de]").forEach(x=>{ FE.duruslar[Number(x.dataset.de)].bit=x.value; });
  $$("#uf_dur [data-da]").forEach(x=>{ FE.duruslar[Number(x.dataset.da)].aciklama=x.value.trim(); });
}
async function kaydetFis(){
  okuSatirlar(); okuDurus();
  const err=$("#e_err"); err.textContent=""; const fail=m=>{ err.textContent=m; err.scrollIntoView({block:"nearest"}); };
  const tarih=$("#uf_tarih").value, hat=$("#uf_hat").value;
  if(!tarih) return fail("Tarih seçin.");
  if(tarih>todayStr()) return fail("İleri tarihli üretim fişi girilemez.");
  if(!hat) return fail("Hat seçin.");
  const S=FE.satirlar.filter(r=>r.urun||r.ad||r.adet);
  if(!S.length) return fail("En az bir ürün satırı girin.");
  for(const [i,r] of S.entries()){
    if(!r.urun) return fail(`${i+1}. satır: ürün listeden seçilmeli${r.ad?` (“${r.ad}” listede yok)`:""}.`);
    if(!(Number(r.adet)>0)) return fail(`${i+1}. satır: adet girin.`);
  }
  const Dr=FE.duruslar.filter(d=>d.neden||d.bas||d.bit||d.aciklama);
  for(const [i,d] of Dr.entries()){ if(!d.neden) return fail(`${i+1}. duruş: neden seçin.`); if(!!d.bas!==!!d.bit) return fail(`${i+1}. duruş: başlangıç ve bitiş saatini birlikte girin.`); }
  const cb=$("#uf_cb").value, ce=$("#uf_ce").value;
  if(!!cb!==!!ce) return fail("Çalışma başlangıç ve bitiş saatini birlikte girin.");
  const fisNo=$("#uf_no").value.trim()||null;
  if(fisNo){ const ayni=fisler().find(x=>x._id!==FE.id && x.fisNo===fisNo && x.hat===hat); if(ayni && !(await confirmDlg(`${fisNo} numaralı fiş ${fmtD(ayni.tarih)} tarihinde zaten girilmiş. Yine de kaydedilsin mi?`,"Kaydet"))) return; }
  const o={tarih, hat, fisNo, ustabasi:$("#uf_usta").value.trim()||null, ekip:$("#uf_ekip").value.trim()||null, not:$("#uf_not").value.trim()||null,
    satirlar:S.map(r=>{ const u=URUN.get(r.urun); const al={}; for(const a of fisAlanlar()){ const v=(r.alanlar||{})[a.k]; if(v!=null&&v!=="") al[a.k]=v; } return {urun:r.urun, ad:u?u.ad:r.ad, kod:u&&u.kod||null, birim:u&&u.birim||"adet", alanlar:al, adet:Number(r.adet), fire:Number(r.fire)>0?Number(r.fire):null, fireNeden:Number(r.fire)>0?(r.fireNeden||"Diğer"):null, siparis:r.siparis||null, kalem:r.siparis?Number(r.kalem):null}; }),
    calisma:cb&&ce?{bas:cb, bit:ce, dk:dkOf(cb,ce)}:null,
    duruslar:Dr.map(d=>({neden:d.neden, bas:d.bas||null, bit:d.bit||null, dk:dkOf(d.bas,d.bit), aciklama:d.aciklama||null})),
    fotolar:FE.fotolar, kaynak:FE.kaynak, sil:false, taslak:false, okunanNot:null, okumaHata:null};
  const btn=$("#uf_kaydet"); btn.disabled=true; btn.textContent="Kaydediliyor…";
  try{
    if(FE.isNew){ const ref=db.collection("uretimFis").doc(); await putDoc("uretimFis/"+ref.id, stamp({...o, girenAd:whoAmI()},true)); }
    else { const cur={...UFIS.get(FE.id)}; delete cur._id; if(FE.taslak){ o.girenAd=whoAmI(); o.onaylayan=myId; o.onayZaman=nowStr(); } await putDoc("uretimFis/"+FE.id, stamp({...cur,...o},false)); }
    toast(`Üretim fişi kaydedildi · ${sayi(o.satirlar.reduce((a,r)=>a+r.adet,0))} adet`); closeDrawer();
  }catch(e){ fail(writeErr(e)); btn.disabled=false; btn.textContent="Kaydet"; }
}

/* ---------- fotoğraftan fiş (yapay zekâ) ---------- */
const FIS_PROMPT=`Bu bir beton ürün fabrikasının elle doldurulmuş "HATTI GÜNLÜK ÜRETİM FİŞİ" fotoğrafı. Formu oku ve YALNIZCA aşağıdaki JSON'u döndür, başka metin yazma.
{"tarih":"YYYY-AA-GG veya null","hat":"başlıktaki hat adı (ör. Reaktif, Taş) veya null","fisNo":"sağ alttaki seri numarası veya null",
 "ustabasi":"üstte ayrıca yazılmış tek isim varsa veya null","ekip":"SÖKÜM ELEMANI satırındaki isimler virgülle veya null",
 "satirlar":[{"urunAdi":"ÜRÜN ADI sütunu","olcu":"ÖLÇÜ","renk":"RENK","kalinlik":"KALINLIK","adet":sayı}],
 "calisma":{"bas":"SS:DD veya null","bit":"SS:DD veya null"},
 "duruslar":[{"neden":"DURUŞ NEDENİ satırının adı","bas":"SS:DD veya null","bit":"SS:DD veya null","aciklama":"..."}],
 "toplamAdet":sayı veya null, "not":"okunamayan ya da şüpheli yerler için kısa not veya null"}
Kurallar: Bu fabrikada DURUŞ NEDENİ bölümündeki "Diğer" satırına yazılan başlangıç–bitiş saati günün çalışma (mikser çalışma) saatidir; onu "calisma"ya yaz, duruşlara ekleme. Fişte ayrıca çalışma/mesai saati yazıyorsa onu da "calisma"ya yaz. Boş satırları ve boş duruş satırlarını alma; yalnız saat veya açıklama yazılmış duruşları al. Üstü çizili yazıyı yok say. Ø işaretini koru. Rakamları dikkatle oku. Uydurma; okunamayanı null bırak.`;
/** Bir fotoğrafı yükler ve okur. Dönen: {foto, preset} — preset openFis'e verilebilir; hata varsa preset._hata dolu */
async function fotoCoz(file, sample){
  const blob=await raResim(file);
  const up=await assets.upload(new File([blob], file.name||"fis.jpg", {type:blob.type||"image/jpeg"}), {type:blob.type||"image/jpeg"});
  const foto=up.id;
  if(!sample) return {foto, preset:{fotolar:[foto], kaynak:"foto", _hata:"Yapay zekâ kapalı", _okunan:"Yapay zekâ bu sürümde kapalı; fotoğraf fişe eklendi, bilgileri elle girin."}};
  try{
    const {text}=await sample(FIS_PROMPT,{images:[blob], cache:false});
    const J=jsonCikar(text);
    const A=ayar(); const hat=J.hat?(A.hatlar.find(h=>nrm(h).includes(nrm(J.hat))||nrm(J.hat).includes(nrm(h)))||null):null;
    const satirlar=(J.satirlar||[]).filter(r=>r&&(r.urunAdi||r.olcu||r.adet)).map(r=>{
      const u=fotoUrunBul(r); const al={}; if(r.olcu) al.olcu=String(r.olcu); if(r.renk) al.renk=String(r.renk); if(r.kalinlik) al.kalinlik=String(r.kalinlik);
      const row={urun:u?u._id:null, ad:u?u.ad:[r.urunAdi,r.olcu&&!String(r.urunAdi||"").includes(r.olcu)?r.olcu:""].filter(Boolean).join(" ").trim(), alanlar:u?(()=>{ const o={...(u.alanlar||{})}; for(const [k,v] of Object.entries(al)) if(nrm(o[k]||"")!==nrm(v)) o[k]=v; return o; })():al, adet:Number(r.adet)||"", siparis:null, kalem:null};
      if(u){ const uy=urunKalemleri(u,true); if(uy.length===1){ row.siparis=uy[0].s._id; row.kalem=uy[0].i; } }
      return row; });
    const N=A.durus; let calisma=J.calisma&&J.calisma.bas&&J.calisma.bit?{bas:J.calisma.bas, bit:J.calisma.bit}:null;
    const Jd=(J.duruslar||[]).filter(d=>{ if(d&&nrm(d.neden||"")==="diger"&&d.bas&&d.bit&&!calisma){ calisma={bas:d.bas, bit:d.bit}; return false; } return true; });
    const duruslar=Jd.filter(d=>d&&(d.bas||d.bit||d.aciklama)).map(d=>({neden:N.find(n=>nrm(n)===nrm(d.neden||""))||(d.neden?"Diğer":""), bas:d.bas||"", bit:d.bit||"", aciklama:d.aciklama||""}));
    const top=satirlar.reduce((a,r)=>a+(Number(r.adet)||0),0);
    const notlar=[`Fotoğraftan okundu: ${satirlar.length} ürün satırı, toplam ${sayi(top)} adet.`, J.toplamAdet&&Number(J.toplamAdet)!==top?`Dikkat: fişte yazan toplam ${J.toplamAdet}, satırların toplamı ${top}.`:"", satirlar.some(r=>!r.urun)?"Listede bulunamayan ürünler kırmızıyla işaretli.":"", J.not?("Yapay zekâ notu: "+J.not):"", "Lütfen bilgileri fotoğrafla karşılaştırıp kaydedin."].filter(Boolean).join(" ");
    return {foto, preset:{tarih:/^\d{4}-\d{2}-\d{2}$/.test(J.tarih||"")?J.tarih:"", hat:hat||(J.hat?"":A.hatlar[0]), fisNo:J.fisNo||"", ustabasi:J.ustabasi||"", ekip:J.ekip||"", calisma, satirlar:satirlar.length?satirlar:[bosSatir()], duruslar, fotolar:[foto], kaynak:"foto", _okunan:notlar}};
  }catch(e){
    const m={rate_limited:"Çok sık istek; biraz sonra tekrar deneyin.",sampling_disabled:e.message}[e&&e.code];
    return {foto, preset:{fotolar:[foto], kaynak:"foto", _hata:m||String(e.message||e), _okunan:"Fotoğraf okunamadı ("+(m||e.message||e)+"). Fotoğraf fişe eklendi, bilgileri elle girin."}};
  }
}
async function fotoOku(file){
  openDrawer("Fotoğraftan üretim fişi", `<div id="fo_d"><div class="notice info small">Fotoğraf yükleniyor ve okunuyor… (10–30 sn)</div></div>`, `<button class="btn" id="fo_k">Kapat</button>`);
  $("#fo_k").onclick=closeDrawer;
  try{ const {preset}=await fotoCoz(file, await getSample()); if(!preset.tarih) preset.tarih=todayStr(); openFis(null, preset); }
  catch(e){ const el=$("#fo_d"); if(el) el.innerHTML=`<div class="notice warn small">Fotoğraf yüklenemedi: ${esc(writeErr(e))}</div>`; }
}
/** Çok sayıda fotoğraf: her biri okunur ve taslak fiş olarak kaydedilir */
let TOPLU_CALISIYOR=false;
async function topluFoto(files){
  if(TOPLU_CALISIYOR){ toast("Önceki toplu yükleme sürüyor."); return; }
  files=files.filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if(!files.length){ toast("Fotoğraf seçilmedi."); return; }
  if(files.length>150 && !(await confirmDlg(`${files.length} fotoğraf seçildi. Hepsi sırayla okunacak; bu uzun sürebilir. Devam edilsin mi?`,"Devam"))) return;
  const sample=await getSample();
  if(!sample && !(await confirmDlg("Yapay zekâ şu an kapalı (API anahtarı tanımlı değil). Fotoğraflar okunmadan, boş taslak fiş olarak yüklensin mi?","Yükle"))) return;
  TOPLU_CALISIYOR=true; let ok=0, hata=0; const bas=Date.now();
  openDrawer("Toplu fotoğraf yükleme", `<div id="tf_d"></div><div class="progress"><i id="tf_bar" style="width:0%"></i></div><div id="tf_l" class="small" style="margin-top:10px;max-height:50vh;overflow:auto"></div>`, `<button class="btn" id="tf_k">Arka planda sürsün, kapat</button>`);
  $("#tf_k").onclick=closeDrawer;
  const yaz=(i,f)=>{ const d=$("#tf_d"); if(d) d.innerHTML=`<div class="notice info small"><b>${i} / ${files.length}</b> · ${esc(f||"")} · başarılı ${ok}, sorunlu ${hata}${i>1?` · kalan yaklaşık ${Math.ceil((Date.now()-bas)/(i-1)*(files.length-i+1)/60000)} dk`:""}</div>`; const b=$("#tf_bar"); if(b) b.style.width=Math.round(100*(i-1)/files.length)+"%"; };
  const satir=t=>{ const l=$("#tf_l"); if(l) l.insertAdjacentHTML("beforeend",`<div>${t}</div>`); };
  for(const [k,f] of files.entries()){
    yaz(k+1, f.name);
    try{
      const {preset:p}=await fotoCoz(f, sample);
      const ref=db.collection("uretimFis").doc();
      await putDoc("uretimFis/"+ref.id, stamp({tarih:p.tarih||null, hat:p.hat||null, fisNo:p.fisNo||null, ustabasi:p.ustabasi||null, ekip:p.ekip||null, not:null, calisma:p.calisma?{...p.calisma, dk:dkOf(p.calisma.bas,p.calisma.bit)}:null,
        satirlar:(p.satirlar||[]).filter(r=>r.urun||r.ad||r.adet).map(r=>({urun:r.urun||null, ad:r.ad||"", alanlar:r.alanlar||{}, adet:Number(r.adet)||0, siparis:r.siparis||null, kalem:r.siparis?Number(r.kalem):null})),
        duruslar:p.duruslar||[], fotolar:p.fotolar, kaynak:"foto", taslak:true, okunanNot:p._okunan||null, okumaHata:p._hata||null, dosyaAdi:f.name, sil:false},true));
      if(p._hata){ hata++; satir(`⚠ ${esc(f.name)}: ${esc(p._hata)}`); } else { ok++; satir(`✓ ${esc(f.name)}: ${p.fisNo?"fiş "+esc(p.fisNo)+" · ":""}${p.tarih?fmtD(p.tarih)+" · ":""}${(p.satirlar||[]).map(r=>esc(r.ad)+" "+sayi(r.adet)).join(", ")}`); }
    }catch(e){ hata++; satir(`✗ ${esc(f.name)}: ${esc(writeErr(e))}`); }
  }
  TOPLU_CALISIYOR=false;
  const d=$("#tf_d"); if(d) d.innerHTML=`<div class="notice ${hata?"warn":"info"} small"><b>Bitti.</b> ${ok} fiş okundu${hata?`, ${hata} fotoğraf okunamadı (boş taslak olarak eklendi)`:""}. Taslaklar Günlük üretim fişleri ekranının üstünde; her birini kontrol edip kaydedin.</div>`;
  const b=$("#tf_bar"); if(b) b.style.width="100%";
  toast(`Toplu yükleme bitti: ${ok} okundu${hata?`, ${hata} sorunlu`:""}`); render();
}
function fotoUrunBul(r){
  const ad=nrm(r.urunAdi||""), olcu=nrm(r.olcu||""); let best=null, bs=0;
  for(const u of aktifUrun()){ if(u.aktif===false) continue; const ua=nrm(u.ad), uo=nrm((u.alanlar||{}).olcu||""); let sc=0;
    if(ad && ua===ad) sc+=5; else if(ad && (ua.includes(ad)||ad.includes(ua))) sc+=3; else { const t=trLow(r.urunAdi||"").split(/\s+/).map(nrm).filter(x=>x.length>2); sc+=t.filter(x=>ua.includes(x)).length; }
    if(olcu && (uo===olcu || ua.includes(olcu))) sc+=3;
    if(r.renk && nrm((u.alanlar||{}).renk||"")===nrm(r.renk)) sc+=1;
    if(sc>bs){ bs=sc; best=u; } }
  return bs>=4?best:null;
}

/* ---------- hızlı ürün ekleme (fişten) ---------- */
function hizliUrun(i){
  const r=FE.satirlar[i]; if(!r) return;
  const cb=$("#uf_cb"), ce=$("#uf_ce"); if(cb&&ce) FE.f={...FE.f, calisma:cb.value&&ce.value?{bas:cb.value, bit:ce.value}:null};
  const al={}; for(const [k,v] of Object.entries(r.alanlar||{})) if(v!=null&&v!=="") al[k]=v;
  openUrun(null,{ad:r.ad||"", alanlar:al, _sonra:async u=>{ reopenFE(); const x=FE.satirlar[i]; if(x){ x.urun=u._id; x.ad=u.ad; x.alanlar={...(u.alanlar||{}),...(x.alanlar||{})}; } cizSatirlar(); }});
}
function reopenFE(){
  // fiş formunu korunan durumla yeniden aç
  const st=FE; const f={...st.f, satirlar:st.satirlar, duruslar:st.duruslar, fotolar:st.fotolar, kaynak:st.kaynak};
  openFis(st.isNew?null:st.id, st.isNew?{...f, _okunan:st.okunan}:undefined);
  if(!st.isNew){ FE.satirlar=st.satirlar; FE.duruslar=st.duruslar; FE.fotolar=st.fotolar; cizSatirlar(); cizDurus(); cizFoto(); }
}

/* ================= Üretim paneli ================= */
function renderPanel(){
  const L=donemFisleri(); const [b,e]=donemAraligi(); const M=mali();
  const dp=U.deger&&SIPARIS.get(U.deger)?U.deger:"";
  const satir=[]; for(const f of L) for(const r of (f.satirlar||[])){ const x=M?satirFiyat(r,dp):{f:null,k:null}; satir.push({f, r, adet:Number(r.adet)||0, fiyat:x.f, kaynak:x.k, deger:x.f!=null?x.f*(Number(r.adet)||0):0}); }
  const top=satir.reduce((a,x)=>a+x.adet,0), deger=satir.reduce((a,x)=>a+x.deger,0), fiyatsiz=satir.filter(x=>x.fiyat==null);
  const dur=L.reduce((a,f)=>a+fisDurus(f),0);
  // günlük
  const gun=new Map(); for(let d=b; d<=e; d=addDays(d,1)){ gun.set(d,{adet:0,deger:0}); if(gun.size>400) break; }
  for(const x of satir){ const g=gun.get(x.f.tarih); if(g){ g.adet+=x.adet; g.deger+=x.deger; } }
  const G=[...gun.entries()]; const mx=Math.max(1,...G.map(([,v])=>U.ptab==="deger"&&M?v.deger:v.adet));
  // ürün bazında
  const byU=new Map(); for(const x of satir){ const al=x.r.alanlar||{}; const k=(x.r.urun||x.r.ad)+"|"+fisAlanlar().map(a=>al[a.k]||"").join("|"); if(!byU.has(k)) byU.set(k,{ad:x.r.ad, kod:x.r.kod, al, birim:x.r.birim||"adet", adet:0, deger:0, fy:0, L:[]}); const o=byU.get(k); o.adet+=x.adet; o.deger+=x.deger; if(x.fiyat==null) o.fy+=x.adet; o.L.push(x); }
  const UL=[...byU.values()].sort((a,b)=>adetSira(a.adet,b.adet));
  const byH=new Map(); for(const x of satir){ const k=x.f.hat||"—"; if(!byH.has(k)) byH.set(k,{adet:0,deger:0,fis:new Set()}); const o=byH.get(k); o.adet+=x.adet; o.deger+=x.deger; o.fis.add(x.f._id); }
  const byP=new Map(); for(const x of satir){ const k=x.r.siparis||""; if(!byP.has(k)) byP.set(k,{adet:0,deger:0,L:[]}); const o=byP.get(k); o.adet+=x.adet; o.deger+=x.deger; o.L.push(x); }
  const byD=new Map(); for(const f of L) for(const d of (f.duruslar||[])){ const k=d.neden||"—"; if(!byD.has(k)) byD.set(k,{n:0,dk:0,L:[]}); const o=byD.get(k); o.n++; o.dk+=dkOf(d.bas,d.bit); o.L.push({f,d}); }
  const AL=fisAlanlar();
  const drillX=(t,xs)=>openDrill(t, xs.map(x=>({label:`${fmtD(x.f.tarih)} · ${x.f.hat||""} · ${x.r.ad} × ${sayi(x.adet)}`, sub:[x.r.siparis?sipAd(SIPARIS.get(x.r.siparis)||{_id:x.r.siparis}):"Projesiz", M&&x.fiyat!=null?`${x.kaynak==="proje"?"proje":"liste"} fiyatı ${tl(x.fiyat)} → ${tl(Math.round(x.deger*100)/100)}`:"", x.f.fisNo?"fiş "+x.f.fisNo:""].filter(Boolean).join(" · "), open:()=>openFis(x.f._id)})));
  const sipListe=[...SIPARIS.values()].filter(s=>!s.sil&&!s.iptal).sort((a,b)=>b._id.localeCompare(a._id));
  const tabs=[["genel","Genel bakış"],["hedef","Hedefler"],["karsi","Ay ve gün karşılaştır"],["tip","Ürün tipleri ve hız"],["urun","Ürün bazında"],["proje","Proje bazında"],["bagla","Projeye bağla"],["risk","Termin riski"],["fire","Fire"],["ekip","Ekip"],...(M?[["karlilik","Kârlılık"]]:[]),["hat","Hat bazında"],["durus","Duruşlar"]];
  if(!tabs.some(t=>t[0]===U.ptab)) U.ptab="genel";
  let body="";
  if(U.ptab==="genel"){
    const dt=donemTablo(L,b,e,M,dp);
    body=grafikGenel(L,b,e,M,dp)+oneCikanlar(L,b,e)+(dt||"")+(dt?"":`
      <div class="card"><h3>Günlere göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Gün</th><th class="nosort num">Fiş</th><th class="nosort num">Adet</th><th class="nosort num">Çalışma</th><th class="nosort num">Saat başına</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort">Ürünler</th></tr></thead><tbody>${G.filter(([,v])=>v.adet).sort((x,y)=>siraCmp(x[0],x[1].adet,y[0],y[1].adet)).map(([d,v])=>{ const fs=L.filter(f=>f.tarih===d);
        const ur=new Map(); for(const f of fs) for(const r of f.satirlar||[]) ur.set(r.ad,(ur.get(r.ad)||0)+(Number(r.adet)||0));
        const oz=ozet(fs); return `<tr class="click" data-ugun="${d}"><td>${fmtD(d)} <span class="muted small">${esc(gunOf(d))}</span></td><td class="num">${fs.length}</td><td class="num"><b>${sayi(v.adet)}</b></td><td class="num">${oz.cal?fmtDk(oz.net)+(oz.sFis<fs.length?' <span class="small muted">('+oz.sFis+'/'+fs.length+' fiş)</span>':""):'<span class="muted">—</span>'}</td><td class="num">${oz.saat!=null?ond(oz.saat,1):'<span class="muted">—</span>'}</td>${M?`<td class="num">${tl(Math.round(v.deger*100)/100)}</td>`:""}<td class="small">${[...ur.entries()].map(([a,n])=>esc(a)+" "+sayi(n)).join(" · ")}</td></tr>`; }).join("")||`<tr><td colspan="7" class="muted">Bu dönemde üretim yok.</td></tr>`}</tbody></table></div></div>`);
  } else if(U.ptab==="karsi"){
    const sub=U.ksub||"ay";
    body=`<div class="usub">${[["ay","Aylar"],["gun","İki gün"],["hg","Haftanın günleri"]].map(([k,l])=>`<button class="btn sm${sub===k?" primary":""}" data-uks="${k}">${l}</button>`).join("")}</div>`+(sub==="ay"?grafikAylar(M):sub==="gun"?grafikGunler(M):grafikHaftaGunu(L));
  } else if(U.ptab==="risk"&&window.UR2){ body=window.UR2.terminRiski();
  } else if(U.ptab==="fire"&&window.UR2){ body=window.UR2.fireSekme(L);
  } else if(U.ptab==="ekip"&&window.UR2){ body=window.UR2.ekipSekme(L);
  } else if(U.ptab==="karlilik"&&window.UR2){ body=window.UR2.karlilikSekme(L,dp);
  } else if(U.ptab==="hedef"){
    body=renderHedef(b,e);
  } else if(U.ptab==="bagla"){
    body=renderBagla(b,e);
  } else if(U.ptab==="tip"){
    body=grafikTipler(L,M);
  } else if(U.ptab==="urun"){
    body=`<div class="tablewrap"><table><thead><tr><th class="nosort">Ürün</th>${AL.map(a=>`<th class="nosort">${esc(a.ad)}</th>`).join("")}<th class="nosort num">Adet</th>${M?'<th class="nosort num">Ort. birim fiyat</th><th class="nosort num">Değer</th>':""}</tr></thead><tbody>${UL.map((o,i)=>`<tr class="click" data-uur="${i}"><td>${o.kod?`<span class="mono small">${esc(o.kod)}</span> `:""}<b>${esc(o.ad)}</b></td>${AL.map(a=>`<td class="small">${esc(o.al[a.k]||"")}</td>`).join("")}<td class="num"><b>${sayi(o.adet)}</b> <span class="small muted">${esc(o.birim)}</span></td>${M?`<td class="num">${o.adet-o.fy?tl(Math.round(o.deger/(o.adet-o.fy)*100)/100):""}</td><td class="num">${o.deger?tl(Math.round(o.deger*100)/100):""}${o.fy?` <span class="tag warn" title="Fiyatı bulunamayan adet">${sayi(o.fy)} fiyatsız</span>`:""}</td>`:""}</tr>`).join("")||`<tr><td colspan="9" class="muted">Bu dönemde üretim yok.</td></tr>`}</tbody></table></div>`;
  } else if(U.ptab==="proje"){
    const PL=[...byP.entries()].sort((a,b)=>adetSira(a[1].adet,b[1].adet));
    body=`<div class="tablewrap"><table><thead><tr><th class="nosort">Proje / sipariş</th><th class="nosort num">Üretilen (dönem)</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort">Sipariş durumu</th></tr></thead><tbody>${PL.map(([k,o],i)=>{ const s=k&&SIPARIS.get(k); const T=s?sipToplam(s):null;
      return `<tr class="click" data-upr="${i}"><td>${s?`<b>${esc(sipAd(s))}</b>`:k?esc(k):'<span class="muted">Projesiz (stok)</span>'}</td><td class="num"><b>${sayi(o.adet)}</b></td>${M?`<td class="num">${o.deger?tl(Math.round(o.deger*100)/100):""}</td>`:""}<td class="small">${s&&T?`${sipDurum(s)} · toplam üretilen ${sayi(T.U)} / ${sayi(T.M)}`:""}</td></tr>`; }).join("")||`<tr><td colspan="4" class="muted">Bu dönemde üretim yok.</td></tr>`}</tbody></table></div>
      <p class="small muted">Projesiz satırlar liste fiyatıyla değerlenir. Proje fiyatları sipariş kalemlerindeki birim fiyattır.</p>`;
    window.__uPL=PL;
  } else if(U.ptab==="hat"){
    body=`<div class="tablewrap"><table><thead><tr><th class="nosort">Hat</th><th class="nosort num">Fiş</th><th class="nosort num">Adet</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort num">Duruş</th></tr></thead><tbody>${[...byH.entries()].sort((a,b)=>adetSira(a[1].adet,b[1].adet)).map(([h,o])=>`<tr><td><b>${esc(h)}</b></td><td class="num">${o.fis.size}</td><td class="num"><b>${sayi(o.adet)}</b></td>${M?`<td class="num">${tl(Math.round(o.deger*100)/100)}</td>`:""}<td class="num">${fmtDk(L.filter(f=>(f.hat||"—")===h).reduce((a,f)=>a+fisDurus(f),0))}</td></tr>`).join("")||`<tr><td colspan="5" class="muted">Bu dönemde üretim yok.</td></tr>`}</tbody></table></div>`;
  } else {
    const DL=[...byD.entries()].sort((a,b)=>b[1].dk-a[1].dk||b[1].n-a[1].n);
    body=(window.UR2?window.UR2.durusAnaliz(L):"")+`<div class="tablewrap"><table><thead><tr><th class="nosort">Duruş nedeni</th><th class="nosort num">Kez</th><th class="nosort num">Toplam süre</th><th class="nosort">Son açıklamalar</th></tr></thead><tbody>${DL.map(([k,o],i)=>`<tr class="click" data-udr="${i}"><td><b>${esc(k)}</b></td><td class="num">${o.n}</td><td class="num">${fmtDk(o.dk)}</td><td class="small">${esc(o.L.map(x=>x.d.aciklama).filter(Boolean).slice(-3).join(" · "))}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Bu dönemde duruş girilmemiş.</td></tr>`}</tbody></table></div>`;
    window.__uDL=DL;
  }
  showMain(`<div class="filters">${donemFiltre()}${M?`<label class="small">Değerleme: <select id="u_deger"><option value="">Satırdaki proje, yoksa liste fiyatı</option>${sipListe.map(s=>`<option value="${esc(s._id)}"${dp===s._id?" selected":""}>Tümü bu projenin fiyatıyla: ${esc(sipAd(s))}</option>`).join("")}</select></label>`:""}
      <span class="spacer"></span>${excelOk()?`<button class="btn" id="u_xls">Üretimi Excel’e aktar</button>`:""}${canEd("fis")?`<button class="btn primary" id="u_yeni2">+ Yeni fiş</button>`:""}</div>
    <div class="kpis">${tile("Üretilen adet",sayi(top),()=>drillX("Dönemin üretimi",satir))}${tile("Fiş",L.length)}${tile("Ürün çeşidi",UL.length,()=>{ U.ptab="urun"; render(); })}
      ${M?tile("Üretim değeri",tl(Math.round(deger*100)/100)):""}${M&&fiyatsiz.length?tile("Fiyatı bulunmayan",sayi(fiyatsiz.reduce((a,x)=>a+x.adet,0))+" adet",()=>drillX("Fiyatı bulunmayan üretim",fiyatsiz),"warnk"):""}
      ${tile("Duruş süresi",fmtDk(dur),dur?()=>{ U.ptab="durus"; render(); }:null,dur?"warnk":"")}</div>
    <div class="tabs">${tabs.map(([k,l])=>`<a href="#" data-upt="${k}" class="${U.ptab===k?"on":""}">${l}</a>`).join("")}</div>${body}
    ${M?`<p class="small muted">Değer, KDV hariç birim fiyatlarla hesaplanır: satırda proje (sipariş kalemi) seçiliyse o kalemin fiyatı, değilse ürünün liste fiyatı. ${dp?"Şu an tüm üretim seçilen projenin fiyatlarıyla değerleniyor; o projede olmayan ürünlerde liste fiyatı kullanılır.":""}</p>`:""}`);
  bindDonem(); bindTiles();
  $$("[data-upt]").forEach(a=>a.onclick=e=>{ e.preventDefault(); U.ptab=a.dataset.upt; render(); });
  if($("#u_deger")) $("#u_deger").onchange=e=>{ U.deger=e.target.value; render(); };
  if($("#u_gsw")) $("#u_gsw").onclick=e=>{ e.preventDefault(); U.gdeger=!U.gdeger; render(); };
  ttBagla();
  $$("[data-ugrp]").forEach(x=>x.onclick=()=>{ U.grup=x.dataset.ugrp; render(); });
  $$("[data-udon]").forEach(tr=>tr.onclick=()=>{ const k=tr.dataset.udon, F=grupFn(grupSec(b,e)); const fs=L.filter(f=>F.key(f.tarih)===k); openDrill("Üretim fişleri · "+F.uzun(k), fs.sort((x,y)=>x.tarih.localeCompare(y.tarih)).map(f=>({label:`${fmtD(f.tarih)} · ${f.hat||""} · ${sayi(fisAdet(f))} adet${f.fisNo?" · fiş "+f.fisNo:""}`, sub:(f.satirlar||[]).map(r=>r.ad+" "+sayi(r.adet)).join(", "), open:()=>openFis(f._id)}))); }); if(U.ptab==="bagla") bindBagla(); if(U.ptab==="hedef") bindHedef(); if(window.UR2) window.UR2.bind();
  $$("[data-uks]").forEach(x=>x.onclick=()=>{ U.ksub=x.dataset.uks; render(); });
  $$("[data-uay]").forEach(x=>x.onchange=()=>{ const a=x.dataset.uay; let S=(U.aylar||[]).slice(); if(x.checked){ S.push(a); if(S.length>6){ S.sort(); S.shift(); } } else S=S.filter(y=>y!==a); if(!S.length) S=[a]; U.aylar=S; render(); });
  const gG=()=>uretimGunleri();
  if($("#u_gA")) $("#u_gA").onchange=e=>{ if(e.target.value){ U.gunA=e.target.value; render(); } };
  if($("#u_gB")) $("#u_gB").onchange=e=>{ if(e.target.value){ U.gunB=e.target.value; render(); } };
  if($("#u_gonce")) $("#u_gonce").onclick=()=>{ const G=gG(); const i=G.indexOf(U.gunB); if(i>0){ U.gunB=G[i-1]; U.gunA=G[Math.max(0,i-2)]; render(); } };
  if($("#u_gsonra")) $("#u_gsonra").onclick=()=>{ const G=gG(); const i=G.indexOf(U.gunB); if(i>=0&&i<G.length-1){ U.gunA=U.gunB; U.gunB=G[i+1]; render(); } };
  if($("#u_ghafta")) $("#u_ghafta").onclick=()=>{ U.gunA=addDays(U.gunB,-7); render(); };
  $$("[data-utip],[data-urow]").forEach(el=>el.onclick=()=>{ const k=el.dataset.utip||el.dataset.urow; if(U.ptab!=="tip") return; U.tipSec=U.tipSec===k?null:k; render(); if(U.tipSec) setTimeout(()=>{ const c=$(".usec"); if(c) c.scrollIntoView({behavior:"smooth",block:"start"}); },30); });
  if($("#u_tipkapat")) $("#u_tipkapat").onclick=e=>{ e.preventDefault(); U.tipSec=null; render(); };
  $$("[data-ucol]").forEach(el=>el.onclick=()=>{ const d=el.dataset.ucol; const kf=U.ptab==="genel"&&window.__uKey?window.__uKey:(x=>x); const gs=kf(d)!==d||U.ptab==="genel"&&grupSec(b,e)!=="gun"; const fs=L.filter(f=>kf(f.tarih)===d); if(!fs.length) return; if(fs.length===1) openFis(fs[0]._id); else openDrill("Üretim fişleri · "+(gs?grupFn(grupSec(b,e)).uzun(d):fmtD(d)), fs.map(f=>({label:`${fmtD(f.tarih)} · ${f.hat||""} · ${sayi(fisAdet(f))} adet${f.fisNo?" · fiş "+f.fisNo:""}`, sub:(f.satirlar||[]).map(r=>r.ad+" "+sayi(r.adet)).join(", "), open:()=>openFis(f._id)}))); });
  if($("#u_yeni2")) $("#u_yeni2").onclick=()=>openFis(null);
  if($("#u_xls")) $("#u_xls").onclick=()=>excelIndir(L, dp);
  $$("[data-ugun]").forEach(el=>el.onclick=()=>{ const d=el.dataset.ugun; const fs=L.filter(f=>f.tarih===d); if(fs.length===1) openFis(fs[0]._id); else openDrill("Üretim fişleri · "+fmtD(d), fs.map(f=>({label:`${f.hat||""} · ${sayi(fisAdet(f))} adet${f.fisNo?" · fiş "+f.fisNo:""}`, sub:(f.satirlar||[]).map(r=>r.ad+" "+sayi(r.adet)).join(", "), open:()=>openFis(f._id)}))); });
  $$("[data-uur]").forEach(el=>el.onclick=()=>{ const o=UL[Number(el.dataset.uur)]; drillX(o.ad, o.L); });
  $$("[data-upr]").forEach(el=>el.onclick=()=>{ const [k,o]=window.__uPL[Number(el.dataset.upr)]; drillX(k?sipAd(SIPARIS.get(k)||{_id:k}):"Projesiz üretim", o.L); });
  $$("[data-udr]").forEach(el=>el.onclick=()=>{ const [k,o]=window.__uDL[Number(el.dataset.udr)]; openDrill("Duruş: "+k, o.L.map(x=>({label:`${fmtD(x.f.tarih)} · ${x.f.hat||""} · ${x.d.bas||""}–${x.d.bit||""} (${fmtDk(dkOf(x.d.bas,x.d.bit))})`, sub:x.d.aciklama||"", open:()=>openFis(x.f._id)}))); });
}

/* ================= Grafikler: ürün tipi, karşılaştırma, hız ================= */
const AY_AD=["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
const ayAd = k => AY_AD[Number(k.slice(5,7))-1]+" "+k.slice(0,4);
const ayKisa = k => AY_AD[Number(k.slice(5,7))-1].slice(0,3)+" "+k.slice(2,4);
const GUN_KISA=["Paz","Pzt","Sal","Çar","Per","Cum","Cmt"];
const gunNo = s => parseD(s).getUTCDay();
const calismaDk = f => f&&f.calisma&&f.calisma.bas&&f.calisma.bit ? dkOf(f.calisma.bas,f.calisma.bit) : 0;
const netDk = f => { const c=calismaDk(f); return c ? Math.max(0,c-fisDurus(f)) : 0; };
const saatBasi = (adet, dk) => dk>0 ? adet/(dk/60) : null;
const ond = (v, n=1) => v==null||!isFinite(v) ? "—" : v.toLocaleString("tr",{maximumFractionDigits:n, minimumFractionDigits:0});
const yuzde = (a, b) => !b ? null : (a-b)/b*100;
const degisim = (a, b) => { const p=yuzde(a,b); if(p==null) return '<span class="muted">—</span>'; const r=Math.round(p); return `<span class="udlt ${r>0?"up":r<0?"dn":""}">${r>0?"▲ +":r<0?"▼ ":""}${r}%</span>`; };
function tipOf(r){ const u=r&&URUN.get(r.urun); return (u&&u.tip)||(u&&u.ad)||(r&&r.ad)||"—"; }
/** Ürün tipleri, tüm zamanların üretimine göre sabit sırada; renk sıraya bağlı (filtreyle değişmez) */
function aileSirasi(){
  const m=new Map(); for(const f of fisler()) for(const r of f.satirlar||[]){ const t=tipOf(r); m.set(t,(m.get(t)||0)+(Number(r.adet)||0)); }
  for(const u of aktifUrun()){ const t=u.tip||u.ad; if(t&&!m.has(t)) m.set(t,0); }
  return [...m.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"tr")).map(x=>x[0]);
}
const DIGER="Diğer tipler";
const aileSirala = (x,y)=>{ const S=aileSirasi(); const i=t=>t===DIGER?1e6:S.indexOf(t); return i(x)-i(y); };
function aileRenk(){ const S=aileSirasi(); const R=new Map(); S.forEach((t,i)=>R.set(t, i<8?`var(--us${i+1})`:"var(--us0)")); R.set(DIGER,"var(--us0)"); return {S, R, grup:t=>S.indexOf(t)>=8?DIGER:t}; }
/* zaman sırası için tek renk tonları (eskiden yeniye koyulaşır) */
const SIRALI=["#86b6ef","#5598e7","#2a78d6","#256abf","#184f95","#0d366b"];
const siraRenk = n => n<=1?[SIRALI[3]]:n===2?[SIRALI[1],SIRALI[4]]:n===3?[SIRALI[0],SIRALI[2],SIRALI[4]]:SIRALI.slice(6-Math.min(6,n));

function niceMax(v){ if(v<=0) return 1; const p=Math.pow(10,Math.floor(Math.log10(v))); for(const m of [1,1.2,1.5,2,2.5,3,4,5,6,8,10]) if(m*p>=v-1e-9) return m*p; return 10*p; }
const kisaSayi = v => v>=1e6?ond(v/1e6,1)+" mn":v>=1e4?ond(v/1000,0)+" b":sayi(Math.round(v));
const genislik = () => { const m=document.getElementById("main"); return Math.max(300, Math.min(1120, (m&&m.clientWidth||innerWidth)-34)); };
function rrTop(x,y,w,h,r){ r=Math.max(0,Math.min(r,w/2,h)); return `M${x},${y+h}V${y+r}Q${x},${y} ${x+r},${y}H${x+w-r}Q${x+w},${y} ${x+w},${y+r}V${y+h}Z`; }
function rrRight(x,y,w,h,r){ r=Math.max(0,Math.min(r,h/2,w)); return `M${x},${y}H${x+w-r}Q${x+w},${y} ${x+w},${y+r}V${y+h-r}Q${x+w},${y+h} ${x+w-r},${y+h}H${x}Z`; }

/** Yığılmış sütun grafiği. cols:[{k,lab,v:{seri:değer},tt,bg}], keys: seri sırası (alttan üste) */
function svgYigin(cols, keys, renkOf, o={}){
  const pl=46, pr=10, pt=14, pb=28, W=Math.max(genislik(), pl+pr+cols.length*9), H=o.h||240;
  const tot=c=>keys.reduce((a,k)=>a+(c.v[k]||0),0);
  const mx=niceMax(Math.max(1,...cols.map(tot), o.avg||0));
  const iw=W-pl-pr, ih=H-pt-pb, n=Math.max(1,cols.length), step=iw/n, bw=Math.max(2,Math.min(44,step*0.7));
  const y=v=>pt+ih-(v/mx)*ih;
  const her=Math.max(1,Math.ceil(n/Math.max(4,Math.floor(iw/46))));
  let s=`<svg class="uvsvg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||"Grafik")}">`;
  cols.forEach((c,i)=>{ if(c.bg) s+=`<rect x="${pl+i*step}" y="${pt}" width="${step}" height="${ih}" class="wk"/>`; });
  for(let i=0;i<=4;i++){ const v=mx*i/4, yy=y(v); s+=`<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" class="${i?"gl":"bl"}"/><text x="${pl-6}" y="${yy+3.5}" class="ax" text-anchor="end">${o.fmt?o.fmt(v):kisaSayi(v)}</text>`; }
  cols.forEach((c,i)=>{ const x=pl+i*step+(step-bw)/2; let acc=0; const segs=keys.filter(k=>(c.v[k]||0)>0);
    segs.forEach((k,j)=>{ const v=c.v[k], y0=y(acc), y1=y(acc+v); acc+=v; const h=y0-y1; const top=j===segs.length-1; const gap=!top&&h>4?2:0;
      s+= top ? `<path d="${rrTop(x,y1,bw,h,4)}" fill="${renkOf(k)}"/>` : `<rect x="${x}" y="${y1+gap}" width="${bw}" height="${Math.max(0,h-gap)}" fill="${renkOf(k)}"/>`; });
    if(o.ust && acc>0 && (n<=20)) s+=`<text x="${x+bw/2}" y="${y(acc)-4}" class="ax vl" text-anchor="middle">${o.fmt?o.fmt(acc):kisaSayi(acc)}</text>`;
    if(i%her===0) s+=`<text x="${x+bw/2}" y="${H-9}" class="ax" text-anchor="middle">${esc(c.lab)}</text>`;
  });
  if(o.avg){ const yy=y(o.avg); s+=`<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" class="avg"/><text x="${pl+6}" y="${yy-5}" class="ax avgt">${esc(o.avgLab||"Ortalama")} ${o.fmt?o.fmt(o.avg):sayi(Math.round(o.avg))}</text>`; }
  cols.forEach((c,i)=>{ s+=`<rect x="${pl+i*step}" y="${pt}" width="${step}" height="${ih+pb}" class="hit" data-tt="${esc(c.tt||"")}"${c.k?` data-ucol="${esc(c.k)}"`:""}/>`; });
  return s+"</svg>";
}
/** Yatay gruplu çubuklar. rows:[{ad, vals:[..], tts:[..], k}], renkler: seri renkleri */
function svgYatay(rows, renkler, o={}){
  const W=genislik(), ns=renkler.length, bh=ns>2?9:12, gap=2, rowH=ns*bh+(ns-1)*gap+14, lw=Math.min(190,Math.round(W*0.32)), pr=70, pt=6;
  const H=pt+rows.length*rowH+6; const mx=niceMax(Math.max(1,...rows.flatMap(r=>r.vals.map(v=>v||0))));
  const iw=W-lw-pr; let s=`<svg class="uvsvg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||"Grafik")}">`;
  s+=`<line x1="${lw}" x2="${lw}" y1="${pt}" y2="${H-4}" class="bl"/>`;
  rows.forEach((r,i)=>{ const y0=pt+i*rowH+7; s+=`<text x="${lw-8}" y="${y0+(ns*bh+(ns-1)*gap)/2+4}" class="ax lab" text-anchor="end">${esc(r.ad.length>26?r.ad.slice(0,25)+"…":r.ad)}</text>`;
    r.vals.forEach((v,j)=>{ const y=y0+j*(bh+gap), w=Math.max(v>0?2:0,(v||0)/mx*iw); if(w>0) s+=`<path d="${rrRight(lw,y,w,bh,3)}" fill="${renkler[j]}"/>`; s+=`<text x="${lw+w+5}" y="${y+bh-1.5}" class="ax vl">${v==null?"":o.fmt?o.fmt(v):sayi(Math.round(v))}</text>`; });
    s+=`<rect x="0" y="${pt+i*rowH}" width="${W}" height="${rowH}" class="hit" data-tt="${esc(r.tt||"")}"${r.k!=null?` data-urow="${esc(r.k)}"`:""}/>`; });
  return s+"</svg>";
}
/** Çizgi grafiği. series:[{ad, renk, pts:[değer|null] }] x: 1..n etiketleri labs */
function svgCizgi(series, labs, o={}){
  const W=genislik(), H=o.h||250, pl=46, pr=o.sagEtiket?92:12, pt=14, pb=26;
  const mx=niceMax(Math.max(1,...series.flatMap(s=>s.pts.filter(v=>v!=null)))); const n=labs.length;
  const iw=W-pl-pr, ih=H-pt-pb, x=i=>pl+(n<=1?iw/2:i*iw/(n-1)), y=v=>pt+ih-(v/mx)*ih;
  let s=`<svg class="uvsvg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria||"Grafik")}">`;
  for(let i=0;i<=4;i++){ const v=mx*i/4, yy=y(v); s+=`<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" class="${i?"gl":"bl"}"/><text x="${pl-6}" y="${yy+3.5}" class="ax" text-anchor="end">${kisaSayi(v)}</text>`; }
  const her=Math.max(1,Math.ceil(n/Math.max(4,Math.floor(iw/34))));
  labs.forEach((l,i)=>{ if(i%her===0||i===n-1) s+=`<text x="${x(i)}" y="${H-8}" class="ax" text-anchor="middle">${esc(l)}</text>`; });
  const sonY=[];
  for(const se of series){ let d="", on=false; se.pts.forEach((v,i)=>{ if(v==null){ on=false; return; } d+=(on?"L":"M")+x(i).toFixed(1)+","+y(v).toFixed(1); on=true; });
    s+=`<path d="${d}" fill="none" stroke="${se.renk}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    const li=se.pts.map((v,i)=>v==null?-1:i).filter(i=>i>=0).pop(); if(li!=null){ s+=`<circle cx="${x(li)}" cy="${y(se.pts[li])}" r="4" fill="${se.renk}" stroke="var(--panel)" stroke-width="2"/>`; sonY.push({y:y(se.pts[li]), x:x(li), ad:se.ad, v:se.pts[li]}); } }
  if(o.sagEtiket){ sonY.sort((a,b)=>a.y-b.y); for(let i=1;i<sonY.length;i++) if(sonY[i].y-sonY[i-1].y<13) sonY[i].y=sonY[i-1].y+13; for(const e of sonY) s+=`<text x="${W-pr+8}" y="${e.y+4}" class="ax lab">${esc(e.ad)} · ${kisaSayi(e.v)}</text>`; }
  const st=n<=1?iw:iw/(n-1);
  labs.forEach((l,i)=>{ const tt=`<b>${esc(o.ttBaslik?o.ttBaslik(i):l)}</b>`+series.map(se=>se.pts[i]==null?"":`<div><i style="background:${se.renk}"></i>${esc(se.ad)}: <b>${sayi(Math.round(se.pts[i]))}</b></div>`).join("");
    s+=`<rect x="${x(i)-st/2}" y="${pt}" width="${st}" height="${ih}" class="hit" data-tt="${esc(tt)}"/>`; });
  return s+"</svg>";
}
const efsane = (L) => `<div class="uleg">${L.map(([ad,r])=>`<span><i style="background:${r}"></i>${esc(ad)}</span>`).join("")}</div>`;
function ttBagla(){
  let t=document.getElementById("uvtt"); if(!t){ t=document.createElement("div"); t.id="uvtt"; document.body.appendChild(t); }
  t.style.display="none";
  $$("#main [data-tt]").forEach(el=>{ if(!el.getAttribute("data-tt")) return;
    el.addEventListener("mousemove",e=>{ t.innerHTML=el.getAttribute("data-tt"); t.style.display="block"; const w=t.offsetWidth,h=t.offsetHeight; let x=e.clientX+14,y=e.clientY+14; if(x+w>innerWidth-8) x=e.clientX-w-14; if(y+h>innerHeight-8) y=e.clientY-h-14; t.style.left=Math.max(4,x)+"px"; t.style.top=Math.max(4,y)+"px"; });
    el.addEventListener("mouseleave",()=>{ t.style.display="none"; }); });
}
/** fiş listesi → ürün tipine göre toplamlar */
function tipToplam(L, grup){ const m={}; for(const f of L) for(const r of f.satirlar||[]){ const t=grup?grup(tipOf(r)):tipOf(r); m[t]=(m[t]||0)+(Number(r.adet)||0); } return m; }
const ttTip = (baslik, v, R, ek) => { const E=Object.entries(v).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]); const top=E.reduce((a,[,n])=>a+n,0);
  return `<b>${esc(baslik)}</b><div class="tt1">${sayi(top)} adet${ek?" · "+ek:""}</div>`+E.map(([t,n])=>`<div><i style="background:${R.get(t)||"var(--us0)"}"></i>${esc(t)}: <b>${sayi(n)}</b></div>`).join(""); };
/** fiş grubu için özet: adet, gün, fiş, çalışma, net, saatlik */
function ozet(L){ const g=new Set(), adet=L.reduce((a,f)=>a+fisAdet(f),0); let cal=0, net=0, sAdet=0, sFis=0, dur=0;
  for(const f of L){ g.add(f.tarih); dur+=fisDurus(f); const c=calismaDk(f); if(c){ cal+=c; net+=netDk(f); sAdet+=fisAdet(f); sFis++; } }
  return {adet, gun:g.size, fis:L.length, cal, net, sAdet, sFis, dur, gunOrt:g.size?adet/g.size:0, saat:saatBasi(sAdet,net)}; }

/* ---------- Genel: günlük yığılmış grafik ---------- */
const GRUPLAR=[["oto","Otomatik"],["gun","Günlük"],["hafta","Haftalık"],["ay","Aylık"],["ceyrek","3 aylık"],["yil","Yıllık"]];
function grupSec(b, e){ if(U.grup&&U.grup!=="oto") return U.grup; const n=Math.round((parseD(e)-parseD(b))/864e5)+1; return n<=45?"gun":n<=200?"hafta":n<=800?"ay":"ceyrek"; }
const ceyrekOf = d => d.slice(0,4)+"-Ç"+(Math.floor((Number(d.slice(5,7))-1)/3)+1);
function grupFn(g){
  switch(g){
    case "hafta": return {key:mondayOf, ad:"Hafta", w:["haftanın","haftaların","Haftalara","haftaya","haftası","hafta"], lab:k=>fmtD(k).slice(0,5), uzun:k=>`${fmtD(k).slice(0,5)} – ${fmtD(addDays(k,6))} haftası`};
    case "ay": return {key:d=>d.slice(0,7), ad:"Ay", w:["ayın","ayların","Aylara","aya","ayı","ay"], lab:k=>ayKisa(k), uzun:k=>ayAd(k)};
    case "ceyrek": return {key:ceyrekOf, ad:"Çeyrek", w:["çeyreğin","çeyreklerin","Çeyreklere","çeyreğe","çeyreği","çeyrek"], lab:k=>k.slice(-1)+". çeyrek "+k.slice(2,4), uzun:k=>`${k.slice(0,4)} ${k.slice(-1)}. çeyrek (${["Ocak–Mart","Nisan–Haziran","Temmuz–Eylül","Ekim–Aralık"][Number(k.slice(-1))-1]})`};
    case "yil": return {key:d=>d.slice(0,4), ad:"Yıl", w:["yılın","yılların","Yıllara","yıla","yılı","yıl"], lab:k=>k, uzun:k=>k+" yılı"};
    default: return {key:d=>d, ad:"Gün", w:["günün","günlerin","Günlere","güne","günü","gün"], lab:null, uzun:k=>`${fmtD(k)} ${gunOf(k)}`};
  }
}
function grafikGenel(L, b, e, M, dp){
  const {R, grup}=aileRenk();
  const G=grupSec(b,e), F=grupFn(G); window.__uKey=F.key;
  const gunSay=Math.round((parseD(e)-parseD(b))/864e5)+1;
  const cols=[]; const idx=new Map();
  for(let d=b, n=0; d<=e && n<4000; d=addDays(d,1), n++){ const k=F.key(d); if(idx.has(k)) continue; idx.set(k,cols.length);
    cols.push({k, lab:F.lab?F.lab(k):(gunSay>16?String(Number(d.slice(8))):fmtD(d).slice(0,5)), v:{}, deger:0, fis:0, gunler:new Set(), bg:G==="gun"&&gunNo(d)===0}); }
  for(const f of L){ const c=cols[idx.get(F.key(f.tarih))]; if(!c) continue; c.fis++; c.gunler.add(f.tarih);
    for(const r of f.satirlar||[]){ const t=grup(tipOf(r)); const a=Number(r.adet)||0; c.v[t]=(c.v[t]||0)+a; if(M){ const x=satirFiyat(r,dp); if(x.f!=null) c.deger+=x.f*a; } } }
  const keys=[...new Set(cols.flatMap(c=>Object.keys(c.v)))].sort(aileSirala);
  const deg=U.gdeger&&M;
  for(const c of cols){ const top=Object.values(c.v).reduce((a,n)=>a+n,0); c.top=top;
    const ek=[c.fis?c.fis+" fiş":"", M&&c.deger?tl(Math.round(c.deger)):"", G!=="gun"&&c.gunler.size?c.gunler.size+" üretim günü":""].filter(Boolean).join(" · ");
    c.tt=ttTip(F.uzun(c.k), c.v, R, ek)+(top?"":'<div class="muted">Üretim yok</div>');
    if(deg){ const oran=top?c.deger/top:0; const v2={}; for(const [k,n] of Object.entries(c.v)) v2[k]=n*oran; c.v=v2; } }
  const uretimli=cols.filter(c=>c.top>0); const ort=uretimli.length?uretimli.reduce((a,c)=>a+(deg?c.deger:c.top),0)/uretimli.length:0;
  const adBuyuk={gun:"Günlük",hafta:"Haftalık",ay:"Aylık",ceyrek:"3 aylık",yil:"Yıllık"}[G];
  const svg=svgYigin(cols, keys, k=>R.get(k)||"var(--us0)", {aria:adBuyuk+" üretim, ürün tipine göre", avg:uretimli.length>1?ort:0, avgLab:`Üretim yapılan ${F.w[5]} ort.`, fmt:deg?(v=>kisaSayi(v)+" ₺"):null, ust:cols.length<=24, h:G==="gun"?240:260});
  const secim=`<div class="usub ugrp" role="group" aria-label="Gruplama">${GRUPLAR.map(([k,l])=>`<button class="btn sm${(U.grup||"oto")===k?" primary":""}" data-ugrp="${k}" aria-pressed="${(U.grup||"oto")===k}">${l}${k==="oto"&&(U.grup||"oto")==="oto"?` (${adBuyuk.toLocaleLowerCase("tr")})`:""}</button>`).join("")}</div>`;
  return `<div class="card"><h3>${adBuyuk} üretim <span class="small muted">· ürün tipine göre${deg?" · değer (₺)":" · adet"}</span>${M?` <a href="#" id="u_gsw" class="small">${deg?"Adet göster":"Değer göster"}</a>`:""}</h3>
    ${secim}${keys.length?efsane(keys.map(k=>[k,R.get(k)||"var(--us0)"])):""}<div class="uvwrap">${svg}</div>
    <p class="small muted" style="margin:6px 0 0">Üzerine gelince ayrıntı görünür; tıklayınca o ${F.w[0]} fişleri açılır.${G==="gun"?" Pazar günleri gri zeminli.":""} Kesikli çizgi, üretim yapılan ${F.w[1]} ortalaması. Uzun dönemler için yukarıdan “Bu yıl”, “Son 12 ay” ya da “Tümü”nü seçin.</p></div>`;
}
/** Seçilen gruplamaya göre (hafta/ay/çeyrek/yıl) dönem tablosu */
function donemTablo(L, b, e, M, dp){
  const G=grupSec(b,e); if(G==="gun") return null; const F=grupFn(G);
  const m=new Map(); for(const f of L){ const k=F.key(f.tarih); if(!m.has(k)) m.set(k,[]); m.get(k).push(f); }
  const X=[...m.entries()].sort((a,c)=>a[0].localeCompare(c[0])).map(([k,fs])=>{ const o=ozet(fs); let deger=0; if(M) for(const f of fs) for(const r of f.satirlar||[]){ const x=satirFiyat(r,dp); if(x.f!=null) deger+=x.f*(Number(r.adet)||0); }
    const tip=tipToplam(fs); const en=Object.entries(tip).sort((a,c)=>c[1]-a[1])[0]; return {k, fs, o, deger, en}; });
  X.forEach((x,i)=>{ x.once=X[i-1]||null; });
  const sirali=X.slice().sort((x,y)=>siraCmp(x.k,x.o.adet,y.k,y.o.adet));
  const {R}=aileRenk();
  return `<div class="card"><h3>${F.w[2]} göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">${F.ad}</th><th class="nosort num">Üretim günü</th><th class="nosort num">Fiş</th><th class="nosort num">Adet</th><th class="nosort num">Üretim günü başına</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort num">Önceki ${F.w[3]} göre</th><th class="nosort">En çok üretilen tip</th></tr></thead><tbody>${sirali.map(x=>`<tr class="click" data-udon="${esc(x.k)}"><td><b>${esc(F.uzun(x.k))}</b></td><td class="num">${x.o.gun}</td><td class="num">${x.o.fis}</td><td class="num"><b>${sayi(x.o.adet)}</b></td><td class="num">${ond(x.o.gunOrt,0)}</td>${M?`<td class="num">${tl(Math.round(x.deger))}</td>`:""}<td class="num">${x.once?`${degisim(x.o.adet,x.once.o.adet)} <span class="small muted">gün başına ${degisim(x.o.gunOrt,x.once.o.gunOrt)}</span>`:""}</td><td class="small">${x.en?`<i class="usw" style="background:${R.get(x.en[0])||"var(--us0)"}"></i>${esc(x.en[0])} ${sayi(x.en[1])}`:""}</td></tr>`).join("")||`<tr><td colspan="8" class="muted">Bu dönemde üretim yok.</td></tr>`}</tbody></table></div>
    <p class="small muted" style="margin:6px 0 0">Dönemin ilk ve son ${F.w[4]} yarım olabilir; karşılaştırmada “üretim günü başına” rakamına bakın.</p></div>`;
}

/* ---------- Öne çıkanlar: en çok / en az üretilen günler ---------- */
function oneCikanlar(L, b, e){
  if(!L.length) return "";
  const {R}=aileRenk(); const bugun=todayStr(); const son=e>bugun?bugun:e;
  const G=new Map(); for(const f of L){ if(!G.has(f.tarih)) G.set(f.tarih,[]); G.get(f.tarih).push(f); }
  const D=[...G.entries()].map(([d,fs])=>({d, fs, o:ozet(fs), tip:tipToplam(fs)}));
  const gl=d=>`${fmtD(d)} <span class="muted small">${esc(gunOf(d))}</span>`;
  const enTip=x=>{ const E=Object.entries(x.tip).sort((a,c)=>c[1]-a[1]); return E.length?E[0]:null; };
  const liste=(baslik, X, deger, fm, not, olcek)=>{ const mx=olcek||Math.max(1,...X.map(deger));
    return `<div class="uoc"><h4>${baslik}</h4>${X.length?X.map((x,i)=>{ const t=enTip(x); return `<div class="uocr click" data-ugun="${x.d}"><span class="uocn">${i+1}</span><span class="uocd">${gl(x.d)}</span><span class="uocb"><i style="width:${Math.max(2,Math.round(deger(x)/mx*100))}%"></i></span><b class="num">${fm(deger(x))}</b>${t?`<span class="small muted uoct"><i class="usw" style="background:${R.get(t[0])||"var(--us0)"}"></i>${esc(t[0])} ${sayi(t[1])}</span>`:""}</div>`; }).join(""):`<div class="muted small">${not||"Veri yok."}</div>`}</div>`; };
  const n=Math.min(5, Math.max(1, Math.floor(D.length/2)));
  const cok=D.slice().sort((x,y)=>y.o.adet-x.o.adet).slice(0,5);
  const az=D.slice().sort((x,y)=>x.o.adet-y.o.adet).slice(0,D.length>5?5:n);
  const hiz=D.filter(x=>x.o.saat!=null).sort((x,y)=>y.o.saat-x.o.saat).slice(0,5);
  const dur=D.filter(x=>x.o.dur>0).sort((x,y)=>y.o.dur-x.o.dur).slice(0,5);
  // haftalar
  const H=new Map(); for(const x of D){ const m=mondayOf(x.d); const h=H.get(m)||{m, adet:0, gun:0}; h.adet+=x.o.adet; h.gun++; H.set(m,h); }
  const HL=[...H.values()].sort((x,y)=>y.adet-x.adet);
  // üretim yapılmayan iş günleri (pazar hariç)
  const bos=[]; for(let d=b; d<=son; d=addDays(d,1)){ if(gunNo(d)!==0 && !G.has(d)) bos.push(d); if(bos.length>200) break; }
  const top=D.reduce((a,x)=>a+x.o.adet,0), ort=top/D.length;
  const ustu=D.filter(x=>x.o.adet>=ort).length;
  const tipTop={}; for(const x of D) for(const [k,v] of Object.entries(x.tip)) tipTop[k]=(tipTop[k]||0)+v;
  const tt=Object.entries(tipTop).sort((a,c)=>c[1]-a[1]);
  const kart=(lab,val,alt,ugun)=>`<div class="kpi${ugun?" kclick":""}"${ugun?` data-ugun="${ugun}"`:""}><b>${val}</b><span>${lab}</span>${alt?`<span class="small muted">${alt}</span>`:""}</div>`;
  return `<div class="card"><h3>Öne çıkanlar <span class="small muted">· seçili dönem</span></h3>
    <div class="kpis">
      ${kart("En çok üretilen gün", sayi(cok[0].o.adet)+" adet", `${fmtD(cok[0].d)} ${gunOf(cok[0].d)}`, cok[0].d)}
      ${kart("En az üretilen gün", sayi(az[0].o.adet)+" adet", `${fmtD(az[0].d)} ${gunOf(az[0].d)} · üretim yapılan günler içinde`, az[0].d)}
      ${kart("Üretim günü ortalaması", sayi(Math.round(ort))+" adet", `${D.length} günün ${ustu}'i ortalamanın üstünde`)}
      ${HL.length>1?kart("En çok üretilen hafta", sayi(HL[0].adet)+" adet", `${fmtD(HL[0].m)} haftası · ${HL[0].gun} gün`):""}
      ${tt.length?kart("En çok üretilen tip", esc(tt[0][0]), `${sayi(tt[0][1])} adet · toplamın %${Math.round(tt[0][1]/top*100)}'i`):""}
      ${kart("Üretim yapılmayan iş günü", String(bos.length), bos.length?"Pazar hariç; aşağıda listelendi":"Pazar hariç her gün üretim var")}
    </div>
    <div class="uocg">
      ${liste("En çok üretilen günler", cok, x=>x.o.adet, v=>sayi(v)+" adet")}
      ${liste("En az üretilen günler", az, x=>x.o.adet, v=>sayi(v)+" adet", "", cok[0].o.adet)}
      ${liste("Saatte en çok üretilen günler", hiz, x=>x.o.saat, v=>ond(v,1)+" /saat", "Çalışma saati girilmiş fiş yok.")}
      ${liste("En çok duruş olan günler", dur, x=>x.o.dur, v=>fmtDk(v), "Bu dönemde duruş girilmemiş.")}
    </div>
    ${HL.length>1?`<div class="uoc"><h4>Haftalar <span class="small muted">· en çoktan en aza</span></h4><div class="tablewrap"><table class="small"><thead><tr><th class="nosort">Hafta</th><th class="nosort num">Üretim günü</th><th class="nosort num">Adet</th><th class="nosort num">Gün başına</th></tr></thead><tbody>${HL.map(h=>`<tr><td>${fmtD(h.m)} – ${fmtD(addDays(h.m,6))}</td><td class="num">${h.gun}</td><td class="num"><b>${sayi(h.adet)}</b></td><td class="num">${sayi(Math.round(h.adet/h.gun))}</td></tr>`).join("")}</tbody></table></div></div>`:""}
    ${bos.length?`<div class="uoc"><h4>Üretim fişi olmayan iş günleri <span class="small muted">· ${bos.length} gün, pazar hariç</span></h4><div class="small">${bos.map(d=>`${fmtD(d).slice(0,5)} ${GUN_KISA[gunNo(d)]}`).join(" · ")}</div><p class="small muted" style="margin:4px 0 0">Bu günlerde üretim yapılmamış olabilir ya da fişi henüz girilmemiş olabilir (taslak fişler sayılmaz).</p></div>`:""}
  </div>`;
}

/* ---------- Projeye bağla: fiş satırlarını sipariş kalemlerine toplu bağlama ---------- */
const ozellik = r => fisAlanlar().map(a=>(r.alanlar||{})[a.k]).filter(Boolean).join(" · ");
function kalemSecenek(u, secili){
  const S=[...SIPARIS.values()].filter(s=>!s.sil&&!s.iptal).sort((a,b)=>b._id.localeCompare(a._id));
  const uy=u?urunKalemleri(u,false):[]; const uyK=new Set(uy.map(x=>x.s._id+"|"+x.i));
  const op=(s,i,k)=>{ const v=s._id+"|"+i; return `<option value="${v}"${secili===v?" selected":""}>${esc(s._id)} · ${esc(k.urun)} (${sayi(k.miktar)} ${esc(k.birim||"")})</option>`; };
  return `<option value="">— Proje / sipariş kalemi seçin —</option>`
    +(uy.length?`<optgroup label="Bu ürüne uyan kalemler">${uy.map(x=>op(x.s,x.i,x.k)).join("")}</optgroup>`:"")
    +S.map(s=>{ const K=(s.kalemler||[]).map((k,i)=>uyK.has(s._id+"|"+i)?"":op(s,i,k)).join(""); return K?`<optgroup label="${esc(sipAd(s))}">${K}</optgroup>`:""; }).join("");
}
async function baglaUygula(sec, sid, kalem){
  const byF=new Map(); for(const x of sec){ if(!byF.has(x.fid)) byF.set(x.fid,[]); byF.get(x.fid).push(x.i); }
  let n=0;
  for(const [fid, idx] of byF){ const cur={...UFIS.get(fid)}; if(!cur) continue; delete cur._id;
    const satirlar=(cur.satirlar||[]).map((r,i)=>idx.includes(i)?{...r, siparis:sid||null, kalem:sid?Number(kalem):null}:r);
    await putDoc("uretimFis/"+fid, stamp({...cur, satirlar},false)); n+=idx.length; }
  return n;
}
function renderBagla(b, e){
  const ed=canEd("fis"); const mod=U.bmod||"bos";
  const F=[...UFIS.values()].filter(f=>!f.sil && f.tarih>=b && f.tarih<=e && (!U.hat||f.hat===U.hat));
  const G=new Map();
  for(const f of F) (f.satirlar||[]).forEach((r,i)=>{ const bagli=!!r.siparis; if((mod==="bos")===bagli) return;
    const k=mod==="bos" ? (r.urun||r.ad)+"|"+ozellik(r) : r.siparis+"|"+r.kalem+"|"+(r.urun||r.ad)+"|"+ozellik(r);
    if(!G.has(k)) G.set(k,{k, r, L:[], adet:0}); const g=G.get(k); g.L.push({f,i,r}); g.adet+=Number(r.adet)||0; });
  const GL=[...G.values()].sort((x,y)=>y.adet-x.adet); window.__uBG=GL;
  const top=GL.reduce((a,g)=>a+g.adet,0), sat=GL.reduce((a,g)=>a+g.L.length,0);
  const grup=(g,gi)=>{ const u=URUN.get(g.r.urun); const s=g.r.siparis&&SIPARIS.get(g.r.siparis); const k=s&&(s.kalemler||[])[g.r.kalem];
    const tar=g.L.map(x=>x.f.tarih).sort(); const ilk=tar[0], son=tar[tar.length-1];
    return `<div class="card ubg" data-ubg="${gi}"><div class="ubgh"><div><b>${esc(g.r.ad||"")}</b> <span class="small muted">${esc(ozellik(g.r))}</span>
        <div class="small muted">${g.L.length} satır · <b>${sayi(g.adet)}</b> adet · ${fmtD(ilk)}${ilk!==son?" – "+fmtD(son):""}${mod==="bagli"?` · <b>${esc(s?sipAd(s):g.r.siparis)}</b> › ${esc(k?k.urun:"kalem "+g.r.kalem)}`:""}</div></div>
      ${ed?(mod==="bos"?`<select class="ubgs" data-ubgs="${gi}">${kalemSecenek(u,"")}</select><button class="btn primary sm" data-ubgb="${gi}">Seçilenleri bağla</button>`
        :`<select class="ubgs" data-ubgs="${gi}">${kalemSecenek(u,g.r.siparis+"|"+g.r.kalem)}</select><button class="btn sm" data-ubgb="${gi}">Seçilenleri taşı</button><button class="btn danger sm" data-ubgk="${gi}">Bağlantıyı kaldır</button>`):""}</div>
      <details><summary class="small">Satırları göster ve seç (${g.L.length})</summary><div class="ubgl">${g.L.slice().sort((x,y)=>y.f.tarih.localeCompare(x.f.tarih)).map(x=>`<label class="small"><input type="checkbox" data-ubgc="${gi}" data-fid="${esc(x.f._id)}" data-i="${x.i}" checked ${ed?"":"disabled"}> ${fmtD(x.f.tarih)} · ${esc(x.f.hat||"")}${x.f.fisNo?" · fiş "+esc(x.f.fisNo):""} · <b>${sayi(x.r.adet)}</b>${x.f.taslak?' <span class="tag plan">taslak</span>':""} <a href="#" data-ubgf="${esc(x.f._id)}">aç</a></label>`).join("")}</div></details></div>`; };
  return `<div class="usub">${[["bos","Bağlanmamış üretim"],["bagli","Projeye bağlı üretim"]].map(([k,l])=>`<button class="btn sm${mod===k?" primary":""}" data-ubm="${k}">${l}</button>`).join("")}</div>
    <div class="notice info small">${mod==="bos"?`Seçili dönemde projeye bağlanmamış <b>${sat}</b> fiş satırı, toplam <b>${sayi(top)}</b> adet var. Aynı ürün ve özellikteki satırlar bir arada. Proje kalemini seçip “Seçilenleri bağla”ya basın; yalnız bazı satırları bağlamak için “Satırları göster”den işaretleri kaldırın. Bağlanan adet, siparişin “Üretilen” rakamına eklenir (taslak fişler onaylanınca).`
      :`Seçili dönemde projeye bağlı ${sat} satır, ${sayi(top)} adet. Yanlış bağlananları başka kaleme taşıyabilir ya da bağlantısını kaldırabilirsiniz.`} Tüm kayıtlar için dönemi “Tümü” seçin.</div>
    ${GL.length?GL.map(grup).join(""):`<div class="empty">${mod==="bos"?"Bu dönemde bağlanmamış üretim yok.":"Bu dönemde projeye bağlı üretim yok."}</div>`}`;
}
function bindBagla(){
  $$("[data-ubm]").forEach(x=>x.onclick=()=>{ U.bmod=x.dataset.ubm; render(); });
  $$("[data-ubgf]").forEach(a=>a.onclick=ev=>{ ev.preventDefault(); openFis(a.dataset.ubgf); });
  const secilen=gi=>$$(`[data-ubgc="${gi}"]`).filter(c=>c.checked).map(c=>({fid:c.dataset.fid, i:Number(c.dataset.i)}));
  const calis=async(gi, sid, kalem, msg, btn)=>{ const S=secilen(gi); if(!S.length){ toast("En az bir satır seçin."); return; }
    btn.disabled=true; btn.textContent="Kaydediliyor…"; try{ const n=await baglaUygula(S, sid, kalem); toast(`${n} satır ${msg}`); render(); }catch(err){ toast(writeErr(err)); btn.disabled=false; } };
  $$("[data-ubgb]").forEach(bt=>bt.onclick=()=>{ const gi=bt.dataset.ubgb; const v=$(`[data-ubgs="${gi}"]`).value; if(!v){ toast("Önce proje / sipariş kalemini seçin."); return; } const [sid,k]=v.split("|"); calis(gi, sid, k, "projeye bağlandı", bt); });
  $$("[data-ubgk]").forEach(bt=>bt.onclick=async()=>{ if(!(await confirmDlg("Seçili satırların proje bağlantısı kaldırılsın mı? Siparişin üretilen rakamından düşülür.","Kaldır"))) return; calis(bt.dataset.ubgk, null, null, "bağlantısı kaldırıldı", bt); });
}


/* ---------- Üretim hedefleri: proje (sipariş) kalemi başına günlük hedef ----------
   siparis/<id>.hedefler = [{i: kalem sırası, gunluk: adet/gün, bas: "YYYY-AA-GG", bit: "YYYY-AA-GG"|null}]
   Hedef günleri: pazartesi–cumartesi (pazar hedefsiz; pazar üretimi gerçekleşene yine sayılır). */
const hedefGunu = d => gunNo(d)!==0;
function isGunleri(b, e){ let n=0; for(let d=b; d<=e; d=addDays(d,1)){ if(hedefGunu(d)) n++; if(n>2000) break; } return n; }
function isGunuEkle(d, n){ let x=d; while(n>0){ x=addDays(x,1); if(hedefGunu(x)) n--; } return x; }
function hedefListesi(){
  const H=[]; for(const s of SIPARIS.values()){ if(s.sil||s.iptal) continue;
    for(const h of (s.hedefler||[])){ const k=(s.kalemler||[])[h.i]; if(!k||!(Number(h.gunluk)>0)) continue;
      H.push({s, i:h.i, k, gunluk:Number(h.gunluk), bas:h.bas||s.tarih||"2000-01-01", bit:h.bit||null}); } }
  return H;
}
const hedefAktif = (h, d) => hedefGunu(d) && d>=h.bas && (!h.bit || d<=h.bit);
function hedefGercek(){ // sid|i|tarih → adet (onaylı fişler)
  const m=new Map(); for(const f of fisler()) for(const r of f.satirlar||[]){ if(!r.siparis||r.kalem==null) continue; const k=r.siparis+"|"+r.kalem+"|"+f.tarih; m.set(k,(m.get(k)||0)+(Number(r.adet)||0)); } return m;
}
const durumTag = p => p==null?'<span class="muted">—</span>':p>=1?`<span class="tag ok">✓ %${Math.round(p*100)}</span>`:p>=0.8?`<span class="tag plan">%${Math.round(p*100)}</span>`:`<span class="tag bad">✗ %${Math.round(p*100)}</span>`;
function kalemUrun(s, i){ const k=(s.kalemler||[])[i]; const u=k&&k.urunId&&URUN.get(k.urunId); if(u) return u; for(const f of fisler()) for(const r of f.satirlar||[]) if(r.siparis===s._id&&Number(r.kalem)===i) return URUN.get(r.urun)||null; return null; }

function renderHedef(b, e){
  const sub=U.hsub||"takip";
  const bas=`<div class="usub">${[["takip","Hedef takibi"],["belirle","Hedefleri belirle"]].map(([k,l])=>`<button class="btn sm${sub===k?" primary":""}" data-uhs="${k}">${l}</button>`).join("")}</div>`;
  return bas+(sub==="belirle"?hedefBelirle():hedefTakip(b,e));
}
function hedefTakip(b, e){
  const H=hedefListesi(); const t=todayStr(); const son=e>t?t:e;
  if(!H.length) return `<div class="empty">Henüz üretim hedefi yok. “Hedefleri belirle”den proje kalemlerine günlük hedef girin.</div>`;
  const A=hedefGercek(); const {R}=aileRenk();
  // günlük
  const gun=[]; for(let d=b; d<=son; d=addDays(d,1)){ const ak=H.filter(h=>hedefAktif(h,d)); const T=ak.reduce((a,h)=>a+h.gunluk,0);
    const G=H.reduce((a,h)=>a+(A.get(h.s._id+"|"+h.i+"|"+d)||0),0); if(!T&&!G){ if(gun.length>400) break; continue; }
    const det=H.map(h=>({h, t:hedefAktif(h,d)?h.gunluk:0, g:A.get(h.s._id+"|"+h.i+"|"+d)||0})).filter(x=>x.t||x.g);
    gun.push({d, bugun:d===t, T, G, p:T&&d!==t?G/T:null, det, tutan:det.filter(x=>x.t&&x.g>=x.t).length, hedefli:det.filter(x=>x.t).length}); if(gun.length>400) break; }
  const hg=gun.filter(x=>x.T>0&&!x.bugun); const tut=hg.filter(x=>x.G>=x.T).length;
  const TT=hg.reduce((a,x)=>a+x.T,0), GG=hg.reduce((a,x)=>a+x.G,0);
  // kalem bazında
  const KL=H.map(h=>{ const gunler=[]; for(let d=(h.bas>b?h.bas:b); d<=son && d<t && (!h.bit||d<=h.bit); d=addDays(d,1)){ if(hedefGunu(d)) gunler.push(d); if(gunler.length>400) break; }
    const g=gunler.map(d=>A.get(h.s._id+"|"+h.i+"|"+d)||0); const top=g.reduce((a,x)=>a+x,0); const T=gunler.length*h.gunluk;
    const K=sipKalem(h.s)[h.i]||{M:0,U:0,kalanUretim:0};
    // son 10 iş günü hızı
    const son10=[]; for(let d=addDays(t,-1), n=0; n<10 && d>=h.bas; d=addDays(d,-1)){ if(!hedefGunu(d)) continue; son10.push(A.get(h.s._id+"|"+h.i+"|"+d)||0); n++; }
    const hiz=son10.length?son10.reduce((a,x)=>a+x,0)/son10.length:0;
    const tahmin=K.kalanUretim<=0?"bitti":hiz>0?isGunuEkle(t, Math.ceil(K.kalanUretim/hiz)):null;
    const u=kalemUrun(h.s,h.i);
    return {h, gun:gunler.length, tut:gunler.filter((d,j)=>g[j]>=h.gunluk).length, top, T, p:T?top/T:null, K, hiz, tahmin, tip:u?(u.tip||u.ad):null}; });
  // ürün tipine göre
  const TP=new Map(); for(const x of KL){ const k=x.tip||"Ürünü belirsiz"; const o=TP.get(k)||{T:0,G:0,n:0}; o.T+=x.T; o.G+=x.top; o.n++; TP.set(k,o); }
  const cols=gun.map(x=>({bugun:x.bugun, k:x.d, lab:gun.length>16?String(Number(x.d.slice(8))):fmtD(x.d).slice(0,5), G:x.G, T:x.T, bg:gunNo(x.d)===0,
    tt:`<b>${fmtD(x.d)} ${gunOf(x.d)}</b><div class="tt1">Hedef ${sayi(x.T)} · gerçekleşen ${sayi(x.G)}${x.p!=null?" · %"+Math.round(x.p*100):""}</div>`+x.det.map(y=>`<div>${y.t&&y.g>=y.t?"✓":y.t?"✗":"•"} ${esc(y.h.s._id)} ${esc(y.h.k.urun)}: <b>${sayi(y.g)}</b>${y.t?" / "+sayi(y.t):" (hedefsiz gün)"}</div>`).join("")}));
  const svg=svgHedef(cols);
  return `<div class="kpis">${tile("Hedefin tutulduğu gün", hg.length?`${tut} / ${hg.length}`:"—")}${tile("Toplam hedef", sayi(TT)+" adet")}${tile("Gerçekleşen", sayi(GG)+" adet")}${tile("Gerçekleşme", TT?"%"+Math.round(GG/TT*100):"—", null, TT&&GG<TT*0.8?"warnk":"")}${tile("Hedefli kalem", String(H.length))}</div>
    <div class="card"><h3>Günlük hedef ve gerçekleşen <span class="small muted">· hedefli proje kalemleri</span></h3>
      <div class="uleg"><span><i style="background:var(--us3)"></i>Hedef tutuldu</span><span><i style="background:var(--us2)"></i>Hedefin altında</span><span><i style="background:var(--us0)"></i>Hedefsiz gün (pazar)</span><span><i style="background:var(--ink);height:2px;vertical-align:3px"></i>Günlük hedef</span></div>
      <div class="uvwrap">${svg}</div><p class="small muted" style="margin:6px 0 0">Yalnız projeye bağlı ve onaylanmış fiş satırları sayılır. Bugün (mavi) henüz bitmediği için hesaba katılmaz. Hedefler pazartesi–cumartesi geçerlidir. Sütuna tıklayınca o günün fişleri açılır.</p></div>
    <div class="card"><h3>Proje ve ürün bazında</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Proje</th><th class="nosort">Ürün (kalem)</th><th class="nosort num">Günlük hedef</th><th class="nosort num">Hedef / gerçekleşen <span class="small muted">(dönem)</span></th><th class="nosort num">Gerçekleşme</th><th class="nosort num">Hedef tutulan gün</th><th class="nosort num">Son 10 iş günü ort.</th><th class="nosort num">Kalan</th><th class="nosort">Tahmini bitiş / termin</th></tr></thead><tbody>${KL.sort((x,y)=>(x.p??9)-(y.p??9)).map(x=>`<tr class="click" data-uhsip="${esc(x.h.s._id)}"><td class="small"><b>${esc(x.h.s._id)}</b> ${esc(x.h.s.baslik||"")}</td><td>${x.tip?`<i class="usw" style="background:${R.get(x.tip)||"var(--us0)"}"></i>`:""}${esc(x.h.k.urun)}<div class="small muted">${fmtD(x.h.bas)}${x.h.bit?" – "+fmtD(x.h.bit):" itibarıyla"}</div></td><td class="num"><b>${sayi(x.h.gunluk)}</b></td><td class="num">${sayi(x.T)} / <b>${sayi(x.top)}</b></td><td class="num">${durumTag(x.p)}</td><td class="num">${x.gun?`${x.tut} / ${x.gun}`:"—"}</td><td class="num">${ond(x.hiz,0)}${x.hiz&&x.hiz<x.h.gunluk?` <span class="small muted">(hedef ${sayi(x.h.gunluk)})</span>`:""}</td><td class="num">${sayi(x.K.kalanUretim)} <span class="small muted">/ ${sayi(x.K.M)}</span></td><td class="small">${x.tahmin==="bitti"?'<span class="tag ok">Üretim tamam</span>':x.tahmin?`${fmtD(x.tahmin)}${x.h.s.termin?` / ${fmtD(x.h.s.termin)} ${x.tahmin>x.h.s.termin?'<span class="tag bad">gecikir</span>':'<span class="tag ok">yetişir</span>'}`:""}`:'<span class="muted">son 10 günde üretim yok</span>'}</td></tr>`).join("")}</tbody></table></div>
      <p class="small muted" style="margin:6px 0 0">Tahmini bitiş, son 10 iş günündeki ortalama hızla kalan adedin ne zaman biteceğidir.</p></div>
    <div class="card"><h3>Ürün tipine göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Ürün tipi</th><th class="nosort num">Hedefli kalem</th><th class="nosort num">Hedef</th><th class="nosort num">Gerçekleşen</th><th class="nosort num">Gerçekleşme</th></tr></thead><tbody>${[...TP.entries()].sort((a,c)=>c[1].T-a[1].T).map(([k,o])=>`<tr><td><i class="usw" style="background:${R.get(k)||"var(--us0)"}"></i>${esc(k)}</td><td class="num">${o.n}</td><td class="num">${sayi(o.T)}</td><td class="num">${sayi(o.G)}</td><td class="num">${durumTag(o.T?o.G/o.T:null)}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="card"><h3>Günler</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Gün</th><th class="nosort num">Hedef</th><th class="nosort num">Gerçekleşen</th><th class="nosort num">Gerçekleşme</th><th class="nosort num">Hedefi tutan kalem</th><th class="nosort">Ayrıntı</th></tr></thead><tbody>${gun.slice().sort((x,y)=>siraCmp(x.d,x.G,y.d,y.G)).map(x=>`<tr class="click" data-ugun="${x.d}"><td>${fmtD(x.d)} <span class="muted small">${esc(gunOf(x.d))}</span></td><td class="num">${x.T?sayi(x.T):'<span class="muted">—</span>'}</td><td class="num"><b>${sayi(x.G)}</b></td><td class="num">${x.bugun&&x.T?'<span class="tag info">bugün sürüyor</span>':durumTag(x.p)}</td><td class="num">${x.hedefli&&!x.bugun?`${x.tutan} / ${x.hedefli}`:""}</td><td class="small">${x.det.map(y=>`${y.t&&y.g>=y.t?"✓":y.t?"✗":"•"} ${esc(y.h.k.urun)} ${sayi(y.g)}${y.t?"/"+sayi(y.t):""}`).join(" · ")}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Bu dönemde hedefli gün yok.</td></tr>`}</tbody></table></div></div>`;
}
function svgHedef(cols){
  const pl=46, pr=10, pt=14, pb=28, W=Math.max(genislik(), pl+pr+cols.length*12), H=240;
  const mx=niceMax(Math.max(1,...cols.map(c=>Math.max(c.G,c.T)))); const iw=W-pl-pr, ih=H-pt-pb, n=Math.max(1,cols.length), step=iw/n, bw=Math.max(3,Math.min(40,step*0.66));
  const y=v=>pt+ih-(v/mx)*ih; const her=Math.max(1,Math.ceil(n/Math.max(4,Math.floor(iw/46))));
  let s=`<svg class="uvsvg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Günlük hedef ve gerçekleşen">`;
  cols.forEach((c,i)=>{ if(c.bg) s+=`<rect x="${pl+i*step}" y="${pt}" width="${step}" height="${ih}" class="wk"/>`; });
  for(let i=0;i<=4;i++){ const v=mx*i/4, yy=y(v); s+=`<line x1="${pl}" x2="${W-pr}" y1="${yy}" y2="${yy}" class="${i?"gl":"bl"}"/><text x="${pl-6}" y="${yy+3.5}" class="ax" text-anchor="end">${kisaSayi(v)}</text>`; }
  cols.forEach((c,i)=>{ const x=pl+i*step+(step-bw)/2; const renk=!c.T?"var(--us0)":c.G>=c.T?"var(--us3)":c.bugun?"var(--us1)":"var(--us2)";
    if(c.G>0) s+=`<path d="${rrTop(x,y(c.G),bw,y(0)-y(c.G),4)}" fill="${renk}"/>`;
    if(c.T>0) s+=`<line x1="${x-3}" x2="${x+bw+3}" y1="${y(c.T)}" y2="${y(c.T)}" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>`;
    if(i%her===0) s+=`<text x="${x+bw/2}" y="${H-9}" class="ax" text-anchor="middle">${esc(c.lab)}</text>`; });
  cols.forEach((c,i)=>{ s+=`<rect x="${pl+i*step}" y="${pt}" width="${step}" height="${ih+pb}" class="hit" data-tt="${esc(c.tt)}" data-ucol="${c.k}"/>`; });
  return s+"</svg>";
}
function hedefBelirle(){
  const ed=canEd("uretim"); const t=todayStr(); const q=trLow(U.hq||"").trim();
  const S=[...SIPARIS.values()].filter(s=>!s.sil&&!s.iptal&&(U.hhepsi||sipAcik(s)||(s.hedefler||[]).length)).filter(s=>!q||trLow([s._id,s.baslik,(D.byKod.get(s.cari)||{}).unvan,...(s.kalemler||[]).map(k=>k.urun)].join(" ")).includes(q)).sort((a,b)=>(a.termin||"9999").localeCompare(b.termin||"9999")||a._id.localeCompare(b._id));
  const satir=s=>{ const K=sipKalem(s); return K.map(k=>{ const h=(s.hedefler||[]).find(x=>x.i===k.i)||{}; const d=ed?"":"disabled";
    return `<tr data-uhr="${esc(s._id)}|${k.i}"><td class="small">${esc(k.urun)}</td><td class="num">${sayi(k.M)}</td><td class="num">${sayi(k.U)}</td><td class="num"><b>${sayi(k.kalanUretim)}</b></td>
      <td><input type="number" min="0" step="1" class="uhg" data-uhg value="${h.gunluk??""}" placeholder="adet/gün" ${d}></td><td><input type="date" data-uhb value="${esc(h.bas||"")}" ${d}></td><td><input type="date" data-uhe value="${esc(h.bit||"")}" ${d}></td>
      <td>${ed&&s.termin&&k.kalanUretim>0?`<a href="#" class="small" data-uhoner="${esc(s._id)}|${k.i}" title="Kalan adedi bugünden termine kadarki iş günlerine böler">termine göre öner</a>`:""}</td></tr>`; }).join(""); };
  return `<div class="filters"><input class="search" id="u_hq" placeholder="Ara: proje, müşteri, ürün…" value="${esc(U.hq||"")}"><label class="small"><input type="checkbox" id="u_hh" ${U.hhepsi?"checked":""}> Tamamlanan siparişleri de göster</label><span class="spacer"></span>${ed?`<button class="btn primary" id="u_hkay">Hedefleri kaydet</button>`:""}</div>
    <div class="notice info small">Her proje kaleminin (ürünün) günlük üretim hedefini adet olarak girin. Başlangıç boşsa bugünden, bitiş boşsa süresiz geçerli olur. Hedefler pazartesi–cumartesi günleri için hesaplanır. “Termine göre öner”, kalan adedi bugünden termine kadarki iş günlerine böler. Hedefi kaldırmak için kutuyu boşaltın.${ed?"":" Hedef girmek için Sipariş modülünde düzenleme yetkisi gerekir."}</div>
    ${S.map(s=>`<div class="card uhc"><h3>${esc(s._id)} · ${esc(s.baslik||"")} <span class="small muted">${esc((D.byKod.get(s.cari)||{}).unvan||"")}${s.termin?` · termin ${fmtD(s.termin)}${s.termin<t&&sipAcik(s)?' <span class="tag bad">geçti</span>':""}`:" · termin yok"}</span></h3>
      <div class="tablewrap"><table class="uht"><thead><tr><th class="nosort">Kalem</th><th class="nosort num">Sipariş</th><th class="nosort num">Üretilen</th><th class="nosort num">Kalan</th><th class="nosort">Günlük hedef</th><th class="nosort">Başlangıç</th><th class="nosort">Bitiş</th><th class="nosort"></th></tr></thead><tbody>${satir(s)}</tbody></table></div></div>`).join("")||`<div class="empty">Uygun sipariş yok.</div>`}`;
}
function bindHedef(){
  $$("[data-uhs]").forEach(x=>x.onclick=()=>{ U.hsub=x.dataset.uhs; render(); });
  $$("[data-uhsip]").forEach(tr=>tr.onclick=()=>openSiparis(tr.dataset.uhsip));
  const hq=$("#u_hq"); if(hq) hq.oninput=()=>{ U.hq=hq.value; clearTimeout(hq._t); hq._t=setTimeout(render,250); };
  if($("#u_hh")) $("#u_hh").onchange=e=>{ U.hhepsi=e.target.checked; render(); };
  $$("[data-uhoner]").forEach(a=>a.onclick=ev=>{ ev.preventDefault(); const [sid,i]=a.dataset.uhoner.split("|"); const s=SIPARIS.get(sid); const k=sipKalem(s)[Number(i)]; const tr=a.closest("tr");
    const bas=todayStr(); const n=isGunleri(bas, s.termin); if(n<=0){ toast("Termin geçmiş; önerilecek iş günü yok."); return; }
    tr.querySelector("[data-uhg]").value=Math.ceil(k.kalanUretim/n); tr.querySelector("[data-uhb]").value=bas; tr.querySelector("[data-uhe]").value=s.termin; toast(`${n} iş günü: günde ${Math.ceil(k.kalanUretim/n)} adet`); });
  if($("#u_hkay")) $("#u_hkay").onclick=async()=>{ const bt=$("#u_hkay");
    const yeni=new Map(); for(const tr of $$("[data-uhr]")){ const [sid,i]=tr.dataset.uhr.split("|"); const g=tr.querySelector("[data-uhg]").value, b=tr.querySelector("[data-uhb]").value, e=tr.querySelector("[data-uhe]").value;
      if(!yeni.has(sid)) yeni.set(sid,[]); if(g!==""&&Number(g)>0){ if(b&&e&&e<b){ toast(`${sid}: bitiş başlangıçtan önce olamaz.`); return; } yeni.get(sid).push({i:Number(i), gunluk:Number(g), bas:b||todayStr(), bit:e||null}); } }
    let n=0; bt.disabled=true; bt.textContent="Kaydediliyor…";
    try{ for(const [sid,L] of yeni){ const s=SIPARIS.get(sid); const eski=JSON.stringify(s.hedefler||[]); if(eski===JSON.stringify(L)) continue; await updDoc("siparis/"+sid,{hedefler:L, hedefZaman:nowStr(), hedefYazan:myId}); n++; }
      toast(n?`${n} siparişin hedefi kaydedildi`:"Değişiklik yok"); render(); }catch(err){ toast(writeErr(err)); bt.disabled=false; bt.textContent="Hedefleri kaydet"; } };
}

/* ---------- Karşılaştır ---------- */
function ayListesi(){ const s=new Set(); for(const f of fisler()) if(!U.hat||f.hat===U.hat) s.add(f.tarih.slice(0,7)); return [...s].sort(); }
function grafikAylar(M){
  const tum=ayListesi(); const {R}=aileRenk(); const S=aileSirasi();
  if(!tum.length) return `<div class="empty">Henüz üretim fişi yok.</div>`;
  let sec=(U.aylar||[]).filter(a=>tum.includes(a)); if(!sec.length) sec=tum.slice(-3); sec=sec.slice().sort().slice(-6); U.aylar=sec;
  const renk=siraRenk(sec.length); const ayR=new Map(sec.map((a,i)=>[a,renk[i]]));
  const F=fisler().filter(f=>!U.hat||f.hat===U.hat);
  const A=sec.map(a=>{ const L=F.filter(f=>f.tarih.slice(0,7)===a); const o=ozet(L); const tip=tipToplam(L); let deger=0; if(M) for(const f of L) for(const r of f.satirlar||[]){ const x=satirFiyat(r,""); if(x.f!=null) deger+=x.f*(Number(r.adet)||0); }
    const gun=new Array(31).fill(0); for(const f of L) gun[Number(f.tarih.slice(8))-1]+=fisAdet(f);
    const son=a===todayStr().slice(0,7)?Number(todayStr().slice(8)):new Date(Date.UTC(+a.slice(0,4),+a.slice(5,7),0)).getUTCDate();
    let c=0; const kum=gun.map((v,i)=>{ c+=v; return i<son?c:null; });
    return {a, L, o, tip, deger, gun, kum}; });
  const chips=`<div class="uchips">${tum.map(a=>`<label class="${sec.includes(a)?"on":""}"><input type="checkbox" data-uay="${a}" ${sec.includes(a)?"checked":""}>${ayKisa(a)}</label>`).join("")}<span class="small muted">En çok 6 ay seçilebilir.</span></div>`;
  const tablo=`<div class="tablewrap"><table><thead><tr><th class="nosort">Ay</th><th class="nosort num">Üretim günü</th><th class="nosort num">Fiş</th><th class="nosort num">Toplam adet</th><th class="nosort num">Üretim günü başına</th><th class="nosort num">Saat başına</th>${M?'<th class="nosort num">Değer</th>':""}<th class="nosort num">Önceki seçili aya göre</th></tr></thead><tbody>${A.map((x,i)=>`<tr><td><i class="usw" style="background:${ayR.get(x.a)}"></i><b>${ayAd(x.a)}</b>${x.a===todayStr().slice(0,7)?' <span class="small muted">(devam ediyor)</span>':""}</td><td class="num">${x.o.gun}</td><td class="num">${x.o.fis}</td><td class="num"><b>${sayi(x.o.adet)}</b></td><td class="num">${ond(x.o.gunOrt,0)}</td><td class="num">${x.o.saat!=null?ond(x.o.saat,1)+` <span class="small muted">(${x.o.sFis} fiş)</span>`:'<span class="muted">—</span>'}</td>${M?`<td class="num">${tl(Math.round(x.deger))}</td>`:""}<td class="num">${i?`adet ${degisim(x.o.adet,A[i-1].o.adet)} · gün başına ${degisim(x.o.gunOrt,A[i-1].o.gunOrt)}`:""}</td></tr>`).join("")}</tbody></table></div>`;
  const cizgi=svgCizgi(A.map(x=>({ad:ayKisa(x.a), renk:ayR.get(x.a), pts:x.kum})), Array.from({length:31},(_,i)=>String(i+1)), {aria:"Ayın günlerine göre birikimli üretim", sagEtiket:true, ttBaslik:i=>`Ayın ${i+1}. günü sonuna kadar`});
  const tipler=S.filter(t=>A.some(x=>x.tip[t]));
  const yatay=svgYatay(tipler.map(t=>({ad:t, k:t, vals:A.map(x=>x.tip[t]||0), tt:`<b>${esc(t)}</b>`+A.map(x=>`<div><i style="background:${ayR.get(x.a)}"></i>${ayAd(x.a)}: <b>${sayi(x.tip[t]||0)}</b></div>`).join("")})), sec.map(a=>ayR.get(a)), {aria:"Ürün tiplerine göre aylık üretim"});
  const son=A[A.length-1], once=A[A.length-2];
  const tipTablo=`<div class="tablewrap"><table><thead><tr><th class="nosort">Ürün tipi</th>${A.map(x=>`<th class="nosort num">${ayKisa(x.a)}</th>`).join("")}${once?`<th class="nosort num">${ayKisa(son.a)} / ${ayKisa(once.a)}</th>`:""}</tr></thead><tbody>${tipler.map(t=>`<tr><td><i class="usw" style="background:${R.get(t)||"var(--us0)"}"></i>${esc(t)}</td>${A.map(x=>`<td class="num">${x.tip[t]?sayi(x.tip[t]):'<span class="muted">—</span>'}</td>`).join("")}${once?`<td class="num">${degisim(son.tip[t]||0,once.tip[t]||0)}</td>`:""}</tr>`).join("")}</tbody></table></div>`;
  return `${chips}<div class="card"><h3>Aylık özet</h3>${tablo}<p class="small muted" style="margin:6px 0 0">Bu sekmede yukarıdaki dönem seçimi kullanılmaz, hat seçimi geçerlidir. Devam eden ay tam ay değildir; karşılaştırmada “üretim günü başına” rakamına bakın.</p></div>
    <div class="card"><h3>Ayın günlerine göre birikimli üretim</h3>${efsane(A.map(x=>[ayAd(x.a),ayR.get(x.a)]))}<div class="uvwrap">${cizgi}</div><p class="small muted" style="margin:6px 0 0">Her çizgi o ayın 1'inden itibaren toplam üretimi gösterir. Aynı günde hangi ayın önde olduğunu buradan görebilirsiniz.</p></div>
    <div class="card"><h3>Ürün tiplerine göre</h3>${efsane(A.map(x=>[ayAd(x.a),ayR.get(x.a)]))}<div class="uvwrap">${yatay}</div>${tipTablo}</div>`;
}
function uretimGunleri(){ return [...new Set(fisler().filter(f=>!U.hat||f.hat===U.hat).map(f=>f.tarih))].sort(); }
function grafikGunler(M){
  const G=uretimGunleri(); if(!G.length) return `<div class="empty">Henüz üretim fişi yok.</div>`;
  if(!U.gunA||!U.gunB){ U.gunB=G[G.length-1]; U.gunA=G[G.length-2]||G[G.length-1]; }
  const gunler=[U.gunA,U.gunB]; const renk=siraRenk(2); const {R}=aileRenk(); const S=aileSirasi();
  const F=fisler().filter(f=>!U.hat||f.hat===U.hat);
  const X=gunler.map(d=>{ const L=F.filter(f=>f.tarih===d); const o=ozet(L); const v=new Map();
    for(const f of L) for(const r of f.satirlar||[]){ const al=r.alanlar||{}; const k=r.urun+"|"+fisAlanlar().map(a=>al[a.k]||"").join("|"); if(!v.has(k)) v.set(k,{ad:r.ad, tip:tipOf(r), al:fisAlanlar().map(a=>al[a.k]).filter(Boolean).join(", "), n:0}); v.get(k).n+=Number(r.adet)||0; }
    let deger=0; if(M) for(const f of L) for(const r of f.satirlar||[]){ const x=satirFiyat(r,""); if(x.f!=null) deger+=x.f*(Number(r.adet)||0); }
    return {d, L, o, tip:tipToplam(L), v, deger}; });
  const sat=(lab, f, fm)=>`<tr><td>${lab}</td>${X.map(x=>`<td class="num">${fm?fm(f(x)):f(x)}</td>`).join("")}<td class="num">${typeof f(X[0])==="number"&&typeof f(X[1])==="number"?degisim(f(X[1]),f(X[0])):""}</td></tr>`;
  const kisaG=d=>`${fmtD(d)} ${gunOf(d)}`;
  const tablo=`<table><thead><tr><th class="nosort"></th>${X.map((x,i)=>`<th class="nosort num"><i class="usw" style="background:${renk[i]}"></i>${kisaG(x.d)}</th>`).join("")}<th class="nosort num">Fark</th></tr></thead><tbody>
    ${sat("Toplam adet",x=>x.o.adet,sayi)}${sat("Fiş",x=>x.o.fis)}${sat("Çalışma süresi",x=>x.o.cal,v=>v?fmtDk(v):"—")}${sat("Duruş",x=>x.o.dur,v=>v?fmtDk(v):"—")}${sat("Net çalışma",x=>x.o.net,v=>v?fmtDk(v):"—")}
    ${sat("Saat başına adet",x=>x.o.saat,v=>v==null?"—":ond(v,1))}${M?sat("Değer",x=>Math.round(x.deger),tl):""}</tbody></table>`;
  const tipler=S.filter(t=>X.some(x=>x.tip[t]));
  const yatay=svgYatay(tipler.map(t=>({ad:t, vals:X.map(x=>x.tip[t]||0), tt:`<b>${esc(t)}</b>`+X.map((x,i)=>`<div><i style="background:${renk[i]}"></i>${kisaG(x.d)}: <b>${sayi(x.tip[t]||0)}</b></div>`).join("")})), renk, {aria:"İki günün ürün tiplerine göre üretimi"});
  const keys=[...new Set(X.flatMap(x=>[...x.v.keys()]))]; const kv=keys.map(k=>{ const a=X[0].v.get(k), b=X[1].v.get(k); const o=a||b; return {o, a:a?a.n:0, b:b?b.n:0}; }).sort((p,q)=>S.indexOf(p.o.tip)-S.indexOf(q.o.tip)||(q.a+q.b)-(p.a+p.b));
  const detay=`<div class="tablewrap"><table><thead><tr><th class="nosort">Ürün</th><th class="nosort">Özellik</th>${X.map((x,i)=>`<th class="nosort num"><i class="usw" style="background:${renk[i]}"></i>${fmtD(x.d).slice(0,5)}</th>`).join("")}<th class="nosort num">Fark</th></tr></thead><tbody>${kv.map(r=>`<tr><td><i class="usw" style="background:${R.get(r.o.tip)||"var(--us0)"}"></i>${esc(r.o.ad)}</td><td class="small">${esc(r.o.al)}</td><td class="num">${r.a?sayi(r.a):'<span class="muted">—</span>'}</td><td class="num">${r.b?sayi(r.b):'<span class="muted">—</span>'}</td><td class="num">${r.b-r.a>0?"+":""}${sayi(r.b-r.a)}</td></tr>`).join("")}</tbody></table></div>`;
  const ix=G.indexOf(U.gunB);
  return `<div class="filters"><label class="small">1. gün <input type="date" id="u_gA" value="${U.gunA}"></label><label class="small">2. gün <input type="date" id="u_gB" value="${U.gunB}"></label>
      <button class="btn sm" id="u_gonce" ${ix<=0?"disabled":""}>‹ Önceki üretim günleri</button><button class="btn sm" id="u_gsonra" ${ix<0||ix>=G.length-1?"disabled":""}>Sonraki ›</button><button class="btn sm" id="u_ghafta">2. günü geçen haftanın aynı günüyle karşılaştır</button></div>
    <div class="card"><h3>Özet</h3><div class="tablewrap">${tablo}</div>${X.some(x=>!x.L.length)?`<p class="small muted">${X.filter(x=>!x.L.length).map(x=>kisaG(x.d)).join(", ")}: üretim fişi yok.</p>`:""}</div>
    <div class="card"><h3>Ürün tiplerine göre</h3>${efsane(X.map((x,i)=>[kisaG(x.d),renk[i]]))}<div class="uvwrap">${yatay}</div></div>
    <div class="card"><h3>Ürün ve özelliklere göre</h3>${detay}</div>`;
}
function grafikHaftaGunu(L){
  const {R, grup}=aileRenk(); const sira=[1,2,3,4,5,6,0]; const m=new Map(sira.map(g=>[g,{v:{}, gunler:new Set()}]));
  for(const f of L){ const o=m.get(gunNo(f.tarih)); o.gunler.add(f.tarih); for(const r of f.satirlar||[]){ const t=grup(tipOf(r)); o.v[t]=(o.v[t]||0)+(Number(r.adet)||0); } }
  const cols=sira.map(g=>{ const o=m.get(g); const n=o.gunler.size; const v={}; for(const [k,x] of Object.entries(o.v)) v[k]=n?x/n:0; return {lab:GUN_KISA[g], v, tt:ttTip(`${GUNLER[g]} · ortalama`, Object.fromEntries(Object.entries(v).map(([k,x])=>[k,Math.round(x)])), R, `${n} üretim günü`)}; });
  const keys=[...new Set(cols.flatMap(c=>Object.keys(c.v)))].sort(aileSirala);
  return `<div class="card"><h3>Haftanın günlerine göre ortalama üretim <span class="small muted">· seçili dönem</span></h3>${efsane(keys.map(k=>[k,R.get(k)||"var(--us0)"]))}<div class="uvwrap">${svgYigin(cols, keys, k=>R.get(k)||"var(--us0)", {aria:"Haftanın günlerine göre ortalama üretim", ust:true, h:220})}</div>
    <p class="small muted" style="margin:6px 0 0">Her sütun, o gün üretim yapılan günlerin ortalamasıdır. Daha anlamlı sonuç için dönemi “Son 90 gün” ya da “Bu yıl” seçin.</p></div>`;
}

/* ---------- Ürün tipleri ve üretim hızı ---------- */
function tipIstatistik(L, anahtar){
  // anahtar(r) → grup adı. Saatlik hız: yalnız tüm satırları aynı gruptan olan, çalışma saati girilmiş fişler
  const m=new Map(); const g=k=>{ if(!m.has(k)) m.set(k,{ad:k, adet:0, gunler:new Map(), sFis:0, sAdet:0, net:0, L:[]}); return m.get(k); };
  for(const f of L){ const gs=new Set();
    for(const r of f.satirlar||[]){ const k=anahtar(r); gs.add(k); const o=g(k); const a=Number(r.adet)||0; o.adet+=a; o.gunler.set(f.tarih,(o.gunler.get(f.tarih)||0)+a); o.L.push({f,r,adet:a}); }
    if(gs.size===1 && netDk(f)){ const o=g([...gs][0]); o.sFis++; o.sAdet+=fisAdet(f); o.net+=netDk(f); } }
  for(const o of m.values()){ o.gun=o.gunler.size; o.gunOrt=o.gun?o.adet/o.gun:0; o.enCok=Math.max(0,...o.gunler.values()); o.saat=saatBasi(o.sAdet,o.net); }
  return [...m.values()];
}
function grafikTipler(L, M){
  const {R}=aileRenk(); const S=aileSirasi();
  const T=tipIstatistik(L, tipOf).sort((a,b)=>S.indexOf(a.ad)-S.indexOf(b.ad));
  if(!T.length) return `<div class="empty">Bu dönemde üretim yok. Yukarıdan dönemi değiştirin (ör. “Son 90 gün”).</div>`;
  const ozT=ozet(L);
  const yatay=svgYatay(T.map(o=>({ad:o.ad, k:o.ad, vals:[o.gunOrt], tt:`<b>${esc(o.ad)}</b><div>Üretim günü başına <b>${ond(o.gunOrt,0)}</b> adet</div><div>${sayi(o.adet)} adet · ${o.gun} günde</div>${o.saat!=null?`<div>Saat başına <b>${ond(o.saat,1)}</b> adet (${o.sFis} fiş)</div>`:""}<div class="muted">Tıklayınca ayrıntı</div>`})), T.map(o=>R.get(o.ad)||"var(--us0)").slice(0,1), {aria:"Ürün tiplerine göre günlük ortalama üretim", fmt:v=>ond(v,0)+" /gün"});
  // her satır kendi renginde olsun
  const yatayRenkli=yatay.replace(/<path d="([^"]+)" fill="[^"]+"\/>/g,(()=>{ let i=0; return (_,d)=>`<path d="${d}" fill="${R.get(T[i++].ad)||"var(--us0)"}"/>`; })());
  const tablo=`<div class="tablewrap"><table><thead><tr><th class="nosort">Ürün tipi</th><th class="nosort num">Toplam adet</th><th class="nosort num">Üretim günü</th><th class="nosort num">Gün başına ort.</th><th class="nosort num">En yüksek gün</th><th class="nosort num">Saatli fiş</th><th class="nosort num">Net çalışma</th><th class="nosort num">Saat başına</th></tr></thead><tbody>${T.map(o=>`<tr class="click${U.tipSec===o.ad?" sel":""}" data-utip="${esc(o.ad)}"><td><i class="usw" style="background:${R.get(o.ad)||"var(--us0)"}"></i><b>${esc(o.ad)}</b></td><td class="num">${sayi(o.adet)}</td><td class="num">${o.gun}</td><td class="num"><b>${ond(o.gunOrt,0)}</b></td><td class="num">${sayi(o.enCok)}</td><td class="num">${o.sFis||'<span class="muted">—</span>'}</td><td class="num">${o.net?fmtDk(o.net):'<span class="muted">—</span>'}</td><td class="num">${o.saat!=null?`<b>${ond(o.saat,1)}</b>`:'<span class="muted">—</span>'}</td></tr>`).join("")}</tbody></table></div>`;
  let detay="";
  const sec=T.find(o=>o.ad===U.tipSec);
  if(sec){
    const renk=R.get(sec.ad)||"var(--us0)";
    const V=tipIstatistik(sec.L.map(x=>x.f).filter((f,i,a)=>a.indexOf(f)===i).map(f=>({...f, satirlar:(f.satirlar||[]).filter(r=>tipOf(r)===sec.ad)})), r=>[r.ad,...fisAlanlar().map(a=>(r.alanlar||{})[a.k]).filter(Boolean)].join(" · ")).sort((a,b)=>b.adet-a.adet);
    // saatlik hız çeşit bazında: yalnız tek çeşitli fişler (orijinal fişe göre)
    const tekCesit=new Map(); for(const f of L){ const ks=new Set((f.satirlar||[]).map(r=>[r.ad,...fisAlanlar().map(a=>(r.alanlar||{})[a.k]).filter(Boolean)].join(" · "))); if(ks.size===1&&netDk(f)&&(f.satirlar||[]).every(r=>tipOf(r)===sec.ad)){ const k=[...ks][0]; const o=tekCesit.get(k)||{n:0,a:0,dk:0}; o.n++; o.a+=fisAdet(f); o.dk+=netDk(f); tekCesit.set(k,o); } }
    const [b,e]=donemAraligi(); const gunSay=Math.round((parseD(e)-parseD(b))/864e5)+1;
    const cols=[]; if(gunSay<=92) for(let d=b; d<=e; d=addDays(d,1)){ const n=sec.gunler.get(d)||0; cols.push({lab:gunSay>16?String(Number(d.slice(8))):fmtD(d).slice(0,5), v:{x:n}, bg:gunNo(d)===0, tt:`<b>${fmtD(d)} ${gunOf(d)}</b><div>${esc(sec.ad)}: <b>${sayi(n)}</b> adet</div>`, k:d}); }
    // aylara göre (tüm veriler)
    const tum=fisler().filter(f=>!U.hat||f.hat===U.hat); const aylar=[...new Set(tum.map(f=>f.tarih.slice(0,7)))].sort();
    const AY=aylar.map(a=>{ const Lf=tum.filter(f=>f.tarih.slice(0,7)===a); const st=tipIstatistik(Lf, tipOf).find(o=>o.ad===sec.ad); return {a, st}; }).filter(x=>x.st);
    detay=`<div class="card usec"><h3><i class="usw" style="background:${renk}"></i>${esc(sec.ad)} <a href="#" id="u_tipkapat" class="small">kapat</a></h3>
      ${cols.length?`<div class="small muted">Seçili dönemde günlük üretim</div><div class="uvwrap">${svgYigin(cols,["x"],()=>renk,{aria:sec.ad+" günlük üretim", h:180, avg:sec.gunOrt, avgLab:"Üretim günü ort.", ust:cols.length<=20})}</div>`:""}
      <h4>Çeşitlere göre <span class="small muted">· seçili dönem</span></h4>
      <div class="tablewrap"><table><thead><tr><th class="nosort">Ürün · özellik</th><th class="nosort num">Adet</th><th class="nosort num">Üretim günü</th><th class="nosort num">Gün başına ort.</th><th class="nosort num">En yüksek gün</th><th class="nosort num">Saat başına</th></tr></thead><tbody>${V.map(o=>{ const t=tekCesit.get(o.ad); const sb=t?saatBasi(t.a,t.dk):null;
        return `<tr><td>${esc(o.ad)}</td><td class="num"><b>${sayi(o.adet)}</b></td><td class="num">${o.gun}</td><td class="num">${ond(o.gunOrt,0)}</td><td class="num">${sayi(o.enCok)}</td><td class="num">${sb!=null?`${ond(sb,1)} <span class="small muted">(${t.n} fiş)</span>`:'<span class="muted">—</span>'}</td></tr>`; }).join("")}</tbody></table></div>
      <h4>Aylara göre üretim hızı <span class="small muted">· tüm kayıtlar</span></h4>
      <div class="tablewrap"><table><thead><tr><th class="nosort">Ay</th><th class="nosort num">Adet</th><th class="nosort num">Üretim günü</th><th class="nosort num">Gün başına ort.</th><th class="nosort num">Önceki aya göre</th><th class="nosort num">Saat başına</th></tr></thead><tbody>${AY.map((x,i)=>`<tr><td>${ayAd(x.a)}</td><td class="num">${sayi(x.st.adet)}</td><td class="num">${x.st.gun}</td><td class="num"><b>${ond(x.st.gunOrt,0)}</b></td><td class="num">${i?degisim(x.st.gunOrt,AY[i-1].st.gunOrt):""}</td><td class="num">${x.st.saat!=null?ond(x.st.saat,1)+` <span class="small muted">(${x.st.sFis} fiş)</span>`:'<span class="muted">—</span>'}</td></tr>`).join("")}</tbody></table></div></div>`;
  }
  return `<div class="notice info small"><b>Nasıl hesaplanıyor?</b> <b>Gün başına ortalama</b>: o tipten üretim yapılan günlerde günde ortalama kaç adet üretildiği. <b>Saat başına</b>: fişe çalışma başlangıç–bitiş saati girilmişse, (çalışma süresi − duruşlar) içinde saatte kaç adet üretildiği; karışık olmasın diye yalnız tek tip ürün üretilen fişlerden hesaplanır. Şu an dönemde ${ozT.sFis} fişte çalışma saati var${ozT.saat!=null?`; tüm hatlar için ortalama saatte ${ond(ozT.saat,1)} adet`:""}. Ürün tipini Ürünler ekranında her ürünün “Ürün tipi” alanından değiştirebilirsiniz.</div>
    <div class="card"><h3>Ürün tiplerine göre günlük ortalama üretim</h3><div class="uvwrap">${yatayRenkli}</div><p class="small muted" style="margin:6px 0 0">Bir tipe tıklayınca çeşitleri ve aylara göre hızı açılır.</p></div>
    ${detay}<div class="card"><h3>Ürün tipleri</h3>${tablo}</div>`;
}

async function excelIndir(L, dp){
  if(typeof XLSX==="undefined"){ toast("Excel kütüphanesi yüklenemedi"); return; }
  const M=mali(); const AL=fisAlanlar(); const [b,e]=donemAraligi();
  const rows=[["Tarih","Hat","Fiş no","Ustabaşı","Söküm elemanları","Ürün kodu","Ürün",...AL.map(a=>a.ad),"Birim","Adet","Proje / sipariş",...(M?["Birim fiyat","Fiyat kaynağı","Değer"]:[])]];
  for(const f of L.slice().sort((a,b)=>a.tarih.localeCompare(b.tarih))) for(const r of (f.satirlar||[])){ const x=M?satirFiyat(r,dp):null;
    rows.push([f.tarih,f.hat||"",f.fisNo||"",f.ustabasi||"",f.ekip||"",r.kod||"",r.ad||"",...AL.map(a=>(r.alanlar||{})[a.k]||""),r.birim||"adet",Number(r.adet)||0,r.siparis?sipAd(SIPARIS.get(r.siparis)||{_id:r.siparis}):"",...(M?[x.f??"",x.k==="proje"?"Proje":x.k==="liste"?"Liste":"",x.f!=null?Math.round(x.f*(Number(r.adet)||0)*100)/100:""]:[])]); }
  const dr=[["Tarih","Hat","Fiş no","Duruş nedeni","Başlangıç","Bitiş","Dakika","Açıklama"]];
  for(const f of L) for(const d of (f.duruslar||[])) dr.push([f.tarih,f.hat||"",f.fisNo||"",d.neden||"",d.bas||"",d.bit||"",dkOf(d.bas,d.bit),d.aciklama||""]);
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),"Üretim"); XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(dr),"Duruşlar");
  const out=XLSX.write(wb,{bookType:"xlsx",type:"array"});
  try{ await downloads.save({filename:`Uretim_${b}_${e}.xlsx`, data:new Blob([out],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})}); toast("Excel indirildi"); }catch(err){ toast(writeErr(err)); }
}

/* ================= Ürünler ================= */
function renderUrunler(){
  const ed=canEd("urun"), M=mali();
  const tabs=[["liste","Ürün listesi"],...(ed?[["toplu","Toplu ekle / güncelle"],["ayar","Alanlar ve ayarlar"]]:[])];
  if(!tabs.some(t=>t[0]===U.utab)) U.utab="liste";
  const head=`${roNote()}<div class="tabs">${tabs.map(([k,l])=>`<a href="#" data-uut="${k}" class="${U.utab===k?"on":""}">${l}</a>`).join("")}<span class="spacer"></span>${ed?`<button class="btn primary" id="u_unew" style="margin-bottom:6px">+ Ürün</button>`:""}</div>`;
  if(U.utab==="toplu") return renderToplu(head);
  if(U.utab==="ayar") return renderAyar(head);
  const AL=ayar().alanlar; const q=trLow(U.uq).trim();
  const ay30=addDays(todayStr(),-29); const son=new Map(); for(const f of fisler()) if(f.tarih>=ay30) for(const r of f.satirlar||[]) son.set(r.urun,(son.get(r.urun)||0)+(Number(r.adet)||0));
  const L=aktifUrun().filter(u=>(U.uaktif==="hepsi"||(U.uaktif==="aktif"?u.aktif!==false:u.aktif===false)) && (!q || trLow([u.kod,u.ad,u.tip,u.birim,...Object.values(u.alanlar||{})].join(" ")).includes(q)));
  showMain(`${head}<div class="filters"><input class="search" id="u_uq" placeholder="Ara: ürün adı, kod, ölçü…" value="${esc(U.uq)}"><select id="u_uak"><option value="aktif"${U.uaktif==="aktif"?" selected":""}>Aktif ürünler</option><option value="pasif"${U.uaktif==="pasif"?" selected":""}>Pasif ürünler</option><option value="hepsi"${U.uaktif==="hepsi"?" selected":""}>Hepsi</option></select></div>
    <div class="count">${L.length} ürün</div>
    <div class="tablewrap">${L.length?`<table><thead><tr><th class="nosort">Kod</th><th class="nosort">Ürün adı</th><th class="nosort">Tip</th>${AL.map(a=>`<th class="nosort">${esc(a.ad)}</th>`).join("")}<th class="nosort">Birim</th>${M?'<th class="nosort num">Liste fiyatı</th><th class="nosort">Proje fiyatları</th>':""}<th class="nosort num">Son 30 gün üretim</th></tr></thead><tbody>${L.map(u=>{ const pk=M?urunKalemleri(u,false).map(x=>projeFiyat(x.s._id,x.i)).filter(v=>v!=null):[];
      return `<tr class="click" data-uu="${esc(u._id)}"><td class="mono small">${esc(u.kod||"")}</td><td><b>${esc(u.ad)}</b>${u.aktif===false?' <span class="tag gecmis">Pasif</span>':""}</td><td class="small">${esc(u.tip||"")}</td>${AL.map(a=>`<td class="small">${esc((u.alanlar||{})[a.k]??"")}</td>`).join("")}<td class="small">${esc(u.birim||"adet")}</td>
        ${M?`<td class="num">${listeFiyat(u._id)!=null?tl(listeFiyat(u._id)):'<span class="muted">—</span>'}</td><td class="small">${pk.length?`${pk.length} proje · ${tl(Math.min(...pk))}${pk.length>1&&Math.max(...pk)!==Math.min(...pk)?" – "+tl(Math.max(...pk)):""}`:""}</td>`:""}<td class="num">${son.get(u._id)?sayi(son.get(u._id)):""}</td></tr>`; }).join("")}</tbody></table>`
      :`<div class="empty">${URUN.size?"Aramaya uyan ürün yok.":`Henüz ürün yok.${ed?" “+ Ürün” ile tek tek ya da “Toplu ekle / güncelle” sekmesinden Excel listesiyle ekleyin.":""}`}</div>`}</div>`);
  bindUrunHead();
  const uq=$("#u_uq"); uq.oninput=()=>{ U.uq=uq.value; clearTimeout(uq._t); uq._t=setTimeout(render,200); };
  $("#u_uak").onchange=e=>{ U.uaktif=e.target.value; render(); };
  $$("[data-uu]").forEach(tr=>tr.onclick=()=>openUrun(tr.dataset.uu));
}
function bindUrunHead(){
  $$("[data-uut]").forEach(a=>a.onclick=e=>{ e.preventDefault(); U.utab=a.dataset.uut; render(); });
  if($("#u_unew")) $("#u_unew").onclick=()=>openUrun(null);
}
function ayniUrun(o, haricId){ const k=nrm(o.ad)+"|"+ayar().alanlar.map(a=>nrm((o.alanlar||{})[a.k]||"")).join("|");
  return aktifUrun().find(u=>u._id!==haricId && ((o.kod && u.kod && nrm(u.kod)===nrm(o.kod)) || nrm(u.ad)+"|"+ayar().alanlar.map(a=>nrm((u.alanlar||{})[a.k]||"")).join("|")===k)); }
function openUrun(id, preset){
  const isNew=!id; const u=isNew?{aktif:true, birim:"adet", alanlar:{}, ...(preset||{})}:URUN.get(id); if(!u) return;
  const ed=canEd("urun")&&!u.sil, dis=ed?"":"disabled", M=mali(); const A=ayar();
  const pk=isNew?[]:urunKalemleri(u,false);
  const son=isNew?[]:fisler().flatMap(f=>(f.satirlar||[]).filter(r=>r.urun===id).map(r=>({f,r}))).sort((a,b)=>b.f.tarih.localeCompare(a.f.tarih));
  openDrawer(isNew?"Yeni ürün":"Ürün · "+u.ad, `<div class="grid">
      <div class="f"><label>Ürün kodu</label><input id="uu_kod" value="${esc(u.kod||"")}" ${dis}></div>
      <div class="f span2"><label>Ürün adı <span class="req">*</span></label><input id="uu_ad" value="${esc(u.ad||"")}" ${dis}></div>
      <div class="f"><label>Ürün tipi (aile)</label><input id="uu_tip" list="l_utip" value="${esc(u.tip||"")}" placeholder="Ör. Izgara" ${dis} autocomplete="off"><datalist id="l_utip">${uniq(aktifUrun().map(x=>x.tip).filter(Boolean)).sort((a,b)=>a.localeCompare(b,"tr")).map(t=>`<option value="${esc(t)}">`).join("")}</datalist></div>
      ${A.alanlar.map(a=>{ const v=(u.alanlar||{})[a.k]??""; return `<div class="f"><label>${esc(a.ad)}</label>${a.tip==="secim"&&(a.secenek||[]).length?`<select data-ua="${esc(a.k)}" ${dis}>${opt(uniq((a.secenek||[]).concat(v?[v]:[])),v,"—")}</select>`:`<input data-ua="${esc(a.k)}" ${a.tip==="sayi"?'type="number" step="any"':""} value="${esc(v)}" ${dis}>`}</div>`; }).join("")}
      <div class="f"><label>Birim</label><select id="uu_birim" ${dis}>${opt(uniq(A.birimler.concat(u.birim?[u.birim]:[])),u.birim||"adet")}</select></div>
      ${M?`<div class="f"><label>Liste fiyatı (₺, KDV hariç)</label><input type="number" min="0" step="0.01" id="uu_fiyat" value="${esc(isNew?(preset&&preset._fiyat)??"":listeFiyat(id)??"")}" ${dis}></div>`:""}
      <div class="f"><label class="kchk" style="margin-top:22px"><input type="checkbox" id="uu_aktif" ${u.aktif!==false?"checked":""} ${dis}> Aktif (fişte seçilebilir)</label></div>
    </div>
    ${M&&!isNew?`<div class="sect"><h3>Proje fiyatları <span class="muted small">(sipariş kalemlerinden)</span></h3>${pk.length?`<table class="small"><thead><tr><th class="nosort">Sipariş / proje</th><th class="nosort">Kalem</th><th class="nosort num">Birim fiyat</th><th class="nosort num">Sipariş</th></tr></thead><tbody>${pk.map(x=>`<tr class="click" data-usp="${esc(x.s._id)}"><td>${esc(sipAd(x.s))}</td><td>${esc(x.k.urun||"")}</td><td class="num">${projeFiyat(x.s._id,x.i)!=null?tl(projeFiyat(x.s._id,x.i)):'<span class="muted">girilmemiş</span>'}</td><td class="num">${sayi(x.k.miktar)} ${esc(x.k.birim||"")}</td></tr>`).join("")}</tbody></table>`:'<div class="muted small">Bu ürün henüz bir sipariş kaleminde yok. Siparişe kalem eklerken ürün adını listeden seçince proje fiyatı buraya gelir.</div>'}
      <p class="small muted">Proje fiyatını değiştirmek için siparişi açıp kalemin birim fiyatını düzenleyin.</p></div>`:""}
    ${!isNew?`<div class="sect"><h3>Son üretimler <span class="muted small">${son.length}</span></h3>${son.length?`<table class="small"><tbody>${son.slice(0,15).map(x=>`<tr class="click" data-usf="${esc(x.f._id)}"><td>${fmtD(x.f.tarih)}</td><td>${esc(x.f.hat||"")}</td><td class="num">${sayi(x.r.adet)}</td><td>${x.r.siparis?esc(x.r.siparis):'<span class="muted">projesiz</span>'}</td></tr>`).join("")}</tbody></table>`:'<div class="muted small">Henüz üretim fişi yok.</div>'}</div>`:""}
    <div class="meta" id="e_who"></div><div class="err" id="e_err"></div>`,
    u.sil?`<span class="tag bad">Silinenler'de</span><span class="spacer"></span>${canEd("urun")?`<button class="btn primary" id="uu_geri">Geri al</button>`:""}`
    : ed?`<button class="btn primary" id="uu_kaydet">Kaydet</button><button class="btn" id="uu_vazgec">Vazgeç</button>${isNew?"":`<button class="btn danger" id="uu_sil">Sil</button>`}<span class="spacer"></span>`:`<span class="muted">Yalnız görüntüleme.</span>`);
  $$("[data-usp]").forEach(tr=>tr.onclick=()=>openSiparis(tr.dataset.usp));
  $$("[data-usf]").forEach(tr=>tr.onclick=()=>openFis(tr.dataset.usf));
  const sonra=preset&&preset._sonra;
  if($("#uu_vazgec")) $("#uu_vazgec").onclick=()=>{ if(sonra) reopenFE(); else closeDrawer(); };
  if($("#uu_geri")) $("#uu_geri").onclick=async()=>{ try{ await updDoc("urun/"+id,{sil:false}); toast("Ürün geri alındı"); closeDrawer(); }catch(e){ toast(writeErr(e)); } };
  if($("#uu_sil")) $("#uu_sil").onclick=async()=>{ const n=fisler().filter(f=>(f.satirlar||[]).some(r=>r.urun===id)).length;
    if(!(await confirmDlg(`“${u.ad}” Silinenler'e taşınsın mı?${n?` ${n} üretim fişinde geçiyor; fişler etkilenmez. Yalnız fişte seçilmesini istemiyorsanız “Aktif” işaretini kaldırmanız yeterli.`:""}`,"Sil"))) return;
    try{ await updDoc("urun/"+id,{sil:true,silen:myId,silZaman:nowStr()}); toast("Ürün Silinenler'e taşındı"); closeDrawer(); }catch(e){ toast(writeErr(e)); } };
  if($("#uu_kaydet")) $("#uu_kaydet").onclick=async()=>{
    const err=$("#e_err"); err.textContent="";
    const al={}; $$("[data-ua]").forEach(x=>{ const v=x.value.trim(); if(v!=="") al[x.dataset.ua]=x.type==="number"?Number(v):v; });
    for(const [k,v] of Object.entries(u.alanlar||{})) if(!(k in al) && !A.alanlar.some(a=>a.k===k)) al[k]=v;   // silinmiş alanların verisini koru
    const o={kod:$("#uu_kod").value.trim()||null, ad:$("#uu_ad").value.trim(), tip:$("#uu_tip").value.trim()||null, birim:$("#uu_birim").value||"adet", alanlar:al, aktif:$("#uu_aktif").checked, sil:false};
    if(!o.ad){ err.textContent="Ürün adı zorunlu."; return; }
    const ay=ayniUrun(o, id); if(ay){ err.textContent=`Aynı ürün zaten var: ${urunEtiket(ay)}`; return; }
    const fy=$("#uu_fiyat")?$("#uu_fiyat").value:"";
    try{
      let uid=id;
      if(isNew){ const ref=db.collection("urun").doc(); uid=ref.id; await putDoc("urun/"+uid, stamp(o,true)); }
      else { const cur={...URUN.get(id)}; delete cur._id; await putDoc("urun/"+id, stamp({...cur,...o},false)); }
      if(M && (fy!=="" || listeFiyat(uid)!=null)) await fiyatYaz({[uid]: fy===""?null:Number(fy)});
      toast(isNew?"Ürün eklendi":"Ürün güncellendi");
      if(sonra){ const nu={...o,_id:uid}; URUN.set(uid,nu); await sonra(nu); } else closeDrawer();
    }catch(e){ err.textContent=writeErr(e); }
  };
  if(!isNew) whoLine(u);
}
async function fiyatYaz(map){
  const cur=URUNMALI.get("liste"); const f={...((cur&&cur.f)||{})};
  for(const [k,v] of Object.entries(map)){ if(v==null||isNaN(v)) delete f[k]; else f[k]=v; }
  await putDoc("urunMali/liste",{f, zaman:nowStr(), yazan:myId});
}

/* ---------- toplu ekle / güncelle ---------- */
let TP=null;   // {basliklar, satirlar, esle:[hedef]}
function hedefler(){ const M=mali(); return [["","— Alma —"],["kod","Ürün kodu"],["ad","Ürün adı"],["tip","Ürün tipi"],["birim","Birim"],...(M?[["fiyat","Liste fiyatı"]]:[]),...ayar().alanlar.map(a=>["al:"+a.k,a.ad]),["yeni","+ Yeni alan olarak ekle"]]; }
function otoEsle(h){
  const n=nrm(h); if(!n) return "";
  if(/^(urun|ürün)?kod|^kod|stokkod/.test(n)) return "kod";
  if(/^(urun|ürün)(adi|adı|ismi)?$|^(ad|adi|adı|isim|tanim|tanım|aciklama|açıklama|malzeme)$/.test(n)) return "ad";
  if(/^birim/.test(n)) return "birim";
  if(/^(urun|ürün)?(tip|tipi|aile|ailesi|grup|grubu|kategori)$/.test(n)) return "tip";
  if(/fiyat|tutar/.test(n)) return mali()?"fiyat":"";
  const a=ayar().alanlar.find(a=>nrm(a.ad)===n||a.k===n); if(a) return "al:"+a.k;
  return "yeni";
}
function renderToplu(head){
  const M=mali();
  let govde="";
  if(TP){
    const H=hedefler(); const sonuc=topluHazirla();
    govde=`<div class="card"><h3>Sütun eşleştirme</h3><div class="tablewrap"><table class="umap"><thead><tr>${TP.basliklar.map((h,i)=>`<th class="nosort">${esc(h||("Sütun "+(i+1)))}<br><select data-tpe="${i}">${H.map(([k,l])=>`<option value="${k}"${TP.esle[i]===k?" selected":""}>${esc(l)}</option>`).join("")}</select></th>`).join("")}</tr></thead>
      <tbody>${TP.satirlar.slice(0,8).map(r=>`<tr>${TP.basliklar.map((_,i)=>`<td class="small">${esc(r[i]??"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${TP.satirlar.length>8?`<p class="small muted">İlk 8 satır gösteriliyor; toplam ${TP.satirlar.length} satır.</p>`:""}</div>
      <div class="card" style="margin-top:12px"><h3>Önizleme</h3>
        <div class="kpis">${tile("Yeni ürün",sonuc.yeni.length)}${tile("Güncellenecek",sonuc.guncel.length)}${tile("Atlanacak",sonuc.hata.length,null,sonuc.hata.length?"warnk":"")}${sonuc.yeniAlan.length?tile("Yeni alan",sonuc.yeniAlan.length):""}</div>
        ${sonuc.hata.length?`<div class="notice warn small">${sonuc.hata.slice(0,10).map(x=>esc(x)).join("<br>")}${sonuc.hata.length>10?"<br>…":""}</div>`:""}
        <p class="small muted">Ürün kodu varsa koda göre, yoksa ürün adı ve alan değerlerine göre eşleşir. Eşleşen ürünlerde yalnız dosyada dolu olan alanlar güncellenir.${M?" Fiyat sütunu ürünlerin liste fiyatına yazılır.":""}</p>
        <div style="display:flex;gap:8px"><button class="btn primary" id="tp_kaydet" ${sonuc.yeni.length+sonuc.guncel.length?"":"disabled"}>İçe aktar (${sonuc.yeni.length+sonuc.guncel.length})</button><button class="btn" id="tp_iptal">Vazgeç</button></div></div>`;
  }
  showMain(`${head}<div class="card"><h3>Toplu ürün listesi</h3>
    <p class="small muted" style="margin-top:0">Excel'den satırları kopyalayıp aşağıya yapıştırın ya da Excel/CSV dosyası seçin. İlk satır başlık olmalı (ör. <i>Ürün kodu · Ürün adı · Ölçü · Renk · Kalınlık · Birim${M?" · Fiyat":""}</i>). Bilinmeyen başlıklar yeni alan olarak eklenebilir.</p>
    <textarea id="tp_metin" style="width:100%;min-height:120px" placeholder="Ürün adı&#9;Ölçü&#9;Renk&#10;Yatak&#9;Ø680&#9;Füme"></textarea>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn" id="tp_oku">Yapıştırılanı oku</button><label class="btn" style="cursor:pointer">Excel / CSV dosyası seç<input type="file" id="tp_dosya" accept=".xlsx,.xls,.csv,.tsv,.txt,.ods" hidden></label></div></div>
    <div style="margin-top:12px">${govde}</div>`);
  bindUrunHead(); bindTiles();
  $("#tp_oku").onclick=()=>{ const t=$("#tp_metin").value; if(!t.trim()){ toast("Önce listeyi yapıştırın."); return; } topluYukle(t.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.includes("\t")?l.split("\t"):l.split(/;|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x=>x.replace(/^"|"$/g,"")))); };
  $("#tp_dosya").onchange=async e=>{ const f=e.target.files[0]; e.target.value=""; if(!f) return;
    try{ if(typeof XLSX==="undefined") throw new Error("Excel kütüphanesi yüklenemedi"); const wb=XLSX.read(await f.arrayBuffer(),{type:"array"}); const ws=wb.Sheets[wb.SheetNames[0]];
      topluYukle(XLSX.utils.sheet_to_json(ws,{header:1,blankrows:false,defval:""}).map(r=>r.map(x=>String(x??"").trim()))); }catch(err){ toast("Dosya okunamadı: "+(err.message||err)); } };
  $$("[data-tpe]").forEach(s=>s.onchange=()=>{ TP.esle[Number(s.dataset.tpe)]=s.value; render(); });
  if($("#tp_iptal")) $("#tp_iptal").onclick=()=>{ TP=null; render(); };
  if($("#tp_kaydet")) $("#tp_kaydet").onclick=topluKaydet;
}
function topluYukle(rows){
  rows=rows.filter(r=>r.some(x=>String(x).trim()));
  if(rows.length<2){ toast("En az bir başlık ve bir ürün satırı gerekli."); return; }
  const basliklar=rows[0].map(x=>String(x).trim()); const n=Math.max(...rows.map(r=>r.length));
  while(basliklar.length<n) basliklar.push("");
  TP={basliklar, satirlar:rows.slice(1).map(r=>basliklar.map((_,i)=>String(r[i]??"").trim())), esle:basliklar.map(otoEsle)};
  if(!TP.esle.includes("ad")){ const i=TP.esle.findIndex(x=>x==="yeni"); if(i>=0) TP.esle[i]="ad"; }
  render();
}
function topluHazirla(){
  const A=ayar(); const yeniAlan=[]; const keyOf=new Map();
  TP.esle.forEach((h,i)=>{ if(h==="yeni"){ const ad=TP.basliklar[i]||("Alan "+(i+1)); let k=slugTR(ad).replace(/[^a-z0-9]/g,"")||("alan"+i); while(A.alanlar.some(a=>a.k===k)||yeniAlan.some(a=>a.k===k)) k+="2"; yeniAlan.push({k,ad,tip:"metin",fis:true}); keyOf.set(i,k); } });
  const yeni=[], guncel=[], hata=[]; const gor=new Set();
  if(!TP.esle.includes("ad")) hata.push("“Ürün adı” sütunu seçilmedi.");
  else TP.satirlar.forEach((r,ri)=>{
    const o={alanlar:{}}; let fiyat;
    TP.esle.forEach((h,i)=>{ const v=r[i]; if(v===""||v==null) return; if(h==="kod") o.kod=v; else if(h==="ad") o.ad=v; else if(h==="tip") o.tip=v; else if(h==="birim") o.birim=v; else if(h==="fiyat"){ const x=Number(String(v).replace(/\./g,"").replace(",",".").replace(/[^\d.-]/g,"")); if(!isNaN(x)) fiyat=x; } else if(h.startsWith("al:")) o.alanlar[h.slice(3)]=v; else if(h==="yeni") o.alanlar[keyOf.get(i)]=v; });
    if(!o.ad){ hata.push(`${ri+2}. satır: ürün adı boş`); return; }
    const k=(o.kod?nrm(o.kod):"")+"|"+nrm(o.ad)+"|"+Object.values(o.alanlar).map(nrm).join("|"); if(gor.has(k)){ hata.push(`${ri+2}. satır: listede tekrar ediyor (${o.ad})`); return; } gor.add(k);
    const ay=ayniUrun(o, null); if(ay) guncel.push({u:ay, o, fiyat}); else yeni.push({o, fiyat});
  });
  return {yeni, guncel, hata, yeniAlan};
}
async function topluKaydet(){
  const S=topluHazirla(); const M=mali(); const btn=$("#tp_kaydet"); btn.disabled=true;
  try{
    if(S.yeniAlan.length){ const a=ayar(); await putDoc("urunAyar/genel",{...a, alanlar:a.alanlar.concat(S.yeniAlan), zaman:nowStr()}); }
    const fiyat={}; let n=0; const tot=S.yeni.length+S.guncel.length;
    for(const x of S.yeni){ const ref=db.collection("urun").doc(); await putDoc("urun/"+ref.id, stamp({kod:x.o.kod||null, ad:x.o.ad, tip:x.o.tip||null, birim:x.o.birim||"adet", alanlar:x.o.alanlar, aktif:true, sil:false},true)); if(x.fiyat!=null) fiyat[ref.id]=x.fiyat; if(++n%10===0) btn.textContent=`Kaydediliyor ${n}/${tot}…`; }
    for(const x of S.guncel){ const cur={...x.u}; delete cur._id; await putDoc("urun/"+x.u._id, stamp({...cur, ...(x.o.kod?{kod:x.o.kod}:{}), ...(x.o.tip?{tip:x.o.tip}:{}), ...(x.o.birim?{birim:x.o.birim}:{}), alanlar:{...(cur.alanlar||{}),...x.o.alanlar}},false)); if(x.fiyat!=null) fiyat[x.u._id]=x.fiyat; if(++n%10===0) btn.textContent=`Kaydediliyor ${n}/${tot}…`; }
    if(M && Object.keys(fiyat).length) await fiyatYaz(fiyat);
    toast(`${S.yeni.length} yeni ürün eklendi, ${S.guncel.length} ürün güncellendi`); TP=null; U.utab="liste"; render();
  }catch(e){ toast(writeErr(e)); btn.disabled=false; }
}

/* ---------- alanlar ve ayarlar ---------- */
let AE=null;
function renderAyar(head){
  if(!AE) AE=JSON.parse(JSON.stringify(ayar()));
  const tipAd={metin:"Metin",sayi:"Sayı",secim:"Seçim listesi"};
  showMain(`${head}<div class="cols2"><div class="card"><h3>Ürün alanları <button class="btn sm" id="ua_add">+ Alan</button></h3>
      <p class="small muted" style="margin-top:0">Her ürünün “Ürün kodu, Ürün adı, Birim” dışındaki bilgileri. “Fişte” işaretli alanlar üretim fişinde satırda görünür ve o gün için değiştirilebilir (ör. renk).</p>
      <table class="small"><thead><tr><th class="nosort">Alan adı</th><th class="nosort">Tür</th><th class="nosort">Seçenekler (virgülle)</th><th class="nosort">Fişte</th><th class="nosort"></th></tr></thead><tbody>${AE.alanlar.map((a,i)=>`<tr>
        <td><input data-ae="${i}|ad" value="${esc(a.ad)}" style="width:130px"></td><td><select data-ae="${i}|tip">${Object.entries(tipAd).map(([k,l])=>`<option value="${k}"${a.tip===k?" selected":""}>${l}</option>`).join("")}</select></td>
        <td><input data-ae="${i}|secenek" value="${esc((a.secenek||[]).join(", "))}" ${a.tip==="secim"?"":"disabled"} style="width:170px"></td><td><input type="checkbox" data-ae="${i}|fis" ${a.fis!==false?"checked":""}></td>
        <td style="white-space:nowrap">${i?`<button class="btn sm" data-aup="${i}" aria-label="Yukarı">↑</button>`:""}<button class="btn sm danger" data-adel="${i}" aria-label="Alanı sil">×</button></td></tr>`).join("")}</tbody></table></div>
    <div class="card"><h3>Hatlar, birimler ve duruş nedenleri</h3>
      <div class="f"><label>Üretim hatları (her satıra bir hat)</label><textarea id="ua_hat" style="min-height:70px">${esc(AE.hatlar.join("\n"))}</textarea></div>
      <div class="f" style="margin-top:8px"><label>Birimler (her satıra bir birim)</label><textarea id="ua_bir" style="min-height:70px">${esc(AE.birimler.join("\n"))}</textarea></div>
      <div class="f" style="margin-top:8px"><label>Duruş nedenleri (her satıra bir neden)</label><textarea id="ua_dur" style="min-height:140px">${esc(AE.durus.join("\n"))}</textarea></div></div></div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="ua_kaydet">Ayarları kaydet</button><button class="btn" id="ua_geri">Değişiklikleri geri al</button></div>
    <p class="small muted">Bir alanı silmek ürünlerdeki o alanın verisini silmez; yalnız ekranlarda gösterilmez. Aynı adla yeniden eklerseniz veri geri gelir.</p>`);
  bindUrunHead();
  const oku=()=>{ $$("[data-ae]").forEach(x=>{ const [i,k]=x.dataset.ae.split("|"); const a=AE.alanlar[Number(i)]; if(k==="fis") a.fis=x.checked; else if(k==="secenek") a.secenek=x.value.split(",").map(s=>s.trim()).filter(Boolean); else a[k]=k==="ad"?x.value:x.value; });
    AE.hatlar=$("#ua_hat").value.split("\n").map(s=>s.trim()).filter(Boolean); AE.birimler=$("#ua_bir").value.split("\n").map(s=>s.trim()).filter(Boolean); AE.durus=$("#ua_dur").value.split("\n").map(s=>s.trim()).filter(Boolean); };
  $$("[data-ae]").forEach(x=>x.onchange=()=>{ oku(); if(x.dataset.ae.endsWith("|tip")) render(); });
  $("#ua_add").onclick=()=>{ oku(); AE.alanlar.push({k:"", ad:"", tip:"metin", fis:true}); render(); };
  $$("[data-adel]").forEach(b=>b.onclick=()=>{ oku(); AE.alanlar.splice(Number(b.dataset.adel),1); render(); });
  $$("[data-aup]").forEach(b=>b.onclick=()=>{ oku(); const i=Number(b.dataset.aup); [AE.alanlar[i-1],AE.alanlar[i]]=[AE.alanlar[i],AE.alanlar[i-1]]; render(); });
  $("#ua_geri").onclick=()=>{ AE=null; render(); };
  $("#ua_kaydet").onclick=async()=>{ oku();
    const al=AE.alanlar.filter(a=>a.ad.trim()); const ad=new Set();
    for(const a of al){ a.ad=a.ad.trim(); if(ad.has(trLow(a.ad))){ toast(`“${a.ad}” iki kez yazılmış.`); return; } ad.add(trLow(a.ad));
      if(!a.k){ let k=slugTR(a.ad).replace(/[^a-z0-9]/g,"")||"alan"; const eski=(URUNAYAR.get("genel")&&URUNAYAR.get("genel").silinen)||[]; const e=eski.find(x=>nrm(x.ad)===nrm(a.ad)); if(e) k=e.k; while(al.some(b=>b!==a&&b.k===k)) k+="2"; a.k=k; }
      if(a.tip!=="secim") delete a.secenek; }
    if(!AE.hatlar.length){ toast("En az bir hat olmalı."); return; }
    if(!AE.durus.length){ toast("En az bir duruş nedeni olmalı."); return; }
    const once=ayar().alanlar; const silinen=((URUNAYAR.get("genel")||{}).silinen||[]).filter(x=>!al.some(a=>a.k===x.k)).concat(once.filter(o=>!al.some(a=>a.k===o.k)));
    try{ await putDoc("urunAyar/genel",{alanlar:al, hatlar:AE.hatlar, birimler:AE.birimler.length?AE.birimler:["adet"], durus:AE.durus, silinen, zaman:nowStr(), yazan:myId}); AE=null; toast("Ayarlar kaydedildi"); render(); }catch(e){ toast(writeErr(e)); } };
}

/* siparişten (kalem ürün adı) ürün kartına bağlantı için dışa açılan yardımcı */
window.uretimUrunEtiket = urunEtiket;
})();
