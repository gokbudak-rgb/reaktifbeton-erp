/* ReaktifTakip — arayüz: simgeli menü, mobil menü ve alt çubuk, mobilde kart görünümlü listeler, erişilebilirlik */
(function(){
"use strict";

const GRUP_IKON = {"Kişisel":"👤","Satış":"🤝","İhale":"📄","Üretim":"🏭","Finans":"💳","Yönetim":"📊","Sistem":"⚙️"};
const IKON = {benim:"🏠",takvim:"📅",program:"🗓️",rapor:"📝",notlarim:"🗒️",kayitlar:"📍",cariler:"🏢",harita:"🗺️",surecler:"🔄",talepler:"📥",asistan:"💬",toplantilar:"👥",gorevler:"✅",belgeler:"📎",
  ihaleler:"📄",rakip:"🥊",uretimfis:"🧾",uretimpanel:"📈",urunler:"🧱",uretim:"📦",kartekstre:"💳",faturalar:"🧮",genel:"📊",kpi:"🎯",karne:"🏅",isyuku:"⚖️",kalite:"🧹",birlestir:"🔗",onay:"✔️",haftaozet:"📰",ozet:"📑",
  aktarim:"📤",kalitekontrol:"🔬",kalip:"🧩",rota:"🧭",sessiz:"🔕",stok:"📦",hizlifis:"⚡",sirketozet:"🧭",gecmis:"🕘",kullanicilar:"🔐",silinenler:"🗑️"};
const VARSAYILAN_KISA = ["benim","kayitlar","uretimfis","uretimpanel","program","gorevler","cariler","uretim"];
const ik = k => IKON[k] || "•";

/* ---------------- stil ---------------- */
const css = document.createElement("style");
css.textContent = `
.skip{position:absolute;left:-9999px;top:6px;z-index:100;background:var(--accent);color:#fff;padding:8px 14px;border-radius:6px;text-decoration:none}
.skip:focus{left:10px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.btn:focus-visible,.gbtn:focus-visible,a:focus-visible,[role=button]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ekipbtn{white-space:nowrap}
.gbtn .gi,.ddi .ii{display:inline-block;width:1.4em;text-align:center;margin-right:4px}
.ddi a{display:flex!important;align-items:center;gap:2px}
.mnav,.msrch,#mbar,#mmenu,.mback{display:none}
.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
header .btn.ib{min-width:38px;padding:6px 9px;font-size:16px;line-height:1.2}
#kimBtn{max-width:170px;overflow:hidden;text-overflow:ellipsis}
@media (min-width:761px) and (max-width:1500px){ #stxt{display:none} .status{cursor:help} #gsearch{width:150px} header .bar{flex-wrap:nowrap} #kimBtn{max-width:130px} }
@media (min-width:761px){ #nav{flex-wrap:nowrap} }
@media (min-width:761px) and (max-width:1380px){ .gbtn{padding:6px 6px} .gbtn .gi{display:none} #gsearch{width:120px} }
@media (min-width:761px) and (max-width:1050px){ header .bar{flex-wrap:wrap} #kimBtn{max-width:110px} }
tr.click:focus-visible td{background:var(--accent-soft)}
/* Netlify rozeti (sağ alt, ~180×40 px, sayfaya ait değil, gizlenemez): üstüne denk gelen öğeleri kaydır */
:root{--nfb:60px}
main{padding-bottom:calc(var(--nfb) + 24px)}
.dfoot{padding-right:210px}
.toast{bottom:calc(var(--nfb) + 10px)}
@media (prefers-reduced-motion: reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}

/* ---------- mobil ---------- */
@media (max-width:760px){
  header .bar{padding:8px 10px;gap:8px;flex-wrap:nowrap}
  .brand{font-size:16px;flex:1;min-width:0}
  #nav,.status,#btnXlsx,#btnYedek,#btnTema,#btnRehber,.kimw,#favbar{display:none!important}
  .mnav,.msrch{display:inline-flex;align-items:center;justify-content:center;min-width:42px;min-height:42px;font-size:18px;padding:0 10px}
  .gsw{display:none}
  header.srch .gsw{display:block;position:absolute;left:8px;right:8px;top:100%;background:var(--panel);padding:8px;border-bottom:1px solid var(--line);box-shadow:var(--shadow)}
  header.srch #gsearch{width:100%;font-size:16px;padding:10px}
  main{padding:12px 10px calc(130px + env(safe-area-inset-bottom))}
  .dfoot{padding:10px 12px calc(var(--nfb) + 6px + env(safe-area-inset-bottom));flex-wrap:wrap}
  .toast{left:12px;right:12px;max-width:none;bottom:calc(var(--nfb) + 74px + env(safe-area-inset-bottom))}
  input,select,textarea{font-size:16px!important}
  .btn{min-height:40px}.btn.sm{min-height:34px;padding:5px 10px}
  .filters{gap:8px;padding:8px}
  .filters>select,.filters>input,.filters>label{flex:1 1 140px;min-width:0}
  .filters select,.filters input:not([type=checkbox]):not([type=radio]){padding:9px 8px;max-width:100%}
  .filters .search,.filters #u_sira,.filters>label:has(select){flex-basis:100%}
  .filters>label:has(select) select{flex:1;min-width:0}
  .filters>.spacer{display:none}
  .filters>.btn.primary{flex:1 1 auto}
  .tabs{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}
  .tabs::-webkit-scrollbar{display:none}
  .tabs a{white-space:nowrap;padding:10px 12px}
  .usub{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .kpis{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .kpi{min-width:0;padding:10px}
  .kpi b{font-size:19px}
  .card{padding:12px}

  /* listeler: tablo → kart */
  #main .tablewrap:has(> table.mcard){background:none;border:0;box-shadow:none;overflow:visible}
  #main table.mcard{display:block}
  #main table.mcard thead{display:none}
  #main table.mcard tbody{display:grid;gap:8px}
  #main table.mcard tr{display:block;background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:10px;padding:8px 12px;box-shadow:var(--shadow)}
  #main table.mcard tr.click{position:relative;padding-right:28px}
  #main table.mcard tr.click::after{content:"›";position:absolute;right:10px;top:50%;transform:translateY(-50%);font-size:22px;color:var(--muted)}
  #main table.mcard tr:has(.tag.bad){border-left-color:var(--bad-ink)}
  #main table.mcard tr:has(.tag.ok){border-left-color:var(--ok-ink)}
  #main table.mcard tr:has(.tag.plan),#main table.mcard tr:has(.tag.warn){border-left-color:#d99a1c}
  #main table.mcard tr.click:not(:has(.tag)){border-left-color:var(--accent-soft)}
  #main table.mcard tr{min-width:0;max-width:100%;overflow-wrap:anywhere}
  #main table.mcard td{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:baseline;column-gap:5px;border:0;padding:3px 0;text-align:right;min-height:0;min-width:0}
  #main table.mcard td::before{content:attr(data-label);color:var(--muted);font-size:12px;font-weight:500;text-align:left;flex:none;max-width:45%;margin-right:auto;padding-right:10px}
  #main table.mcard td>div,#main table.mcard .tv{text-align:right}
  #main table.mcard .tv{flex:1 1 auto;min-width:0}
  #main table.mcard td[data-label=""]::before{display:none}
  #main table.mcard td:first-child{display:block;text-align:left;font-size:15px;font-weight:600;padding-bottom:4px;border-bottom:1px solid var(--line2);margin-bottom:4px}
  #main table.mcard td:first-child::before{display:none}
  #main table.mcard td:empty{display:none}
  #main table.mcard td[colspan]{display:block;text-align:center}
  #main table.mcard td[colspan]::before{display:none}
  #main table.mcard td.small,#main table.mcard td .small{font-size:12.5px}
  #main table.mcard td>*{max-width:100%}
  #main table.mcard tr.total{border-left-color:var(--accent)}

  /* alt çubuk */
  #mbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:38;background:var(--panel);border-top:1px solid var(--line);padding:4px 4px calc(var(--nfb) + env(safe-area-inset-bottom));box-shadow:0 -4px 16px rgba(0,0,0,.06)}
  #mbar a,#mbar button{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px;min-height:50px;border:0;background:none;color:var(--muted);text-decoration:none;font-size:10.5px;font-weight:500;border-radius:8px;position:relative;cursor:pointer;line-height:1.15;text-align:center}
  #mbar .bi{font-size:20px;line-height:1.2}
  #mbar a.on{color:var(--accent);background:var(--accent-soft)}
  #mbar b.nb{position:absolute;top:2px;right:calc(50% - 22px);background:var(--accent);color:#fff;border-radius:9px;padding:0 5px;font-size:10px}

  /* yan menü */
  .mback{display:block;position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:44;opacity:0;pointer-events:none;transition:opacity .15s}
  .mback.on{opacity:1;pointer-events:auto}
  #mmenu{display:flex;flex-direction:column;position:fixed;top:0;bottom:0;left:0;width:min(330px,88vw);background:var(--panel);z-index:45;transform:translateX(-102%);transition:transform .18s ease;box-shadow:8px 0 30px rgba(0,0,0,.2)}
  #mmenu.on{transform:none}
  .mmh{display:flex;align-items:center;gap:8px;padding:12px 12px 10px;border-bottom:1px solid var(--line)}
  .mmh .who{flex:1;min-width:0}.mmh .who b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .mmb{flex:1;overflow:auto;padding:8px 8px calc(var(--nfb) + 20px);-webkit-overflow-scrolling:touch}
  .mmfav{display:flex;flex-wrap:wrap;gap:6px;padding:4px 4px 10px}
  .mmfav a{border:1px solid var(--line);border-radius:999px;padding:6px 12px;text-decoration:none;color:var(--ink);font-size:13px}
  .mmfav a.on{border-color:var(--accent);color:var(--accent)}
  #mmenu details{border-radius:10px;margin-bottom:2px}
  #mmenu summary{list-style:none;display:flex;align-items:center;gap:10px;padding:11px 10px;font-weight:600;cursor:pointer;border-radius:10px;min-height:44px}
  #mmenu summary::-webkit-details-marker{display:none}
  #mmenu summary::after{content:"▾";margin-left:auto;color:var(--muted);transition:transform .15s}
  #mmenu details[open] summary::after{transform:rotate(180deg)}
  #mmenu details.on summary{color:var(--accent)}
  #mmenu summary .gi{font-size:18px;width:26px;text-align:center}
  #mmenu .mmi{display:flex;align-items:center;gap:10px;padding:10px 10px 10px 18px;min-height:44px;border-radius:10px;color:var(--ink);text-decoration:none}
  #mmenu .mmi .ii{width:24px;text-align:center;font-size:17px}
  #mmenu .mmi.on{background:var(--accent-soft);color:var(--accent);font-weight:600}
  #mmenu .mmi b.nb{margin-left:auto;background:var(--accent);color:#fff;border-radius:9px;padding:0 7px;font-size:11px}
  .mmact{border-top:1px solid var(--line);margin-top:10px;padding-top:8px;display:grid;gap:2px}
  .mmact button{display:flex;align-items:center;gap:10px;padding:10px;min-height:44px;border:0;background:none;color:var(--ink);text-align:left;border-radius:10px;cursor:pointer;font-weight:500}
  .mmact button:hover,#mmenu .mmi:hover,#mmenu summary:hover{background:var(--line2)}
  .mmst{padding:8px 10px;font-size:12px;color:var(--muted)}
  .drawer{width:100%!important}
  #uvtt{max-width:80vw}
}
@media (max-width:380px){ #mbar .bl{font-size:9.5px} }
`;
document.head.appendChild(css);

/* ---------------- DOM ---------------- */
const header = document.querySelector("header"); const bar = header && header.querySelector(".bar");
const skip = document.createElement("a"); skip.href="#main"; skip.className="skip"; skip.textContent="Ana içeriğe geç";
skip.onclick = e => { e.preventDefault(); const m=document.getElementById("main"); m.setAttribute("tabindex","-1"); m.focus(); };
document.body.insertBefore(skip, document.body.firstChild);
const nav = document.getElementById("nav"); if(nav){ nav.setAttribute("aria-label","Ana menü"); }
const mainEl = document.getElementById("main"); if(mainEl) mainEl.setAttribute("role","main");
const tb=document.getElementById("btnTema"); if(tb) tb.setAttribute("aria-label","Temayı değiştir (açık, koyu, otomatik)");
const rb=document.getElementById("btnRehber"); if(rb) rb.setAttribute("aria-label","Kullanım rehberi");
function ikonBtn(id, ikon, ad){ const b=document.getElementById(id); if(!b) return; b.classList.add("ib"); b.title=ad; b.setAttribute("aria-label",ad); b.innerHTML=`<span aria-hidden="true">${ikon}</span><span class="sr">${ad}</span>`; }
ikonBtn("btnXlsx","📥","Excel indir"); ikonBtn("btnYedek","🗄️","Tüm veriyi indir (.zip)"); ikonBtn("btnRehber","❓","Kullanım rehberi");
function temaIkon(){ let t="auto"; try{ t=localStorage.getItem("rt_tema")||"auto"; }catch(_){ } ikonBtn("btnTema", {auto:"🌓",light:"☀️",dark:"🌙"}[t]||"🌓", "Tema: "+({auto:"otomatik",light:"açık",dark:"koyu"}[t]||"otomatik")+" (değiştirmek için tıklayın)"); }
temaIkon(); if(typeof window.temaUygula==="function"){ const o=window.temaUygula; window.temaUygula=function(){ const r=o.apply(this,arguments); temaIkon(); return r; }; }
const stx=document.getElementById("stxt"); if(stx){ new MutationObserver(()=>{ const st=document.querySelector("header .status"); if(st) st.title=stx.textContent; }).observe(stx,{childList:true,characterData:true,subtree:true}); }
const gs=document.getElementById("gsearch"); if(gs){ gs.setAttribute("aria-label","Tüm kayıtlarda ara"); gs.type="search"; }
if(bar){
  const mb=document.createElement("button"); mb.className="btn icon mnav"; mb.id="btnMenu"; mb.setAttribute("aria-label","Menüyü aç"); mb.setAttribute("aria-expanded","false"); mb.setAttribute("aria-controls","mmenu"); mb.textContent="☰";
  bar.insertBefore(mb, bar.firstChild);
  const sb=document.createElement("button"); sb.className="btn icon msrch"; sb.setAttribute("aria-label","Ara"); sb.textContent="🔍";
  const sp=bar.querySelector(".spacer"); bar.insertBefore(sb, sp?sp.nextSibling:null);
  sb.onclick = e => { e.stopPropagation(); header.classList.toggle("srch"); if(header.classList.contains("srch")) setTimeout(()=>gs&&gs.focus(),30); };
  mb.onclick = e => { e.stopPropagation(); menuAc(); };
}
const back=document.createElement("div"); back.className="mback"; back.onclick=()=>menuKapa();
const mm=document.createElement("aside"); mm.id="mmenu"; mm.setAttribute("aria-label","Menü"); mm.setAttribute("role","dialog"); mm.setAttribute("aria-modal","true"); mm.setAttribute("inert","");
const mbar=document.createElement("nav"); mbar.id="mbar"; mbar.setAttribute("aria-label","Hızlı erişim");
document.body.appendChild(back); document.body.appendChild(mm); document.body.appendChild(mbar);
let sonOdak=null;
function menuAc(){ sonOdak=document.activeElement; mobilCiz(); mm.classList.add("on"); back.classList.add("on"); mm.removeAttribute("inert"); const b=document.getElementById("btnMenu"); if(b) b.setAttribute("aria-expanded","true"); document.body.style.overflow="hidden"; setTimeout(()=>{ const x=mm.querySelector(".mmi.on")||mm.querySelector("button,a"); if(x) x.focus(); },60); }
function menuKapa(){ mm.classList.remove("on"); back.classList.remove("on"); mm.setAttribute("inert",""); const b=document.getElementById("btnMenu"); if(b) b.setAttribute("aria-expanded","false"); document.body.style.overflow=""; if(sonOdak&&sonOdak.focus) try{ sonOdak.focus(); }catch(_){ } }
window.mobilMenuKapa = menuKapa;

function izinliler(){ if(typeof PERM==="undefined"||!PERM) return []; return MENU.map(g=>({g:g.g, items:g.items.filter(([k])=>canSeeRoute(k))})).filter(g=>g.items.length); }
function rozetler(){ const m={}; document.querySelectorAll("#nav a[data-v] b.nb").forEach(b=>{ m[b.parentElement.dataset.v]=b.textContent; }); return m; }
function mobilCiz(){
  if(typeof MENU==="undefined") return;
  const G=izinliler(); const cur=curRoute(); const R=rozetler();
  const favs=((ayarim().favs)||[]).filter(k=>MENU_AD[k]&&canSeeRoute(k));
  const me=window.reaktifAuth&&window.reaktifAuth.me&&window.reaktifAuth.me();
  const st=document.getElementById("stxt");
  mm.innerHTML = `<div class="mmh"><div class="who"><b>${esc(me?me.ad:"ReaktifTakip")}</b><span class="small muted">${me?(me.admin?"Yönetici · ":"")+esc(me.username||""):""}</span></div><button class="btn icon" id="mmx" aria-label="Menüyü kapat">✕</button></div>
    <div class="mmb">
      ${favs.length?`<div class="small muted" style="padding:4px 6px">Sık kullanılanlar</div><div class="mmfav">${favs.map(k=>`<a href="#${k}" class="${k===cur?"on":""}">${ik(k)} ${esc(MENU_AD[k])}</a>`).join("")}</div>`:""}
      ${G.map(g=>{ const on=g.items.some(([k])=>k===cur); return `<details class="${on?"on":""}" ${on||G.length<=2?"open":""}><summary><span class="gi" aria-hidden="true">${GRUP_IKON[g.g]||"•"}</span>${esc(g.g)}</summary>${g.items.map(([k,l])=>`<a class="mmi${k===cur?" on":""}" href="#${k}" ${k===cur?'aria-current="page"':""}><span class="ii" aria-hidden="true">${ik(k)}</span>${esc(l)}${R[k]?`<b class="nb">${esc(R[k])}</b>`:""}</a>`).join("")}</details>`; }).join("")}
      <div class="mmact">
        ${!document.getElementById("btnXlsx")||document.getElementById("btnXlsx").hidden?"":`<button data-mm="btnXlsx"><span aria-hidden="true">📥</span>Excel indir</button>`}
        ${!document.getElementById("btnYedek")||document.getElementById("btnYedek").hidden?"":`<button data-mm="btnYedek"><span aria-hidden="true">🗄️</span>Tüm veriyi indir</button>`}
        <button data-mm="btnTema"><span aria-hidden="true">🌓</span>${esc(((document.getElementById("btnTema")||{}).title||"Tema").replace(/ \(.*\)$/,""))}</button>
        <button data-mm="btnRehber"><span aria-hidden="true">❓</span>Kullanım rehberi</button>
        ${document.getElementById("kimPw")?`<button data-mm="kimPw"><span aria-hidden="true">🔑</span>Şifremi değiştir</button>`:""}
        ${document.getElementById("kimOut")?`<button data-mm="kimOut"><span aria-hidden="true">🚪</span>Çıkış yap</button>`:""}
      </div>
      <div class="mmst">${st?esc(st.textContent):""}</div>
    </div>`;
  mm.querySelector("#mmx").onclick=()=>menuKapa();
  mm.querySelectorAll("a[href^='#']").forEach(a=>a.addEventListener("click",()=>menuKapa()));
  mm.querySelectorAll("[data-mm]").forEach(b=>b.onclick=e=>{ e.stopPropagation(); const id=b.dataset.mm; const t=document.getElementById(id); if(!t) return; if(id!=="btnTema") menuKapa(); t.click(); if(id==="btnTema") setTimeout(mobilCiz,50); });
}
function altCiz(){
  if(typeof MENU==="undefined"||typeof PERM==="undefined"||!PERM){ mbar.innerHTML=""; return; }
  const cur=curRoute(); const R=rozetler();
  const favs=((ayarim().favs)||[]).filter(k=>MENU_AD[k]&&canSeeRoute(k));
  const L=[...new Set([...favs, ...VARSAYILAN_KISA.filter(k=>MENU_AD[k]&&canSeeRoute(k))])].slice(0,4);
  const kisa=k=>({benim:"Ana sayfa",kayitlar:"Ziyaretler",uretimfis:"Fişler",uretimpanel:"Panel",program:"Program",gorevler:"Görevler",cariler:"Cariler",uretim:"Siparişler"}[k]||MENU_AD[k]);
  mbar.innerHTML = L.map(k=>`<a href="#${k}" class="${k===cur?"on":""}" ${k===cur?'aria-current="page"':""}><span class="bi" aria-hidden="true">${ik(k)}</span><span class="bl">${esc(kisa(k))}</span>${R[k]?`<b class="nb">${esc(R[k])}</b>`:""}</a>`).join("")
    + `<button type="button" id="mbMenu" aria-label="Tüm menü" aria-controls="mmenu"><span class="bi" aria-hidden="true">☰</span><span class="bl">Menü</span></button>`;
  const b=document.getElementById("mbMenu"); if(b) b.onclick=e=>{ e.stopPropagation(); menuAc(); };
}

/* masaüstü menüye simge ve klavye desteği */
function masaustuSusle(){
  document.querySelectorAll("#nav .gbtn").forEach(b=>{ if(!b.querySelector(".gi")){ const s=document.createElement("span"); s.className="gi"; s.setAttribute("aria-hidden","true"); s.textContent=GRUP_IKON[b.dataset.grp]||""; b.insertBefore(s,b.firstChild); }
    b.setAttribute("aria-haspopup","true"); b.setAttribute("aria-expanded", b.parentElement.classList.contains("open")?"true":"false");
    b.addEventListener("click",()=>setTimeout(()=>document.querySelectorAll("#nav .gbtn").forEach(x=>x.setAttribute("aria-expanded",x.parentElement.classList.contains("open")?"true":"false")),0)); });
  document.querySelectorAll("#nav .ddi a[data-v]").forEach(a=>{ if(!a.querySelector(".ii")){ const s=document.createElement("span"); s.className="ii"; s.setAttribute("aria-hidden","true"); s.textContent=ik(a.dataset.v); a.insertBefore(s,a.firstChild); } if(a.classList.contains("on")) a.setAttribute("aria-current","page"); });
  document.querySelectorAll("#nav .fav").forEach(f=>{ f.setAttribute("role","button"); f.setAttribute("tabindex","0"); f.setAttribute("aria-label",(f.classList.contains("on")?"Sık kullanılanlardan çıkar: ":"Sık kullanılanlara ekle: ")+(MENU_AD[f.dataset.fav]||"")); });
}

/* renderNav ve rozetleri sar */
if(typeof window.renderNav==="function"){ const o=window.renderNav; window.renderNav=function(){ const r=o.apply(this,arguments); try{ masaustuSusle(); altCiz(); if(mm.classList.contains("on")) mobilCiz(); }catch(_){ } return r; }; }
if(typeof window.updateBadges==="function"){ const o=window.updateBadges; window.updateBadges=function(){ const r=o.apply(this,arguments); try{ altCiz(); }catch(_){ } return r; }; }
window.addEventListener("hashchange",()=>{ header&&header.classList.remove("srch"); setTimeout(()=>{ try{ altCiz(); }catch(_){ } },0); });
setTimeout(()=>{ try{ renderNav(); }catch(_){ } },0);

/* ---------------- tablolar: mobil kart etiketleri + klavye ---------------- */
function etiketle(){
  const main=document.getElementById("main"); if(!main) return;
  main.querySelectorAll(".tablewrap > table:not([data-lb]), .card table:not([data-lb])").forEach(t=>{
    t.setAttribute("data-lb","1");
    if(t.classList.contains("umap")||t.closest(".uocg")||!t.tHead) return;
    const H=[...t.tHead.rows[t.tHead.rows.length-1].cells].map(th=>th.textContent.replace(/\s+/g," ").trim());
    if(H.length<2) return;
    t.classList.add("mcard");
    [...t.tBodies].forEach(tb=>[...tb.rows].forEach(tr=>{ let c=0; [...tr.cells].forEach((td,j)=>{ if(!td.hasAttribute("data-label")) td.setAttribute("data-label", H[c]||""); c+=td.colSpan||1;
      if(j>0 && td.childNodes.length>1 && !td.querySelector("input,select,textarea,button")){ const w=document.createElement("span"); w.className="tv"; while(td.firstChild) w.appendChild(td.firstChild); td.appendChild(w); } }); }));
  });
  main.querySelectorAll("tr.click:not([tabindex]), .kpi.kclick:not([tabindex]), .uocr:not([tabindex]), [data-ugun]:not(tr):not([tabindex])").forEach(el=>{ el.setAttribute("tabindex","0"); if(!el.getAttribute("role")) el.setAttribute("role","button"); });
}
/* ---------- "👥 Tüm ekip" kısayolu: personel / sorumlu seçilen her yerde ---------- */
const EKIP_SEC = { psel:"__ekip", fpersonel:"", zwp:"", tkp:"", gtp:"", hrp:"", raPer:"", csorumlu:"", gatanan:"", tsor:"", urs:"", gkim:"", rsel:null };
const EKIP_GRUP = { gkim:["gatanan","gkim"] };   // tek düğme birden çok seçimi sıfırlar
const EKIP_ATLA = new Set(["gatanan"]);
function ekipLinkleri(){
  for(const [id, deger] of Object.entries(EKIP_SEC)){
    if(EKIP_ATLA.has(id) && document.getElementById("gkim")) continue;
    const sel=document.getElementById(id); if(!sel || sel.dataset.ekip) continue;
    sel.dataset.ekip="1";
    if(deger!==null && ![...sel.options].some(o=>o.value===deger)) continue;
    const b=document.createElement("button"); b.type="button"; b.className="btn sm ekipbtn";
    const aktif = id==="rsel" ? false : (EKIP_GRUP[id]||[id]).every(x=>{ const e=document.getElementById(x); return !e||e.value===EKIP_SEC[x]; });
    if(aktif){ b.classList.add("primary"); b.setAttribute("aria-pressed","true"); } else b.setAttribute("aria-pressed","false");
    b.innerHTML='<span aria-hidden="true">👥</span> Tüm ekip'; b.title="Tüm ekibin kayıtlarını göster";
    b.onclick=async()=>{ if(id==="rsel"){ const r=document.getElementById("rme"); if(r) r.click(); return; }
      for(const x of (EKIP_GRUP[id]||[id])){ const e=document.getElementById(x); if(!e||e.value===EKIP_SEC[x]) continue; e.value=EKIP_SEC[x]; e.dispatchEvent(new Event("change",{bubbles:true})); await new Promise(r=>setTimeout(r,30)); } };
    const yer=sel.closest("label")||sel; yer.insertAdjacentElement("afterend", b);
  }
}
let bekle=false;
new MutationObserver(()=>{ if(bekle) return; bekle=true; requestAnimationFrame(()=>{ bekle=false; try{ etiketle(); }catch(_){ } try{ ekipLinkleri(); }catch(_){ } }); }).observe(document.getElementById("main")||document.body,{childList:true,subtree:true});

document.addEventListener("keydown", e=>{
  if(e.key==="Escape"){
    if(mm.classList.contains("on")){ menuKapa(); return; }
    if(header&&header.classList.contains("srch")){ header.classList.remove("srch"); return; }
    const acik=document.querySelector("#nav .grp.open"); if(acik){ acik.classList.remove("open"); const b=acik.querySelector(".gbtn"); if(b){ b.setAttribute("aria-expanded","false"); b.focus(); } return; }
    const km=document.getElementById("kimMenu"); if(km&&!km.hidden){ km.hidden=true; return; }
  }
  if((e.key==="Enter"||e.key===" ") && e.target && e.target.getAttribute && e.target.getAttribute("role")==="button" && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)){ e.preventDefault(); e.target.click(); }
  if(mm.classList.contains("on") && e.key==="Tab"){ const F=[...mm.querySelectorAll("a[href],button,summary")].filter(x=>x.offsetParent!==null); if(!F.length) return; const a=F[0], z=F[F.length-1];
    if(e.shiftKey && document.activeElement===a){ e.preventDefault(); z.focus(); } else if(!e.shiftKey && document.activeElement===z){ e.preventDefault(); a.focus(); } }
  // masaüstü açılır menüde ok tuşları
  const dd=e.target&&e.target.closest&&e.target.closest("#nav .grp");
  if(dd && (e.key==="ArrowDown"||e.key==="ArrowUp")){ const L=[...dd.querySelectorAll(".dd a")]; if(!dd.classList.contains("open")){ dd.querySelector(".gbtn").click(); }
    e.preventDefault(); const i=L.indexOf(document.activeElement); const n=e.key==="ArrowDown"?(i+1)%L.length:(i<=0?L.length-1:i-1); setTimeout(()=>L[n]&&L[n].focus(),0); }
});
if("serviceWorker" in navigator && location.protocol==="https:") window.addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
document.addEventListener("click", e=>{ if(header&&header.classList.contains("srch")&&!e.target.closest(".gsw")&&!e.target.closest(".msrch")) header.classList.remove("srch"); });
})();
