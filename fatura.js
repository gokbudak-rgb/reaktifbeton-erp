/* ================= Fatura kontrol modülü (ReaktifTakip) =================
   Veri: db "fatura/<YYYY-AA>" (bir ay = bir belge; f: {id: fatura}), "faturaAyar/genel" (ayarlar).
   İkisi de veritabanı kuralıyla yalnız yöneticilere açıktır. Ziyaret kayıtları (ALL) eşleştirme için okunur. */
(function(){
"use strict";
const AYLAR=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const KATS=[['Hammadde','#3b82c4'],['Ticari mal & fason','#2a9d8f'],['Tadilat & demirbaş','#8b6fd1'],['Organizasyon & etkinlik','#c86b98'],['Danışmanlık','#d4a017'],
 ['Nakliye & kargo','#e07b39'],['Personel yemeği','#7a8b3a'],['Makine & ekipman','#5a7fa8'],['Elektronik & telefon','#d9534f'],['Kalıp','#4caf50'],['Araç bakım & muayene','#a0785a'],
 ['Belgelendirme & test','#6c8ebf'],['Enerji & haberleşme','#3fa7a0'],['Hırdavat, elektrik & sarf','#9a8c5b'],['Yemek & ikram','#e06666'],['Seyahat – konaklama','#9b7fd6'],
 ['Akaryakıt','#2f6fb0'],['Seyahat – uçak','#45a3c9'],['Palet & ambalaj','#b5893a'],['Bakım & yedek parça','#8a6f4d'],['İş güvenliği & kıyafet','#6aa84f'],
 ['Araç kiralama & otopark','#d08a2e'],['Ofis, mutfak & temizlik','#999966'],['Giyim','#cc6699'],['Yazılım & bilişim','#607d8b'],['Diğer','#8a9199']];
const KCOL=Object.fromEntries(KATS),KAD=KATS.map(k=>k[0]);
const DURUMLAR=[['Bekliyor','muted'],['Onaylandı','ok'],['İncelenecek','warn'],['Reddedildi','bad']];
const ESLE_VARS=['Seyahat – uçak','Seyahat – konaklama','Araç kiralama & otopark','Yemek & ikram'];
const AYAR0={merkezIl:'Bursa',otoEsle:true,esik:250000,sapma:3,fiyatEsik:5,esleKat:ESLE_VARS,katMap:{}};
const TL=(n,d=0)=>(n<0?'−':'')+Math.abs(+n||0).toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d})+' ₺';
const K=n=>Math.abs(n)>=1e6?(n/1e6).toLocaleString('tr-TR',{maximumFractionDigits:1})+' mn':Math.abs(n)>=1000?(n/1000).toLocaleString('tr-TR',{maximumFractionDigits:0})+' b':Math.round(n)+'';
const PC=v=>(v>0?'+':v<0?'−':'')+'%'+Math.abs(v).toLocaleString('tr-TR',{maximumFractionDigits:v&&Math.abs(v)<10?1:0});
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addD=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return key(d)};
const fd=s=>{if(!s)return'';const d=dt(s);return d.getDate()+' '+AYLAR[d.getMonth()]};
const fdy=s=>s?fd(s)+' '+s.slice(0,4):'';
const ayAd=a=>{if(!a)return'';const[y,m]=a.split('-');return AYLAR[+m-1]+' '+y};
const ayOnce=a=>{const[y,m]=a.split('-').map(Number);const d=new Date(y,m-2,1);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`};
const katla=s=>String(s||'').toLocaleLowerCase('tr-TR').replace(/[çğıöşüâî]/g,c=>({ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u',â:'a',î:'i'}[c])).replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const ilN=s=>{if(!s)return null;try{return(typeof ilBul==='function'&&ilBul(s))||s}catch(_){return s}};
const med=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y),m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2};
const H=s=>typeof esc==='function'?esc(s==null?'':String(s)):String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- stil ---------- */
const css=document.createElement('style');css.textContent=`
.fkm .fktabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid var(--line);margin-bottom:16px}
.fkm .fktabs button{flex:none;border:0;background:none;padding:9px 12px;color:var(--muted);font:inherit;font-weight:500;border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer;white-space:nowrap}
.fkm .fktabs button.on{color:var(--accent);border-bottom-color:var(--accent)}
.fkm .fktabs button i{font-style:normal;font-size:11px;background:var(--bad-ink,#c0392b);color:#fff;border-radius:10px;padding:0 6px;margin-left:5px}
.fkm h2.fkh{font-size:clamp(20px,2.6vw,28px);font-weight:400;margin:4px 0 14px;line-height:1.2}.fkm h2.fkh b{font-weight:700}
.fkm .fkbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
.fkm .fkbar select,.fkm .fkbar input{padding:6px 8px}
.fkm .fkk{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:16px}
@media(max-width:900px){.fkm .fkk{grid-template-columns:repeat(2,minmax(0,1fr))}}
.fkm .fkk .kpi{min-width:0}.fkm .fkk .kpi b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.fkm .fkk .kpi em{display:block;font-style:normal;font-size:12px;color:var(--muted)}
.fkm .fkk .kpi[data-fk]{cursor:pointer}.fkm .fkk .kpi[data-fk]:hover{border-color:var(--accent)}
.fkm .fkg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:14px;margin-bottom:14px}
.fkm .card{margin-bottom:14px}.fkm .card h3{margin:0 0 2px;font-size:16px}.fkm .card>p{margin:0 0 10px;font-size:13px;color:var(--muted)}
.fkm .fkrows,.fkdr .fkrows{display:grid;gap:6px}
.fkm .fkrow,.fkdr .fkrow{display:grid;grid-template-columns:minmax(110px,200px) minmax(0,1fr) auto;gap:10px;align-items:center;font-size:13px;border-radius:6px;padding:3px 6px;margin:-3px -6px}
.fkm .fkrow[data-fk]:hover{background:var(--line2);cursor:pointer}
.fkm .fkb{height:11px;background:var(--line2);border-radius:6px;overflow:hidden;position:relative}.fkm .fkb b{position:absolute;inset:0 auto 0 0;border-radius:6px}
.fkm .fkb .p{position:absolute;top:-2px;bottom:-2px;width:2px;background:var(--ink)}
.fkm .num,.fkdr .num{font-variant-numeric:tabular-nums;white-space:nowrap}.fkm td.r,.fkm th.r,.fkdr td.r{text-align:right}
.fkm .up,.fkdr .up{color:var(--bad-ink)}.fkm .down,.fkdr .down{color:var(--ok-ink)}
.fkm .tag,.fkdr .tag{font-size:11px;padding:1px 7px;border-radius:20px;background:var(--line2);color:var(--muted);white-space:nowrap;display:inline-block}
.fkm .tag.ok,.fkdr .tag.ok{background:var(--ok-soft,#e3f4e6);color:var(--ok-ink)}.fkm .tag.bad,.fkdr .tag.bad{background:var(--bad-soft,#fbe4e1);color:var(--bad-ink)}
.fkm .tag.warn,.fkdr .tag.warn{background:var(--warn-soft,#fdf1d8);color:var(--warn-ink,#8a5a00)}.fkm .tag.info,.fkdr .tag.info{background:var(--accent-soft);color:var(--accent)}
.fkm .dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;vertical-align:middle}
.fkm table.fkt{width:100%;border-collapse:collapse;font-size:13px}.fkm table.fkt td,.fkm table.fkt th{padding:7px 8px;border-bottom:1px solid var(--line2);vertical-align:top;text-align:left}
.fkm table.fkt th{font-weight:500;color:var(--muted);font-size:12px;white-space:nowrap;position:sticky;top:0;background:var(--panel)}
.fkm table.fkt th[data-fksort]{cursor:pointer}.fkm table.fkt tr[data-fkac]:hover td{background:var(--line2);cursor:pointer}
.fkm table.fkt tr.sel td{background:var(--accent-soft)}
.fkm .fkac{font-size:12px;color:var(--muted);max-width:420px}
.fkm .fksel{position:sticky;bottom:0;z-index:5;background:var(--panel);border:1px solid var(--accent);border-radius:10px;padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;box-shadow:0 -4px 18px rgba(0,0,0,.08)}
.fkm .find{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.fkm .find li{padding:8px 10px 8px 12px;border-left:3px solid var(--line);font-size:14px;background:var(--line2);border-radius:0 8px 8px 0}
.fkm .find li.y{border-color:var(--bad-ink)}.fkm .find li.o{border-color:var(--warn-ink,#c98a00)}.fkm .find li.b{border-color:var(--accent)}
.fkm .find li .fl{font-size:12px;color:var(--muted);margin-top:4px;display:flex;flex-wrap:wrap;gap:4px 10px}
.fkm .find li .fl a{white-space:nowrap}
.fkm .drop{border:2px dashed var(--line);border-radius:10px;padding:28px 16px;text-align:center}.fkm .drop.over{border-color:var(--accent);background:var(--accent-soft)}
.fkm .cols{display:flex;align-items:flex-end;gap:3px;height:160px;padding-top:8px}
.fkm .cols div{flex:1;min-width:3px;background:#3b82c4;border-radius:3px 3px 0 0;position:relative}
.fkm .cols div:hover{filter:brightness(1.15)}
.fkm .colx{display:flex;gap:3px;font-size:10px;color:var(--muted)}.fkm .colx span{flex:1;text-align:center;min-width:3px;overflow:hidden}
.fkdr h4{margin:16px 0 8px;font-size:13px;color:var(--muted);font-weight:500}
.fkdr table{width:100%;border-collapse:collapse;font-size:13px}.fkdr td,.fkdr th{padding:6px;border-bottom:1px solid var(--line2);vertical-align:top;text-align:left}
.fkdr .fkkv{display:grid;grid-template-columns:130px minmax(0,1fr);gap:6px 12px;font-size:13px}.fkdr .fkkv b{font-weight:500;color:var(--muted)}
.fkdr .fkvis{display:grid;gap:4px;max-height:320px;overflow:auto;border:1px solid var(--line2);border-radius:8px;padding:6px}
.fkdr .fkvis label{display:flex;gap:8px;align-items:flex-start;font-size:13px;padding:3px 4px;border-radius:6px}.fkdr .fkvis label:hover{background:var(--line2)}
.fkdr .fkdurum{display:flex;gap:6px;flex-wrap:wrap}.fkdr .fkdurum .btn.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
#fktip{position:fixed;pointer-events:none;z-index:1000;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:12px;max-width:300px;display:none;box-shadow:0 6px 20px rgba(0,0,0,.25);white-space:pre-line}
`;document.head.appendChild(css);
const tip=document.createElement('div');tip.id='fktip';document.body.appendChild(tip);
document.addEventListener('pointermove',e=>{const el=e.target.closest&&e.target.closest('[data-fktip]');if(!el){tip.style.display='none';return}
  tip.textContent=el.dataset.fktip;tip.style.display='block';const w=tip.offsetWidth,h=tip.offsetHeight;
  tip.style.left=Math.min(innerWidth-w-8,e.clientX+14)+'px';tip.style.top=(e.clientY+h+20>innerHeight?e.clientY-h-10:e.clientY+14)+'px'});

/* ---------- veri ---------- */
const DOCS=new Map();let AYAR={...AYAR0},subbed=false,loaded=false,err='';
function subscribe(){
  if(subbed||typeof db==='undefined'||!db)return;subbed=true;
  const t=setTimeout(()=>{if(!loaded){err='zaman';loaded=true;render()}},10000);
  db.collection('fatura').onSnapshot(snap=>{for(const ch of snap.docChanges()){if(ch.type==='removed')DOCS.delete(ch.doc.id);else DOCS.set(ch.doc.id,ch.doc.data())}
    if(!snap.metadata||!snap.metadata.fromCache){clearTimeout(t);loaded=true;err=''}dirty=true;render()},e=>{clearTimeout(t);err=(e&&e.code)||'hata';loaded=true;render()});
  db.collection('faturaAyar').onSnapshot(snap=>{const d=snap.docs.find(x=>x.id==='genel');AYAR={...AYAR0,...((d&&d.data())||{})};dirty=true;render()},()=>{});
}
let F=[],BYID=new Map(),dirty=true,AYLARV=[];
function build(){
  if(!dirty)return;dirty=false;F=[];
  for(const[ay,d]of DOCS){if(!d||!d.f)continue;for(const[id,x]of Object.entries(d.f)){if(!x||x.sil)continue;
    const kat=(AYAR.katMap&&AYAR.katMap[x.vkn+'|'+x.id])||(x.katOv)||(AYAR.katMap&&AYAR.katMap[x.vkn])||x.kat||'Diğer';
    F.push({...x,id,ay,kat:KAD.includes(kat)?kat:'Diğer',top:+x.toplam||+x.tutar||0,tutar:x.tutar!=null?+x.tutar:+x.toplam||0,tip:x.tip||'SATIS',durum:x.durum||'Bekliyor'})}}
  F.sort((a,b)=>a.tarih<b.tarih?1:a.tarih>b.tarih?-1:b.top-a.top);
  BYID=new Map(F.map(x=>[x.id,x]));AYLARV=[...new Set(F.map(x=>x.ay))].sort();
  KONTROL=null;
}
const ofAy=a=>F.filter(x=>x.ay===a);
const sum=a=>a.reduce((q,x)=>q+x.top,0);
function aylikKat(a){const o={};for(const x of ofAy(a))o[x.kat]=(o[x.kat]||0)+x.top;return o}

/* ---------- ziyaret eşleştirme ---------- */
function ziyaretler(){return(typeof ALL!=='undefined'?ALL:[]).filter(v=>!v.sil&&v.tarih&&v.personel&&!(v.sonuc&&(v.sonuc.durum==='İptal'||v.sonuc.durum==='Ertelendi')))}
let VGUN=null,VGUNn=-1;
function vGun(){const L=ziyaretler();if(VGUN&&VGUNn===L.length)return VGUN;VGUN=new Map();for(const v of L){const a=VGUN.get(v.tarih)||[];a.push(v);VGUN.set(v.tarih,a)}VGUNn=L.length;return VGUN}
const ESD={tam:['Uyumlu','ok','Aynı tarihlerde, aynı ilde ziyaret var'],tarih:['Tarih uyumlu','info','Aynı tarihlerde ziyaret var; faturada il bilgisi yok, il kontrol edilemedi'],
  il:['İl uyuşmuyor','bad','Aynı tarihlerde ziyaret var ama faturadaki il hiçbir ziyaretin ilinde değil'],yok:['Ziyaret yok','bad','Fatura tarihlerinde (±1 gün) ziyaret kaydı yok'],
  yd:['Yurt dışı','warn','Yurt dışı seyahat; ziyaret kaydı beklenmiyor'],elle:['Eşleştirildi','ok','Elle eşleştirildi'],atla:['Ziyaret dışı','muted','Ziyaretle ilgisi olmadığı işaretlendi'],
  kapali:['Eşleştirilmedi','muted','Otomatik eşleştirme kapalı; seçip elle eşleştirebilirsiniz'],merkez:['Merkez ilde','muted','Merkez ilde (yerel) harcama; ziyaret aranmadı']};
function esleGerek(x){return!!(x.sey||(AYAR.esleKat||[]).includes(x.kat))}
function aralik(x){const s=x.sey||{};const bas=s.bas||x.tarih,bit=s.bit||s.bas||x.tarih;return[bas,bit]}
function adaylar(x,kisi){
  const[bas,bit]=aralik(x),G=vGun(),out=[];if(!bas)return out;
  for(let d=addD(bas,-1);d<=addD(bit,1);d=addD(d,1)){for(const v of(G.get(d)||[]))if(!kisi||v.personel===kisi)out.push(v)}
  return out;
}
function esle(x){
  const e=x.esle||{};const s=x.sey||{};
  if(e.yok)return{durum:'atla',es:[],kisi:null};
  if(e.ziyaret&&e.ziyaret.length){const es=e.ziyaret.map(no=>(typeof ALL!=='undefined'?ALL:[]).find(v=>v.no===no)).filter(Boolean);return{durum:'elle',es,kisi:e.kisi||(es[0]&&es[0].personel)||null}}
  const il=((s.il&&s.il.length?s.il:(x.il?[x.il]:[]))).filter(Boolean);
  const mz=AYAR.merkezIl||'Bursa';if(!s.kisi&&il.length&&il.every(i=>ilN(i)===ilN(mz))&&/Yemek|konaklama/.test(x.kat))return{durum:'merkez',es:[],kisi:e.kisi||null};
  if(il.length&&il.every(i=>i==='Yurt dışı'))return{durum:'yd',es:[],kisi:s.kisi||e.kisi||null};
  if(!AYAR.otoEsle&&!e.kisi)return{durum:'kapali',es:[],kisi:s.kisi||null};
  const kisi=e.kisi||s.kisi||null;let tum=adaylar(x,kisi);
  if(!tum.length)return{durum:'yok',es:[],kisi};
  const ilS=new Set(il.map(ilN));
  if(ilS.size){const es=tum.filter(v=>ilS.has(ilN(v.il)));
    if(es.length){const k=kisi||enCok(es);return{durum:'tam',es:es.filter(v=>v.personel===k),kisi:k}}
    return{durum:'il',es:tum.slice(0,6),kisi:kisi||enCok(tum)}}
  const[bas,bit]=aralik(x);const ic=tum.filter(v=>v.tarih>=bas&&v.tarih<=bit);const k=kisi||enCok(ic.length?ic:tum);
  return{durum:'tarih',es:(ic.length?ic:tum).filter(v=>v.personel===k),kisi:k};
}
function enCok(L){const c={};for(const v of L)c[v.personel]=(c[v.personel]||0)+1;return Object.entries(c).sort((a,b)=>b[1]-a[1])[0]?.[0]||null}
const vTxt=v=>`#${v.no} · ${fd(v.tarih)} · ${H(v.yer||(typeof visitText==='function'?visitText(v):'')||'')}${v.il?` (${H(v.il)})`:''}`;
const vLink=v=>`<a href="#" data-fkvis="${v.no}" title="Ziyaret kaydını aç">#${v.no}</a> ${fd(v.tarih)} · ${H(v.yer||(typeof visitText==='function'?visitText(v):'')||'')}${v.il?` <span class="muted">(${H(v.il)})</span>`:''}`;

/* ---------- kontrol kuralları ---------- */
let KONTROL=null;
const SEV={y:['Yüksek','bad'],o:['Orta','warn'],b:['Bilgi','info']};
const KISA={mukerrer:'Mükerrer şüphesi',ayniref:'Aynı rezervasyon',yuksek:'Yüksek tutar',sapma:'Olağandışı tutar',katsapma:'Kategoriye göre yüksek',fiyatart:'Fiyat artışı',fiyatdus:'Fiyat düşüşü',donem:'Eski tarihli hizmet',kisisel:'Kişisel olabilir',sifir:'0 TL',ziyaret:'Ziyaretle uyuşmuyor',yurtdisi:'Yurt dışı',vade:'Vadesi geçmiş'};
const KISISEL=/iphone|whoop|alkoll|şarap|sarap|gömlek|gomlek|redmi|saat\b/i;
function refAnahtar(x){const r=(x.ref||[]).join(' ');const m=r.match(/NOT:\s*([0-9A-Z]{6,10})\s*\//);return m?m[1]:null}
function kontrol(){
  if(KONTROL)return KONTROL;
  const L=[],flag=new Map();const add=(kod,sev,baslik,acik,ids)=>{ids=ids.filter(id=>{const x=BYID.get(id);return x&&!(x.yoksay||[]).includes(kod)});if(!ids.length)return;
    L.push({kod,sev,baslik,acik,ids});for(const id of ids){const a=flag.get(id)||[];a.push({kod,sev,baslik});flag.set(id,a)}};
  // 1) mükerrer
  const g=new Map();for(const x of F){const r=refAnahtar(x);const k=[x.vkn,Math.round(x.top*100),r||x.tarih].join('|');const a=g.get(k)||[];a.push(x);g.set(k,a)}
  for(const a of g.values())if(a.length>1){const x=a[0],r=refAnahtar(x);
    add('mukerrer','y',`Mükerrer şüphesi: ${x.satici}, ${a.length} fatura × ${TL(x.top,2)}`,r?`Aynı rezervasyon/PNR (${r}) ile aynı tutarda ${a.length} fatura kesilmiş. Ayrı kişiler için olabilir; faturalarda kişi sayısı 1 görünüyor.`:`Aynı gün, aynı tedarikçiden aynı tutarda ${a.length} fatura. Ayrı alımlar olabilir, kontrol edin.`,a.map(y=>y.id))}
  // 1b) aynı referans farklı tutar
  const gr=new Map();for(const x of F){const r=refAnahtar(x);if(!r)continue;const a=gr.get(x.vkn+'|'+r)||[];a.push(x);gr.set(x.vkn+'|'+r,a)}
  for(const[k,a]of gr)if(a.length>1&&new Set(a.map(y=>Math.round(y.top))).size>1)add('ayniref','o',`Aynı rezervasyon farklı tutarlarla: ${k.split('|')[1]} (${a.length} fatura)`,`${a.map(y=>TL(y.top,2)).join(', ')}. Biri iptal/değişiklik faturası olabilir.`,a.map(y=>y.id));
  // 2) yüksek tutar
  const es=+AYAR.esik||250000;const yu=F.filter(x=>x.top>=es);
  if(yu.length)add('yuksek','o',`${TL(es)} üzerindeki faturalar (${yu.length})`,'Onay vermeden önce sözleşme, sipariş ve teslimatla karşılaştırın.',yu.map(x=>x.id));
  // 3) tedarikçi geçmişinden sapma
  const byV=new Map();for(const x of F){const a=byV.get(x.vkn)||[];a.push(x);byV.set(x.vkn,a)}
  for(const a of byV.values()){if(a.length<3)continue;for(const x of a){const m=med(a.filter(y=>y!==x).map(y=>y.top));if(m>0&&x.top>=m*(+AYAR.sapma||3)&&x.top-m>5000)
    add('sapma','o',`${x.satici}: olağandışı yüksek tutar`,`${TL(x.top)} — bu tedarikçinin diğer faturalarının ortancası ${TL(m)} (${(x.top/m).toLocaleString('tr-TR',{maximumFractionDigits:1})} kat).`,[x.id])}}
  // 4) kategori içinde aykırı
  const byK=new Map();for(const x of F){const a=byK.get(x.kat)||[];a.push(x);byK.set(x.kat,a)}
  for(const[k,a]of byK){if(a.length<5||!['Yemek & ikram','Seyahat – konaklama','Seyahat – uçak','Araç kiralama & otopark','Ofis, mutfak & temizlik'].includes(k))continue;const m=med(a.map(y=>y.top));for(const x of a)if(m>0&&x.top>=m*6&&x.top>=15000&&x.top-m>10000)
    add('katsapma','o',`${k}: kategoriye göre çok yüksek`,`${x.satici} ${TL(x.top)} — kategori ortancası ${TL(m)}.`,[x.id])}
  // 5) birim fiyat değişimi
  for(const p of fiyatlar())if(Math.abs(p.deg)>=(+AYAR.fiyatEsik||5)){const art=p.deg>0;
    add(art?'fiyatart':'fiyatdus',art?'o':'b',`${art?'Birim fiyat artışı':'Birim fiyat düşüşü'}: ${p.ad}`,`${p.satici}: ${TL(p.ilk.f,2)} → ${TL(p.son.f,2)} / ${p.birim} (${PC(p.deg)}) · ${fd(p.ilk.tarih)} → ${fd(p.son.tarih)}`,[p.son.id])}
  // 6) dönem dışı hizmet
  for(const x of F){const s=x.sey;if(s&&s.bit&&x.tarih&&(dt(x.tarih)-dt(s.bit))/864e5>31)add('donem','o','Eski tarihli hizmet faturalanmış',`${x.satici}: hizmet ${fdy(s.bas)}–${fdy(s.bit)}, fatura ${fdy(x.tarih)}. Daha önce ödenmiş olabilir.`,[x.id])}
  // 7) kişisel nitelikli olabilir
  for(const x of F){const neden=[];const t=[x.ac,...(x.kalem||[]).map(k=>k.ad)].join(' ');
    if(KISISEL.test(t))neden.push('ürün kişisel kullanım niteliğinde olabilir');if(x.kat==='Giyim')neden.push('giyim alımı');
    if(x.alici)neden.push(`alıcı adı şirket değil (${x.alici})`);if(x.teslimat)neden.push(`teslimat adresi fabrika dışında: ${x.teslimat}`);
    if(neden.length)add('kisisel','o',`Şirket gideri olarak kontrol edin: ${x.satici}`,`${TL(x.top)} · ${neden.join('; ')}.`,[x.id])}
  // 8) sıfır tutar
  const z=F.filter(x=>!x.top);if(z.length)add('sifir','b','Tutarı 0 olan faturalar','Ücretsiz numune ya da iade olabilir; kayıt için onaylayın.',z.map(x=>x.id));
  // 9) ziyaretle uyuşmayan seyahat
  for(const x of F){if(!esleGerek(x))continue;const r=esle(x);if(r.durum==='il'||r.durum==='yok')add('ziyaret','o',`${ESD[r.durum][0]}: ${x.satici}`,`${x.ac||''} · ${TL(x.top)}`,[x.id]);
    else if(r.durum==='yd')add('yurtdisi','b',`Yurt dışı seyahat: ${x.satici}`,`${x.ac||''} · ${TL(x.top)} · ziyaret kaydı yok.`,[x.id])}
  // 10) vade
  const bug=typeof todayStr==='function'?todayStr():key(new Date());
  const vg=F.filter(x=>x.odeme==='havale'&&x.vade&&x.vade<bug&&!x.odendi);
  if(vg.length)add('vade','b',`Vadesi geçmiş, ödendi işaretlenmemiş: ${vg.length} fatura (${TL(sum(vg))})`,'Muhasebeden ödenenleri “Ödendi” olarak işaretleyebilirsiniz; ödeme bilgisi faturada yer almıyor.',vg.map(x=>x.id));
  const ord={y:0,o:1,b:2};L.sort((a,b)=>ord[a.sev]-ord[b.sev]);
  KONTROL={L,flag};return KONTROL;
}
function fiyatlar(){
  const m=new Map();for(const x of[...F].sort((a,b)=>a.tarih<b.tarih?-1:1))for(const k of x.kalem||[]){if(!k.f||/fiyat fark|hgs|premium/i.test(k.ad))continue;const kk=x.vkn+'|'+katla(k.ad);const o=m.get(kk)||{ad:k.ad,satici:x.satici,birim:k.b,L:[]};o.L.push({f:+k.f,m:+k.m,tarih:x.tarih,id:x.id});m.set(kk,o)}
  return[...m.values()].filter(o=>o.L.length>1).map(o=>{o.ilk=o.L[0];o.son=o.L[o.L.length-1];o.deg=(o.son.f-o.ilk.f)/o.ilk.f*100;o.min=Math.min(...o.L.map(z=>z.f));o.max=Math.max(...o.L.map(z=>z.f));return o}).sort((a,b)=>Math.abs(b.deg)-Math.abs(a.deg));
}

/* ---------- durum ---------- */
const U={v:'genel',ay:null,q:'',kat:'',durum:'',uy:'',ted:'',odeme:'',gun:'',sort:'tarih',dir:-1,sel:new Set(),zf:'',zg:'fatura',zk:'',ks:''};
const VIEWS=[['genel','Genel bakış'],['liste','Faturalar'],['kontrol','Kontrol ve uyarılar'],['kategori','Kategori ve tedarikçi'],['fiyat','Birim fiyatlar'],['ziyaret','Ziyaretlerle eşleştir'],['yukle','Fatura yükle'],['ayar','Ayarlar']];
const durTag=d=>{const c=(DURUMLAR.find(x=>x[0]===d)||[])[1]||'muted';return`<span class="tag ${c==='muted'?'':c}">${H(d)}</span>`};
const katTag=k=>`<span class="tag" style="color:${KCOL[k]||'inherit'}">${H(k)}</span>`;
const fLink=(x,t)=>`<a href="#" data-fkac="${x.id}">${t==null?H(x.satici):t}</a>`;

/* ---------- görünümler ---------- */
function vGenel(){
  const a=U.ay,L=ofAy(a),onA=ayOnce(a),P=ofAy(onA),T=sum(L),TP=sum(P);
  const onceki=AYLARV.filter(z=>z<a).slice(-3),ort=onceki.length?onceki.reduce((q,z)=>q+sum(ofAy(z)),0)/onceki.length:0;
  const bek=L.filter(x=>x.durum==='Bekliyor'),{flag,L:FL}=kontrol(),uy=L.filter(x=>(flag.get(x.id)||[]).some(f=>f.sev!=='b'));
  const sey=L.filter(esleGerek),seyOk=sey.filter(x=>['tam','tarih','elle'].includes(esle(x).durum));
  const k=(lbl,val,sub,fk,cls)=>`<div class="kpi" ${fk?`data-fk="${fk}" role="button" tabindex="0"`:''}><b class="${cls||''}">${val}</b><span>${lbl}</span>${sub?`<em class="${/^\+/.test(sub)?'up':''}">${sub}</em>`:''}</div>`;
  const KT=aylikKat(a),KP=aylikKat(onA),kats=Object.entries(KT).sort((x,y)=>y[1]-x[1]),mx=Math.max(1,...kats.map(z=>Math.max(z[1],KP[z[0]]||0)));
  const gun={};for(const x of L)gun[x.tarih]=(gun[x.tarih]||0)+x.top;
  const[y,m]=a.split('-').map(Number),gs=new Date(y,m,0).getDate(),gl=[];for(let i=1;i<=gs;i++){const d=`${a}-${String(i).padStart(2,'0')}`;gl.push([d,gun[d]||0])}
  const gmx=Math.max(1,...gl.map(z=>z[1]));
  const buyuk=[...L].sort((p,q)=>q.top-p.top).slice(0,10);
  const normal=onceki.length?(()=>{const d=(T-ort)/ort*100;return`<p style="font-size:15px;margin:0 0 6px">${Math.abs(d)<15?'Bu ay <b>normal aralıkta</b>':d>0?'Bu ay <b class="up">ortalamanın üzerinde</b>':'Bu ay <b class="down">ortalamanın altında</b>'}: ${TL(T)}, son ${onceki.length} ayın ortalaması ${TL(ort)} (${PC(d)}).</p>`})()
    :`<p style="margin:0 0 6px">Karşılaştırma için önceki ay verisi yok. ${ayAd(onA)} ve önceki ayların faturalarını <a href="#" data-fkv="yukle">yüklediğinizde</a> artış ve “bu ay normal mi” karşılaştırması burada kendiliğinden yapılır. Şimdilik ay içi kontroller aşağıda.</p>`;
  const ozet=FL.filter(f=>f.ids.some(id=>BYID.get(id)?.ay===a)).slice(0,8);
  return`<h2 class="fkh"><b>${ayAd(a)}</b> faturaları</h2>
  <div class="fkk">${k('Toplam (KDV dahil)',H(TL(T)),TP?`${PC((T-TP)/TP*100)} ${ayAd(onA).split(' ')[0]}’a göre`:`${L.length} fatura`,'liste')}
  ${k('Onay bekleyen',bek.length+' fatura',TL(sum(bek)),'durum:Bekliyor')}
  ${k('Uyarılı fatura',uy.length,TL(sum(uy)),'uy:1',uy.length?'up':'')}
  ${k('Seyahat ve yemek',TL(sum(sey)),`${seyOk.length}/${sey.length} ziyaretle eşleşti`,'ziyaret')}
  ${k('Tedarikçi',new Set(L.map(x=>x.vkn)).size,`${L.filter(x=>x.durum==='Onaylandı').length} fatura onaylandı`,'kategori')}</div>
  <div class="card"><h3>Bu ay normal mi?</h3>${normal}
   ${ozet.length?`<ul class="find">${ozet.map(f=>`<li class="${f.sev}"><b>${H(f.baslik)}</b><div class="fl">${H(f.acik)}</div></li>`).join('')}</ul><p style="margin:10px 0 0"><a href="#" data-fkv="kontrol">Tüm uyarılar (${FL.length}) →</a></p>`:'<p class="muted">Uyarı yok.</p>'}</div>
  <div class="fkg">
   <div class="card"><h3>Kategoriler</h3><p>${P.length?`Çubuk ${ayAd(a)}, çizgi ${ayAd(onA)}.`:'Tıklayınca o kategorinin faturaları açılır.'}</p><div class="fkrows">${kats.map(([c,v])=>{const p=KP[c]||0;
     return`<div class="fkrow" data-fk="kat:${H(c)}" role="button" tabindex="0" data-fktip="${H(c)}\n${TL(v)}${p?`\n${ayAd(onA)}: ${TL(p)} (${PC((v-p)/p*100)})`:''}"><span><span class="dot" style="background:${KCOL[c]}"></span>${H(c)}</span><span class="fkb"><b style="width:${v/mx*100}%;background:${KCOL[c]}"></b>${p?`<span class="p" style="left:${p/mx*100}%"></span>`:''}</span><span class="num">${H(K(v))}${p?` <small class="${v>p?'up':'down'}">${PC((v-p)/p*100)}</small>`:''}</span></div>`}).join('')}</div></div>
   <div class="card"><h3>En büyük 10 fatura</h3><p>${TL(sum(buyuk))} — ayın %${T?Math.round(sum(buyuk)/T*100):0}’i</p><table class="fkt"><tbody>${buyuk.map(x=>`<tr data-fkac="${x.id}"><td>${fd(x.tarih)}</td><td>${H(x.satici)}<div class="fkac">${H(x.ac||'')}</div></td><td class="r num"><b>${H(TL(x.top))}</b></td><td>${durTag(x.durum)}</td></tr>`).join('')}</tbody></table></div>
  </div>
  <div class="card"><h3>Günlere göre fatura tutarı</h3><p>Fatura tarihine göre. Sütunun üstüne gelince tutar, tıklayınca o günün faturaları.</p>
   <div class="cols">${gl.map(([d,v])=>`<div style="height:${Math.max(v?2:0,v/gmx*100)}%;${dt(d).getDay()%6===0?'background:#8a9199':''}" data-fk="gun:${d}" data-fktip="${fd(d)}\n${TL(v)}"></div>`).join('')}</div>
   <div class="colx">${gl.map(([d])=>`<span>${+d.slice(8)%5===1?+d.slice(8):''}</span>`).join('')}</div></div>`;
}
function filtre(){
  const q=katla(U.q),{flag}=kontrol();
  return F.filter(x=>(!U.ay||U.ay==='*'||x.ay===U.ay)&&(!U.kat||x.kat===U.kat)&&(!U.durum||x.durum===U.durum)&&(!U.uy||(flag.get(x.id)||[]).some(f=>f.sev!=='b'))&&(!U.ted||x.vkn===U.ted)&&(!U.gun||x.tarih===U.gun)
    &&(!U.odeme||(U.odeme==='odenmedi'?(x.odeme==='havale'&&!x.odendi):x.odeme===U.odeme))
    &&(!q||katla([x.satici,x.no,x.ac,x.kat,(x.ref||[]).join(' '),x.vkn].join(' ')).includes(q)));
}
function vListe(){
  const R=filtre(),{flag}=kontrol(),s=U.sort,d=U.dir;
  R.sort((a,b)=>{const va=s==='top'?a.top:s==='satici'?a.satici:s==='kat'?a.kat:s==='durum'?a.durum:a.tarih,vb=s==='top'?b.top:s==='satici'?b.satici:s==='kat'?b.kat:s==='durum'?b.durum:b.tarih;return(va<vb?-1:va>vb?1:0)*d||b.top-a.top});
  const th=(k,l,r)=>`<th data-fksort="${k}" class="${r?'r':''}">${l}${U.sort===k?(U.dir>0?' ▲':' ▼'):''}</th>`;
  const tedler=[...new Map(F.map(x=>[x.vkn,x.satici])).entries()].sort((a,b)=>a[1].localeCompare(b[1],'tr'));
  const tumSec=R.length&&R.every(x=>U.sel.has(x.id));
  return`<div class="fkbar"><input type="search" id="fk_q" placeholder="Ara: tedarikçi, fatura no, açıklama, PNR…" value="${H(U.q)}" style="flex:1;min-width:220px">
   <select id="fk_ay"><option value="*">Tüm aylar</option>${AYLARV.map(a=>`<option value="${a}" ${U.ay===a?'selected':''}>${ayAd(a)}</option>`).join('')}</select>
   <select id="fk_kat"><option value="">Tüm kategoriler</option>${KAD.filter(k=>F.some(x=>x.kat===k)).map(k=>`<option ${U.kat===k?'selected':''}>${H(k)}</option>`).join('')}</select>
   <select id="fk_ted"><option value="">Tüm tedarikçiler</option>${tedler.map(([v,n])=>`<option value="${H(v)}" ${U.ted===v?'selected':''}>${H(n)}</option>`).join('')}</select>
   <select id="fk_durum"><option value="">Tüm durumlar</option>${DURUMLAR.map(([z])=>`<option ${U.durum===z?'selected':''}>${z}</option>`).join('')}</select>
   <select id="fk_odeme"><option value="">Tüm ödeme şekilleri</option><option value="kart" ${U.odeme==='kart'?'selected':''}>Kredi kartı</option><option value="havale" ${U.odeme==='havale'?'selected':''}>Havale / vadeli</option><option value="pesin" ${U.odeme==='pesin'?'selected':''}>Peşin (tahsil edildi)</option><option value="odenmedi" ${U.odeme==='odenmedi'?'selected':''}>Ödendi işaretlenmemiş</option></select>
   <label style="display:flex;gap:5px;align-items:center;font-size:13px"><input type="checkbox" id="fk_uy" ${U.uy?'checked':''}> Yalnız uyarılılar</label>
   ${U.gun?`<button class="btn" data-fkgun="">${fd(U.gun)} ✕</button>`:''}<button class="btn" id="fk_csv">Excel’e kopyala</button></div>
  <p class="count">${R.length} fatura · ${H(TL(sum(R),2))}${R.length>400?' · ilk 400 satır gösteriliyor':''}</p>
  <div class="tablewrap"><table class="fkt"><thead><tr><th><input type="checkbox" id="fk_all" ${tumSec?'checked':''} title="Tümünü seç"></th>${th('tarih','Tarih')}${th('satici','Tedarikçi / açıklama')}${th('kat','Kategori')}${th('top','Tutar',1)}<th>Ziyaret</th>${th('durum','Durum')}<th></th></tr></thead><tbody>
  ${R.slice(0,400).map(x=>{const fl=flag.get(x.id)||[];const e=esleGerek(x)?esle(x):null;
    return`<tr data-fkac="${x.id}" class="${U.sel.has(x.id)?'sel':''}"><td data-fkno><input type="checkbox" data-fksec="${x.id}" ${U.sel.has(x.id)?'checked':''}></td><td class="num">${fd(x.tarih)}</td>
     <td>${H(x.satici)}<div class="fkac">${H(x.ac||'')}</div>${fl.length?`<div style="margin-top:3px">${[...new Map(fl.map(f=>[f.kod,f])).values()].slice(0,4).map(f=>`<span class="tag ${SEV[f.sev][1]}" data-fktip="${H(f.baslik)}">${f.sev==='b'?'ℹ':'⚠'} ${H(KISA[f.kod]||f.baslik.split(':')[0])}</span>`).join(' ')}</div>`:''}</td>
     <td>${katTag(x.kat)}</td><td class="r num"><b>${H(TL(x.top,2))}</b>${x.tip==='TEVKIFAT'?`<div class="fkac">ödenecek ${H(TL(x.tutar,2))}</div>`:''}</td>
     <td>${e?`<span class="tag ${ESD[e.durum][1]}" data-fktip="${H(ESD[e.durum][2])}">${ESD[e.durum][0]}</span>${e.kisi?`<div class="fkac">${H(e.kisi)}</div>`:''}`:''}</td>
     <td>${durTag(x.durum)}</td><td data-fkno style="white-space:nowrap"><button class="btn" data-fkdur="Onaylandı" data-fkid="${x.id}" title="Onayla">✓</button> <button class="btn" data-fkdur="Reddedildi" data-fkid="${x.id}" title="Reddet">✕</button></td></tr>`}).join('')}
  </tbody></table></div>${selBar()}`;
}
function selBar(){
  if(!U.sel.size)return'';const S=[...U.sel].map(id=>BYID.get(id)).filter(Boolean);
  return`<div class="fksel"><b>${S.length} fatura seçili</b> <span class="num">${H(TL(sum(S),2))}</span><span class="spacer" style="flex:1"></span>
   <button class="btn primary" data-fkbulk="Onaylandı">Onayla</button><button class="btn" data-fkbulk="İncelenecek">İncelenecek</button><button class="btn" data-fkbulk="Reddedildi">Reddet</button><button class="btn" data-fkbulk="Bekliyor">Beklemeye al</button>
   <button class="btn" data-fkesle="1">Ziyarete / kişiye eşleştir</button><button class="btn" data-fkode="1">Ödendi</button><button class="btn" data-fksecsil="1">Seçimi temizle</button></div>`;
}
function vKontrol(){
  const{L}=kontrol();const ay=U.ay&&U.ay!=='*'?U.ay:null;const LL=ay?L.map(f=>({...f,ids:f.ids.filter(id=>BYID.get(id)?.ay===ay)})).filter(f=>f.ids.length):L;
  const grp={};for(const f of LL)(grp[f.kod]=grp[f.kod]||[]).push(f);
  const say=s=>LL.filter(f=>f.sev===s).length;
  return`<h2 class="fkh"><b>${LL.length}</b> kontrol bulgusu ${ay?`· ${ayAd(ay)}`:''}</h2>
  <p class="muted" style="margin-top:-6px">Kurallar fatura tutarlarına, tedarikçi geçmişine, birim fiyatlara, ziyaret kayıtlarına ve fatura içeriğine bakar. “Sorun değil” dediğiniz bulgu o fatura için bir daha gösterilmez. Eşikleri <a href="#" data-fkv="ayar">Ayarlar</a>’dan değiştirebilirsiniz.</p>
  <div class="fkk" style="grid-template-columns:repeat(3,minmax(0,1fr))">${['y','o','b'].map(s=>{const fs=LL.filter(f=>f.sev===s),ids=[...new Set(fs.flatMap(f=>f.ids))];return`<div class="kpi" data-fkks="${s}" role="button" tabindex="0" title="Bu bulguları göster" style="cursor:pointer;${U.ks===s?'outline:2px solid var(--accent)':''}"><b class="${s==='y'&&fs.length?'up':''}">${fs.length}</b><span>${s==='y'?'Yüksek öncelik':SEV[s][0]}</span><em>${ids.length} fatura · ${H(TL(sum(ids.map(id=>BYID.get(id)).filter(Boolean))))}</em></div>`}).join('')}</div>
  ${U.ks?`<div class="fkbar"><span><b>${SEV[U.ks][0]}</b> öncelikli bulgular gösteriliyor</span><button class="btn" data-fkks="">Tümünü göster ✕</button></div>`:''}
  <ul class="find">${LL.map((f,i)=>U.ks&&f.sev!==U.ks?'':`<li class="${f.sev}"><span class="tag ${SEV[f.sev][1]}">${SEV[f.sev][0]}</span> <b>${H(f.baslik)}</b><div style="font-size:13px;margin-top:3px">${H(f.acik)}</div>
   <div class="fl">${f.ids.slice(0,12).map(id=>{const x=BYID.get(id);return x?`${fLink(x,`${fd(x.tarih)} · ${H(x.no)} · ${H(TL(x.top))}`)} ${durTag(x.durum)}`:''}).join('')}${f.ids.length>12?`<span>+${f.ids.length-12}</span>`:''}</div>
   <div class="fl" style="margin-top:6px"><button class="btn" data-fkfind="${i}" data-fkfdur="İncelenecek">İncelenecek işaretle</button><button class="btn" data-fkfind="${i}" data-fkfyok="1">Sorun değil</button><button class="btn" data-fkfind="${i}" data-fkfsec="1">Listede seç</button></div></li>`).join('')}</ul>`;
}
let LASTFIND=[];
function vKategori(){
  const a=U.ay&&U.ay!=='*'?U.ay:AYLARV.at(-1),onA=ayOnce(a),L=ofAy(a),P=ofAy(onA),T=sum(L);
  const onceki=AYLARV.filter(z=>z<a).slice(-3);
  const KT=aylikKat(a),KP=aylikKat(onA);const ortK=k=>onceki.length?onceki.reduce((q,z)=>q+(aylikKat(z)[k]||0),0)/onceki.length:null;
  const kats=Object.entries(KT).sort((x,y)=>y[1]-x[1]);
  const ted=new Map();for(const x of L){const o=ted.get(x.vkn)||{vkn:x.vkn,ad:x.satici,kat:x.kat,n:0,t:0};o.n++;o.t+=x.top;ted.set(x.vkn,o)}
  const tp=new Map();for(const x of P)tp.set(x.vkn,(tp.get(x.vkn)||0)+x.top);
  const T2=[...ted.values()].sort((p,q)=>q.t-p.t);
  return`<div class="fkbar"><select id="fk_ay">${AYLARV.map(z=>`<option value="${z}" ${a===z?'selected':''}>${ayAd(z)}</option>`).join('')}</select><span class="muted">${P.length?`${ayAd(onA)} ile karşılaştırılıyor`:`${ayAd(onA)} verisi yok; önceki aylar yüklenince artış/azalış sütunları dolar.`}</span></div>
  <div class="card"><h3>Kategoriler · ${ayAd(a)}</h3><p>${TL(T)} · ${L.length} fatura. Kategori değiştirmek için faturayı açın.</p>
  <div class="tablewrap"><table class="fkt"><thead><tr><th>Kategori</th><th class="r">Fatura</th><th class="r">Tutar</th><th class="r">Pay</th><th class="r">${H(ayAd(onA))}</th><th class="r">Değişim</th><th class="r">Son ${onceki.length||3} ay ort.</th></tr></thead><tbody>
  ${kats.map(([k,v])=>{const p=KP[k]||0,o=ortK(k);return`<tr data-fk="kat:${H(k)}" style="cursor:pointer"><td><span class="dot" style="background:${KCOL[k]}"></span>${H(k)}</td><td class="r num">${L.filter(x=>x.kat===k).length}</td><td class="r num"><b>${H(TL(v))}</b></td><td class="r num">%${T?Math.round(v/T*100):0}</td><td class="r num">${p?H(TL(p)):'—'}</td><td class="r num ${p?(v>p?'up':'down'):''}">${p?PC((v-p)/p*100):'—'}</td><td class="r num">${o!=null?H(TL(o)):'—'}</td></tr>`}).join('')}
  </tbody></table></div></div>
  <div class="card"><h3>Tedarikçiler · ${ayAd(a)}</h3><p>${T2.length} tedarikçi. Tıklayınca faturaları listelenir.</p>
  <div class="tablewrap"><table class="fkt"><thead><tr><th>Tedarikçi</th><th>Kategori</th><th class="r">Fatura</th><th class="r">Tutar</th><th class="r">Ortalama</th><th class="r">${H(ayAd(onA))}</th><th class="r">Değişim</th></tr></thead><tbody>
  ${T2.map(o=>{const p=tp.get(o.vkn)||0;return`<tr data-fk="ted:${H(o.vkn)}" style="cursor:pointer"><td>${H(o.ad)}</td><td>${katTag(o.kat)}</td><td class="r num">${o.n}</td><td class="r num"><b>${H(TL(o.t))}</b></td><td class="r num">${H(TL(o.t/o.n))}</td><td class="r num">${p?H(TL(p)):'—'}</td><td class="r num ${p?(o.t>p?'up':'down'):''}">${p?PC((o.t-p)/p*100):'—'}</td></tr>`}).join('')}
  </tbody></table></div></div>`;
}
function vFiyat(){
  const P=fiyatlar();
  return`<h2 class="fkh">Birim <b>fiyat takibi</b></h2><p class="muted" style="margin-top:-6px">Aynı tedarikçiden birden fazla kez alınan kalemlerin KDV hariç birim fiyatları. %${AYAR.fiyatEsik||5} ve üzeri değişim kontrol listesine düşer.</p>
  ${P.length?`<div class="tablewrap"><table class="fkt"><thead><tr><th>Kalem</th><th>Tedarikçi</th><th class="r">İlk</th><th class="r">Son</th><th class="r">Değişim</th><th class="r">En düşük – en yüksek</th><th>Alımlar</th></tr></thead><tbody>
  ${P.map(p=>`<tr><td>${H(p.ad)}</td><td>${H(p.satici)}</td><td class="r num">${H(TL(p.ilk.f,2))}<div class="fkac">${fd(p.ilk.tarih)}</div></td><td class="r num"><b>${H(TL(p.son.f,2))}</b><div class="fkac">${fd(p.son.tarih)}</div></td>
   <td class="r num ${p.deg>0.5?'up':p.deg<-0.5?'down':''}"><b>${Math.abs(p.deg)<0.05?'—':PC(p.deg)}</b></td><td class="r num">${H(TL(p.min,2))} – ${H(TL(p.max,2))}</td>
   <td class="small">${p.L.map(z=>{const x=BYID.get(z.id);return x?fLink(x,`${fd(z.tarih)}: ${z.m.toLocaleString('tr-TR')} ${H(p.birim)} × ${H(TL(z.f,2))}`):''}).join('<br>')}</td></tr>`).join('')}
  </tbody></table></div>`:'<div class="empty">Karşılaştırılacak tekrar eden kalem yok.</div>'}`;
}
function vZiyaret(){
  const ay=U.ay&&U.ay!=='*'?U.ay:null;const L=F.filter(x=>(!ay||x.ay===ay)&&esleGerek(x)).map(x=>({x,r:esle(x)}));
  const kisiler=[...new Set(L.map(o=>o.r.kisi).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  const fil=L.filter(o=>(!U.zf||o.r.durum===U.zf)&&(!U.zk||o.r.kisi===U.zk));
  const grp=k=>L.filter(o=>o.r.durum===k);
  const kart=k=>{const a=grp(k);return`<div class="kpi" data-fkzf="${k}" role="button" tabindex="0" style="cursor:pointer;${U.zf===k?'outline:2px solid var(--accent)':''}"><b class="${ESD[k][1]==='bad'&&a.length?'up':''}">${a.length}</b><span>${ESD[k][0]}</span><em>${H(TL(sum(a.map(o=>o.x))))}</em></div>`};
  let govde;
  if(U.zg==='ziyaret'){
    const by=new Map();for(const o of fil)for(const v of o.r.es.slice(0,1)){const z=by.get(v.no)||{v,L:[]};z.L.push(o.x);by.set(v.no,z)}
    const Z=[...by.values()].sort((a,b)=>a.v.tarih<b.v.tarih?1:-1);
    govde=Z.length?`<div class="tablewrap"><table class="fkt"><thead><tr><th>Ziyaret</th><th>Personel</th><th class="r">Fatura</th><th class="r">Tutar</th><th>Kalemler</th></tr></thead><tbody>${Z.map(({v,L})=>`<tr><td>${vLink(v)}</td><td>${H(v.personel)}</td><td class="r num">${L.length}</td><td class="r num"><b>${H(TL(sum(L)))}</b></td><td class="small">${L.map(x=>fLink(x,`${H(x.kat)}: ${H(TL(x.top))}`)).join('<br>')}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Ziyarete bağlanan fatura yok.</div>';
  }else{
    govde=`<p class="count">${fil.length} fatura · ${H(TL(sum(fil.map(o=>o.x)),2))}</p><div class="tablewrap"><table class="fkt"><thead><tr><th><input type="checkbox" id="fk_zall"></th><th>Tarih</th><th>Fatura</th><th class="r">Tutar</th><th>Hizmet tarihi / il</th><th>Kişi</th><th>Ziyaret</th><th>Durum</th></tr></thead><tbody>
    ${fil.map(({x,r})=>`<tr data-fkac="${x.id}" class="${U.sel.has(x.id)?'sel':''}"><td data-fkno><input type="checkbox" data-fksec="${x.id}" ${U.sel.has(x.id)?'checked':''}></td><td class="num">${fd(x.tarih)}</td><td>${H(x.satici)}<div class="fkac">${H(x.ac||'')}</div></td><td class="r num"><b>${H(TL(x.top))}</b></td>
     <td class="small">${x.sey?`${fd(x.sey.bas)}${x.sey.bit&&x.sey.bit!==x.sey.bas?' – '+fd(x.sey.bit):''}${(x.sey.il||[]).length?`<br>${H(x.sey.il.join(', '))}`:''}`:fd(x.tarih)}</td><td class="small">${H(r.kisi||'—')}</td>
     <td class="small" data-fkno>${r.es.slice(0,3).map(vLink).join('<br>')}${r.es.length>3?`<br><span class="muted">+${r.es.length-3}</span>`:''}</td><td><span class="tag ${ESD[r.durum][1]}" data-fktip="${H(ESD[r.durum][2])}">${ESD[r.durum][0]}</span></td></tr>`).join('')}</tbody></table></div>`;
  }
  return`<h2 class="fkh">Faturalar ve <b>ziyaretler</b></h2>
  <div class="fkbar"><select id="fk_ay"><option value="*">Tüm aylar</option>${AYLARV.map(a=>`<option value="${a}" ${U.ay===a?'selected':''}>${ayAd(a)}</option>`).join('')}</select>
   <select id="fk_zk"><option value="">Tüm personel</option>${kisiler.map(k=>`<option ${U.zk===k?'selected':''}>${H(k)}</option>`).join('')}</select>
   <span class="tag ${AYAR.otoEsle?'ok':''}">Otomatik eşleştirme ${AYAR.otoEsle?'açık':'kapalı'}</span> <a href="#" data-fkv="ayar" class="small">değiştir</a>
   <span style="flex:1"></span><button class="btn ${U.zg==='fatura'?'primary':''}" data-fkzg="fatura">Fatura bazında</button><button class="btn ${U.zg==='ziyaret'?'primary':''}" data-fkzg="ziyaret">Ziyaret bazında</button></div>
  <div class="fkk">${['tam','tarih','elle','il','yok'].map(kart).join('')}</div>
  <p class="muted small" style="margin-top:-6px">${H((AYAR.esleKat||[]).join(', '))} kategorilerindeki faturalar, hizmet tarihleri (±1 gün) ve il bilgisiyle ziyaret kayıtlarına bağlanır. Kişi faturada yazıyorsa (araç kiralama) yalnız o kişinin ziyaretlerine bakılır; yazmıyorsa o günlerde ziyareti olan personel önerilir. Satırları seçip “Ziyarete / kişiye eşleştir” ile elle bağlayabilirsiniz; elle eşleştirme otomatik öneriden önce gelir.</p>
  ${govde}${selBar()}`;
}

/* ---------- yükleme ---------- */
let pdfjs=null,YUK=null;
async function loadPdf(){if(pdfjs)return pdfjs;try{await import(new URL('ekstre-pdf.worker.min.mjs',location.href).href);pdfjs=await import(new URL('ekstre-pdf.min.mjs',location.href).href)}catch(_){await import(new URL('pdf.worker.min.mjs',location.href).href);pdfjs=await import(new URL('pdf.min.mjs',location.href).href)}return pdfjs}
async function pdfSayfalar(buf){
  const lib=await loadPdf(),doc=await lib.getDocument({data:buf}).promise,out=[];
  for(let p=1;p<=doc.numPages;p++){const tc=await(await doc.getPage(p)).getTextContent(),rows=[];
    for(const it of tc.items){if(!it.str||!it.str.trim())continue;const y=it.transform[5],x=it.transform[4];let r=rows.find(r=>Math.abs(r.y-y)<2.5);if(!r)rows.push(r={y,it:[]});r.it.push({x,w:it.width,s:it.str})}
    rows.sort((a,b)=>b.y-a.y);const L=[];for(const r of rows){r.it.sort((a,b)=>a.x-b.x);let s='',end=null;for(const i of r.it){if(end!=null){const g=i.x-end;s+=g>6?'    ':g>0.8?' ':''}s+=i.s;end=i.x+i.w}L.push(s)}
    out.push(L.join('\n'))}
  return out;
}
const NOPAT=/\b([A-Z0-9]{3}20\d\d\d{9})\b/;
function faturaNo(s){
  const lb=/(Fatura\s*(?:No|Numarası|ID|Sıra No)|FATURA\s*(?:NO|ID)|Belge No|Invoice No(?:umber)?)/gi;let m;
  while((m=lb.exec(s))){const seg=s.slice(m.index+m[0].length,m.index+m[0].length+160).replace(/(\d)\s*\n\s*(\d)/g,'$1$2');const r2=new RegExp(NOPAT.source,'g');let mm;
    while((mm=r2.exec(seg))){const pre=seg.slice(Math.max(0,mm.index-30),mm.index);if(/rsaliye|Sipariş/i.test(pre)||/^IRS/.test(mm[1]))continue;return mm[1]}}
  const re=new RegExp(NOPAT.source,'g');while((m=re.exec(s))){const pre=s.slice(Math.max(0,m.index-40),m.index);if(/rsaliye|IRS|Sipariş|Numaraları/i.test(pre)||/^IRS/.test(m[1]))continue;return m[1]}
  return null;
}
const UU=/([0-9a-fA-F]{8}-\s*[0-9a-fA-F]{4}-\s*[0-9a-fA-F]{4}-\s*[0-9a-fA-F]{4}-\s*[0-9a-fA-F]{12})/;
function sayi(s){s=String(s).replace(/\s/g,'');if(s.includes(',')&&s.includes('.')){s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'')}else if(s.includes(','))s=s.replace(',','.');else if(/\.\d{3}$/.test(s))s=s.replace(/\./g,'');return parseFloat(s)}
const AMT='([\\d][\\d.,]*\\d|\\d)';
function tutarBul(s,pats){for(const P of pats){const re=new RegExp(P+'[^\\d\\n]{0,40}?'+AMT,'gi');let m,last=null;while((m=re.exec(s)))last=m;if(last)return sayi(last[1])}return null}
function tarihBul(s){for(const L of['Fatura\\s*Tarihi','Invoice Date','Düzenlen?me\\s*Tarihi','(?<![A-Za-zİıçşğüö])Tarih\\s*:']){const m=s.match(new RegExp(L+'[^\\d\\n]{0,40}?(\\d{1,2})\\s*[-./]\\s*(\\d{1,2})\\s*[-./]\\s*(20\\d\\d)','i'));if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`}return null}
function cozumle(txt){
  const flat=txt.replace(/[ \t]+/g,' ');const no=faturaNo(txt),u=txt.match(UU);
  const tutar=tutarBul(flat,['Ödenecek\\s*(?:Toplam\\s*)?Tutar(?:\\s*\\(Amount of payment\\))?','Payable Amount','ÖDENECEK\\s*(?:TOPLAM\\s*)?(?:TUTAR|TOPLAM)','Fatura\\s*Toplam','TOPLAM\\s*TUTAR\\s*:','Genel\\s*Toplam']);
  const toplam=tutarBul(flat,['(?:Vergiler?|KDV|Vergi)\\s*Dahil\\s*Toplam(?:\\s*Tutar)?(?:\\s*\\(Total Amount Included Tax\\))?','Tax Inclusive Amount','TOPLAM FATURA TUTARI','FATURA TUTARI']);
  const vk=[];const re=/(?:VKN|TCKN|Vergi\s*No|Vergi\s*Numarası|V\.\s*D\.?|Vergi Kimlik No|Tax\s*Number|Vkn\/Tckn)[^\d\n]{0,25}(\d{10,11})/gi;let m;while((m=re.exec(flat)))if(m[1]!=='7342685826')vk.push(m[1]);
  const tip=(flat.match(/Fatura\s*Tipi\s*:?\s*(?:Invoice Type\s*:?\s*)?(SATIS|TEVKIFAT|ISTISNA|IADE)/i)||[])[1];
  const vm=flat.match(/(?:Vade Tarihi|Son Ödeme Tarihi|Fatura Vadesi|Son ödeme tarihi)\s*:?\s*(?:X:)?\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})/i);
  const odeme=/KREDIKARTI|Kredi Kartı|KREDİ KARTI|K\.KARTI|Kart Bilgisi|ODEMEARACISI|\bPOS\b|BANKAKARTI/i.test(txt)?'kart':/tahsil edil|PEŞİN/i.test(txt)?'pesin':'havale';
  const ref=[];for(const p of[/NOT:[^\n]*/g,/Kullanıcı Adı\s*:[^\n]*/g,/Kiralandığı Bölge\s*:[^\n]*/g,/Sürücü:[^\n]*/g,/Plaka\s*:[^\n]*/gi,/[^\n]*PLAKALI[^\n]*/g])for(const z of txt.matchAll(p))ref.push(z[0].replace(/\s+/g,' ').trim());
  const tm=txt.match(/(?:Teslimat Adresi[^:\n]*:|Delivery;|Sevk Adresi:)\s*([^\n]+)/);const tes=tm&&!/OVAAK/i.test(tm[1])?tm[1].trim().slice(0,140):null;
  return{no,ettn:u?u[1].replace(/\s/g,''):null,tarih:tarihBul(flat),tutar:tutar!=null?tutar:toplam,toplam:toplam!=null?toplam:tutar,vkn:vk[0]||null,tip:tip?tip.toUpperCase():null,
    vade:vm?`${vm[3]}-${vm[2].padStart(2,'0')}-${vm[1].padStart(2,'0')}`:null,odeme,ref:[...new Set(ref)].slice(0,6),teslimat:tes};
}
function bol(sayfalar){const out=[];for(const s of sayfalar){if(!s.trim())continue;const no=faturaNo(s),u=UU.test(s);if(no||u||!out.length)out.push({t:s});else out[out.length-1].t+='\n'+s}return out}
const AI_PROMPT=`Türkçe e-fatura metinlerini okuyup her biri için JSON çıkar. Yanıt yalnız şu biçimde tek bir JSON olsun:
{"faturalar":[{"i":sıra numarası,"no":"16 karakterlik fatura numarası","tarih":"YYYY-AA-GG fatura tarihi","toplam":vergiler dahil toplam (sayı),"tutar":ödenecek tutar (sayı),"vkn":"satıcının VKN/TCKN","satici":"satıcının kısa ticari adı","kat":"kategori","ac":"ne alındığının kısa açıklaması (en çok 90 karakter, ürün/hizmet, miktar)","il":"satıcının ya da hizmetin ili ya da null","kalem":[{"ad":"kalem adı","m":miktar,"b":"birim","f":KDV hariç birim fiyat}],"sey":null ya da {"bas":"YYYY-AA-GG","bit":"YYYY-AA-GG","il":["hizmetin verildiği il(ler); uçakta İstanbul dışındaki uç, yurt dışıysa 'Yurt dışı'"],"kisi":"faturada geçen kişi adı ya da null"},"alici":"SAYIN altındaki alıcı şirket değil de kişi ise adı, değilse null"}]}
Kategori şu listeden biri olmalı: ${KAD.join(' | ')}.
"sey" yalnız uçak, otel, araç kiralama, otopark ve restoran/yemek faturalarında doldurulur; tarihleri faturadaki hizmet tarihlerinden al (yoksa fatura tarihi). Kalemlerde en çok 6 satır ver.`;
async function aiZenginlestir(L,durum){
  const sample=typeof getSample==='function'?await getSample():null;if(!sample)return false;
  for(let i=0;i<L.length;i+=6){const parca=L.slice(i,i+6);parca.forEach((x,j)=>x._i=i+j);durum(`Yapay zekâ faturaları okuyor… ${Math.min(i+6,L.length)}/${L.length}`);
    const girdi=AI_PROMPT+'\n\n'+parca.map((x,j)=>`### FATURA ${i+j}\n${x.t.slice(0,5000)}`).join('\n\n');
    try{const{text}=await sample(girdi,{cache:false});const J=(typeof jsonCikar==='function'?jsonCikar:(t=>JSON.parse(t.slice(t.indexOf('{'),t.lastIndexOf('}')+1))))(text);
      for(const r of J.faturalar||[]){const x=L.find(z=>z._i===r.i);if(!x)continue;if(!x.no&&r.no)x.no=String(r.no).trim();if(!x.tarih&&/^\d{4}-\d\d-\d\d$/.test(r.tarih||''))x.tarih=r.tarih;if(x.toplam==null&&+r.toplam)x.toplam=+r.toplam;if(x.tutar==null&&+r.tutar)x.tutar=+r.tutar;if(x.tutar==null)x.tutar=x.toplam;if(!x.vkn&&r.vkn)x.vkn=String(r.vkn);x.satici=r.satici||x.satici;x.kat=KAD.includes(r.kat)?r.kat:x.kat;x.ac=r.ac||x.ac;x.il=r.il||x.il;
        if(Array.isArray(r.kalem))x.kalem=r.kalem.filter(k=>k&&k.ad).slice(0,6).map(k=>({ad:String(k.ad),m:+k.m||0,b:String(k.b||''),f:+k.f||0}));
        if(r.sey&&r.sey.bas)x.sey={bas:r.sey.bas,bit:r.sey.bit||r.sey.bas,il:(r.sey.il||[]).filter(Boolean),...(r.sey.kisi?{kisi:kisiEsle(r.sey.kisi)||undefined}:{})};if(r.alici)x.alici=r.alici}
    }catch(e){if(e&&(e.code==='not_granted'||e.code==='sampling_disabled'))return false}}
  return true;
}
function kisiEsle(ad){const L=typeof personeller==='function'?personeller():[];const k=katla(ad);return L.find(p=>katla(p).split(' ').filter(w=>w.length>2).some(w=>k.includes(w)))||null}
async function dosyalar(files){
  YUK={dosya:[...files].map(f=>f.name),L:[],durum:'PDF okunuyor…',bitti:false};render();
  const durum=t=>{YUK.durum=t;const e=document.getElementById('fk_ydurum');if(e)e.textContent=t};
  try{
    for(const f of files){durum(`${f.name} okunuyor…`);const S=await pdfSayfalar(await f.arrayBuffer());for(const p of bol(S)){const c=cozumle(p.t);YUK.L.push({...c,t:p.t,kaynak:f.name})}}
    const kayitli=new Map();for(const x of F)kayitli.set(x.vkn,x);
    const noMap=new Map(F.map(x=>[x.no,x]));
    for(const x of YUK.L){const hx=(x.ettn||'').toLowerCase().replace(/[^0-9a-f]/g,'');x.id=hx.length>=32?hx.slice(0,32):(x.no||'').toLowerCase();const ayni=noMap.get(x.no);if(ayni&&!BYID.has(x.id))x.id=ayni.id;x.var=!!(x.id&&BYID.has(x.id));const o=kayitli.get(x.vkn);x.satici=o?o.satici:(x.vkn?'VKN '+x.vkn:'?');x.kat=o?o.kat:'Diğer';x.il=o?o.il:null;x.al=!x.var&&!!x.no&&x.toplam!=null}
    const yeni=YUK.L.filter(x=>!x.var);const ok=yeni.length?await aiZenginlestir(yeni,durum):true;
    for(const x of YUK.L){if(!x.id&&x.no)x.id=x.no.toLowerCase();x.al=!x.var&&!!x.no&&!!x.tarih&&x.toplam!=null}
    durum(`${YUK.L.length} fatura bulundu · ${yeni.length} yeni${YUK.L.length-yeni.length?` · ${YUK.L.filter(x=>x.var).length} zaten kayıtlı`:''}${ok?'':' · yapay zekâ kullanılamadı: tedarikçi adı ve kategori, daha önce yüklenmiş faturalardan alındı; boş olanları elle doldurun'}.`);
  }catch(e){durum('Okunamadı: '+((e&&e.message)||e))}
  YUK.bitti=true;render();
}
function vYukle(){
  const Y=YUK;const kaynak=[...DOCS.values()].flatMap(d=>d.kaynak||[]);
  return`<h2 class="fkh">Fatura <b>yükle</b></h2>
  <div class="drop" id="fk_drop"><p style="margin:0 0 10px"><b>e-Fatura PDF’lerini</b> buraya bırakın ya da seçin (muhasebe programının toplu çıktısı olabilir).</p><button class="btn primary" id="fk_sec">PDF seç</button>
   <p class="muted small" style="margin:10px 0 0">Fatura numarası, tarih, tutar, VKN ve ödeme bilgisi PDF’ten okunur; tedarikçi adı, kategori, açıklama, kalemler ve seyahat tarihleri yapay zekâ ile çıkarılır. Daha önce yüklenmiş faturalar (ETTN ile) atlanır. Kaydetmeden önce kontrol edebilirsiniz.</p></div>
  ${Y?`<div class="card" style="margin-top:14px"><h3>${H(Y.dosya.join(', '))}</h3><p id="fk_ydurum">${H(Y.durum)}</p>
   ${Y.bitti&&Y.L.length?`<div class="tablewrap"><table class="fkt"><thead><tr><th></th><th>Fatura no</th><th>Tarih</th><th>Tedarikçi</th><th>Kategori</th><th>Açıklama</th><th class="r">Tutar</th></tr></thead><tbody>
   ${Y.L.map((x,i)=>`<tr><td><input type="checkbox" data-fky="${i}" ${x.al?'checked':''} ${x.var?'disabled':''}></td><td class="num small">${H(x.no||'?')}${x.var?' <span class="tag">kayıtlı</span>':''}</td><td class="num">${x.tarih?fd(x.tarih):'<span class="up">?</span>'}</td>
    <td><input data-fkyf="${i}|satici" value="${H(x.satici||'')}" style="width:100%;min-width:140px"></td><td><select data-fkyf="${i}|kat">${KAD.map(k=>`<option ${x.kat===k?'selected':''}>${H(k)}</option>`).join('')}</select></td>
    <td><input data-fkyf="${i}|ac" value="${H(x.ac||'')}" style="width:100%;min-width:180px"></td><td class="r num">${x.toplam!=null?H(TL(x.toplam,2)):'<span class="up">?</span>'}</td></tr>`).join('')}</tbody></table></div>
   <div class="fkbar" style="margin-top:10px"><button class="btn primary" id="fk_ykaydet">Seçilenleri kaydet (${Y.L.filter(x=>x.al).length})</button><button class="btn" id="fk_yiptal">Vazgeç</button></div>`:''}</div>`:''}
  ${kaynak.length?`<p class="muted small" style="margin-top:14px">Yüklenmiş dosyalar: ${H([...new Set(kaynak)].join(', '))}</p>`:''}`;
}
async function yukKaydet(){
  const S=YUK.L.filter(x=>x.al&&x.tarih&&x.toplam!=null);if(!S.length){toast('Kaydedilecek fatura yok');return}
  const by={};const now=typeof nowStr==='function'?nowStr():new Date().toISOString();
  for(const x of S){const ay=x.tarih.slice(0,7);const d={no:x.no,tarih:x.tarih,satici:x.satici,vkn:x.vkn,il:x.il||undefined,kat:x.kat,ac:x.ac,tutar:x.tutar,toplam:x.toplam,tip:x.tip||(x.toplam>x.tutar+0.5?'TEVKIFAT':'SATIS'),
    odeme:x.odeme,vade:x.vade,alici:x.alici,teslimat:x.teslimat,ref:x.ref,sey:x.sey,kalem:x.kalem,kaynak:x.kaynak,durum:'Bekliyor',yukleme:now,yukleyen:typeof myId!=='undefined'?myId:null};
    for(const k of Object.keys(d))if(d[k]==null||(Array.isArray(d[k])&&!d[k].length)||d[k]===undefined)delete d[k];(by[ay]=by[ay]||{})[x.id]=d}
  try{for(const[ay,m]of Object.entries(by)){await yaz(ay,m,true)}toast(`${S.length} fatura kaydedildi`);YUK=null;U.v='liste';U.ay=Object.keys(by).sort().at(-1);render()}catch(e){toast(typeof writeErr==='function'?writeErr(e):String(e))}
}
async function yaz(ay,map,yeniOlabilir){
  const path='fatura/'+ay,kaynaklar=[...new Set(Object.values(map).map(x=>x.kaynak&&x.kaynak.split(' s.')[0]).filter(Boolean))];
  const run=async()=>{const ref=db.doc(path);if(DOCS.has(ay)){await ref.update({f:map,...(kaynaklar.length?{kaynak:[...new Set([...(DOCS.get(ay).kaynak||[]),...kaynaklar])]}:{})});return}
    if(!yeniOlabilir)throw new Error('Ay belgesi yok: '+ay);const ex=await ref.get();if(ex.exists)await ref.update({f:map});else await ref.set({ay,kaynak:kaynaklar,f:map})};
  return typeof queueWrite==='function'?queueWrite(path,run):run();
}
async function guncelle(ids,patchFn){
  const by={};for(const id of ids){const x=BYID.get(id);if(!x)continue;(by[x.ay]=by[x.ay]||{})[id]=patchFn(x)}
  for(const[ay,m]of Object.entries(by))await yaz(ay,m,false);
}
const imza=()=>({kim:typeof myId!=='undefined'?myId:null,zaman:typeof nowStr==='function'?nowStr():new Date().toISOString()});
async function durumYaz(ids,d){try{await guncelle(ids,()=>({durum:d,durumKim:imza().kim,durumZaman:imza().zaman}));toast(`${ids.length} fatura: ${d}`)}catch(e){toast(typeof writeErr==='function'?writeErr(e):String(e))}}

/* ---------- ayarlar ---------- */
function vAyar(){
  const A=AYAR;return`<h2 class="fkh">Fatura kontrol <b>ayarları</b></h2>
  <div class="card"><h3>Ziyaretlerle eşleştirme</h3>
   <label style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="fa_oto" ${A.otoEsle?'checked':''}> <span><b>Otomatik eşleştir</b> — faturalar yüklenir yüklenmez ve ziyaret kayıtları değiştikçe tarih ve ile göre ziyaretlere bağlanır.</span></label>
   <p class="muted small">Kapalıyken faturalar “Eşleştirilmedi” görünür; dilediğiniz zaman Faturalar ya da Ziyaretlerle eşleştir ekranında seçip “Ziyarete / kişiye eşleştir” ile bağlarsınız. Elle yapılan eşleştirmeler her iki durumda da korunur.</p>
   <label style="display:block;margin:8px 0">Merkez il <input id="fa_merkez" value="${H(A.merkezIl||'Bursa')}" style="width:140px"> <span class="muted small">— bu ildeki yemek ve konaklama faturaları için ziyaret aranmaz.</span></label>
   <p style="margin:10px 0 4px">Eşleştirilecek kategoriler:</p><div style="display:flex;flex-wrap:wrap;gap:6px 14px">${KAD.map(k=>`<label style="font-size:13px"><input type="checkbox" data-fakat="${H(k)}" ${(A.esleKat||[]).includes(k)?'checked':''}> ${H(k)}</label>`).join('')}</div></div>
  <div class="card"><h3>Kontrol eşikleri</h3><div class="fkbar" style="flex-direction:column;align-items:flex-start">
   <label>Yüksek tutar uyarısı (KDV dahil) <input type="number" id="fa_esik" value="${+A.esik||250000}" step="10000" style="width:140px"> ₺</label>
   <label>Tedarikçi ortancasının kaç katı “olağandışı” sayılsın <input type="number" id="fa_sapma" value="${+A.sapma||3}" step="0.5" min="1.5" style="width:80px"></label>
   <label>Birim fiyat değişimi uyarısı <input type="number" id="fa_fiyat" value="${+A.fiyatEsik||5}" step="1" min="1" style="width:80px"> %</label></div>
   <button class="btn primary" id="fa_kaydet">Kaydet</button></div>`;
}
async function ayarKaydet(patch){try{const d={...AYAR,...patch};delete d._id;await(typeof queueWrite==='function'?queueWrite('faturaAyar/genel',()=>db.doc('faturaAyar/genel').set(d)):db.doc('faturaAyar/genel').set(d));AYAR=d;dirty=true;toast('Ayarlar kaydedildi');render()}catch(e){toast(typeof writeErr==='function'?writeErr(e):String(e))}}

/* ---------- çekmeceler ---------- */
function detay(id){
  const x=BYID.get(id);if(!x)return;const{flag}=kontrol();const fl=flag.get(id)||[];const e=esleGerek(x)?esle(x):null;
  const odm={kart:'Kredi / banka kartı',havale:'Havale / vadeli',pesin:'Peşin (tahsil edildi)'}[x.odeme]||'—';
  const h=`<div class="fkdr">
   <div class="fkdurum">${DURUMLAR.map(([d])=>`<button class="btn ${x.durum===d?'on':''}" data-fkddur="${d}">${d}</button>`).join('')}</div>
   ${x.durumZaman?`<p class="muted small">${H(x.durum)} · ${H(x.durumZaman)}</p>`:''}
   ${fl.length?`<h4>Uyarılar</h4>${fl.map(f=>`<div class="notice ${f.sev==='y'?'warn':'info'} small" style="margin-bottom:6px">${H(f.baslik)} <a href="#" data-fkdyok="${H(f.kod)}" class="small">sorun değil</a></div>`).join('')}`:''}
   <h4>Fatura</h4><div class="fkkv">
    <b>Tedarikçi</b><span>${H(x.satici)} <span class="muted small">VKN ${H(x.vkn||'—')}</span></span><b>Fatura no</b><span class="num">${H(x.no)}</span>
    <b>Tarih</b><span>${fdy(x.tarih)}</span><b>Açıklama</b><span>${H(x.ac||'—')}</span>
    <b>Kategori</b><span><select id="fkd_kat">${KAD.map(k=>`<option ${x.kat===k?'selected':''}>${H(k)}</option>`).join('')}</select> <label class="small"><input type="checkbox" id="fkd_katted"> bu tedarikçinin tüm faturaları</label></span>
    <b>Tutar (KDV dahil)</b><span class="num"><b>${H(TL(x.top,2))}</b>${x.tip==='TEVKIFAT'?` · tevkifat sonrası ödenecek ${H(TL(x.tutar,2))}`:''}</span>
    <b>Fatura tipi</b><span>${H(x.tip||'—')}</span><b>Ödeme</b><span>${H(odm)}${x.vade?` · vade ${fdy(x.vade)}`:''} ${x.odeme==='havale'?`<label class="small" style="margin-left:8px"><input type="checkbox" id="fkd_ode" ${x.odendi?'checked':''}> ödendi</label>`:''}</span>
    ${x.alici?`<b>Alıcı</b><span class="up">${H(x.alici)}</span>`:''}${x.teslimat?`<b>Teslimat</b><span>${H(x.teslimat)}</span>`:''}
    ${(x.ref||[]).length?`<b>Notlar</b><span class="small">${x.ref.map(H).join('<br>')}</span>`:''}
    <b>Kaynak</b><span class="small muted">${H(x.kaynak||'—')}${x.yukleme?` · yüklendi ${H(x.yukleme)}`:''}</span></div>
   ${(x.kalem||[]).length?`<h4>Kalemler (KDV hariç)</h4><table><tbody>${x.kalem.map(k=>`<tr><td>${H(k.ad)}</td><td class="r num">${(+k.m).toLocaleString('tr-TR')} ${H(k.b||'')}</td><td class="r num">${H(TL(k.f,2))}</td><td class="r num">${H(TL(k.m*k.f,2))}</td></tr>`).join('')}</tbody></table>`:''}
   ${e?`<h4>Ziyaret eşleşmesi <span class="tag ${ESD[e.durum][1]}">${ESD[e.durum][0]}</span></h4>
    ${x.sey?`<p class="small">Hizmet: ${fd(x.sey.bas)}${x.sey.bit&&x.sey.bit!==x.sey.bas?' – '+fd(x.sey.bit):''}${(x.sey.il||[]).length?' · '+H(x.sey.il.join(', ')):''}${x.sey.kisi?' · '+H(x.sey.kisi):''}</p>`:''}
    ${e.kisi?`<p class="small">Kişi: <b>${H(e.kisi)}</b></p>`:''}${e.es.length?`<div class="small">${e.es.map(vLink).join('<br>')}</div>`:`<p class="muted small">${H(ESD[e.durum][2])}</p>`}
    <p style="margin-top:8px"><button class="btn" data-fkdesle="1">Ziyarete / kişiye eşleştir</button>${x.esle?' <button class="btn" data-fkdeslesil="1">Eşleştirmeyi kaldır</button>':''}</p>`:`<p style="margin-top:12px"><button class="btn" data-fkdesle="1">Ziyarete / kişiye eşleştir</button></p>`}
   <h4>Not</h4><textarea id="fkd_not" rows="3" style="width:100%">${H(x.not||'')}</textarea>
  </div>`;
  openDrawer(`${x.satici} · ${TL(x.top)}`,h,`<span class="spacer"></span><button class="btn" id="fkd_kapat">Kapat</button><button class="btn primary" id="fkd_kaydet">Kaydet</button>`);
  const q=s=>document.getElementById(s);
  q('fkd_kapat').onclick=()=>closeDrawer();
  q('fkd_kaydet').onclick=async()=>{const p={not:q('fkd_not').value.trim()||null};if(q('fkd_ode'))p.odendi=q('fkd_ode').checked;const kat=q('fkd_kat').value;
    try{if(q('fkd_katted').checked&&kat!==x.kat){await ayarKaydet({katMap:{...(AYAR.katMap||{}),[x.vkn]:kat}});await guncelle([id],()=>({...p,katOv:null}))}else await guncelle([id],()=>(kat!==x.kat?{...p,katOv:kat}:p));toast('Kaydedildi');closeDrawer()}catch(err){toast(typeof writeErr==='function'?writeErr(err):String(err))}};
  document.querySelectorAll('[data-fkddur]').forEach(b=>b.onclick=async()=>{await durumYaz([id],b.dataset.fkddur);detay(id)});
  document.querySelectorAll('[data-fkdyok]').forEach(a=>a.onclick=async ev=>{ev.preventDefault();await guncelle([id],z=>({yoksay:[...new Set([...(z.yoksay||[]),a.dataset.fkdyok])]}));setTimeout(()=>detay(id),300)});
  const be=document.querySelector('[data-fkdesle]');if(be)be.onclick=()=>esleCekmece([id]);
  const bs=document.querySelector('[data-fkdeslesil]');if(bs)bs.onclick=async()=>{await guncelle([id],()=>({esle:null}));toast('Eşleştirme kaldırıldı');setTimeout(()=>detay(id),300)};
}
function esleCekmece(ids){
  const X=ids.map(id=>BYID.get(id)).filter(Boolean);if(!X.length)return;
  const PL=(typeof personeller==='function'?personeller():[...new Set(ziyaretler().map(v=>v.personel))]).filter(p=>typeof eskiMi!=='function'||!eskiMi(p));
  let bas=null,bit=null;for(const x of X){const[a,b]=aralik(x);if(a&&(!bas||a<bas))bas=a;if(b&&(!bit||b>bit))bit=b}
  const onKisi=X.map(x=>esle(x).kisi).find(Boolean)||PL[0]||'';
  let kisi=onKisi,gen=1;
  const ciz=()=>{const vs=ziyaretler().filter(v=>v.personel===kisi&&v.tarih>=addD(bas,-gen)&&v.tarih<=addD(bit,gen)).sort((a,b)=>a.tarih<b.tarih?-1:1);
    const sec=new Set(X.flatMap(x=>{const r=esle(x);return(r.kisi===kisi?r.es:[]).map(v=>v.no)}));
    document.getElementById('fke_vis').innerHTML=vs.length?vs.map(v=>`<label><input type="checkbox" value="${v.no}" ${sec.has(v.no)?'checked':''}><span>${vTxt(v)}${v.sonuc&&v.sonuc.durum?` <span class="tag">${H(v.sonuc.durum)}</span>`:''}</span></label>`).join(''):`<p class="muted small">${H(kisi)} için ${fd(addD(bas,-gen))} – ${fd(addD(bit,gen))} arasında ziyaret yok. Yine de faturayı bu kişiye bağlayabilirsiniz.</p>`};
  const h=`<div class="fkdr"><p>${X.length} fatura · ${H(TL(sum(X)))} · hizmet ${fd(bas)}${bit!==bas?' – '+fd(bit):''}</p>
   <div class="fkkv"><b>Personel</b><span><select id="fke_kisi">${PL.map(p=>`<option ${p===kisi?'selected':''}>${H(p)}</option>`).join('')}</select></span>
   <b>Aralık</b><span><select id="fke_gen"><option value="1">±1 gün</option><option value="3">±3 gün</option><option value="7">±7 gün</option></select></span></div>
   <h4>Ziyaretler</h4><div class="fkvis" id="fke_vis"></div>
   <p class="muted small">Ziyaret seçmeden kaydederseniz faturalar yalnız kişiye bağlanır. “Ziyaret dışı” seçeneği faturaları eşleştirme ve uyarılardan çıkarır.</p></div>`;
  openDrawer('Ziyarete / kişiye eşleştir',h,`<button class="btn" id="fke_yok">Ziyaret dışı</button><span class="spacer"></span><button class="btn" id="fke_iptal">Vazgeç</button><button class="btn primary" id="fke_kaydet">Eşleştir</button>`);
  ciz();
  document.getElementById('fke_kisi').onchange=e=>{kisi=e.target.value;ciz()};document.getElementById('fke_gen').onchange=e=>{gen=+e.target.value;ciz()};
  document.getElementById('fke_iptal').onclick=()=>closeDrawer();
  document.getElementById('fke_yok').onclick=async()=>{try{await guncelle(ids,()=>({esle:{yok:true,...imza()}}));toast('Ziyaret dışı olarak işaretlendi');U.sel.clear();closeDrawer()}catch(e){toast(String(e))}};
  document.getElementById('fke_kaydet').onclick=async()=>{const nos=[...document.querySelectorAll('#fke_vis input:checked')].map(i=>+i.value);
    try{await guncelle(ids,()=>({esle:{kisi,ziyaret:nos,...imza()}}));toast(`${ids.length} fatura ${kisi} · ${nos.length} ziyarete bağlandı`);U.sel.clear();closeDrawer()}catch(e){toast(String(e))}};
}

/* ---------- ana çizim ---------- */
window.renderFatura=function(){
  subscribe();
  if(!loaded){showMain(`<div class="empty">Faturalar yükleniyor…</div>`);return}
  if(err&&!DOCS.size){showMain(`<div class="notice warn">Faturalara ulaşılamadı (${H(err)}). Bu modülü yalnızca uygulama sahibi ve yöneticiler görebilir.</div>`);return}
  build();
  if(!U.ay||(U.ay!=='*'&&!AYLARV.includes(U.ay)))U.ay=AYLARV.at(-1)||null;
  const{L:FL}=kontrol();LASTFIND=U.ay&&U.ay!=='*'?FL.map(f=>({...f,ids:f.ids.filter(id=>BYID.get(id)?.ay===U.ay)})).filter(f=>f.ids.length):FL;
  if(!F.length&&!['yukle','ayar'].includes(U.v))U.v='yukle';
  const yb=LASTFIND.filter(f=>f.sev==='y').length;
  const tabs=`<div class="fktabs" role="tablist">${VIEWS.map(([k,l])=>`<button class="${U.v===k?'on':''}" data-fkv="${k}">${l}${k==='kontrol'&&yb?`<i>${yb}</i>`:''}</button>`).join('')}</div>`;
  let body='';
  if(!F.length&&U.v!=='ayar')body=vYukle();
  else if(U.v==='genel'){if(U.ay==='*')U.ay=AYLARV.at(-1);body=`<div class="fkbar"><select id="fk_ay">${AYLARV.map(a=>`<option value="${a}" ${U.ay===a?'selected':''}>${ayAd(a)}</option>`).join('')}</select></div>`+vGenel()}
  else body={liste:vListe,kontrol:vKontrol,kategori:vKategori,fiyat:vFiyat,ziyaret:vZiyaret,yukle:vYukle,ayar:vAyar}[U.v]();
  showMain(`<div class="fkm"><h1 style="margin:0 0 10px;font-size:20px">Fatura kontrol</h1>${tabs}${body}</div>`);
  baglaYukle();
};
function baglaYukle(){
  const d=document.getElementById('fk_drop');if(!d)return;const inp=document.createElement('input');inp.type='file';inp.accept='.pdf,application/pdf';inp.multiple=true;inp.onchange=()=>{if(inp.files.length)dosyalar([...inp.files])};
  document.getElementById('fk_sec').onclick=()=>inp.click();
  d.ondragover=e=>{e.preventDefault();d.classList.add('over')};d.ondragleave=()=>d.classList.remove('over');d.ondrop=e=>{e.preventDefault();d.classList.remove('over');const f=[...e.dataTransfer.files].filter(f=>/pdf$/i.test(f.name));if(f.length)dosyalar(f)};
}
const git=(o)=>{Object.assign(U,{q:'',kat:'',durum:'',uy:'',ted:'',odeme:'',gun:''},o);render()};
document.addEventListener('click',async e=>{
  const root=e.target.closest('.fkm');if(!root)return;const t=e.target;
  const v=t.closest('[data-fkv]');if(v){e.preventDefault();U.v=v.dataset.fkv;render();return}
  const vis=t.closest('[data-fkvis]');if(vis){e.preventDefault();e.stopPropagation();if(typeof openVisit==='function')openVisit(+vis.dataset.fkvis);return}
  const fk=t.closest('[data-fk]');if(fk){const[k,val]=fk.dataset.fk.split(/:(.*)/s);
    if(k==='liste')git({v:'liste'});else if(k==='durum')git({v:'liste',durum:val});else if(k==='uy')git({v:'liste',uy:'1'});else if(k==='kat')git({v:'liste',kat:val});
    else if(k==='ted')git({v:'liste',ted:val});else if(k==='gun')git({v:'liste',gun:val});else{U.v=k;render()}return}
  const so=t.closest('[data-fksort]');if(so){const k=so.dataset.fksort;if(U.sort===k)U.dir*=-1;else{U.sort=k;U.dir=k==='satici'||k==='kat'?1:-1}render();return}
  const sc=t.closest('[data-fksec]');if(sc){const id=sc.dataset.fksec;sc.checked?U.sel.add(id):U.sel.delete(id);render();return}
  if(t.id==='fk_all'||t.id==='fk_zall'){const ids=U.v==='ziyaret'?F.filter(x=>(U.ay==='*'||x.ay===U.ay)&&esleGerek(x)).filter(x=>{const r=esle(x);return(!U.zf||r.durum===U.zf)&&(!U.zk||r.kisi===U.zk)}).map(x=>x.id):filtre().slice(0,400).map(x=>x.id);
    if(t.checked)ids.forEach(i=>U.sel.add(i));else ids.forEach(i=>U.sel.delete(i));render();return}
  const du=t.closest('[data-fkdur]');if(du){e.stopPropagation();await durumYaz([du.dataset.fkid],du.dataset.fkdur);return}
  const bu=t.closest('[data-fkbulk]');if(bu){await durumYaz([...U.sel],bu.dataset.fkbulk);U.sel.clear();render();return}
  if(t.closest('[data-fkesle]')){esleCekmece([...U.sel]);return}
  if(t.closest('[data-fkode]')){try{await guncelle([...U.sel],()=>({odendi:true}));toast(`${U.sel.size} fatura ödendi işaretlendi`);U.sel.clear()}catch(er){toast(String(er))}return}
  if(t.closest('[data-fksecsil]')){U.sel.clear();render();return}
  const g=t.closest('[data-fkgun]');if(g){U.gun='';render();return}
  const ks=t.closest('[data-fkks]');if(ks){const v=ks.dataset.fkks;U.ks=(!v||U.ks===v)?'':v;render();return}
  const zf=t.closest('[data-fkzf]');if(zf){U.zf=U.zf===zf.dataset.fkzf?'':zf.dataset.fkzf;render();return}
  const zg=t.closest('[data-fkzg]');if(zg){U.zg=zg.dataset.fkzg;render();return}
  const fi=t.closest('[data-fkfind]');if(fi){const f=LASTFIND[+fi.dataset.fkfind];if(!f)return;
    if(fi.dataset.fkfdur)await durumYaz(f.ids,fi.dataset.fkfdur);
    else if(fi.dataset.fkfyok){try{await guncelle(f.ids,z=>({yoksay:[...new Set([...(z.yoksay||[]),f.kod])]}));toast('Bu bulgu gizlendi')}catch(er){toast(String(er))}}
    else if(fi.dataset.fkfsec){U.sel=new Set(f.ids);git({v:'liste',ay:'*'})}return}
  if(t.id==='fk_csv'){const R=filtre();const rows=[['Tarih','Fatura no','Tedarikçi','VKN','Kategori','Açıklama','Toplam (KDV dahil)','Ödenecek','Tip','Ödeme','Vade','Durum','Not']].concat(R.map(x=>[x.tarih,x.no,x.satici,x.vkn,x.kat,x.ac||'',String(x.top).replace('.',','),String(x.tutar).replace('.',','),x.tip||'',x.odeme||'',x.vade||'',x.durum,x.not||'']));
    try{await navigator.clipboard.writeText(rows.map(r=>r.map(c=>String(c).replace(/\t|\n/g,' ')).join('\t')).join('\n'));toast(R.length+' satır panoya kopyalandı; Excel’e yapıştırabilirsiniz')}catch(_){toast('Kopyalanamadı')}return}
  if(t.id==='fk_ykaydet'){yukKaydet();return}if(t.id==='fk_yiptal'){YUK=null;render();return}
  if(t.id==='fa_kaydet'){const kat=[...document.querySelectorAll('[data-fakat]:checked')].map(i=>i.dataset.fakat);
    ayarKaydet({merkezIl:document.getElementById('fa_merkez').value.trim()||'Bursa',otoEsle:document.getElementById('fa_oto').checked,esik:+document.getElementById('fa_esik').value||250000,sapma:+document.getElementById('fa_sapma').value||3,fiyatEsik:+document.getElementById('fa_fiyat').value||5,esleKat:kat});return}
  if(t.closest('[data-fkno]'))return;
  const ac=t.closest('[data-fkac]');if(ac){e.preventDefault();detay(ac.dataset.fkac);return}
});
document.addEventListener('change',e=>{
  const t=e.target;if(!t.closest||!t.closest('.fkm'))return;
  const m={fk_ay:'ay',fk_kat:'kat',fk_durum:'durum',fk_ted:'ted',fk_odeme:'odeme',fk_zk:'zk'}[t.id];if(m){U[m]=t.value;render();return}
  if(t.id==='fk_uy'){U.uy=t.checked?'1':'';render();return}
  if(t.dataset.fky!=null){YUK.L[+t.dataset.fky].al=t.checked;const b=document.getElementById('fk_ykaydet');if(b)b.textContent=`Seçilenleri kaydet (${YUK.L.filter(x=>x.al).length})`;return}
  if(t.dataset.fkyf){const[i,f]=t.dataset.fkyf.split('|');YUK.L[+i][f]=t.value;return}
});
let qT=null;document.addEventListener('input',e=>{if(e.target.id!=='fk_q')return;clearTimeout(qT);const v=e.target.value;qT=setTimeout(()=>{U.q=v;render();const i=document.getElementById('fk_q');if(i){i.focus();i.setSelectionRange(v.length,v.length)}},250)});
window.__fkTest={cozumle,bol,dosyalar,yuk:()=>YUK,kontrol:()=>{build();return kontrol()},esle:id=>{build();return esle(BYID.get(id))}};
})();
