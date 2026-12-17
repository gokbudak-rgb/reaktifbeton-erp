/* ReaktifTakip — üretim eklentileri: stok ve sevkiyat, irsaliye, QR etiket, termin riski, fire, ekip puantajı,
   kârlılık, duruş analizi, hızlı fiş girişi, çevrimdışı fiş kuyruğu, şirket özeti, talepten sipariş.
   Veri: stokHareket/<id> {tarih, urun, miktar (+/-), tur:"Sayım"|"Düzeltme"|"Açılış", not}
         urun/<id>.minStok   ·   urunMali/maliyet {f:{urunId:{hammadde, iscilik, diger}}} (mali yetkisi) */
(function(){
"use strict";
const UR = () => window.UR;
const sayi = n => (Number(n)||0).toLocaleString("tr");
const nrm = s => trLow(s||"").replace(/[⌀Øø]/g,"ø").replace(/[^a-z0-9çğıöşüø]/g,"");
const tl0 = v => tl(Math.round(v||0));
const yuzde = (a,b) => b ? "%"+Math.round(a/b*100) : "—";

const css=document.createElement("style");
css.textContent=`
.u2tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px}
.u2tile{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:18px;border:1px solid var(--line);border-radius:14px;background:var(--panel);cursor:pointer;text-align:left;font:inherit;color:inherit;box-shadow:var(--shadow);min-height:120px}
.u2tile:hover{border-color:var(--accent)}
.u2tile .ic{font-size:34px;line-height:1}.u2tile b{font-size:17px}.u2tile span{color:var(--muted);font-size:13px}
.u2tile.ana{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}.u2tile.ana span{color:inherit;opacity:.9}
.u2risk{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600}
.u2kart{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-bottom:14px}
.u2k{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px}
.u2k b{display:block;font-size:22px;font-variant-numeric:tabular-nums}.u2k span{color:var(--muted);font-size:12px}
.u2k .d{font-size:12px;margin-top:4px}
.u2sec{margin:18px 0 8px;font-size:15px}
.qrs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}
.qrl{border:1px dashed var(--line);border-radius:8px;padding:10px;display:flex;gap:10px;align-items:center;background:#fff;color:#111}
.qrl svg,.qrl img{width:96px;height:96px;flex:none}
.qrl .t{font-size:12px;line-height:1.35}.qrl .t b{font-size:13.5px}
.u2off{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--nfb,60px) + 74px);z-index:39;background:var(--plan);color:var(--plan-ink);border:1px solid rgba(160,120,0,.3);border-radius:999px;padding:6px 14px;font-size:13px;box-shadow:var(--shadow);display:none}
.u2off.on{display:block}
@media (min-width:761px){ .u2off{bottom:calc(var(--nfb,60px) + 8px)} }
`;
document.head.appendChild(css);

/* ================= Ürün eşleştirme ve stok ================= */
function kalemUrunId(s, i){
  const k=(s.kalemler||[])[i]; if(!k) return null; if(k.urunId && URUN.get(k.urunId)) return k.urunId;
  const say=new Map(); for(const f of UFIS.values()){ if(f.sil) continue; for(const r of f.satirlar||[]) if(r.siparis===s._id && Number(r.kalem)===i && r.urun) say.set(r.urun,(say.get(r.urun)||0)+1); }
  if(say.size) return [...say.entries()].sort((a,b)=>b[1]-a[1])[0][0];
  const n=nrm(k.urun); const u=[...URUN.values()].filter(u=>!u.sil).find(u=>nrm(u.ad)===n); return u?u._id:null;
}
function stokHesap(){
  const m=new Map(); const g=id=>{ if(!m.has(id)) m.set(id,{id, u:URUN.get(id), uretim:0, sevk:0, duz:0, ihtiyac:0, uretimL:[], sevkL:[], duzL:[], fire:0}); return m.get(id); };
  for(const u of URUN.values()) if(!u.sil) g(u._id);
  for(const f of UFIS.values()){ if(f.sil||f.taslak) continue; for(const r of f.satirlar||[]){ if(!r.urun) continue; const o=g(r.urun); o.uretim+=Number(r.adet)||0; o.fire+=Number(r.fire)||0; o.uretimL.push({f,r}); } }
  const eslesmeyen=[];
  for(const s of SIPARIS.values()){ if(s.sil) continue;
    for(const x of (s.sevkiyatlar||[])){ for(const k of (x.kalemler||[])){ const id=kalemUrunId(s,k.i); const mk=Number(k.miktar)||0; if(!mk) continue;
      if(x.durum==="Yapıldı"){ if(id){ const o=g(id); o.sevk+=mk; o.sevkL.push({s,x,k}); } else eslesmeyen.push({s,x,k}); } } }
    if(!s.iptal && sipAcik(s)) sipKalem(s).forEach(k=>{ const id=kalemUrunId(s,k.i); if(id&&k.kalanSevk>0) g(id).ihtiyac+=Math.max(0, k.kalanSevk); });
  }
  for(const h of STOKH.values()){ if(h.sil||!h.urun) continue; const o=g(h.urun); o.duz+=Number(h.miktar)||0; o.duzL.push(h); }
  for(const o of m.values()){ o.stok=o.uretim-o.sevk+o.duz; o.min=o.u&&o.u.minStok!=null&&o.u.minStok!==""?Number(o.u.minStok):null; o.serbest=o.stok-o.ihtiyac;
    o.durum=o.stok<0?"Eksi":o.min!=null&&o.stok<o.min?"Kritik":o.min!=null&&o.stok<o.min*1.25?"Düşük":"Yeterli"; }
  return {L:[...m.values()], eslesmeyen};
}
const durumTagS = d => d==="Eksi"?'<span class="tag bad">Eksi stok</span>':d==="Kritik"?'<span class="tag bad">Kritik</span>':d==="Düşük"?'<span class="tag plan">Düşük</span>':'<span class="tag ok">Yeterli</span>';
const uAd = u => u ? UR().urunEtiket(u) : "—";

const S2={tab:"stok", q:"", sadece:"", sevkD:"acik"};
function renderStok(){
  const tabs=[["stok","Stok"],["sevk","Sevkiyatlar ve irsaliye"],["sefer","Sefer planı"],["hareket","Sayım ve düzeltme"],["qr","QR etiket"]];
  const head=`<div class="tabs">${tabs.map(([k,l])=>`<a href="#" data-s2t="${k}" class="${S2.tab===k?"on":""}">${l}</a>`).join("")}</div>`;
  let body="";
  if(S2.tab==="stok") body=stokEkrani(); else if(S2.tab==="sevk") body=sevkEkrani(); else if(S2.tab==="sefer") body=seferEkrani(); else if(S2.tab==="hareket") body=hareketEkrani(); else body=qrEkrani();
  showMain(head+body);
  $$("[data-s2t]").forEach(a=>a.onclick=e=>{ e.preventDefault(); S2.tab=a.dataset.s2t; render(); });
  bindStok(); if(S2.tab==="sefer") bindSefer();
}
function stokEkrani(){
  const {L, eslesmeyen}=stokHesap(); const q=trLow(S2.q).trim(); const {R}=UR().aileRenk();
  let X=L.filter(o=>o.u && (o.uretim||o.sevk||o.duz||o.ihtiyac||o.min!=null)).filter(o=>!q||trLow(uAd(o.u)+" "+(o.u.tip||"")).includes(q));
  if(S2.sadece==="uyari") X=X.filter(o=>o.durum!=="Yeterli");
  X.sort((a,b)=>({Eksi:0,Kritik:1,"Düşük":2,Yeterli:3}[a.durum]-{Eksi:0,Kritik:1,"Düşük":2,Yeterli:3}[b.durum]) || b.stok-a.stok);
  const ed=canEd("urun"); const top=k=>X.reduce((a,o)=>a+o[k],0);
  const uyari=L.filter(o=>o.u&&o.durum!=="Yeterli"&&(o.uretim||o.min!=null)).length;
  return `<div class="kpis">${tile("Stoktaki toplam", sayi(top("stok"))+" adet")}${tile("Üretilen", sayi(top("uretim")))}${tile("Sevk edilen", sayi(top("sevk")))}${tile("Açık siparişlerin sevk bekleyeni", sayi(top("ihtiyac")))}${tile("Uyarı", String(uyari), uyari?()=>{ S2.sadece="uyari"; render(); }:null, uyari?"warnk":"")}</div>
    <div class="filters"><input class="search" id="s2q" placeholder="Ara: ürün, ölçü, tip…" value="${esc(S2.q)}"><select id="s2s"><option value="">Tüm ürünler</option><option value="uyari"${S2.sadece==="uyari"?" selected":""}>Yalnız uyarı verenler</option></select></div>
    <div class="notice info small">Stok = onaylı fişlerdeki üretim − yapılan sevkiyatlar ± sayım/düzeltme. Sevkiyat, siparişteki kaleme bağlı ürüne düşülür. <b>Serbest stok</b>, açık siparişlerin sevk bekleyen adedi çıkarılınca kalan miktardır. Minimum stok girilen ürünlerde altına düşünce uyarı çıkar.${ed?"":" Minimum stok girmek için Ürünler modülünde düzenleme yetkisi gerekir."}</div>
    ${eslesmeyen.length?`<div class="notice warn small">${eslesmeyen.length} sevkiyat kalemi bir ürüne eşlenemedi (sipariş kaleminde ürün seçili değil ve bu kaleme bağlı üretim yok); stoktan düşülmedi.</div>`:""}
    <div class="tablewrap"><table><thead><tr><th class="nosort">Ürün</th><th class="nosort">Tip</th><th class="nosort num">Üretilen</th><th class="nosort num">Sevk edilen</th><th class="nosort num">Düzeltme</th><th class="nosort num">Stok</th><th class="nosort num">Sipariş bekleyen</th><th class="nosort num">Serbest stok</th><th class="nosort">Minimum stok</th><th class="nosort">Durum</th></tr></thead>
    <tbody>${X.map(o=>`<tr class="click" data-s2u="${esc(o.id)}"><td><b>${esc(uAd(o.u))}</b></td><td class="small"><i class="usw" style="background:${R.get(o.u.tip||o.u.ad)||"var(--us0)"}"></i>${esc(o.u.tip||"")}</td><td class="num">${sayi(o.uretim)}</td><td class="num">${sayi(o.sevk)}</td><td class="num">${o.duz?(o.duz>0?"+":"")+sayi(o.duz):""}</td><td class="num"><b>${sayi(o.stok)}</b></td><td class="num">${o.ihtiyac?sayi(o.ihtiyac):""}</td><td class="num">${o.ihtiyac?`<span class="${o.serbest<0?"udlt dn":""}">${sayi(o.serbest)}</span>`:""}</td>
      <td>${ed?`<input type="number" min="0" step="1" data-s2min="${esc(o.id)}" value="${o.min??""}" placeholder="—" style="width:80px" onclick="event.stopPropagation()">`:(o.min??"—")}</td><td>${durumTagS(o.durum)}</td></tr>`).join("")||`<tr><td colspan="10" class="muted">Gösterilecek ürün yok.</td></tr>`}</tbody></table></div>`;
}
function stokDetay(id){
  const {L}=stokHesap(); const o=L.find(x=>x.id===id); if(!o) return;
  const AL=UR().fisAlanlar(); const v=new Map(); for(const x of o.uretimL){ const k=AL.map(a=>(x.r.alanlar||{})[a.k]).filter(Boolean).join(" · ")||"—"; v.set(k,(v.get(k)||0)+(Number(x.r.adet)||0)); }
  const H=[...o.uretimL.map(x=>({t:x.f.tarih, a:"Üretim", m:+(Number(x.r.adet)||0), d:`${x.f.hat||""}${x.f.fisNo?" · fiş "+x.f.fisNo:""}`, open:()=>UR().openFis(x.f._id)})),
    ...o.sevkL.map(x=>({t:x.x.tarih, a:"Sevkiyat", m:-(Number(x.k.miktar)||0), d:`${x.s._id} ${x.s.baslik||""}${x.x.irsaliye?" · irsaliye "+x.x.irsaliye:""}`, open:()=>openSiparis(x.s._id)})),
    ...o.duzL.map(h=>({t:h.tarih, a:h.tur||"Düzeltme", m:Number(h.miktar)||0, d:h.not||""}))].sort((a,b)=>(b.t||"").localeCompare(a.t||""));
  window.__s2H=H;
  openDrawer("Stok · "+uAd(o.u), `<div class="kpis">${tile("Stok",sayi(o.stok))}${tile("Üretilen",sayi(o.uretim))}${tile("Sevk edilen",sayi(o.sevk))}${tile("Düzeltme",sayi(o.duz))}</div>
    <div class="sect"><h3>Özelliklere göre üretim</h3><table class="small"><tbody>${[...v.entries()].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<tr><td>${esc(k)}</td><td class="num">${sayi(n)}</td></tr>`).join("")||'<tr><td class="muted">Üretim yok</td></tr>'}</tbody></table>
    <p class="small muted">Sevkiyatlar ürün özelliği taşımadığı için stok ürün düzeyinde tutulur.</p></div>
    <div class="sect"><h3>Hareketler <span class="muted small">${H.length}</span></h3><table class="small"><tbody>${H.slice(0,200).map((h,i)=>`<tr class="${h.open?"click":""}" data-s2h="${i}"><td>${fmtD(h.t)}</td><td>${esc(h.a)}</td><td class="num"><b>${h.m>0?"+":""}${sayi(h.m)}</b></td><td>${esc(h.d)}</td></tr>`).join("")}</tbody></table></div>`,
    `${canEd("fis")?`<button class="btn primary" id="s2say">Sayım / düzeltme gir</button>`:""}<span class="spacer"></span>`);
  $$("[data-s2h]").forEach(tr=>tr.onclick=()=>{ const h=window.__s2H[Number(tr.dataset.s2h)]; if(h&&h.open) h.open(); });
  if($("#s2say")) $("#s2say").onclick=()=>hareketForm(id, o.stok);
}
function hareketForm(urunId, mevcut){
  const ul=[...URUN.values()].filter(u=>!u.sil).sort((a,b)=>uAd(a).localeCompare(uAd(b),"tr"));
  openDrawer("Stok sayımı / düzeltme", `<div class="grid">
    <div class="f span3"><label>Ürün <span class="req">*</span></label><select id="sh_u">${ul.map(u=>`<option value="${esc(u._id)}"${u._id===urunId?" selected":""}>${esc(uAd(u))}</option>`).join("")}</select></div>
    <div class="f"><label>Tarih</label><input type="date" id="sh_t" value="${todayStr()}"></div>
    <div class="f"><label>İşlem</label><select id="sh_tur"><option value="Sayım">Sayım (sayılan adedi gir)</option><option value="Düzeltme">Düzeltme (+/− adet)</option><option value="Açılış">Açılış stoku</option></select></div>
    <div class="f"><label id="sh_ml">Sayılan adet</label><input type="number" step="1" id="sh_m"></div>
    <div class="f span3"><label>Not</label><input id="sh_n" placeholder="Ör. yıl sonu sayımı, kırık çıktı"></div></div>
    <div class="small muted" id="sh_info"></div><div class="err" id="e_err"></div>`,
    `<button class="btn primary" id="sh_k">Kaydet</button><button class="btn" id="sh_v">Vazgeç</button>`);
  const info=()=>{ const id=$("#sh_u").value; const o=stokHesap().L.find(x=>x.id===id); const tur=$("#sh_tur").value; $("#sh_ml").textContent=tur==="Düzeltme"?"Adet (+ ekle, − düş)":tur==="Açılış"?"Açılış adedi":"Sayılan adet";
    $("#sh_info").textContent=`Sistemdeki stok: ${sayi(o?o.stok:0)}`+(tur==="Sayım"&&$("#sh_m").value!==""?` · fark ${sayi(Number($("#sh_m").value)-(o?o.stok:0))} olarak kaydedilecek`:""); };
  $("#sh_u").onchange=info; $("#sh_tur").onchange=info; $("#sh_m").oninput=info; info();
  $("#sh_v").onclick=closeDrawer;
  $("#sh_k").onclick=async()=>{ const id=$("#sh_u").value, tur=$("#sh_tur").value, v=$("#sh_m").value; if(v===""){ $("#e_err").textContent="Adet girin."; return; }
    const o=stokHesap().L.find(x=>x.id===id); const m=tur==="Sayım"?Number(v)-(o?o.stok:0):Number(v);
    if(tur==="Sayım"&&m===0){ toast("Sayım sistemle aynı; kayıt gerekmedi."); closeDrawer(); return; }
    try{ const ref=db.collection("stokHareket").doc(); await putDoc("stokHareket/"+ref.id, stamp({tarih:$("#sh_t").value||todayStr(), urun:id, miktar:m, tur, sayilan:tur==="Sayım"?Number(v):null, not:$("#sh_n").value.trim()||null, sil:false},true)); toast("Stok hareketi kaydedildi"); closeDrawer(); }catch(e){ $("#e_err").textContent=writeErr(e); } };
}
function hareketEkrani(){
  const H=[...STOKH.values()].filter(h=>!h.sil).sort((a,b)=>(b.tarih||"").localeCompare(a.tarih||""));
  return `<div class="filters"><span class="small muted">Sayım, açılış stoku ve elle düzeltmeler</span><span class="spacer"></span>${canEd("fis")?`<button class="btn primary" id="s2yeni">+ Sayım / düzeltme</button>`:""}</div>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Ürün</th><th class="nosort">İşlem</th><th class="nosort num">Adet</th><th class="nosort">Not</th><th class="nosort">Giren</th><th class="nosort"></th></tr></thead><tbody>${H.map(h=>`<tr><td>${fmtD(h.tarih)}</td><td>${esc(uAd(URUN.get(h.urun)))}</td><td>${esc(h.tur||"")}${h.sayilan!=null?` <span class="small muted">(sayılan ${sayi(h.sayilan)})</span>`:""}</td><td class="num"><b>${h.miktar>0?"+":""}${sayi(h.miktar)}</b></td><td class="small">${esc(h.not||"")}</td><td class="small">${esc(h.girenAd||"")}</td><td>${canEd("fis")?`<a href="#" data-s2del="${esc(h._id)}" class="small">sil</a>`:""}</td></tr>`).join("")||`<tr><td colspan="7" class="muted">Henüz sayım veya düzeltme yok.</td></tr>`}</tbody></table></div>`;
}

/* ---------- sevkiyatlar ve irsaliye ---------- */
function tumSevk(){ const L=[]; for(const s of SIPARIS.values()){ if(s.sil) continue; (s.sevkiyatlar||[]).forEach(x=>L.push({s,x})); } return L.sort((a,b)=>(b.x.tarih||"").localeCompare(a.x.tarih||"")); }
function sevkEkrani(){
  let L=tumSevk(); if(S2.sevkD==="acik") L=L.filter(o=>o.x.durum!=="Yapıldı"); else if(S2.sevkD==="yapildi") L=L.filter(o=>o.x.durum==="Yapıldı");
  return `<div class="filters"><select id="s2sd"><option value="acik"${S2.sevkD==="acik"?" selected":""}>Planlanan sevkiyatlar</option><option value="yapildi"${S2.sevkD==="yapildi"?" selected":""}>Yapılan sevkiyatlar</option><option value=""${S2.sevkD===""?" selected":""}>Hepsi</option></select><span class="spacer"></span><span class="small muted">Yeni sevkiyat siparişin içinden girilir.</span><a class="btn" href="#uretim">Siparişlere git</a></div>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Sipariş / müşteri</th><th class="nosort">Kalemler</th><th class="nosort">Araç</th><th class="nosort">İrsaliye no</th><th class="nosort">Durum</th><th class="nosort"></th></tr></thead><tbody>${L.map((o,i)=>{ const c=D.byKod.get(o.s.cari);
      return `<tr><td>${fmtD(o.x.tarih)}</td><td><a href="#" data-s2sip="${esc(o.s._id)}"><b>${esc(o.s._id)}</b></a> ${esc(c?c.unvan:"")}</td><td class="small">${(o.x.kalemler||[]).map(k=>`${esc(((o.s.kalemler||[])[k.i]||{}).urun||"?")} <b>${sayi(k.miktar)}</b>`).join("<br>")}</td><td class="small">${esc(o.x.arac||"")}</td><td class="small">${esc(o.x.irsaliye||"")}</td><td>${o.x.durum==="Yapıldı"?'<span class="tag ok">Yapıldı</span>':`<span class="tag plan">${esc(o.x.durum||"Planlandı")}</span>`}</td><td><button class="btn sm" data-s2irs="${i}">🖨️ İrsaliye</button></td></tr>`; }).join("")||`<tr><td colspan="7" class="muted">Sevkiyat yok.</td></tr>`}</tbody></table></div>`;
}
function irsaliye(o){
  const c=D.byKod.get(o.s.cari)||{}; const K=(o.x.kalemler||[]).filter(k=>Number(k.miktar)>0);
  const w=window.open("","_blank"); if(!w){ toast("Açılır pencere engellendi; tarayıcıda bu siteye izin verin."); return; }
  w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Sevk irsaliyesi ${esc(o.x.irsaliye||"")}</title><style>
    body{font:13px/1.45 Arial,sans-serif;margin:28px;color:#111}h1{font-size:20px;margin:0}table{border-collapse:collapse;width:100%;margin-top:14px}td,th{border:1px solid #888;padding:7px 8px;text-align:left}th{background:#eee}
    .ust{display:flex;justify-content:space-between;gap:20px;border-bottom:2px solid #111;padding-bottom:10px}.kut{border:1px solid #888;padding:8px 10px;margin-top:12px}.imza{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;margin-top:50px;text-align:center}.imza div{border-top:1px solid #111;padding-top:6px}
    .num{text-align:right}@media print{button{display:none}body{margin:12mm}}</style></head><body>
    <button onclick="print()" style="float:right;padding:8px 14px">Yazdır</button>
    <div class="ust"><div><h1>REAKTİF BETON</h1><div>Sevk irsaliyesi (iç kullanım / ön çıktı)</div></div><div><b>İrsaliye no:</b> ${esc(o.x.irsaliye||"—")}<br><b>Sevk tarihi:</b> ${esc(fmtD(o.x.tarih))}<br><b>Sipariş:</b> ${esc(o.s._id)}${o.s.ikn?`<br><b>İKN:</b> ${esc(o.s.ikn)}`:""}</div></div>
    <div class="kut"><b>Alıcı:</b> ${esc(c.unvan||"—")}${c.il?` · ${esc(c.il)}${c.ilce?" / "+esc(c.ilce):""}`:""}<br><b>İş:</b> ${esc(o.s.baslik||"")}${o.x.arac?`<br><b>Araç / plaka:</b> ${esc(o.x.arac)}`:""}</div>
    <table><thead><tr><th>#</th><th>Malın cinsi</th><th class="num">Miktar</th><th>Birim</th></tr></thead><tbody>${K.map((k,i)=>{ const kk=(o.s.kalemler||[])[k.i]||{}; return `<tr><td>${i+1}</td><td>${esc(kk.urun||"")}</td><td class="num">${sayi(k.miktar)}</td><td>${esc(kk.birim||"adet")}</td></tr>`; }).join("")}
    <tr><td></td><td><b>Toplam</b></td><td class="num"><b>${sayi(K.reduce((a,k)=>a+(Number(k.miktar)||0),0))}</b></td><td></td></tr></tbody></table>
    ${o.x.not?`<p><b>Not:</b> ${esc(o.x.not)}</p>`:""}
    <div class="imza"><div>Teslim eden</div><div>Taşıyan</div><div>Teslim alan</div></div>
    <p style="margin-top:30px;font-size:11px;color:#555">Bu belge ReaktifTakip'ten oluşturulmuştur. Resmî e-irsaliye yerine geçmez.</p></body></html>`);
  w.document.close();
}

/* ---------- QR etiket ---------- */
let qrYuk=null;
function qrKutuphane(){ if(window.qrcode) return Promise.resolve(true); if(qrYuk) return qrYuk;
  qrYuk=new Promise(res=>{ const s=document.createElement("script"); s.src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"; s.onload=()=>res(!!window.qrcode); s.onerror=()=>res(false); document.head.appendChild(s); }); return qrYuk; }
function qrSvg(metin){ try{ const q=window.qrcode(0,"M"); q.addData(metin); q.make(); return q.createSvgTag({cellSize:3, margin:2, scalable:true}); }catch(_){ return ""; } }
const fisLink = id => location.origin+location.pathname+"#fis-"+id;
function qrEkrani(){
  const [b,e]=UR().donemAraligi(); const L=UR().fisler().filter(f=>f.tarih>=b&&f.tarih<=e&&(!UR().U.hat||f.hat===UR().U.hat)).sort((x,y)=>y.tarih.localeCompare(x.tarih));
  const satir=[]; for(const f of L) (f.satirlar||[]).forEach((r,i)=>satir.push({f,r,i}));
  window.__qrS=satir;
  return `<div class="filters">${UR().donemFiltre()}<span class="spacer"></span><button class="btn primary" id="qrbas">🖨️ Seçilenlerin etiketini yazdır</button></div>
    <div class="notice info small">Her etikette ürün, adet, tarih, hat, fiş ve proje bilgisi ile QR kod bulunur. QR telefonla okutulunca uygulamada ilgili fiş açılır (giriş yapmış kullanıcılar için). Etiketler A4'e 3 sütun basılır.</div>
    <div class="tablewrap"><table><thead><tr><th class="nosort"><input type="checkbox" id="qrhep" checked aria-label="Hepsini seç"></th><th class="nosort">Tarih</th><th class="nosort">Ürün</th><th class="nosort num">Adet</th><th class="nosort">Hat / fiş</th><th class="nosort">Proje</th></tr></thead><tbody>${satir.map((x,i)=>`<tr><td><input type="checkbox" data-qr="${i}" checked aria-label="Etikete ekle"></td><td>${fmtD(x.f.tarih)}</td><td>${esc(x.r.ad||"")} <span class="small muted">${esc(UR().fisAlanlar().map(a=>(x.r.alanlar||{})[a.k]).filter(Boolean).join(" · "))}</span></td><td class="num">${sayi(x.r.adet)}</td><td class="small">${esc(x.f.hat||"")}${x.f.fisNo?" · "+esc(x.f.fisNo):""}</td><td class="small">${esc(x.r.siparis||"")}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Bu dönemde fiş yok.</td></tr>`}</tbody></table></div>`;
}
async function qrYazdir(){
  const S=$$("[data-qr]").filter(c=>c.checked).map(c=>window.__qrS[Number(c.dataset.qr)]); if(!S.length){ toast("Etiket için satır seçin."); return; }
  const ok=await qrKutuphane();
  const w=window.open("","_blank"); if(!w){ toast("Açılır pencere engellendi."); return; }
  const AL=UR().fisAlanlar();
  w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Üretim etiketleri</title><style>body{font:12px Arial,sans-serif;margin:8mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.l{border:1px solid #999;border-radius:2mm;padding:3mm;display:flex;gap:3mm;align-items:center;break-inside:avoid;height:34mm;box-sizing:border-box}.l svg{width:28mm;height:28mm;flex:none}.t b{font-size:13px}button{margin-bottom:6mm;padding:6px 12px}@media print{button{display:none}}</style></head><body><button onclick="print()">Yazdır</button>
    ${ok?"":"<p>QR kütüphanesi yüklenemedi; etiketler QR olmadan basılıyor.</p>"}<div class="g">${S.map(x=>`<div class="l">${ok?qrSvg(fisLink(x.f._id)):""}<div class="t"><b>${esc(x.r.ad||"")}</b><br>${esc(AL.map(a=>(x.r.alanlar||{})[a.k]).filter(Boolean).join(" · "))}<br><b>${sayi(x.r.adet)}</b> ${esc(x.r.birim||"adet")}<br>${esc(fmtD(x.f.tarih))} · ${esc(x.f.hat||"")}${x.f.fisNo?" · fiş "+esc(x.f.fisNo):""}${x.r.siparis?`<br>Proje: ${esc(x.r.siparis)}`:""}</div></div>`).join("")}</div></body></html>`);
  w.document.close();
}
function bindStok(){
  const q=$("#s2q"); if(q) q.oninput=()=>{ S2.q=q.value; clearTimeout(q._t); q._t=setTimeout(render,250); };
  if($("#s2s")) $("#s2s").onchange=e=>{ S2.sadece=e.target.value; render(); };
  if($("#s2sd")) $("#s2sd").onchange=e=>{ S2.sevkD=e.target.value; render(); };
  $$("[data-s2u]").forEach(tr=>tr.onclick=e=>{ if(e.target.closest("input")) return; stokDetay(tr.dataset.s2u); });
  $$("[data-s2min]").forEach(inp=>inp.onchange=async()=>{ const v=inp.value; try{ await updDoc("urun/"+inp.dataset.s2min,{minStok:v===""?null:Number(v)}); toast("Minimum stok kaydedildi"); }catch(e){ toast(writeErr(e)); } });
  $$("[data-s2sip]").forEach(a=>a.onclick=e=>{ e.preventDefault(); openSiparis(a.dataset.s2sip); });
  const L=S2.tab==="sevk"?(()=>{ let x=tumSevk(); if(S2.sevkD==="acik") x=x.filter(o=>o.x.durum!=="Yapıldı"); else if(S2.sevkD==="yapildi") x=x.filter(o=>o.x.durum==="Yapıldı"); return x; })():[];
  $$("[data-s2irs]").forEach(b=>b.onclick=()=>irsaliye(L[Number(b.dataset.s2irs)]));
  if($("#s2yeni")) $("#s2yeni").onclick=()=>hareketForm(null);
  $$("[data-s2del]").forEach(a=>a.onclick=async e=>{ e.preventDefault(); if(!(await confirmDlg("Bu stok hareketi silinsin mi?","Sil"))) return; try{ await updDoc("stokHareket/"+a.dataset.s2del,{sil:true,silen:myId,silZaman:nowStr()}); toast("Silindi"); }catch(err){ toast(writeErr(err)); } });
  if(S2.tab==="qr"){ UR().bindDonem(); if($("#qrhep")) $("#qrhep").onchange=e=>$$("[data-qr]").forEach(c=>c.checked=e.target.checked); if($("#qrbas")) $("#qrbas").onclick=qrYazdir; }
}

/* ================= Panel sekmeleri ================= */
function hiz(sid, i, gun){ // son N iş günü ortalaması (bağlı onaylı üretim)
  const t=todayStr(); let d=addDays(t,-1), n=0, top=0; const m=new Map();
  for(const f of UR().fisler()) for(const r of f.satirlar||[]) if(r.siparis===sid&&Number(r.kalem)===i) m.set(f.tarih,(m.get(f.tarih)||0)+(Number(r.adet)||0));
  while(n<gun){ if(UR().hedefGunu(d)){ top+=m.get(d)||0; n++; } d=addDays(d,-1); }
  return top/gun;
}
function isGunSay(b,e){ let n=0; for(let d=b; d<=e; d=addDays(d,1)){ if(UR().hedefGunu(d)) n++; if(n>3000) break; } return n; }
function terminRiski(){
  const t=todayStr(); const X=[];
  for(const s of SIPARIS.values()){ if(s.sil||s.iptal||!sipAcik(s)) continue;
    for(const k of sipKalem(s)){ if(k.kalanUretim<=0||!k.M) continue;
      const h=hiz(s._id,k.i,10); const hedef=((s.hedefler||[]).find(x=>x.i===k.i)||{}).gunluk||null;
      const kalanGun=s.termin?(s.termin<t?0:isGunSay(t,s.termin)):null; const gerek=kalanGun?k.kalanUretim/kalanGun:null;
      const tahmin=h>0?UR().isGunuEkle(t,Math.ceil(k.kalanUretim/h)):null;
      const risk=!s.termin?"Termin yok":s.termin<t?"Gecikti":!h?(kalanGun<=10?"Yüksek":"Başlamadı"):tahmin>s.termin?"Yüksek":gerek>h*0.9?"Orta":"Düşük";
      X.push({s,k,h,hedef,kalanGun,gerek,tahmin,risk}); } }
  const sira={"Gecikti":0,"Yüksek":1,"Orta":2,"Başlamadı":3,"Düşük":4,"Termin yok":5};
  X.sort((a,b)=>sira[a.risk]-sira[b.risk]||(a.s.termin||"9").localeCompare(b.s.termin||"9"));
  const renk={"Gecikti":"bad","Yüksek":"bad","Orta":"plan","Başlamadı":"plan","Düşük":"ok","Termin yok":"gecmis"};
  const say=k=>X.filter(x=>x.risk===k).length;
  return `<div class="kpis">${tile("Gecikmiş kalem",String(say("Gecikti")),null,say("Gecikti")?"warnk":"")}${tile("Yüksek risk",String(say("Yüksek")),null,say("Yüksek")?"warnk":"")}${tile("Orta risk",String(say("Orta")))}${tile("Üretimi başlamamış",String(say("Başlamadı")))}${tile("Yolunda",String(say("Düşük")))}</div>
    <div class="notice info small">Açık siparişlerin üretimi bitmemiş kalemleri. <b>Hız</b>: son 10 iş gününde bu kaleme bağlanan günlük ortalama üretim. <b>Gereken</b>: kalan adedin termine kadarki iş günlerine bölümü. Tahmini bitiş termini aşarsa “Yüksek”, gereken hız mevcut hıza yakınsa “Orta” risk. Hız yalnız projeye bağlı fişlerden hesaplanır.</div>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Risk</th><th class="nosort">Sipariş</th><th class="nosort">Kalem</th><th class="nosort num">Kalan / sipariş</th><th class="nosort">Termin</th><th class="nosort num">Kalan iş günü</th><th class="nosort num">Gereken / gün</th><th class="nosort num">Hız / gün</th><th class="nosort num">Hedef / gün</th><th class="nosort">Tahmini bitiş</th></tr></thead><tbody>${X.map(x=>`<tr class="click" data-u2sip="${esc(x.s._id)}"><td><span class="tag ${renk[x.risk]}">${esc(x.risk)}</span></td><td class="small"><b>${esc(x.s._id)}</b> ${esc(x.s.baslik||"")}</td><td>${esc(x.k.urun)}</td><td class="num"><b>${sayi(x.k.kalanUretim)}</b> / ${sayi(x.k.M)}</td><td>${x.s.termin?fmtD(x.s.termin):"—"}</td><td class="num">${x.kalanGun??"—"}</td><td class="num">${x.gerek!=null?UR().ond(x.gerek,0):"—"}</td><td class="num">${UR().ond(x.h,0)}</td><td class="num">${x.hedef?sayi(x.hedef):"—"}</td><td>${x.tahmin?fmtD(x.tahmin):'<span class="muted">üretim yok</span>'}</td></tr>`).join("")||`<tr><td colspan="10" class="muted">Açık üretimi olan sipariş kalemi yok.</td></tr>`}</tbody></table></div>`;
}
function fireSekme(L){
  const {R}=UR().aileRenk(); const tip=new Map(), ned=new Map(); let A=0, F=0; const X=[];
  for(const f of L) for(const r of f.satirlar||[]){ const a=Number(r.adet)||0, fi=Number(r.fire)||0; A+=a; F+=fi; const t=UR().tipOf(r); const o=tip.get(t)||{a:0,f:0}; o.a+=a; o.f+=fi; tip.set(t,o); if(fi){ ned.set(r.fireNeden||"Diğer",(ned.get(r.fireNeden||"Diğer")||0)+fi); X.push({f,r}); } }
  const oran=(f,a)=>a+f?(f/(a+f)*100).toLocaleString("tr",{maximumFractionDigits:1})+"%":"—";
  const NP=[...ned.entries()].sort((a,b)=>b[1]-a[1]); let kum=0;
  const pareto=F?`<div class="card" style="margin-bottom:12px"><h3>Hata Pareto'su <span class="small muted">· fireyi en çok hangi neden doğuruyor</span></h3><div class="uvwrap">${UR().svgYatay(NP.map(([n,v])=>{ kum+=v; return {ad:n, vals:[v], tt:`<b>${esc(n)}</b><div>${sayi(v)} adet · %${Math.round(v/F*100)}</div><div>Birikimli %${Math.round(kum/F*100)}</div>`}; }),["var(--us2)"],{aria:"Fire nedenleri Pareto", fmt:v=>sayi(v)+" adet"})}</div>
    <p class="small muted" style="margin:6px 0 0">${(()=>{ let k=0, n=0; for(const [,v] of NP){ k+=v; n++; if(k/F>=0.8) break; } return `Fire'nin %80'i ${n} nedenden geliyor: ${NP.slice(0,n).map(x=>esc(x[0])).join(", ")}.`; })()}</p></div>`:"";
  return `<div class="kpis">${tile("Sağlam üretim",sayi(A))}${tile("Fire / hatalı",sayi(F),null,F?"warnk":"")}${tile("Fire oranı",oran(F,A))}${tile("İlk seferde doğru",A+F?(A/(A+F)*100).toLocaleString("tr",{maximumFractionDigits:1})+"%":"—")}</div>${pareto}
    ${!F?`<div class="notice info small">Bu dönemde fire girilmemiş. Fiş formunda her ürün satırına <b>Fire / hatalı adet</b> ve <b>Fire nedeni</b> girilebilir; buradaki rapor o kayıtlardan oluşur.</div>`:""}
    <div class="cols2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px">
      <div class="card"><h3>Ürün tipine göre fire</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Tip</th><th class="nosort num">Sağlam</th><th class="nosort num">Fire</th><th class="nosort num">Oran</th></tr></thead><tbody>${[...tip.entries()].sort((a,b)=>b[1].f-a[1].f||b[1].a-a[1].a).map(([t,o])=>`<tr><td><i class="usw" style="background:${R.get(t)||"var(--us0)"}"></i>${esc(t)}</td><td class="num">${sayi(o.a)}</td><td class="num">${o.f?`<b>${sayi(o.f)}</b>`:""}</td><td class="num">${oran(o.f,o.a)}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="card"><h3>Nedene göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Neden</th><th class="nosort num">Adet</th><th class="nosort num">Pay</th></tr></thead><tbody>${[...ned.entries()].sort((a,b)=>b[1]-a[1]).map(([n,v])=>`<tr><td>${esc(n)}</td><td class="num"><b>${sayi(v)}</b></td><td class="num">${yuzde(v,F)}</td></tr>`).join("")||`<tr><td colspan="3" class="muted">Fire yok.</td></tr>`}</tbody></table></div></div></div>
    ${X.length?`<div class="card" style="margin-top:12px"><h3>Fire kayıtları</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Ürün</th><th class="nosort num">Fire</th><th class="nosort">Neden</th><th class="nosort">Hat / fiş</th></tr></thead><tbody>${X.sort((a,b)=>b.f.tarih.localeCompare(a.f.tarih)).map(x=>`<tr class="click" data-u2fis="${esc(x.f._id)}"><td>${fmtD(x.f.tarih)}</td><td>${esc(x.r.ad)}</td><td class="num"><b>${sayi(x.r.fire)}</b> <span class="small muted">/ ${sayi(x.r.adet)} sağlam</span></td><td>${esc(x.r.fireNeden||"")}</td><td class="small">${esc(x.f.hat||"")}${x.f.fisNo?" · "+esc(x.f.fisNo):""}</td></tr>`).join("")}</tbody></table></div></div>`:""}`;
}
function kisiler(f){ return uniq(String([f.ustabasi,f.ekip].filter(Boolean).join(",")).split(/[,;\/]+|\s+ve\s+/).map(x=>x.trim()).filter(x=>x.length>1)); }
function ekipSekme(L){
  const m=new Map(); const anahtar=ad=>trLow(ad.split(/\s+/)[0]);
  for(const f of L){ const K=kisiler(f); const a=UR().fisAdet(f); for(const ad of K){ const k=anahtar(ad); const o=m.get(k)||{adlar:new Map(), gun:new Set(), fis:0, adet:0, pay:0, hat:new Map()}; o.adlar.set(ad,(o.adlar.get(ad)||0)+1); o.gun.add(f.tarih); o.fis++; o.adet+=a; o.pay+=K.length?a/K.length:0; o.hat.set(f.hat||"—",(o.hat.get(f.hat||"—")||0)+1); m.set(k,o); } }
  const X=[...m.values()].map(o=>({...o, ad:[...o.adlar.entries()].sort((a,b)=>b[0].length-a[0].length||b[1]-a[1])[0][0], hatlar:[...o.hat.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).join(", ")})).sort((a,b)=>b.gun.size-a.gun.size||b.pay-a.pay);
  const [b,e]=UR().donemAraligi(); const son=e>todayStr()?todayStr():e; const isg=isGunSay(b,son);
  return `<div class="notice info small">Fişlerdeki ustabaşı ve söküm elemanı adlarından çıkarılır. Aynı ilk ada sahip kişiler (ör. “Mesut” ve “Mesut Yılmaz”) birleştirilir. <b>Kişi başı pay</b>: o kişinin çalıştığı fişlerin adedinin, fişteki kişi sayısına bölünüp toplanmasıdır; yaklaşık bir göstergedir. Dönemde ${isg} iş günü var.</div>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Kişi</th><th class="nosort num">Çalıştığı gün</th><th class="nosort num">Devam</th><th class="nosort num">Fiş</th><th class="nosort">Hat</th><th class="nosort num">Katıldığı üretim</th><th class="nosort num">Kişi başı pay</th><th class="nosort num">Günlük pay ort.</th></tr></thead><tbody>${X.map(o=>`<tr><td><b>${esc(o.ad)}</b>${o.adlar.size>1?`<div class="small muted">${esc([...o.adlar.keys()].join(", "))}</div>`:""}</td><td class="num">${o.gun.size}</td><td class="num">${isg?yuzde(o.gun.size,isg):"—"}</td><td class="num">${o.fis}</td><td class="small">${esc(o.hatlar)}</td><td class="num">${sayi(o.adet)}</td><td class="num"><b>${sayi(Math.round(o.pay))}</b></td><td class="num">${sayi(Math.round(o.pay/o.gun.size))}</td></tr>`).join("")||`<tr><td colspan="8" class="muted">Bu dönemde fişlerde ekip adı yok.</td></tr>`}</tbody></table></div>`;
}
function maliyet(id){ const M=URUNMALI.get("maliyet"); const x=M&&M.f?M.f[id]:null; if(!x) return null; const t=(Number(x.hammadde)||0)+(Number(x.iscilik)||0)+(Number(x.diger)||0); return t>0?{...x,t}:null; }
function karlilikSekme(L, dp){
  if(!UR().mali()) return `<div class="notice warn">Kârlılık yalnız mali bilgi yetkisi olanlara görünür.</div>`;
  const P=new Map(), Ur=new Map(); let G=0, C=0, eks=0;
  for(const f of L) for(const r of f.satirlar||[]){ const a=Number(r.adet)||0; const x=UR().satirFiyat(r,dp); const mc=maliyet(r.urun);
    const gel=x.f!=null?x.f*a:null, mal=mc?mc.t*a:null; if(gel==null||mal==null){ eks+=a; }
    for(const [m,k] of [[P,r.siparis||""],[Ur,r.urun||r.ad]]){ const o=m.get(k)||{a:0,g:0,c:0,eks:0,ad:r.ad}; o.a+=a; if(gel!=null&&mal!=null){ o.g+=gel; o.c+=mal; } else o.eks+=a; m.set(k,o); }
    if(gel!=null&&mal!=null){ G+=gel; C+=mal; } }
  const satir=(ad,o)=>`<td class="num">${sayi(o.a)}</td><td class="num">${tl0(o.g)}</td><td class="num">${tl0(o.c)}</td><td class="num"><b>${tl0(o.g-o.c)}</b></td><td class="num">${o.g?`<span class="${o.g-o.c<0?"udlt dn":"udlt up"}">%${Math.round((o.g-o.c)/o.g*100)}</span>`:"—"}</td><td class="num">${o.eks?`<span class="tag warn">${sayi(o.eks)} adet hesap dışı</span>`:""}</td>`;
  const ed=canEd("urun"); const ul=[...URUN.values()].filter(u=>!u.sil).sort((a,b)=>uAd(a).localeCompare(uAd(b),"tr"));
  return `<div class="kpis">${tile("Gelir (hesaplanan)",tl0(G))}${tile("Maliyet",tl0(C))}${tile("Brüt kâr",tl0(G-C))}${tile("Marj",G?"%"+Math.round((G-C)/G*100):"—")}${eks?tile("Hesap dışı adet",sayi(eks),null,"warnk"):""}</div>
    <div class="notice info small">Gelir: satırın proje fiyatı, yoksa liste fiyatı (KDV hariç). Maliyet: aşağıda ürün başına girilen birim maliyet (hammadde + işçilik + diğer). Fiyatı veya maliyeti olmayan satırlar “hesap dışı” sayılır.</div>
    <div class="card"><h3>Projelere göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Proje</th><th class="nosort num">Adet</th><th class="nosort num">Gelir</th><th class="nosort num">Maliyet</th><th class="nosort num">Kâr</th><th class="nosort num">Marj</th><th class="nosort"></th></tr></thead><tbody>${[...P.entries()].sort((a,b)=>(b[1].g-b[1].c)-(a[1].g-a[1].c)).map(([k,o])=>`<tr><td>${k?`<b>${esc(k)}</b> ${esc((SIPARIS.get(k)||{}).baslik||"")}`:'<span class="muted">Projesiz (liste fiyatı)</span>'}</td>${satir(k,o)}</tr>`).join("")}</tbody></table></div></div>
    <div class="card"><h3>Ürünlere göre</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Ürün</th><th class="nosort num">Adet</th><th class="nosort num">Gelir</th><th class="nosort num">Maliyet</th><th class="nosort num">Kâr</th><th class="nosort num">Marj</th><th class="nosort"></th></tr></thead><tbody>${[...Ur.entries()].sort((a,b)=>(b[1].g-b[1].c)-(a[1].g-a[1].c)).map(([k,o])=>`<tr><td>${esc(uAd(URUN.get(k))||o.ad)}</td>${satir(k,o)}</tr>`).join("")}</tbody></table></div></div>
    <div class="card"><h3>Ürün birim maliyetleri <span class="small muted">(₺/adet, KDV hariç)</span></h3><div class="tablewrap"><table class="u2mal"><thead><tr><th class="nosort">Ürün</th><th class="nosort">Hammadde</th><th class="nosort">İşçilik</th><th class="nosort">Diğer (enerji, nakliye…)</th><th class="nosort num">Toplam</th><th class="nosort num">Liste fiyatı</th></tr></thead><tbody>${ul.map(u=>{ const M=(URUNMALI.get("maliyet")||{}).f||{}; const x=M[u._id]||{}; const inp=k=>`<input type="number" min="0" step="0.01" data-u2m="${esc(u._id)}|${k}" value="${x[k]??""}" style="width:100px" ${ed?"":"disabled"}>`; const mc=maliyet(u._id);
      return `<tr><td>${esc(uAd(u))}</td><td>${inp("hammadde")}</td><td>${inp("iscilik")}</td><td>${inp("diger")}</td><td class="num">${mc?tl(mc.t):"—"}</td><td class="num">${UR().listeFiyat(u._id)!=null?tl(UR().listeFiyat(u._id)):"—"}</td></tr>`; }).join("")}</tbody></table></div>${ed?`<button class="btn primary" id="u2mk" style="margin-top:8px">Maliyetleri kaydet</button>`:""}</div>`;
}
function durusAnaliz(L){
  const H=new Map(); const nedenler=new Set(); let cal=0, net=0, n=0;
  for(const f of L){ const w=mondayOf(f.tarih); const o=H.get(w)||{}; for(const d of f.duruslar||[]){ const k=d.neden||"—"; nedenler.add(k); o[k]=(o[k]||0)+UR().dkOf(d.bas,d.bit); } H.set(w,o);
    if(f.calisma&&f.calisma.bas&&f.calisma.bit){ const c=UR().dkOf(f.calisma.bas,f.calisma.bit); cal+=c; net+=Math.max(0,c-UR().fisDurus(f)); n++; } }
  const keys=[...nedenler]; const renk=k=>`var(--us${(keys.indexOf(k)%8)+1})`;
  const cols=[...H.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([w,v])=>({k:null, lab:fmtD(w).slice(0,5), v, tt:`<b>${fmtD(w)} haftası</b>`+Object.entries(v).filter(([,x])=>x).map(([k,x])=>`<div><i style="background:${renk(k)}"></i>${esc(k)}: <b>${UR().fmtDk(x)}</b></div>`).join("")}));
  const top=cols.reduce((a,c)=>a+Object.values(c.v).reduce((x,y)=>x+y,0),0);
  return `<div class="card"><h3>Duruş analizi</h3><div class="kpis">${tile("Toplam duruş",UR().fmtDk(top))}${n?tile("Kullanılabilirlik",yuzde(net,cal)+` <span class="small muted">(${n} fiş)</span>`):tile("Kullanılabilirlik","—")}${tile("Duruş nedeni",String(keys.length))}</div>
    ${top?`${UR().efsane(keys.map(k=>[k,renk(k)]))}<div class="uvwrap">${UR().svgYigin(cols, keys, renk, {aria:"Haftalara göre duruş süresi", h:200, fmt:v=>Math.round(v)+" dk"})}</div>`:'<p class="small muted">Bu dönemde saatli duruş kaydı yok.</p>'}
    <p class="small muted" style="margin:6px 0 0">Kullanılabilirlik = (çalışma süresi − duruş) ÷ çalışma süresi; yalnız çalışma saati girilmiş fişlerden.</p></div>`;
}
window.UR2 = { terminRiski, fireSekme, ekipSekme, karlilikSekme, durusAnaliz,
  bind(){ $$("[data-u2sip]").forEach(tr=>tr.onclick=()=>openSiparis(tr.dataset.u2sip)); $$("[data-u2fis]").forEach(tr=>tr.onclick=()=>UR().openFis(tr.dataset.u2fis));
    if($("#u2mk")) $("#u2mk").onclick=async()=>{ const cur={...((URUNMALI.get("maliyet")||{}).f||{})}; $$("[data-u2m]").forEach(i=>{ const [id,k]=i.dataset.u2m.split("|"); const o={...(cur[id]||{})}; o[k]=i.value===""?null:Number(i.value); cur[id]=o; });
      try{ await putDoc("urunMali/maliyet",{f:cur, zaman:nowStr(), yazan:myId}); toast("Maliyetler kaydedildi"); }catch(e){ toast(writeErr(e)); } }; } };


/* ================= Kalıp planlama ================= */
const KP={tab:"plan"};
function kaliplar(){ const a=URUNAYAR.get("kalip"); return ((a&&a.kaliplar)||[]).filter(k=>!k.sil); }
async function kalipYaz(L){ await putDoc("urunAyar/kalip",{kaliplar:L, zaman:nowStr(), yazan:myId}); }
function kalipPlan(){
  const K=kaliplar().filter(k=>k.aktif!==false&&Number(k.goz)>0&&Number(k.dokum)>0).map(k=>({...k, cap:Number(k.goz)*Number(k.dokum), bos:todayStr(), isler:[]}));
  const isler=[]; const kalipsiz=[];
  for(const s of SIPARIS.values()){ if(s.sil||s.iptal||!sipAcik(s)) continue;
    for(const k of sipKalem(s)){ if(k.kalanUretim<=0) continue; const uid=kalemUrunId(s,k.i); const x={s,k,uid,u:uid&&URUN.get(uid)}; if(!uid||!K.some(m=>(m.urunler||[]).includes(uid))) kalipsiz.push(x); else isler.push(x); } }
  isler.sort((a,b)=>(a.s.termin||"9999").localeCompare(b.s.termin||"9999")||a.s._id.localeCompare(b.s._id));
  const ilkIsGunu=d=>{ let x=d; while(!UR().hedefGunu(x)) x=addDays(x,1); return x; };
  for(const x of isler){ const C=K.filter(m=>(m.urunler||[]).includes(x.uid));
    let en=null; for(const m of C){ const bas=ilkIsGunu(m.bos); const gun=Math.ceil(x.k.kalanUretim/m.cap); const bit=UR().isGunuEkle(bas, gun-1); if(!en||bit<en.bit) en={m,bas,bit,gun}; }
    x.m=en.m; x.bas=en.bas; x.bit=en.bit; x.gun=en.gun; x.gecikir=!!(x.s.termin&&x.bit>x.s.termin); en.m.isler.push(x); en.m.bos=addDays(en.bit,1); }
  return {K, isler, kalipsiz};
}
function gantt(K){
  const t=todayStr(); const son=K.reduce((m,k)=>k.isler.reduce((a,x)=>x.bit>a?x.bit:a,m),addDays(t,14)); const n=Math.min(120,Math.round((parseD(son)-parseD(t))/864e5)+2);
  const lw=170, W=Math.max(UR().U?900:900, lw+n*14), rh=30, H=24+K.length*rh+6; const x=d=>lw+Math.round((parseD(d)-parseD(t))/864e5)*((W-lw)/n);
  const renkler=new Map(); let ri=0; const rk=id=>{ if(!renkler.has(id)) renkler.set(id,`var(--us${(ri++%8)+1})`); return renkler.get(id); };
  let s=`<svg class="uvsvg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Kalıp planı">`;
  for(let i=0;i<n;i+=7){ const d=addDays(t,i); s+=`<line x1="${x(d)}" x2="${x(d)}" y1="18" y2="${H}" class="gl"/><text x="${x(d)+3}" y="12" class="ax">${fmtD(d).slice(0,5)}</text>`; }
  K.forEach((k,i)=>{ const y=24+i*rh; s+=`<text x="${lw-8}" y="${y+18}" class="ax lab" text-anchor="end">${esc(k.ad.slice(0,24))}</text>`;
    for(const j of k.isler){ const x1=x(j.bas), x2=x(addDays(j.bit,1)); s+=`<rect x="${x1}" y="${y+4}" width="${Math.max(3,x2-x1-2)}" height="${rh-10}" rx="4" fill="${rk(j.s._id)}" opacity=".9"/>${x2-x1>60?`<text x="${x1+5}" y="${y+18}" font-size="11" fill="#fff">${esc(j.s._id.slice(-3))} ${esc(sayi(j.k.kalanUretim))}</text>`:""}<rect x="${x1}" y="${y}" width="${Math.max(3,x2-x1)}" height="${rh}" class="hit" data-tt="${esc(`<b>${j.s._id}</b> ${j.s.baslik||""}<div>${j.k.urun}: ${sayi(j.k.kalanUretim)} adet</div><div>${fmtD(j.bas)} – ${fmtD(j.bit)} (${j.gun} iş günü)</div><div>Termin: ${j.s.termin?fmtD(j.s.termin):"—"}${j.gecikir?" · gecikir":""}</div>`)}"/>`;
      if(j.s.termin){ const xt=x(addDays(j.s.termin,1)); if(xt>lw&&xt<W) s+=`<line x1="${xt}" x2="${xt}" y1="${y+2}" y2="${y+rh-2}" stroke="${j.gecikir?"#c62828":"var(--ink)"}" stroke-width="2"/>`; } } });
  return s+"</svg>";
}
function renderKalip(){
  const ed=canEd("urun");
  const head=`<div class="tabs">${[["plan","Kalıp planı"],["liste","Kalıplar"]].map(([k,l])=>`<a href="#" data-kpt="${k}" class="${KP.tab===k?"on":""}">${l}</a>`).join("")}</div>`;
  let body="";
  if(KP.tab==="liste"){
    const L=kaliplar();
    body=`<div class="filters"><span class="small muted">Her kalıbın hangi ürünleri döktüğü, göz sayısı (bir dökümde kaç adet) ve günde kaç döküm yapıldığı.</span><span class="spacer"></span>${ed?`<button class="btn primary" id="kpyeni">+ Kalıp ekle</button>`:""}</div>
      <div class="tablewrap"><table><thead><tr><th class="nosort">Kalıp</th><th class="nosort">Hat</th><th class="nosort">Ürünler</th><th class="nosort num">Göz</th><th class="nosort num">Günlük döküm</th><th class="nosort num">Günlük kapasite</th><th class="nosort">Durum</th></tr></thead><tbody>${L.map(k=>`<tr class="click" data-kp="${esc(k.id)}"><td><b>${esc(k.ad)}</b></td><td>${esc(k.hat||"")}</td><td class="small">${(k.urunler||[]).map(id=>esc(uAd(URUN.get(id)))).join("<br>")}</td><td class="num">${sayi(k.goz)}</td><td class="num">${sayi(k.dokum)}</td><td class="num"><b>${sayi(Number(k.goz)*Number(k.dokum))}</b> adet</td><td>${k.aktif===false?'<span class="tag gecmis">Pasif</span>':'<span class="tag ok">Aktif</span>'}</td></tr>`).join("")||`<tr><td colspan="7" class="muted">Henüz kalıp girilmemiş.</td></tr>`}</tbody></table></div>`;
  } else {
    const P=kalipPlan(); const gec=P.isler.filter(x=>x.gecikir).length;
    body=!kaliplar().length?`<div class="notice warn">Plan için önce <a href="#" data-kpt2="liste">Kalıplar</a> sekmesinden kalıpları girin: hangi ürünü döktüğü, göz sayısı ve günlük döküm sayısı.</div>`:
    `<div class="kpis">${tile("Planlanan iş",String(P.isler.length))}${tile("Termini aşacak",String(gec),null,gec?"warnk":"")}${tile("Kalıbı olmayan kalem",String(P.kalipsiz.length),null,P.kalipsiz.length?"warnk":"")}${tile("Aktif kalıp",String(P.K.length))}</div>
     <div class="notice info small">Açık siparişlerin üretilmemiş kalemleri, termin sırasıyla o ürünü döken ve en erken bitirecek kalıba yerleştirilir (pazartesi–cumartesi). Kapasite = göz × günlük döküm. Dikey çizgi termindir; kırmızıysa iş termini aşıyor.</div>
     <div class="card"><h3>Kalıp takvimi</h3><div class="uvwrap">${gantt(P.K)}</div></div>
     <div class="card"><h3>İş listesi</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Sipariş</th><th class="nosort">Kalem</th><th class="nosort num">Kalan</th><th class="nosort">Kalıp</th><th class="nosort">Başlangıç</th><th class="nosort">Bitiş</th><th class="nosort">Termin</th><th class="nosort">Durum</th></tr></thead><tbody>${P.isler.map(x=>`<tr class="click" data-u2sip="${esc(x.s._id)}"><td class="small"><b>${esc(x.s._id)}</b> ${esc(x.s.baslik||"")}</td><td>${esc(x.k.urun)}</td><td class="num">${sayi(x.k.kalanUretim)}</td><td>${esc(x.m.ad)}</td><td>${fmtD(x.bas)}</td><td>${fmtD(x.bit)}</td><td>${x.s.termin?fmtD(x.s.termin):"—"}</td><td>${x.gecikir?'<span class="tag bad">Gecikir</span>':'<span class="tag ok">Yetişir</span>'}</td></tr>`).join("")}</tbody></table></div></div>
     ${P.kalipsiz.length?`<div class="card"><h3>Kalıbı tanımlı olmayan kalemler</h3><p class="small muted">Sipariş kaleminde ürün seçili değil ya da bu ürünü döken kalıp girilmemiş.</p><div class="tablewrap"><table><thead><tr><th class="nosort">Sipariş</th><th class="nosort">Kalem</th><th class="nosort">Ürün</th><th class="nosort num">Kalan</th><th class="nosort">Termin</th></tr></thead><tbody>${P.kalipsiz.map(x=>`<tr class="click" data-u2sip="${esc(x.s._id)}"><td class="small"><b>${esc(x.s._id)}</b> ${esc(x.s.baslik||"")}</td><td>${esc(x.k.urun)}</td><td class="small">${x.u?esc(uAd(x.u)):'<span class="muted">eşleşmedi</span>'}</td><td class="num">${sayi(x.k.kalanUretim)}</td><td>${x.s.termin?fmtD(x.s.termin):"—"}</td></tr>`).join("")}</tbody></table></div></div>`:""}`;
  }
  showMain(head+body); UR().ttBagla();
  $$("[data-kpt],[data-kpt2]").forEach(a=>a.onclick=e=>{ e.preventDefault(); KP.tab=a.dataset.kpt||a.dataset.kpt2; render(); });
  $$("[data-u2sip]").forEach(tr=>tr.onclick=()=>openSiparis(tr.dataset.u2sip));
  if($("#kpyeni")) $("#kpyeni").onclick=()=>kalipForm(null);
  $$("[data-kp]").forEach(tr=>tr.onclick=()=>kalipForm(tr.dataset.kp));
}
function kalipForm(id){
  const ed=canEd("urun"); const L=kaliplar(); const k=L.find(x=>x.id===id)||{aktif:true, urunler:[], goz:1, dokum:1}; const dis=ed?"":"disabled";
  const U2=[...URUN.values()].filter(u=>!u.sil).sort((a,b)=>uAd(a).localeCompare(uAd(b),"tr")); const hatlar=((URUNAYAR.get("genel")||{}).hatlar)||["Reaktif hattı","Taş hattı"];
  openDrawer(id?"Kalıp · "+k.ad:"Yeni kalıp", `<div class="grid">
    <div class="f span2"><label>Kalıp adı <span class="req">*</span></label><input id="kp_ad" value="${esc(k.ad||"")}" placeholder="Ör. Ø680 kapak kalıbı 1" ${dis}></div>
    <div class="f"><label>Hat</label><select id="kp_hat" ${dis}><option value="">—</option>${hatlar.map(h=>`<option${k.hat===h?" selected":""}>${esc(h)}</option>`).join("")}</select></div>
    <div class="f"><label>Göz sayısı (bir dökümde adet)</label><input type="number" min="1" id="kp_goz" value="${esc(k.goz??1)}" ${dis}></div>
    <div class="f"><label>Günlük döküm sayısı</label><input type="number" min="0.1" step="0.1" id="kp_dok" value="${esc(k.dokum??1)}" ${dis}></div>
    <div class="f"><label>Durum</label><select id="kp_akt" ${dis}><option value="1">Aktif</option><option value="0"${k.aktif===false?" selected":""}>Pasif (bakımda / kullanılmıyor)</option></select></div>
    <div class="f span3"><label>Bu kalıpta dökülen ürünler</label><div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 10px">${U2.map(u=>`<label style="display:flex;gap:8px;align-items:center;padding:3px 0;font-weight:400"><input type="checkbox" data-kpu="${esc(u._id)}" ${(k.urunler||[]).includes(u._id)?"checked":""} ${dis}> ${esc(uAd(u))}</label>`).join("")}</div></div>
    <div class="f span3"><label>Not</label><input id="kp_not" value="${esc(k.not||"")}" ${dis}></div></div><div class="err" id="e_err"></div>`,
    `${ed?`<button class="btn primary" id="kp_k">Kaydet</button>`:""}<button class="btn" id="kp_v">Kapat</button><span class="spacer"></span>${ed&&id?`<button class="btn danger" id="kp_s">Sil</button>`:""}`);
  $("#kp_v").onclick=closeDrawer;
  if($("#kp_k")) $("#kp_k").onclick=async()=>{ const ad=$("#kp_ad").value.trim(); if(!ad){ $("#e_err").textContent="Kalıp adı girin."; return; }
    const o={...k, id:k.id||("k"+Date.now().toString(36)), ad, hat:$("#kp_hat").value||null, goz:Number($("#kp_goz").value)||1, dokum:Number($("#kp_dok").value)||1, aktif:$("#kp_akt").value==="1", urunler:$$("[data-kpu]").filter(c=>c.checked).map(c=>c.dataset.kpu), not:$("#kp_not").value.trim()||null};
    if(!o.urunler.length){ $("#e_err").textContent="En az bir ürün seçin."; return; }
    try{ const N=kaliplar().filter(x=>x.id!==o.id); N.push(o); await kalipYaz(N); toast("Kalıp kaydedildi"); closeDrawer(); }catch(e){ $("#e_err").textContent=writeErr(e); } };
  if($("#kp_s")) $("#kp_s").onclick=async()=>{ if(!(await confirmDlg("Kalıp silinsin mi?","Sil"))) return; try{ await kalipYaz(kaliplar().filter(x=>x.id!==id)); toast("Silindi"); closeDrawer(); }catch(e){ toast(writeErr(e)); } };
}

/* ================= Sefer planı ================= */
const SF={gun:7, kap:25};
function seferEkrani(){
  const t=todayStr(), bit=addDays(t,SF.gun-1); const {L:stk}=stokHesap(); const stokM=new Map(stk.map(o=>[o.id,o.stok]));
  const S=tumSevk().filter(o=>o.x.durum!=="Yapıldı"&&o.x.tarih&&o.x.tarih<=bit).sort((a,b)=>a.x.tarih.localeCompare(b.x.tarih));
  const eksikAg=new Set(); const ayrilan=new Map();
  const yuk=S.map(o=>{ const c=D.byKod.get(o.s.cari)||{}; let kg=0, eks=false; const K=(o.x.kalemler||[]).filter(k=>Number(k.miktar)>0).map(k=>{ const uid=kalemUrunId(o.s,k.i); const u=uid&&URUN.get(uid); const ag=u&&Number(u.agirlik)>0?Number(u.agirlik):null; if(!ag){ eks=true; if(uid) eksikAg.add(uid); } kg+=(ag||0)*Number(k.miktar);
      const once=ayrilan.get(uid)||0; const st=uid?(stokM.get(uid)||0)-once:0; if(uid) ayrilan.set(uid, once+Number(k.miktar)); return {k, uid, u, ag, hazir:uid?st>=Number(k.miktar):null}; });
    return {...o, c, kg, eks, K, hazir:K.every(x=>x.hazir)}; });
  const gunler=new Map(); for(const y of yuk){ const d=y.x.tarih<t?t:y.x.tarih; if(!gunler.has(d)) gunler.set(d,[]); gunler.get(d).push(y); }
  const kapKg=SF.kap*1000;
  const seferler=[...gunler.entries()].map(([d,L])=>{ const iller=new Map(); for(const y of L){ const k=y.c.il||"—"; if(!iller.has(k)) iller.set(k,[]); iller.get(k).push(y); }
    const tir=[]; for(const [il,Y] of iller){ let cur=null; for(const y of Y.sort((a,b)=>b.kg-a.kg)){ if(!cur||cur.kg+y.kg>kapKg){ cur={il, kg:0, Y:[]}; tir.push(cur); } cur.kg+=y.kg; cur.Y.push(y); } }
    return {d, tir, gecmis:L.some(y=>y.x.tarih<t)}; });
  const ed=canEd("urun");
  return `<div class="filters"><label>Önümüzdeki <select id="sfg">${[3,7,14,30].map(n=>`<option${SF.gun===n?" selected":""} value="${n}">${n} gün</option>`).join("")}</select></label><label>Araç kapasitesi <select id="sfk">${[10,15,20,25,27].map(n=>`<option${SF.kap===n?" selected":""} value="${n}">${n} ton</option>`).join("")}</select></label><span class="spacer"></span><button class="btn" id="sfyaz">🖨️ Sefer listesini yazdır</button></div>
    <div class="notice info small">Planlanan (yapılmamış) sevkiyatlar tarihe ve ile göre gruplanır; aynı ile gidenler araç kapasitesine göre tırlara bölünür. Ağırlık, ürün kartındaki <b>birim ağırlık (kg)</b> × adetten hesaplanır. “Hazır” sütunu stokta yeterli ürün olup olmadığını gösterir (önceki sevkiyatlar sırayla düşülerek). Tarihi geçmiş ama yapılmamış sevkiyatlar bugüne alınır.</div>
    ${eksikAg.size?`<div class="card"><h3>Ağırlığı girilmemiş ürünler</h3><div class="tablewrap"><table><thead><tr><th class="nosort">Ürün</th><th class="nosort">Birim ağırlık (kg)</th></tr></thead><tbody>${[...eksikAg].map(id=>`<tr><td>${esc(uAd(URUN.get(id)))}</td><td>${ed?`<input type="number" min="0" step="0.1" data-sfag="${esc(id)}" style="width:110px">`:"—"}</td></tr>`).join("")}</tbody></table></div></div>`:""}
    <div id="sfliste">${seferler.map(g=>`<div class="rgun"><h4>${esc(gunOf(g.d))} <span class="muted small">${fmtD(g.d)}</span><span class="tag info">${g.tir.length} sefer</span>${g.gecmis?'<span class="tag bad">gecikmiş sevkiyat var</span>':""}</h4>
      ${g.tir.map((tr,i)=>`<div class="rdur"><span class="n">${i+1}</span><div class="t"><b>${esc(tr.il)}</b> · ${(tr.kg/1000).toLocaleString("tr",{maximumFractionDigits:1})} ton <span class="small muted">(%${Math.round(tr.kg/kapKg*100)} dolu)</span>
        ${tr.Y.map(y=>`<div class="small" style="margin-top:3px"><a href="#" data-s2sip="${esc(y.s._id)}">${esc(y.s._id)}</a> ${esc(y.c.unvan||"")} — ${y.K.map(z=>`${esc(((y.s.kalemler||[])[z.k.i]||{}).urun||"?")} <b>${sayi(z.k.miktar)}</b>${z.hazir===false?' <span class="tag bad">stok yetmiyor</span>':z.hazir?' <span class="tag ok">hazır</span>':""}`).join(", ")}${y.eks?' <span class="tag warn">ağırlık eksik</span>':""}</div>`).join("")}</div></div>`).join("")}</div>`).join("")||`<div class="empty">Önümüzdeki ${SF.gun} gün için planlanmış sevkiyat yok. Sevkiyatlar siparişin içinden planlanır.</div>`}</div>`;
}
function bindSefer(){
  if($("#sfg")) $("#sfg").onchange=e=>{ SF.gun=Number(e.target.value); render(); };
  if($("#sfk")) $("#sfk").onchange=e=>{ SF.kap=Number(e.target.value); render(); };
  $$("[data-sfag]").forEach(i=>i.onchange=async()=>{ if(i.value==="") return; try{ await updDoc("urun/"+i.dataset.sfag,{agirlik:Number(i.value)}); toast("Ağırlık kaydedildi"); }catch(e){ toast(writeErr(e)); } });
  if($("#sfyaz")) $("#sfyaz").onclick=()=>{ const w=window.open("","_blank"); if(!w){ toast("Açılır pencere engellendi."); return; } w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Sefer listesi</title><style>body{font:13px Arial,sans-serif;margin:16mm}.rgun{border:1px solid #999;border-radius:6px;padding:8px 10px;margin-bottom:10px}.rdur{display:flex;gap:8px;padding:6px 0;border-top:1px solid #ddd}.n{font-weight:bold}.tag{border:1px solid #999;border-radius:8px;padding:0 5px;font-size:11px}a{color:#000;text-decoration:none}button{float:right}@media print{button{display:none}}</style></head><body><button onclick="print()">Yazdır</button><h2>REAKTİF BETON · Sefer listesi</h2>${$("#sfliste").innerHTML}</body></html>`); w.document.close(); };
}

/* ================= Hızlı fiş girişi (ustabaşı) ================= */
function renderHizli(){
  const t=todayStr(); const bug=UR().fisler().filter(f=>f.tarih===t); const tas=[...UFIS.values()].filter(f=>!f.sil&&f.taslak).length; const kuy=kuyruk().length;
  const benim=[...UFIS.values()].filter(f=>!f.sil&&(f.ekleyen===myId)).sort((a,b)=>(b.olusturma||"").localeCompare(a.olusturma||"")).slice(0,8);
  showMain(`<h2 style="margin:0 0 4px">Merhaba${myPersonel()?", "+esc(myPersonel().split(" ")[0]):""} 👋</h2><p class="muted" style="margin:0 0 14px">${fmtD(t)} ${esc(gunOf(t))} · bugün ${bug.length} fiş, ${sayi(bug.reduce((a,f)=>a+UR().fisAdet(f),0))} adet girildi.</p>
    ${kuy?`<div class="notice warn">İnternet yokken kaydedilen <b>${kuy}</b> fiş gönderilmeyi bekliyor. Bağlantı gelince kendiliğinden gönderilir. <button class="btn sm" id="u2gonder">Şimdi dene</button></div>`:""}
    <div class="u2tiles">
      ${canEd("fis")?`<button class="u2tile ana" id="u2foto"><span class="ic" aria-hidden="true">📷</span><b>Fişin fotoğrafını çek</b><span>Kâğıt fişi çek, bilgiler okunup forma dolsun</span></button>
      <button class="u2tile" id="u2elle"><span class="ic" aria-hidden="true">✍️</span><b>Elle fiş gir</b><span>Ürün, adet, ekip ve duruşları yaz</span></button>`:""}
      <a class="u2tile" href="#uretimfis" style="text-decoration:none"><span class="ic" aria-hidden="true">🧾</span><b>Tüm fişler</b><span>${tas?`${tas} taslak onay bekliyor`:"Liste, toplu fotoğraf yükleme"}</span></a>
      <a class="u2tile" href="#uretimpanel" style="text-decoration:none"><span class="ic" aria-hidden="true">📈</span><b>Üretim paneli</b><span>Günlük üretim ve hedefler</span></a>
    </div>
    <h3 class="u2sec">Son girdiğim fişler</h3>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Tarih</th><th class="nosort">Hat</th><th class="nosort num">Adet</th><th class="nosort">Ürünler</th><th class="nosort">Durum</th></tr></thead><tbody>${benim.map(f=>`<tr class="click" data-u2fis="${esc(f._id)}"><td>${fmtD(f.tarih)}</td><td>${esc(f.hat||"")}</td><td class="num"><b>${sayi(UR().fisAdet(f))}</b></td><td class="small">${(f.satirlar||[]).map(r=>esc(r.ad)+" "+sayi(r.adet)).join(" · ")}</td><td>${f.taslak?'<span class="tag plan">Taslak</span>':'<span class="tag ok">Kayıtlı</span>'}</td></tr>`).join("")||`<tr><td colspan="5" class="muted">Henüz fiş girmediniz.</td></tr>`}</tbody></table></div>`);
  if($("#u2foto")) $("#u2foto").onclick=()=>UR().fotoOku();
  if($("#u2elle")) $("#u2elle").onclick=()=>UR().openFis(null);
  if($("#u2gonder")) $("#u2gonder").onclick=()=>kuyrukGonder(true);
  $$("[data-u2fis]").forEach(tr=>tr.onclick=()=>UR().openFis(tr.dataset.u2fis));
}

/* ================= Çevrimdışı fiş kuyruğu ================= */
const KUY="rt_fis_kuyruk";
function kuyruk(){ try{ return JSON.parse(localStorage.getItem(KUY)||"[]"); }catch(_){ return []; } }
function kuyrukYaz(L){ try{ localStorage.setItem(KUY, JSON.stringify(L)); }catch(_){ } offGoster(); }
const off=document.createElement("div"); off.className="u2off"; off.setAttribute("role","status"); document.body.appendChild(off);
function offGoster(){ const n=kuyruk().length; const c=!navigator.onLine; off.textContent=c?`📴 İnternet yok${n?` · ${n} fiş gönderilmeyi bekliyor`:" · fişler cihazda saklanır"}`:n?`⏳ ${n} fiş gönderiliyor…`:""; off.classList.toggle("on", c||n>0); }
if(typeof window.putDoc==="function"){
  const asil=window.putDoc;
  window.putDoc=function(path, data){
    if(!navigator.onLine && /^uretimFis\//.test(path)){
      const L=kuyruk(); L.push({path, data, zaman:new Date().toISOString()}); kuyrukYaz(L);
      try{ UFIS.set(path.split("/")[1], {...data, _id:path.split("/")[1], _bekliyor:true}); render(); }catch(_){ }
      return Promise.resolve();
    }
    return asil.apply(this, arguments);
  };
  window.__putDocAsil=asil;
}
let gonderiyor=false;
async function kuyrukGonder(elle){
  if(gonderiyor||!navigator.onLine) { if(elle) toast("İnternet bağlantısı yok."); return; }
  const L=kuyruk(); if(!L.length) return; gonderiyor=true; offGoster(); let ok=0;
  const kalan=[];
  for(const x of L){ try{ await window.__putDocAsil(x.path, x.data); ok++; }catch(e){ kalan.push(x); } }
  kuyrukYaz(kalan); gonderiyor=false; if(ok) toast(`İnternetsizken girilen ${ok} fiş gönderildi`); if(kalan.length&&elle) toast(`${kalan.length} fiş gönderilemedi; sonra tekrar denenecek.`);
}
window.addEventListener("online",()=>{ offGoster(); setTimeout(()=>kuyrukGonder(false),1500); });
window.addEventListener("offline",offGoster);
setTimeout(()=>{ offGoster(); kuyrukGonder(false); },4000);

/* ================= Şirket özeti ================= */
const SO={donem:"ay"};
function soAralik(k){ const t=todayStr(); const y=+t.slice(0,4), m=+t.slice(5,7);
  const ay=(yy,mm)=>{ const d=new Date(Date.UTC(yy,mm-1,1)); const s=d.toISOString().slice(0,10); const e=new Date(Date.UTC(yy,mm,0)).toISOString().slice(0,10); return [s,e]; };
  if(k==="ay"){ const [a]=ay(y,m); const [pa,pe]=ay(m===1?y-1:y, m===1?12:m-1); return {b:a,e:t,pb:pa,pe:addDays(pa,Math.round((parseD(t)-parseD(a))/864e5)), ad:"Bu ay", pad:"geçen ayın aynı dönemi"}; }
  if(k==="gecenay"){ const [a,e]=ay(m===1?y-1:y, m===1?12:m-1); const pm=m<=2?m+10:m-2, py=m<=2?y-1:y; const [pa,pe]=ay(py,pm); return {b:a,e,pb:pa,pe, ad:"Geçen ay", pad:"önceki ay"}; }
  if(k==="ceyrek"){ const q=Math.floor((m-1)/3); const a=`${y}-${String(q*3+1).padStart(2,"0")}-01`; let pq=q-1, py=y; if(pq<0){ pq=3; py--; } const pa=`${py}-${String(pq*3+1).padStart(2,"0")}-01`; return {b:a,e:t,pb:pa,pe:addDays(pa,Math.round((parseD(t)-parseD(a))/864e5)), ad:"Bu çeyrek", pad:"geçen çeyreğin aynı dönemi"}; }
  const a=`${y}-01-01`, pa=`${y-1}-01-01`; return {b:a,e:t,pb:pa,pe:`${y-1}`+t.slice(4), ad:"Bu yıl", pad:"geçen yılın aynı dönemi"};
}
function soVeri(b,e){
  const ziy=(typeof ALL!=="undefined"?ALL:[]).filter(r=>!r.sil&&r.tarih>=b&&r.tarih<=e);
  const tal=[...TALEP.values()].filter(t=>!t.sil&&(t.olusturma||"").slice(0,10)>=b&&(t.olusturma||"").slice(0,10)<=e);
  const sip=[...SIPARIS.values()].filter(s=>!s.sil&&!s.iptal&&(s.tarih||(s.olusturma||"").slice(0,10))>=b&&(s.tarih||(s.olusturma||"").slice(0,10))<=e);
  const fis=UR().fisler().filter(f=>f.tarih>=b&&f.tarih<=e); const ur=fis.reduce((a,f)=>a+UR().fisAdet(f),0);
  let sevk=0; for(const s of SIPARIS.values()){ if(s.sil) continue; for(const x of s.sevkiyatlar||[]) if(x.durum==="Yapıldı"&&x.tarih>=b&&x.tarih<=e) sevk+=(x.kalemler||[]).reduce((a,k)=>a+(Number(k.miktar)||0),0); }
  let fat=0, sipT=0, uDeg=0; const M=UR().mali();
  if(M){ for(const s of SIPARIS.values()){ if(s.sil) continue; const m=SMALI.get(s._id)||{}; for(const v of m.faturalar||[]) if(v.tarih>=b&&v.tarih<=e) fat+=Number(v.tutar)||0; }
    for(const s of sip){ const mm=sipMali(s); if(mm) sipT+=mm.tutar; }
    for(const f of fis) for(const r of f.satirlar||[]){ const x=UR().satirFiyat(r,""); if(x.f!=null) uDeg+=x.f*(Number(r.adet)||0); } }
  return {ziy:ziy.length, gorusme:ziy.filter(r=>r.kayitTuru!=="Planlama").length, tal:tal.length, sip:sip.length, sipT, ur, uDeg, sevk, fat, gun:new Set(fis.map(f=>f.tarih)).size};
}
function renderSirket(){
  const A=soAralik(SO.donem); const X=soVeri(A.b,A.e), P=soVeri(A.pb,A.pe); const M=UR().mali(); const dg=UR().degisim;
  const acik=[...SIPARIS.values()].filter(s=>!s.sil&&sipAcik(s)); const gec=acik.filter(s=>s.termin&&s.termin<todayStr());
  const {L:stk}=stokHesap(); const kritik=stk.filter(o=>o.u&&(o.durum==="Kritik"||o.durum==="Eksi")).length;
  const k=(lab,v,pv,fm,href)=>`<a class="u2k" ${href?`href="#${href}"`:""} style="text-decoration:none;color:inherit"><span>${lab}</span><b>${fm?fm(v):sayi(v)}</b><div class="d">${dg(v,pv)} <span class="muted">${A.pad}: ${fm?fm(pv):sayi(pv)}</span></div></a>`;
  // son 12 ay üretim ve sevkiyat
  const ay=[]; const t=todayStr(); for(let i=11;i>=0;i--){ const d=new Date(Date.UTC(+t.slice(0,4), +t.slice(5,7)-1-i, 1)); ay.push(d.toISOString().slice(0,7)); }
  const ur=new Map(ay.map(a=>[a,0])), sv=new Map(ay.map(a=>[a,0]));
  for(const f of UR().fisler()){ const a=f.tarih.slice(0,7); if(ur.has(a)) ur.set(a,ur.get(a)+UR().fisAdet(f)); }
  for(const s of SIPARIS.values()){ if(s.sil) continue; for(const x of s.sevkiyatlar||[]) if(x.durum==="Yapıldı"&&x.tarih){ const a=x.tarih.slice(0,7); if(sv.has(a)) sv.set(a,sv.get(a)+(x.kalemler||[]).reduce((q,kk)=>q+(Number(kk.miktar)||0),0)); } }
  const cols=ay.map(a=>({lab:a.slice(5)+"/"+a.slice(2,4), v:{u:ur.get(a)}, tt:`<b>${UR().ayAd(a)}</b><div>Üretim: <b>${sayi(ur.get(a))}</b></div><div>Sevkiyat: <b>${sayi(sv.get(a))}</b></div>`}));
  showMain(`<div class="filters"><div class="usub" role="group" aria-label="Dönem" style="margin:0">${[["ay","Bu ay"],["gecenay","Geçen ay"],["ceyrek","Bu çeyrek"],["yil","Bu yıl"]].map(([kk,l])=>`<button class="btn sm${SO.donem===kk?" primary":""}" data-sod="${kk}" aria-pressed="${SO.donem===kk}">${l}</button>`).join("")}</div><span class="small muted">${fmtD(A.b)} – ${fmtD(A.e)}</span></div>
    <h3 class="u2sec">🤝 Satış</h3><div class="u2kart">${k("Ziyaret ve görüşme",X.ziy,P.ziy,null,"kayitlar")}${k("Yeni müşteri talebi",X.tal,P.tal,null,"talepler")}${k("Yeni sipariş",X.sip,P.sip,null,"uretim")}${M?k("Yeni sipariş tutarı",X.sipT,P.sipT,tl0,"uretim"):""}</div>
    <h3 class="u2sec">🏭 Üretim ve sevkiyat</h3><div class="u2kart">${k("Üretilen adet",X.ur,P.ur,null,"uretimpanel")}${k("Üretim günü",X.gun,P.gun,null,"uretimpanel")}${M?k("Üretim değeri",X.uDeg,P.uDeg,tl0,"uretimpanel"):""}${k("Sevk edilen adet",X.sevk,P.sevk,null,"stok")}</div>
    ${M?`<h3 class="u2sec">💳 Finans</h3><div class="u2kart">${k("Kesilen fatura",X.fat,P.fat,tl0,"uretim")}</div>`:""}
    <h3 class="u2sec">⚠️ Şu an dikkat isteyenler</h3><div class="u2kart">
      <a class="u2k" href="#uretim" style="text-decoration:none;color:inherit"><span>Açık sipariş</span><b>${acik.length}</b></a>
      <a class="u2k" href="#uretimpanel" data-sorisk style="text-decoration:none;color:inherit"><span>Termini geçmiş sipariş</span><b class="${gec.length?"udlt dn":""}">${gec.length}</b></a>
      <a class="u2k" href="#stok" style="text-decoration:none;color:inherit"><span>Kritik / eksi stok ürün</span><b class="${kritik?"udlt dn":""}">${kritik}</b></a>
      <a class="u2k" href="#uretimfis" style="text-decoration:none;color:inherit"><span>Onay bekleyen taslak fiş</span><b>${[...UFIS.values()].filter(f=>!f.sil&&f.taslak).length}</b></a></div>
    <div class="card"><h3>Son 12 ay üretim</h3><div class="uvwrap">${UR().svgYigin(cols,["u"],()=>"var(--us1)",{aria:"Son 12 ay üretim", ust:true, h:220})}</div></div>`);
  $$("[data-sod]").forEach(b=>b.onclick=()=>{ SO.donem=b.dataset.sod; render(); });
  const r=$("[data-sorisk]"); if(r) r.addEventListener("click",()=>{ UR().U.ptab="risk"; });
  UR().ttBagla();
}

/* ================= Talepten sipariş ================= */
if(typeof window.openTalep==="function"){
  const o=window.openTalep;
  window.openTalep=function(id, preset){
    const r=o.apply(this, arguments);
    try{ const t=id&&TALEP.get(id); if(t && !t.sil && canEd("uretim") && typeof openSiparis==="function"){
      const f=$("#dFoot"); if(f && !f.querySelector("#t2sip")){ const b=document.createElement("button"); b.className="btn"; b.id="t2sip"; b.textContent="📦 Siparişe dönüştür";
        b.onclick=()=>openSiparis(null,{baslik:t.konu||"", cari:t.cari, sorumlu:t.sorumlu||myPersonel()||"", tarih:todayStr(), kalemler:[{urun:"",birim:"adet",miktar:""}], not:`Talep ${id}'den oluşturuldu.`+(t.aciklama?" "+String(t.aciklama).slice(0,300):"")});
        f.insertBefore(b, f.querySelector(".spacer")||null); } } }catch(_){ }
    return r;
  };
}

function renderKalite(){
  showMain(`<div class="notice warn"><b>🔬 Kalite kontrol bölümü hazırlanıyor.</b> Bu sayfa, eksik kalan işi unutmamak için açıldı. Aşağıdaki bilgiler netleşince numune kırma testleri ve kalite kayıtları buraya eklenecek.</div>
    <div class="card"><h3>Kurulum için gereken bilgiler</h3>
      <ol style="margin:0;padding-left:20px;line-height:1.9">
        <li>Hangi testler yapılıyor? <span class="muted">(ör. kırılma yükü / taşıma kapasitesi, basınç dayanımı, su emme, ölçü ve görsel kontrol)</span></li>
        <li>Test formunda hangi bilgiler yazıyor? <span class="muted">(ör. test tarihi, ürün ve sınıf (D-400, C-250), numune no, üretim tarihi ya da fiş no, yük kN, sonuç, laboratuvar, test eden)</span></li>
        <li>Testler nerede yapılıyor: kendi laboratuvarınız mı, dış laboratuvar mı? Rapor PDF'i ya da fotoğrafı eklenecek mi?</li>
        <li>Hangi değerin altı “kaldı” sayılır? <span class="muted">(ör. D-400 için 400 kN, C-250 için 250 kN)</span></li>
        <li>Testler projeye / siparişe ya da üretim fişine bağlansın mı? Müşteriye test raporu çıktısı gerekiyor mu?</li>
      </ol>
      <p class="small muted" style="margin:12px 0 0">Bir test formunun fotoğrafını Claude'a göndermen yeterli; alanlar formdan çıkarılıp bu sayfa kurulur.</p></div>
    <div class="card"><h3>Şimdiden kullanılabilenler</h3><p style="margin:0">Fire ve hatalı ürün kayıtları <a href="#uretimpanel" id="kkfire">Üretim paneli › Fire</a> sekmesinde. Fiş formunda her ürün satırına fire adedi ve nedeni girilebiliyor.</p></div>`);
  const a=$("#kkfire"); if(a) a.addEventListener("click",()=>{ UR().U.ptab="fire"; });
}
window.renderUretim2 = function(v){
  resetTiles();
  if(!window.UR){ showMain(`<div class="empty">Yükleniyor…</div>`); return; }
  if(v==="stok") renderStok(); else if(v==="hizlifis") renderHizli(); else if(v==="kalitekontrol") renderKalite(); else if(v==="kalip") renderKalip(); else renderSirket();
  bindTiles();
};
})();
