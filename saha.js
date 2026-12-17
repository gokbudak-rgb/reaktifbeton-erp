/* ReaktifTakip — saha: konumlu giriş-çıkış, sessizleşen müşteriler, ziyaret sıklığına göre rota planlama.
   Veri: kayit (ziyaret).konumGiris / konumCikis = {lat, lng, dogruluk, zaman, kim, foto?}
         cari.ziyaretSikligi = gün (ör. 30: ayda bir ziyaret edilmeli) */
(function(){
"use strict";
const sayi = n => (Number(n)||0).toLocaleString("tr");
const gunFark = (a,b) => Math.round((parseD(b)-parseD(a))/864e5);
function km(a,b){ if(!a||!b) return null; const R=6371, r=x=>x*Math.PI/180; const dLa=r(b[0]-a[0]), dLo=r(b[1]-a[1]); const h=Math.sin(dLa/2)**2+Math.cos(r(a[0]))*Math.cos(r(b[0]))*Math.sin(dLo/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
const ilK = il => { const k=il&&ilBul(il); return k?IL_KOORD[k]:null; };
const yolKm = (a,b) => { const d=km(a,b); return d==null?null:d*1.25; };   // kuş uçuşu × 1,25 ≈ karayolu

const css=document.createElement("style");
css.textContent=`
.kon{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:12px;background:var(--bg)}
.kon .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.kon .ok{color:var(--ok-ink)}
.rgun{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:12px;margin-bottom:10px}
.rgun h4{margin:0 0 8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.rdur{display:flex;gap:10px;align-items:flex-start;padding:7px 4px;border-top:1px solid var(--line2)}
.rdur:first-of-type{border-top:0}
.rdur .n{flex:none;width:24px;height:24px;border-radius:50%;background:var(--accent);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
.rdur .t{flex:1;min-width:0}
`;
document.head.appendChild(css);

/* ================= Konumlu giriş-çıkış ================= */
function konumAl(){ return new Promise((res,rej)=>{ if(!navigator.geolocation) return rej(new Error("Bu cihaz konum desteklemiyor."));
  navigator.geolocation.getCurrentPosition(p=>res({lat:+p.coords.latitude.toFixed(6), lng:+p.coords.longitude.toFixed(6), dogruluk:Math.round(p.coords.accuracy)}),
    e=>rej(new Error(e.code===1?"Konum izni verilmedi. Tarayıcı ayarlarından bu siteye konum izni verin.":"Konum alınamadı; açık alanda tekrar deneyin.")), {enableHighAccuracy:true, timeout:20000, maximumAge:60000}); }); }
const harita = k => `https://www.openstreetmap.org/?mlat=${k.lat}&mlon=${k.lng}#map=16/${k.lat}/${k.lng}`;
function konumKutu(v){
  const g=v.konumGiris, c=v.konumCikis; const ced=canWrite && !v.sil && (v.personel===myPersonel()||isManager());
  const il=ilK(v.il); const uz=g&&il?km([g.lat,g.lng],il):null;
  const sure=g&&c?Math.max(0,Math.round((new Date(c.zaman.replace(" ","T"))-new Date(g.zaman.replace(" ","T")))/60000)):null;
  return `<div class="kon" id="konKutu"><div class="row"><b>📍 Konumlu giriş-çıkış</b><span class="spacer"></span>
      ${ced&&!g?`<button class="btn primary sm" id="konGir">📍 Geldim</button>`:""}${ced&&g&&!c?`<button class="btn sm" id="konCik">🚪 Ayrıldım</button>`:""}
      ${ced?`<label class="btn sm" style="cursor:pointer">📷 Fotoğraf<input type="file" accept="image/*" capture="environment" id="konFoto" hidden></label>`:""}</div>
    ${g?`<div class="small" style="margin-top:6px">Giriş: <b>${esc(g.zaman.slice(11,16))}</b> · <a href="${harita(g)}" target="_blank" rel="noopener">haritada aç</a> · ±${g.dogruluk} m${uz!=null?` · ${esc(v.il)} merkezine ${Math.round(uz)} km`:""} <span class="muted">(${esc(g.kim||"")})</span></div>`:`<div class="small muted" style="margin-top:6px">Müşteriye varınca “Geldim”e basın; konum ve saat ziyarete eklenir.</div>`}
    ${c?`<div class="small">Çıkış: <b>${esc(c.zaman.slice(11,16))}</b>${sure!=null?` · görüşme süresi <b>${sure} dk</b>`:""} · <a href="${harita(c)}" target="_blank" rel="noopener">haritada aç</a></div>`:""}
    ${(v.konumFotolar||[]).length?`<div class="small">📷 ${v.konumFotolar.length} fotoğraf eklendi</div>`:""}
    <div class="err" id="konErr"></div></div>`;
}
async function konumKaydet(no, alan){
  const btn=$(alan==="konumGiris"?"#konGir":"#konCik"); if(btn){ btn.disabled=true; btn.textContent="Konum alınıyor…"; }
  try{ const k=await konumAl(); const v=ALL.find(x=>x.no===no); if(!v) return;
    await putRec({...v, [alan]:{...k, zaman:nowStr(), kim:myPersonel()||whoAmI()}, duzenleyen:myId, duzenleme:nowStr()});
    toast(alan==="konumGiris"?"Giriş konumu kaydedildi":"Çıkış konumu kaydedildi"); const kk=$("#konKutu"); if(kk){ kk.outerHTML=konumKutu(ALL.find(x=>x.no===no)); bindKonum(no); } }
  catch(e){ const er=$("#konErr"); if(er) er.textContent=e.message||writeErr(e); if(btn){ btn.disabled=false; btn.textContent=alan==="konumGiris"?"📍 Geldim":"🚪 Ayrıldım"; } }
}
function bindKonum(no){
  if($("#konGir")) $("#konGir").onclick=()=>konumKaydet(no,"konumGiris");
  if($("#konCik")) $("#konCik").onclick=()=>konumKaydet(no,"konumCikis");
  if($("#konFoto")) $("#konFoto").onchange=async e=>{ const f=e.target.files[0]; if(!f) return; try{ toast("Fotoğraf yükleniyor…"); const id=await assets.upload(f); const v=ALL.find(x=>x.no===no);
    await putRec({...v, konumFotolar:[...(v.konumFotolar||[]), {id, zaman:nowStr(), ad:f.name}], duzenleyen:myId, duzenleme:nowStr()}); toast("Fotoğraf eklendi"); const kk=$("#konKutu"); if(kk){ kk.outerHTML=konumKutu(ALL.find(x=>x.no===no)); bindKonum(no); } }catch(err){ toast(writeErr(err)); } };
}
if(typeof window.openVisit==="function"){
  const o=window.openVisit;
  window.openVisit=function(no, preset){ const r=o.apply(this, arguments);
    try{ if(no!=null){ const v=ALL.find(x=>x.no===no); const b=$("#dBody"); if(v && b && !v.sil && !$("#konKutu")){ b.insertAdjacentHTML("afterbegin", konumKutu(v)); bindKonum(no); } } }catch(_){ }
    return r; };
}

/* ================= Sessizleşen müşteriler ================= */
const SS={esik:60, q:"", sor:"", sadeceHedef:false};
function sonTemaslar(){
  const m=new Map(); const g=(k)=>{ if(!m.has(k)) m.set(k,{ziyaret:null, sonZ:null, siparis:null, talep:null, zSay:0}); return m.get(k); };
  for(const v of ALL){ if(v.sil) continue; const k=v.cari||D.vCard.get(v.no); if(!k) continue; const o=g(k); const gerc=!v.sonuc||v.sonuc.durum==="Gerçekleşti"; if(v.tarih<=todayStr()&&gerc){ o.zSay++; if(!o.ziyaret||v.tarih>o.ziyaret){ o.ziyaret=v.tarih; o.sonZ=v; } } }
  for(const s of SIPARIS.values()){ if(s.sil||!s.cari) continue; const t=s.tarih||(s.olusturma||"").slice(0,10); const o=g(s.cari); if(t&&(!o.siparis||t>o.siparis)) o.siparis=t; }
  for(const t of TALEP.values()){ if(t.sil||!t.cari) continue; const d=(t.olusturma||"").slice(0,10); const o=g(t.cari); if(d&&(!o.talep||d>o.talep)) o.talep=d; }
  return m;
}
function sessizListe(){
  const T=sonTemaslar(); const bug=todayStr(); const X=[];
  for(const c of D.act){ const t=T.get(c.kod)||{}; const son=[t.ziyaret,t.siparis,t.talep].filter(Boolean).sort().pop()||null;
    const hedef=Number(c.ziyaretSikligi)||null; if(!son && !hedef) continue;
    const gecen=son?gunFark(son,bug):null; const esik=hedef||SS.esik; const gec=gecen==null?Infinity:gecen-esik;
    X.push({c, t, son, gecen, hedef, gec, sonraki:son&&hedef?addDays(son,hedef):null}); }
  return X;
}
function renderSessiz(){
  const ed=canEd("cari"); const q=trLow(SS.q).trim();
  let X=sessizListe().filter(x=>x.gec>=0).filter(x=>!SS.sor||x.c.sorumlu===SS.sor).filter(x=>!SS.sadeceHedef||x.hedef).filter(x=>!q||trLow([x.c.unvan,x.c.il,x.c.ilce,x.c.sorumlu].join(" ")).includes(q));
  X.sort((a,b)=>b.gec-a.gec);
  const sorlar=uniq(D.act.map(c=>c.sorumlu).filter(Boolean)).sort((a,b)=>a.localeCompare(b,"tr"));
  const sipli=X.filter(x=>x.t.siparis).length;
  showMain(`<div class="filters"><input class="search" id="ssq" placeholder="Ara: müşteri, il, sorumlu…" value="${esc(SS.q)}">
      <label>Eşik <select id="sse">${[30,45,60,90,120,180].map(n=>`<option value="${n}"${SS.esik===n?" selected":""}>${n} gün</option>`).join("")}</select></label>
      <select id="sss" aria-label="Sorumlu"><option value="">Tüm sorumlular</option>${sorlar.map(s=>`<option${SS.sor===s?" selected":""}>${esc(s)}</option>`).join("")}</select>
      <label class="small"><input type="checkbox" id="ssh" ${SS.sadeceHedef?"checked":""}> Yalnız ziyaret sıklığı girilenler</label></div>
    <div class="kpis">${tile("Sessizleşen müşteri",String(X.length),null,X.length?"warnk":"")}${tile("Daha önce siparişi olan",String(sipli))}${tile("Ziyaret sıklığı girilen",String(D.act.filter(c=>c.ziyaretSikligi).length))}</div>
    <div class="notice info small">Son temas: en son gerçekleşen ziyaret, sipariş ya da talep. Müşteriye <b>ziyaret sıklığı</b> (gün) girildiyse o süre, girilmediyse yukarıdaki eşik aşıldığında listeye düşer. Hiç teması olmayan ve sıklığı girilmeyen müşteriler listelenmez. Sıklık, Rota planlama ekranında da kullanılır.</div>
    <div class="tablewrap"><table><thead><tr><th class="nosort">Müşteri</th><th class="nosort">İl</th><th class="nosort">Sorumlu</th><th class="nosort">Son ziyaret</th><th class="nosort">Son sipariş</th><th class="nosort num">Sessiz geçen</th><th class="nosort">Ziyaret sıklığı</th><th class="nosort"></th></tr></thead><tbody>
    ${X.map(x=>`<tr><td><a href="#" data-sscari="${esc(x.c.kod)}"><b>${esc(x.c.unvan)}</b></a></td><td>${esc(x.c.il||"")}</td><td class="small">${esc(x.c.sorumlu||"")}</td>
      <td>${x.t.ziyaret?fmtD(x.t.ziyaret):'<span class="muted">hiç</span>'}${x.t.sonZ&&x.t.sonZ.personel?` <span class="small muted">${esc(x.t.sonZ.personel)}</span>`:""}</td><td>${x.t.siparis?fmtD(x.t.siparis):'<span class="muted">—</span>'}</td>
      <td class="num">${x.gecen==null?'<span class="tag bad">hiç temas yok</span>':`<span class="tag ${x.gec>30?"bad":"plan"}">${x.gecen} gün</span>`}</td>
      <td>${ed?`<select data-ssik="${esc(x.c.kod)}" aria-label="Ziyaret sıklığı">${SIKLIK.map(([n,l])=>`<option value="${n}"${String(x.hedef||"")===String(n)?" selected":""}>${l}</option>`).join("")}</select>`:(x.hedef?x.hedef+" gün":"—")}</td>
      <td>${canWrite?`<button class="btn sm" data-sspl="${esc(x.c.kod)}">+ Plana ekle</button>`:""}</td></tr>`).join("")||`<tr><td colspan="8" class="muted">Sessizleşen müşteri yok.</td></tr>`}</tbody></table></div>`);
  const q2=$("#ssq"); q2.oninput=()=>{ SS.q=q2.value; clearTimeout(q2._t); q2._t=setTimeout(render,250); };
  $("#sse").onchange=e=>{ SS.esik=Number(e.target.value); render(); }; $("#sss").onchange=e=>{ SS.sor=e.target.value; render(); }; $("#ssh").onchange=e=>{ SS.sadeceHedef=e.target.checked; render(); };
  $$("[data-sscari]").forEach(a=>a.onclick=e=>{ e.preventDefault(); if(typeof openCari==="function") openCari(a.dataset.sscari); });
  $$("[data-ssik]").forEach(s=>s.onchange=()=>sikKaydet(s.dataset.ssik, s.value));
  $$("[data-sspl]").forEach(b=>b.onclick=()=>planla(D.byKod.get(b.dataset.sspl)));
}
const SIKLIK=[["","—"],[7,"Haftada bir"],[14,"2 haftada bir"],[30,"Ayda bir"],[45,"45 günde bir"],[60,"2 ayda bir"],[90,"3 ayda bir"],[180,"6 ayda bir"],[365,"Yılda bir"]];
async function sikKaydet(kod, v){ try{ await updDoc("cari/"+kod,{ziyaretSikligi:v===""?null:Number(v), duzenleyen:myId, duzenleme:nowStr()}); toast("Ziyaret sıklığı kaydedildi"); }catch(e){ toast(writeErr(e)); } }
function planla(c, tarih){ if(!c) return; openVisit(null,{tarih:tarih||todayStr(), personel:c.sorumlu||myPersonel()||"", kayitTuru:"Görüşme", cari:c.kod, yer:c.unvan, il:c.il||"", ilce:c.ilce||""}); }

/* ================= Rota planlama (ziyaret sıklığına göre) ================= */
const RP={per:"", hafta:null, maks:4, baz:"Bursa", sec:new Set(), plan:null};
function adaylar(per, pzt){
  const cuma=addDays(pzt,4); const T=sonTemaslar(); const L=[];
  const planli=new Set(ALL.filter(v=>!v.sil&&v.tarih>=pzt&&v.tarih<=addDays(pzt,6)).map(v=>v.cari||D.vCard.get(v.no)).filter(Boolean));
  for(const c of D.act){ if(per && c.sorumlu!==per) continue; const t=T.get(c.kod)||{}; const hedef=Number(c.ziyaretSikligi)||null; if(!hedef) continue;
    const vade=t.ziyaret?addDays(t.ziyaret,hedef):pzt; if(vade>cuma) continue; if(planli.has(c.kod)) continue;
    L.push({c, t, hedef, vade, gec:gunFark(vade,cuma), k:ilK(c.il)}); }
  return L.sort((a,b)=>b.gec-a.gec);
}
function rotaKur(L, pzt){
  const baz=ilK(RP.baz)||IL_KOORD["Bursa"]; const maks=RP.maks;
  // il kümeleri: en yakın komşu sırası (bazdan başlayarak)
  const gruplar=new Map(); for(const x of L){ const k=ilBul(x.c.il)||"—"; if(!gruplar.has(k)) gruplar.set(k,[]); gruplar.get(k).push(x); }
  const kalan=[...gruplar.keys()]; const sira=[]; let cur=baz;
  while(kalan.length){ let bi=0, bd=Infinity; kalan.forEach((k,i)=>{ const d=km(cur, IL_KOORD[k]||cur); const oncelik=Math.max(...gruplar.get(k).map(x=>x.gec)); const skor=d-oncelik*3; if(skor<bd){ bd=skor; bi=i; } }); const k=kalan.splice(bi,1)[0]; sira.push(k); cur=IL_KOORD[k]||cur; }
  const bug=todayStr(); const gunler=[0,1,2,3,4].map(i=>({tarih:addDays(pzt,i), duraklar:[], gecmis:addDays(pzt,i)<bug})); let gi=0;
  while(gi<5 && gunler[gi].gecmis) gi++;
  for(const k of sira){ for(const x of gruplar.get(k)){
    // aynı gün içinde 300 km'den uzak bir ile geçilmez; yeni güne başlanır
    if(gi<5){ const g=gunler[gi]; const son=g.duraklar[g.duraklar.length-1]; if(son && son.k && x.k && yolKm(son.k,x.k)>300) gi++; }
    while(gi<5 && gunler[gi].duraklar.length>=maks) gi++; if(gi>=5) break; gunler[gi].duraklar.push(x); } }
  const sigmayan=L.filter(x=>!gunler.some(g=>g.duraklar.includes(x)));
  for(const g of gunler){ let p=baz, top=0; for(const x of g.duraklar){ const d=yolKm(p,x.k||p)||0; x.km=Math.round(d); top+=d; p=x.k||p; } g.km=Math.round(top+(g.duraklar.length?(yolKm(p,baz)||0):0)); }
  return {gunler, sigmayan};
}
function renderRota(){
  if(!RP.hafta){ const g=new Date().getDay(); RP.hafta=mondayOf(addDays(todayStr(), g>=5||g===0?7:0)); }
  const kisiler=uniq(D.act.map(c=>c.sorumlu).filter(Boolean)).sort((a,b)=>a.localeCompare(b,"tr"));
  if(!RP.per) RP.per=kendi()?myPersonel():(kisiler.includes(myPersonel())?myPersonel():(kisiler[0]||""));
  const L=adaylar(RP.per, RP.hafta); const P=rotaKur(L, RP.hafta); RP.plan=P;
  const sikYok=D.act.filter(c=>c.sorumlu===RP.per&&!c.ziyaretSikligi).length;
  const gmaps=g=>"https://www.google.com/maps/dir/"+[RP.baz,...g.duraklar.map(x=>`${x.c.unvan}, ${x.c.ilce||""} ${x.c.il||""}`),RP.baz].map(encodeURIComponent).join("/");
  showMain(`<div class="filters"><button class="btn sm" id="rpo">‹</button><b>${fmtD(RP.hafta)} – ${fmtD(addDays(RP.hafta,4))}</b><button class="btn sm" id="rps">›</button>
      ${kendi()?`<span>Personel: <b>${esc(RP.per)}</b></span>`:`<label>Personel <select id="rpp">${kisiler.map(k=>`<option${k===RP.per?" selected":""}>${esc(k)}</option>`).join("")}</select></label>`}
      <label>Günde en çok <select id="rpm">${[2,3,4,5,6,8].map(n=>`<option${RP.maks===n?" selected":""}>${n}</option>`).join("")}</select> ziyaret</label>
      <label>Çıkış ili <select id="rpb">${Object.keys(IL_KOORD).sort((a,b)=>a.localeCompare(b,"tr")).map(k=>`<option${RP.baz===k?" selected":""}>${esc(k)}</option>`).join("")}</select></label></div>
    <div class="notice info small">Bu hafta sırası gelen müşteriler, <b>ziyaret sıklığı</b> ve son ziyaret tarihine göre seçilir; en çok geciken önce gelir. Aynı ildeki müşteriler aynı güne toplanır, iller en yakından uzağa sıralanır. Mesafeler il merkezleri arası tahmindir (kuş uçuşu × 1,25). O hafta zaten planı olan müşteriler atlanır.${sikYok?` <b>${esc(RP.per)}</b>'in ${sikYok} müşterisine henüz ziyaret sıklığı girilmemiş; <a href="#sessiz">Sessizleşen müşteriler</a> ekranından ya da müşteri kartından girilebilir.`:""}</div>
    ${L.length?P.gunler.map((g,i)=>g.gecmis?"":`<div class="rgun"><h4>${esc(gunOf(g.tarih))} <span class="muted small">${fmtD(g.tarih)}</span>${g.duraklar.length?`<span class="tag info">${g.duraklar.length} ziyaret</span><span class="small muted">≈ ${sayi(g.km)} km</span><span class="spacer"></span><a class="btn sm" href="${gmaps(g)}" target="_blank" rel="noopener">🗺️ Yol tarifi</a>`:'<span class="muted small">boş</span>'}</h4>
      ${g.duraklar.map((x,j)=>`<div class="rdur"><input type="checkbox" data-rpsec="${i}|${j}" checked aria-label="Plana ekle"><span class="n">${j+1}</span><div class="t"><b>${esc(x.c.unvan)}</b> <span class="small muted">${esc([x.c.ilce,x.c.il].filter(Boolean).join(" / "))}</span>
        <div class="small muted">Son ziyaret ${x.t.ziyaret?fmtD(x.t.ziyaret):"hiç"} · sıklık ${x.hedef} gün · ${x.gec>0?`<span class="udlt dn">${x.gec} gün gecikmiş</span>`:"bu hafta sırası geliyor"}${x.km?` · önceki duraktan ≈ ${sayi(x.km)} km`:""}</div></div></div>`).join("")}</div>`).join("")
      +(P.sigmayan.length?`<div class="notice warn small">${P.sigmayan.length} müşteri bu haftaya sığmadı (günlük sınır): ${P.sigmayan.map(x=>esc(x.c.unvan)).join(", ")}</div>`:"")
      +(canWrite?`<button class="btn primary" id="rpekle">Seçilenleri ${esc(RP.per)} adına programa ekle</button>`:"")
      :`<div class="empty">${esc(RP.per||"Bu personel")} için bu hafta sırası gelen müşteri yok.${sikYok?" Önce müşterilere ziyaret sıklığı girin.":""}</div>`}`);
  $("#rpo").onclick=()=>{ RP.hafta=addDays(RP.hafta,-7); render(); }; $("#rps").onclick=()=>{ RP.hafta=addDays(RP.hafta,7); render(); };
  if($("#rpp")) $("#rpp").onchange=e=>{ RP.per=e.target.value; render(); };
  $("#rpm").onchange=e=>{ RP.maks=Number(e.target.value); render(); }; $("#rpb").onchange=e=>{ RP.baz=e.target.value; render(); };
  if($("#rpekle")) $("#rpekle").onclick=async()=>{ const S=$$("[data-rpsec]").filter(c=>c.checked).map(c=>{ const [i,j]=c.dataset.rpsec.split("|").map(Number); return {g:RP.plan.gunler[i], x:RP.plan.gunler[i].duraklar[j]}; });
    if(!S.length){ toast("Eklenecek ziyaret seçin."); return; }
    if(!(await confirmDlg(`${S.length} ziyaret planı ${RP.per} adına ${fmtD(RP.hafta)} haftasına eklenecek. Devam edilsin mi?`,"Ekle"))) return;
    const b=$("#rpekle"); b.disabled=true; b.textContent="Ekleniyor…"; let n=0;
    try{ for(const {g,x} of S){ const no=await nextNo(); await putRec({no, tarih:g.tarih, saat:null, personel:RP.per, kayitTuru:"Görüşme", il:x.c.il||"", ilce:x.c.ilce||"", yer:x.c.unvan, cari:x.c.kod, kisiler:[], maddeler:["Rutin ziyaret (ziyaret sıklığı)"], planKaynak:"rota", giris:nowStr(), ekleyen:myId, sil:false}); n++; }
      toast(`${n} ziyaret programa eklendi`); location.hash="program"; }catch(e){ toast(writeErr(e)); b.disabled=false; } };
}

window.renderSaha = function(v){ resetTiles(); if(v==="sessiz") renderSessiz(); else renderRota(); bindTiles(); };
window.SAHA = { sessizListe };
})();
