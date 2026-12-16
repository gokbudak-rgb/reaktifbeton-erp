/* ================= Kredi kartı ekstreleri modülü (ReaktifTakip) =================
   Veri: db "ekstre/<kesimTarihi>" (bir ekstre = bir belge), "ekstreAyar/kategori" (işyeri → kategori düzeltmeleri).
   İkisi de yalnız sahip ve düzenleyicilere açıktır (veritabanı kuralı); menüde de yalnız yöneticilere görünür. */
(function(){
"use strict";
const AYLAR=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const GUN=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'],GUNU=['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
const CATS=[['Yeme-İçme','#d9534f'],['Akaryakıt','#3b82c4'],['Konaklama','#8b6fd1'],['Otopark & Vale','#d4a017'],['Oto Bakım & Yıkama','#e07b39'],['Ulaşım & Seyahat','#2a9d8f'],['Market','#7a8b3a'],['Sağlık / SGK','#4caf50'],['Alışveriş & Diğer','#c86b98'],['Kart ücreti','#8a9199']];
const CCOL=Object.fromEntries(CATS),BAR='#3b82c4',HI='var(--accent)';
const TL=(n,d=0)=>(n<0?'−':'')+Math.abs(n).toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d})+' ₺';
const K=n=>Math.abs(n)>=1000?(n/1000).toLocaleString('tr-TR',{maximumFractionDigits:1})+'b':Math.round(n)+'';
const pct=(a,b)=>b?((a-b)/b*100):0;
const PC=v=>(v>0?'+':v<0?'−':'')+'%'+Math.abs(v).toLocaleString('tr-TR',{maximumFractionDigits:0});
const dt=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fd=s=>{const d=dt(s);return d.getDate()+' '+AYLAR[d.getMonth()]};
const key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const up=s=>String(s).toLocaleUpperCase('tr-TR');
const Q=o=>esc(new URLSearchParams(Object.entries(o).filter(([,v])=>v!==''&&v!=null)).toString()||'all=1');
const DR=o=>`data-ekd="${Q(o)}" tabindex="0" role="button"`;

/* ---------- stil (uygulamanın renk değişkenlerini kullanır; açık/koyu tema uyumlu) ---------- */
const css=document.createElement('style');css.textContent=`
.ekm .ektabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid var(--line);margin-bottom:16px}
.ekm .ektabs button{flex:none;border:0;background:none;padding:9px 12px;color:var(--muted);font:inherit;font-weight:500;border-bottom:2px solid transparent;margin-bottom:-1px;cursor:pointer}
.ekm .ektabs button.on{color:var(--accent);border-bottom-color:var(--accent)}
.ekm h2.ekh{font-size:clamp(20px,2.6vw,28px);font-weight:400;margin:4px 0 14px;line-height:1.2}.ekm h2.ekh b{font-weight:700}
.ekm .ekk{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
@media(max-width:760px){.ekm .ekk{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ekm .ekk .kpi{min-width:0}.ekm .ekk .kpi b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ekm .ekk .kpi em{display:block;font-style:normal;font-size:12px;color:var(--muted)}
.ekm .ekk .kpi em.ekup,.ekm .ekk .kpi b.ekup{color:var(--bad-ink)}.ekm .ekk .kpi em.ekdown,.ekm .ekk .kpi b.ekdown{color:var(--ok-ink)}
.ekm .ekg{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:14px;margin-bottom:14px}
.ekm .card{margin-bottom:14px}.ekm .card h3{margin:0 0 2px;font-size:16px}.ekm .card>p{margin:0 0 10px;font-size:13px;color:var(--muted)}
.ekm .fig{position:relative;min-height:300px;color:var(--muted)}.ekm .fig>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.ekm .ekrows,.ekdr .ekrows{display:grid;gap:6px}
.ekm .ekrow,.ekdr .ekrow{display:grid;grid-template-columns:minmax(90px,170px) minmax(0,1fr) auto;gap:10px;align-items:center;font-size:13px;border-radius:6px;padding:3px 6px;margin:-3px -6px}
.ekm .ekbar,.ekdr .ekbar{height:11px;background:var(--line2);border-radius:6px;overflow:hidden;position:relative}.ekm .ekbar b,.ekdr .ekbar b{position:absolute;inset:0 auto 0 0;border-radius:6px}
.ekm .ekbar.two{height:18px;background:none;display:grid;gap:2px}.ekm .ekbar.two b{position:relative;display:block;height:8px}
.ekm .ekdot,.ekdr .ekdot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;vertical-align:middle}
.ekm .ekup,.ekdr .ekup{color:var(--bad-ink)}.ekm .ekdown,.ekdr .ekdown{color:var(--ok-ink)}
.ekm .num,.ekdr .num{font-variant-numeric:tabular-nums;white-space:nowrap}.ekm td.r,.ekm th.r,.ekdr td.r{text-align:right}
.ekm [data-ekd],.ekdr [data-ekd]{cursor:pointer}.ekm .ekrow[data-ekd]:hover,.ekdr .ekrow[data-ekd]:hover,.ekm tr[data-ekd]:hover td,.ekdr tr[data-ekd]:hover td,.ekm td[data-ekd]:hover{background:var(--line2)}
.ekm rect[data-ekd]:hover{filter:brightness(1.15)}.ekm .kpi[data-ekd]:hover{border-color:var(--accent)}
.ekm .chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px}.ekm .chips .btn.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.ekm .find{list-style:none;padding:0;margin:0;display:grid;gap:8px}.ekm .find li{padding-left:12px;border-left:3px solid var(--line);font-size:14px}.ekm .find li.p{border-color:var(--accent)}
.ekm .legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--muted);margin-top:8px}.ekm .legend i{width:10px;height:10px;border-radius:3px;display:inline-block;margin-right:5px;vertical-align:-1px}
.ekm .ektag,.ekdr .ektag{font-size:11px;padding:1px 7px;border-radius:20px;background:var(--line2);color:var(--muted);white-space:nowrap}
.ekm td select{padding:3px 6px;font-size:12px;max-width:160px}
.ekm .drop{border:2px dashed var(--line);border-radius:10px;padding:28px 16px;text-align:center}.ekm .drop.over{border-color:var(--accent);background:var(--accent-soft)}
#ektip{position:fixed;pointer-events:none;z-index:1000;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:12px;max-width:280px;display:none;box-shadow:0 6px 20px rgba(0,0,0,.25);white-space:pre-line}
.ekdr .ekk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:6px}.ekdr .ekk .kpi{min-width:0}.ekdr .ekk .kpi em{display:block;font-style:normal;font-size:12px;color:var(--muted)}
.ekdr h4{margin:16px 0 8px;font-size:13px;color:var(--muted);font-weight:500;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.ekdr table{width:100%;border-collapse:collapse;font-size:13px}.ekdr td{padding:7px 6px;border-bottom:1px solid var(--line2);vertical-align:top}
`;document.head.appendChild(css);
const tip=document.createElement('div');tip.id='ektip';document.body.appendChild(tip);
document.addEventListener('pointermove',e=>{const el=e.target.closest&&e.target.closest('[data-ektip]');if(!el){tip.style.display='none';return}
  tip.textContent=el.dataset.ektip;tip.style.display='block';const w=tip.offsetWidth,h=tip.offsetHeight;
  tip.style.left=Math.min(innerWidth-w-8,e.clientX+14)+'px';tip.style.top=(e.clientY+h+20>innerHeight?e.clientY-h-10:e.clientY+14)+'px'});

/* ---------- veri ---------- */
const EKS=new Map();let OVR={},subbed=false,loadedE=false,errE='';
function subscribeE(){
  if(subbed||!db)return;subbed=true;
  const t=setTimeout(()=>{if(!loadedE){errE='zaman';loadedE=true;render()}},10000);
  db.collection('ekstre').onSnapshot(snap=>{for(const ch of snap.docChanges()){if(ch.type==='removed')EKS.delete(ch.doc.id);else EKS.set(ch.doc.id,ch.doc.data())}
    if(!snap.metadata.fromCache){clearTimeout(t);loadedE=true;errE=''}render()},err=>{clearTimeout(t);errE=err.code||'hata';loadedE=true;render()});
  db.collection('ekstreAyar').onSnapshot(snap=>{const d=snap.docs.find(x=>x.id==='kategori');OVR=(d&&d.data().map)||{};render()},()=>{});
}
function autoCat(d,bc){
  const u=up(d);
  if(/KART ÜCRET/.test(u))return'Kart ücreti';
  if(/OTOPARK|\bVALE\b|İSPARK|PARKVALE/.test(u))return'Otopark & Vale';
  if(/TAKS[İI]|PEGASUS|AVIS|BURULAŞ|HAVA TAS|YAT LİMANI|MARİNA|İGA HAVALİMANI/.test(u))return'Ulaşım & Seyahat';
  if(/MİGROS|MIGROS|ŞOK |\bBİM\b|A101|CARREFOUR/.test(u))return'Market';
  if(/SAGLIK ODEME|SAĞLIK ÖDEME|SGK|ECZA/.test(u))return'Sağlık / SGK';
  if(/SHELL|OPET|PETROL|AKARYAKIT|\bOHT\b|OTOGAZ|^PO |TOTAL /.test(u))return'Akaryakıt';
  if(/LASTİK|GARAJ|OTO YIKAMA/.test(u))return'Oto Bakım & Yıkama';
  if(/TAVUK|SOFRASI|KEBAP|CAFE|KAFE|COFFE|KAHVE|ŞEKERLEME|ICECEK|İÇECEK|ZIPKIN|DİNLENME|HAPPY ?MOONS|GIDA|LOKANTA|RESTORAN/.test(u))return'Yeme-İçme';
  const m={'RESTORAN / FAST FOOD':'Yeme-İçme','OTEL':'Konaklama','BENZİN İSTASYONU':'Akaryakıt','ARAÇ KİRALAMA':'Otopark & Vale','SEYAHAT ACENTESİ':'Ulaşım & Seyahat','ULAŞIM':'Ulaşım & Seyahat','SAĞLIK':'Sağlık / SGK','OTOMOBİL / TAMİR / BAKIM':'Oto Bakım & Yıkama','MARKET':'Market'}[bc];
  if(m)return m;
  if(/HOTEL|OTEL|SUİTES|INN/.test(u))return'Konaklama';
  return'Alışveriş & Diğer';
}
let S=[];
function build(){
  S=[...EKS.values()].filter(s=>s&&s.kesim&&Array.isArray(s.tx)).sort((a,b)=>a.kesim<b.kesim?-1:1).map(s=>({...s}));
  S.forEach(s=>{const k=dt(s.kesim);k.setDate(k.getDate()-5);s.ay=AYLAR[k.getMonth()];s.yil=k.getFullYear();s.id=s.kesim});
  const multi=new Set(S.map(x=>x.yil)).size>1;
  S.forEach(s=>{
    s.label=s.ay+(multi?' '+String(s.yil).slice(2):'');s.short=s.label.slice(0,3);
    s.T=s.tx.map(r=>({t:r.t,d:r.d,a:+r.a,k:r.k,bc:r.bc||'',b:r.b||0,i:r.i||'',s}));
    s.T.forEach(t=>t.c=OVR[t.d]||autoCat(t.d,t.bc));
    s.gider=s.T.reduce((a,t)=>a+(t.k==='h'?t.a:t.k==='i'?-t.a:0),0);
    s.n=s.T.filter(t=>t.k==='h').length;
    s.gun=Math.max(1,Math.round((dt(s.kesim)-dt(s.onceKesim))/864e5));
    s.cat={};for(const t of s.T){if(t.k==='o')continue;s.cat[t.c]=(s.cat[t.c]||0)+(t.k==='i'?-t.a:t.a)}
  });
}
const allTx=()=>S.flatMap(s=>s.T);
const spend=()=>allTx().filter(t=>t.k==='h');
const catTotals=()=>{const o={};for(const s of S)for(const[c,v]of Object.entries(s.cat))o[c]=(o[c]||0)+v;return CATS.map(([c])=>[c,o[c]||0]).filter(x=>x[1]>0.5).sort((a,b)=>b[1]-a[1])};
function merchants(list){const o={};for(const t of(list||allTx())){if(t.k==='o')continue;const x=o[t.d]||(o[t.d]={d:t.d,c:t.c,a:0,n:0,per:{}});const v=t.k==='i'?-t.a:t.a;x.a+=v;if(t.k==='h')x.n++;x.per[t.s.id]=(x.per[t.s.id]||0)+v}return Object.values(o).sort((a,b)=>b.a-a.a)}

/* ---------- çizim ---------- */
let ro=null;const figs=new Map();
function fig(id,draw){const el=document.getElementById(id);if(!el)return;const svg=el.querySelector('svg');const f=()=>{if(el.clientWidth)draw(svg,el.clientWidth,el.clientHeight)};figs.set(el,f);ro.observe(el);f()}
function niceMax(v){if(v<=0)return 1;const p=10**Math.floor(Math.log10(v)),r=v/p;return(r<=1?1:r<=2?2:r<=2.5?2.5:r<=5?5:10)*p}
function axisY(W,H,p,max,fmt){let o='';for(let i=0;i<=4;i++){const v=max*i/4,y=H-p.b-(H-p.t-p.b)*i/4;o+=`<line x1="${p.l}" x2="${W-p.r}" y1="${y}" y2="${y}" style="stroke:var(--line)" ${i?'stroke-dasharray="2 4"':''}/>`;if(W>380||i%2===0)o+=`<text x="${p.l-8}" y="${y+4}" text-anchor="end" font-size="11" fill="currentColor">${fmt(v)}</text>`}return o}
function cols(svg,W,H,items,o={}){
  const p={l:W<420?38:52,r:10,t:18,b:28};const n=items.length;const lineV=o.line||[];
  const max=niceMax(Math.max(...items.map(x=>x.v),...lineV,1));const bw=(W-p.l-p.r)/n;const y=v=>H-p.b-(H-p.t-p.b)*v/max;
  let s=axisY(W,H,p,max,K);const step=Math.ceil(n/Math.max(1,Math.floor((W-p.l)/32)));
  items.forEach((x,i)=>{const h=H-p.b-y(Math.max(0,x.v)),gap=Math.min(bw*.25,10);
    s+=`<rect x="${p.l+i*bw+gap/2}" y="${y(Math.max(0,x.v))}" width="${Math.max(1,bw-gap)}" height="${h}" rx="${Math.min(3,bw/4)}" style="fill:${x.c||BAR}" ${x.q?`data-ekd="${Q(x.q)}"`:''} data-ektip="${esc(x.tip||x.l+': '+TL(x.v))}"/>`;
    if(i%step===0)s+=`<text x="${p.l+i*bw+bw/2}" y="${H-p.b+17}" text-anchor="middle" font-size="11" fill="currentColor">${esc(x.l)}</text>`;
    if(o.vals&&W>640)s+=`<text x="${p.l+i*bw+bw/2}" y="${y(x.v)-5}" text-anchor="middle" font-size="11" style="fill:var(--ink)">${K(x.v)}</text>`});
  if(lineV.length){const pts=lineV.map((v,i)=>[p.l+i*bw+bw/2,y(v)]);s+=`<polyline points="${pts.map(q=>q.join(',')).join(' ')}" fill="none" style="stroke:var(--ink)" stroke-width="2"/>`;
    pts.forEach((q,i)=>s+=`<circle cx="${q[0]}" cy="${q[1]}" r="4" style="fill:var(--panel);stroke:var(--ink)" stroke-width="2" data-ektip="${esc(o.lineTip(i))}"/>`)}
  if(o.avg!=null){const ya=y(o.avg);s+=`<line x1="${p.l}" x2="${W-p.r}" y1="${ya}" y2="${ya}" style="stroke:var(--accent)" stroke-dasharray="6 5" stroke-width="1.5"/><rect x="${p.l+4}" y="${ya-18}" width="62" height="15" rx="3" style="fill:var(--panel)"/><text x="${p.l+8}" y="${ya-7}" font-size="11" style="fill:var(--accent)">ort. ${K(o.avg)}</text>`}
  svg.innerHTML=s;
}

/* ---------- görünümler ---------- */
const U={v:'genel',cur:'',stk:false,ca:'',cb:'',eq:'',ec:'',es:{k:'t',d:1},mq:'',mc:'',ms:{k:'a',d:-1},tq:'',ts:'',tc:'',tk:'',tm:'',tsort:{k:'t',d:-1},zp:'M. Levent DEMİREL',zs:'',zf:'',zg:'islem'};
const VIEWS=[['genel','Genel bakış'],['yogunluk','Harcama yoğunluğu'],['ekstre','Ekstre detayı'],['karsilastir','Karşılaştır'],['isyerleri','İşyerleri'],['islemler','Tüm işlemler'],['ziyaret','Ziyaretlerle eşleştir'],['yukle','Ekstre yükle']];
const catOpts=(sel,all)=>(all?`<option value="">${all}</option>`:'')+CATS.map(([c])=>`<option${c===sel?' selected':''}>${esc(c)}</option>`).join('');
const kpi=(l,v,e,cls,q)=>`<div class="kpi" ${q?DR(q):''}><b class="${cls||''}">${esc(v)}</b><span>${esc(l)}</span>${e?`<em>${esc(e)}</em>`:''}</div>`;
const post=[];

function vGenel(){
  const tot=S.reduce((a,s)=>a+s.gider,0),avg=tot/S.length,odm=S.reduce((a,s)=>a+s.odemeler,0);
  const mx=S.reduce((a,s)=>s.gider>a.gider?s:a),mn=S.reduce((a,s)=>s.gider<a.gider?s:a);
  const sp=spend(),last=S[S.length-1],prev=S[S.length-2],ch=prev?pct(last.gider,prev.gider):0;
  const ct=catTotals();
  let h=`<p class="muted small" style="margin:0">${S.length} ekstre · ${esc(fd(S[0].onceKesim))} – ${esc(fd(last.kesim))} ${last.yil} · ${sp.length} harcama işlemi</p>
  <h2 class="ekh">Aylık ortalama <b>${esc(TL(avg))}</b>; son ekstre (${esc(last.label)}) ${esc(TL(last.gider))} ile ortalamanın <b class="${last.gider>avg?'ekup':'ekdown'}">%${Math.abs(pct(last.gider,avg)).toLocaleString('tr-TR',{maximumFractionDigits:0})}</b> ${last.gider>avg?'üstünde':'altında'}.</h2>
  <div class="ekk">${kpi('Toplam gider',TL(tot),S.length+' ekstre','',{})}${kpi('Ekstre ortalaması',TL(avg),'aylık')}${kpi('En yüksek ekstre',TL(mx.gider),mx.label,'',{s:mx.id})}${kpi('En düşük ekstre',TL(mn.gider),mn.label,'',{s:mn.id})}
  ${kpi('Son ekstre değişimi',PC(ch),(prev?prev.label:'')+' → '+last.label,ch>0?'ekup':'ekdown',{s:last.id})}${kpi('Toplam ödeme',TL(odm),'kart borcuna yapılan')}${kpi('Ortalama işlem',TL(tot/sp.length),sp.length+' işlem','',{})}${kpi('Güncel borç',TL(last.donemBorc),'son ödeme '+fd(last.sonOdeme),'',{s:last.id})}</div>
  <div class="card"><h3>Ekstre bazında aylık gider</h3><p>Sütuna tıklayınca o ekstrenin işlemleri açılır. Sütun: dönem harcaması (iadeler düşülmüş, kart ücreti dahil). Çizgi: o dönem yapılan ödemeler. Kesikli çizgi: ortalama.</p><div class="fig" id="ekf-month"><svg></svg></div></div>
  <div class="ekg"><div class="card"><h3>Kategori payları</h3><p>Tüm ekstrelerin toplamı · ayrıntı için kategoriye tıklayın</p><div class="ekrows">${ct.map(([c,v])=>`<div class="ekrow" ${DR({c})} data-ektip="${esc(c)}: ${esc(TL(v,2))}"><span><i class="ekdot" style="background:${CCOL[c]}"></i>${esc(c)}</span><div class="ekbar"><b style="width:${v/ct[0][1]*100}%;background:${CCOL[c]}"></b></div><span class="num">${esc(TL(v))} <span class="muted">%${(v/tot*100).toFixed(0)}</span></span></div>`).join('')}</div></div>
  <div class="card"><h3>Öne çıkanlar</h3><p>Verilerden otomatik çıkarılan bulgular</p><ul class="find">`;
  const F=[],y=ct[0];F.push([`En büyük kalem <b ${DR({c:y[0]})} style="text-decoration:underline dotted">${esc(y[0])}</b>: toplam gider içindeki payı %${(y[1]/tot*100).toFixed(0)} (${esc(TL(y[1]))}).`,'p']);
  F.push([`En yüksek ekstre <b>${esc(mx.label)}</b> (${esc(TL(mx.gider))}), en düşük <b>${esc(mn.label)}</b> (${esc(TL(mn.gider))}); aradaki fark ${(mx.gider/mn.gider).toLocaleString('tr-TR',{maximumFractionDigits:1})} kat.`]);
  const big=[...sp].sort((a,b)=>b.a-a.a).slice(0,3);F.push([`En büyük tek işlemler: ${big.map(t=>`${esc(t.d)} ${esc(TL(t.a))} (${esc(fd(t.t))})`).join(', ')}.`,'p']);
  const lc=Object.entries(last.cat).map(([c,v])=>[c,v,(ct.find(x=>x[0]===c)?.[1]||0)/S.length]).sort((a,b)=>(b[1]-b[2])-(a[1]-a[2]))[0];
  if(lc)F.push([`Son ekstrede ortalamadan en çok sapan kategori <b>${esc(lc[0])}</b>: ${esc(TL(lc[1]))} (ortalama ${esc(TL(lc[2]))}).`,'p']);
  const wd=Array(7).fill(0);sp.forEach(t=>wd[(dt(t.t).getDay()+6)%7]+=t.a);const wi=wd.indexOf(Math.max(...wd));
  F.push([`Harcamanın en yoğun olduğu gün <b>${GUNU[wi]}</b> (toplamdaki payı %${(wd[wi]/tot*100).toFixed(0)}); hafta sonu payı %${((wd[5]+wd[6])/tot*100).toFixed(0)}.`]);
  const m=merchants(),mf=[...m].sort((a,b)=>b.n-a.n)[0];F.push([`En sık gidilen işyeri <b>${esc(mf.d)}</b> (${mf.n} işlem); en çok harcanan <b>${esc(m[0].d)}</b> (${esc(TL(m[0].a))}).`]);
  const fee=S.reduce((a,s)=>a+s.faizUcret,0);if(fee)F.push([`Faiz/ücret olarak toplam ${esc(TL(fee))} yansımış.`]);
  h+=F.map(f=>`<li class="${f[1]||''}">${f[0]}</li>`).join('')+`</ul></div></div>
  <div class="card"><h3>Kategorilerin aylık dağılımı</h3><p>Bir dilime tıklayınca o ayın o kategorideki işlemleri açılır</p><div class="filters" style="padding:6px;margin-bottom:8px"><button class="btn" data-ekstk>${U.stk?'Tutar olarak göster':'Yüzde olarak göster'}</button></div>
  <div class="fig" id="ekf-stack"><svg></svg></div><div class="legend">${ct.map(([c])=>`<span><i style="background:${CCOL[c]}"></i>${esc(c)}</span>`).join('')}</div></div>
  <div class="card"><h3>Kategori × ekstre tablosu</h3><p>Hücre rengi: kategorinin kendi ortalamasına göre sapması (kırmızı = üstü, yeşil = altı) · hücreler tıklanabilir</p><div class="tablewrap" style="box-shadow:none"><table>`;
  const avgC=Object.fromEntries(ct.map(([c,v])=>[c,v/S.length]));
  h+=`<thead><tr><th>Kategori</th>${S.map(s=>`<th class="r">${esc(s.short)}</th>`).join('')}<th class="r">Ort.</th><th class="r">Toplam</th></tr></thead><tbody>`;
  for(const[c,v]of ct){h+=`<tr><td ${DR({c})}><i class="ekdot" style="background:${CCOL[c]}"></i>${esc(c)}</td>`+S.map(s=>{const x=s.cat[c]||0,d=avgC[c]?(x-avgC[c])/avgC[c]:0,a=Math.min(.45,Math.abs(d)*.3);
    return`<td class="r num" ${x?`data-ekd="${Q({c,s:s.id})}"`:''} style="background:${!x?'transparent':d>0?`rgba(217,83,79,${a})`:`rgba(76,175,80,${a})`}" data-ektip="${esc(c)} · ${esc(s.label)}\n${esc(TL(x,2))} (ortalamaya göre ${esc(PC(d*100))})">${x?K(x):'–'}</td>`}).join('')+`<td class="r num">${K(avgC[c])}</td><td class="r num" ${DR({c})}>${esc(TL(v))}</td></tr>`}
  h+=`</tbody><tfoot><tr><td><b>Toplam</b></td>${S.map(s=>`<td class="r num" data-ekd="${Q({s:s.id})}"><b>${K(s.gider)}</b></td>`).join('')}<td class="r num"><b>${K(avg)}</b></td><td class="r num"><b>${esc(TL(tot))}</b></td></tr></tfoot></table></div></div>`;
  post.push(()=>{
    fig('ekf-month',(svg,W,H)=>cols(svg,W,H,S.map(s=>({l:W<520?s.short:s.label,v:s.gider,q:{s:s.id},c:s===mx?HI:BAR,tip:`${s.label} ekstresi (kesim ${fd(s.kesim)})\nGider: ${TL(s.gider,2)}\nİşlem: ${s.n} · Günlük ort.: ${TL(s.gider/s.gun)}`})),{avg,vals:1,line:S.map(s=>s.odemeler),lineTip:i=>`${S[i].label} döneminde ödeme: ${TL(S[i].odemeler,2)}\nDönem borcu: ${TL(S[i].donemBorc,2)}`}));
    const order=ct.map(x=>x[0]);
    fig('ekf-stack',(svg,W,H)=>{const p={l:W<420?38:52,r:10,t:12,b:28},n=S.length,bw=(W-p.l-p.r)/n;
      const max=U.stk?1:niceMax(Math.max(...S.map(s=>Object.values(s.cat).reduce((a,v)=>a+Math.max(0,v),0))));
      let o=axisY(W,H,p,max,v=>U.stk?Math.round(v*100)+'%':K(v));
      S.forEach((s,i)=>{let acc=0;const sum=Object.values(s.cat).reduce((a,v)=>a+Math.max(0,v),0),gap=Math.min(bw*.25,10);
        for(const c of order){const v=Math.max(0,s.cat[c]||0);if(!v)continue;const vv=U.stk?v/sum:v,y1=H-p.b-(H-p.t-p.b)*(acc+vv)/max,hh=(H-p.t-p.b)*vv/max;acc+=vv;
          o+=`<rect x="${p.l+i*bw+gap/2}" y="${y1}" width="${bw-gap}" height="${Math.max(0,hh-1)}" style="fill:${CCOL[c]}" data-ekd="${Q({c,s:s.id})}" data-ektip="${esc(s.label)} · ${esc(c)}\n${esc(TL(v,2))} (%${(v/sum*100).toFixed(1)})"/>`}
        o+=`<text x="${p.l+i*bw+bw/2}" y="${H-p.b+17}" text-anchor="middle" font-size="11" fill="currentColor">${esc(W<520?s.short:s.label)}</text>`});
      svg.innerHTML=o});
  });
  return h;
}

function vYog(){
  const sp=allTx().filter(t=>t.k!=='o'),day={};sp.forEach(t=>{day[t.t]=(day[t.t]||0)+(t.k==='i'?-t.a:t.a)});
  const start=dt(S[0].onceKesim);start.setDate(start.getDate()+1);const end=dt(S[S.length-1].kesim);
  const s0=new Date(start);s0.setDate(s0.getDate()-((s0.getDay()+6)%7));
  const weeks=Math.ceil(((end-s0)/864e5+1)/7),mx=Math.max(...Object.values(day));
  const col=v=>{if(!v)return'var(--line2)';const t=Math.sqrt(Math.max(0,v)/mx);return`rgba(217,83,79,${(.15+t*.85).toFixed(2)})`};
  const wd=Array(7).fill(0),wn=Array(7).fill(0);sp.forEach(t=>{const i=(dt(t.t).getDay()+6)%7;wd[i]+=t.k==='i'?-t.a:t.a;wn[i]++});const wi=wd.indexOf(Math.max(...wd));
  const dm=Array(31).fill(0);sp.forEach(t=>dm[dt(t.t).getDate()-1]+=t.k==='i'?-t.a:t.a);const di=dm.indexOf(Math.max(...dm));
  const B=[[0,250],[250,500],[500,1000],[1000,2000],[2000,5000],[5000,1e9]],hs=spend(),hsum=hs.reduce((q,t)=>q+t.a,0);
  const hb=B.map(([a,b])=>{const x=hs.filter(t=>t.a>=a&&t.a<b);return{n:x.length,s:x.reduce((q,t)=>q+t.a,0),l:b>1e8?K(a)+'+':K(a)+'–'+K(b),q:{lo:a,hi:b}}});
  const wk=[];for(let w=0;w<weeks;w++){const a=new Date(s0);a.setDate(a.getDate()+w*7);let v=0;for(let d=0;d<7;d++){const x=new Date(a);x.setDate(x.getDate()+d);v+=day[key(x)]||0}const e6=new Date(a);e6.setDate(e6.getDate()+6);wk.push({l:a.getDate()+'.'+(a.getMonth()+1),v,q:{w0:key(a),w1:key(e6)},tip:`${a.getDate()} ${AYLAR[a.getMonth()]} haftası: ${TL(v,2)}`})}
  const wa=wk.reduce((q,x)=>q+x.v,0)/wk.length,wmx=Math.max(...wk.map(x=>x.v));
  post.push(()=>{
    fig('ekf-cal',(svg,W)=>{const L=32,cs=Math.max(6,Math.min(20,(W-L-4)/weeks)),H=cs*7+26;svg.parentNode.style.minHeight=H+'px';
      let o='';GUN.forEach((g,i)=>{if(i%2===0)o+=`<text x="${L-6}" y="${22+i*cs+cs*.7}" text-anchor="end" font-size="10" fill="currentColor">${g}</text>`});
      let lm=-1;for(let w=0;w<weeks;w++)for(let d=0;d<7;d++){const x=new Date(s0);x.setDate(x.getDate()+w*7+d);if(x<start||x>end)continue;
        if(x.getMonth()!==lm&&d===0){lm=x.getMonth();o+=`<text x="${L+w*cs}" y="11" font-size="10" fill="currentColor">${AYLAR[lm].slice(0,3)}</text>`}
        const v=day[key(x)]||0;o+=`<rect x="${L+w*cs}" y="${18+d*cs}" width="${cs-2}" height="${cs-2}" rx="2" style="fill:${col(v)}" ${v?`data-ekd="${Q({d:key(x)})}"`:''} data-ektip="${x.getDate()} ${AYLAR[x.getMonth()]} ${GUN[d]}\n${v?TL(v,2)+' · '+sp.filter(t=>t.t===key(x)).length+' işlem':'harcama yok'}"/>`}
      svg.innerHTML=o});
    fig('ekf-wd',(svg,W,H)=>cols(svg,W,H,GUN.map((g,i)=>({l:g,v:wd[i],q:{wd:i},c:i===wi?HI:i>4?'#8b6fd1':BAR,tip:`${g}: ${TL(wd[i],2)}\n${wn[i]} işlem · işlem başı ${TL(wn[i]?wd[i]/wn[i]:0)}`})),{vals:1}));
    fig('ekf-dom',(svg,W,H)=>cols(svg,W,H,dm.map((v,i)=>({l:String(i+1),v,q:{dom:i+1},c:i===di?HI:BAR,tip:`Ayın ${i+1}. günü: ${TL(v,2)}`}))));
    fig('ekf-hist',(svg,W,H)=>cols(svg,W,H,hb.map(x=>({l:x.l,v:x.n,q:x.q,tip:`${x.l} ₺ arası: ${x.n} işlem\nToplamı ${TL(x.s)} (%${(x.s/hsum*100).toFixed(0)})`})),{vals:1}));
    fig('ekf-week',(svg,W,H)=>cols(svg,W,H,wk.map(x=>({...x,c:x.v===wmx?HI:BAR})),{avg:wa}));
  });
  return`<h2 class="ekh">Harcama <b>yoğunluğu</b></h2>
  <div class="card"><h3>Günlük harcama takvimi</h3><p>Her kare bir gün; renk koyulaştıkça tutar artar. Tıklayınca o günün işlemleri açılır.</p><div class="fig" id="ekf-cal" style="min-height:180px"><svg></svg></div></div>
  <div class="ekg"><div class="card"><h3>Haftanın günlerine göre</h3><p>En yoğun gün ${GUNU[wi]}</p><div class="fig" id="ekf-wd" style="min-height:240px"><svg></svg></div></div>
  <div class="card"><h3>Ayın günlerine göre</h3><p>Ayın kaçında ne kadar harcandığı (tüm aylar)</p><div class="fig" id="ekf-dom" style="min-height:240px"><svg></svg></div></div></div>
  <div class="ekg"><div class="card"><h3>İşlem tutarı dağılımı</h3><p>İşlemler hangi büyüklükte yoğunlaşıyor</p><div class="fig" id="ekf-hist" style="min-height:240px"><svg></svg></div></div>
  <div class="card"><h3>Haftalık harcama</h3><p>Takvim haftalarına göre toplam; kesikli çizgi haftalık ortalama</p><div class="fig" id="ekf-week" style="min-height:240px"><svg></svg></div></div></div>`;
}

function vEkstre(){
  let s=S.find(x=>x.id===U.cur)||S[S.length-1];U.cur=s.id;const i=S.indexOf(s),p=S[i-1];
  const avg=S.reduce((a,x)=>a+x.gider,0)/S.length,ct=Object.entries(s.cat).sort((a,b)=>b[1]-a[1]);
  const tc=Object.fromEntries(catTotals()),mx=Math.max(...ct.map(x=>x[1]),...Object.values(tc).map(v=>v/S.length));
  const days=[];for(let d=new Date(dt(s.onceKesim));d<=dt(s.kesim);d.setDate(d.getDate()+1))days.push(new Date(d));
  const dv=days.map(d=>{const x=s.T.filter(t=>t.t===key(d)&&t.k!=='o');return{v:x.reduce((q,t)=>q+(t.k==='i'?-t.a:t.a),0),n:x,d}});const dmx=Math.max(...dv.map(x=>x.v));
  post.push(()=>fig('ekf-eday',(svg,W,H)=>cols(svg,W,H,dv.map(x=>({l:String(x.d.getDate()),v:Math.max(0,x.v),q:x.v?{d:key(x.d),s:s.id}:null,c:x.v===dmx?HI:x.d.getDay()%6===0?'#8b6fd1':BAR,tip:`${x.d.getDate()} ${AYLAR[x.d.getMonth()]} ${GUN[(x.d.getDay()+6)%7]}: ${TL(x.v,2)}\n`+x.n.slice(0,6).map(t=>`${t.d} ${TL(t.a)}`).join('\n')})))));
  const q=up(U.eq),c=U.ec;let r=s.T.filter(t=>(!q||up(t.d).includes(q))&&(!c||t.c===c));
  r.sort((a,b)=>(a[U.es.k]>b[U.es.k]?1:a[U.es.k]<b[U.es.k]?-1:0)*U.es.d);const sum=r.reduce((a,t)=>a+(t.k==='h'?t.a:t.k==='i'?-t.a:0),0);
  return`<div class="chips">${S.map(x=>`<button class="btn ${x===s?'on':''}" data-ekcur="${x.id}">${esc(x.label)}</button>`).join('')}</div>
  <p class="muted small" style="margin:0">${esc(fd(s.onceKesim))} – ${esc(fd(s.kesim))} ${s.yil} · ${s.gun} gün${s.dosya?' · '+esc(s.dosya):''}</p>
  <h2 class="ekh">${esc(s.label)} ekstresi: <b>${esc(TL(s.gider))}</b> gider, ${p?`önceki aya göre <b class="${s.gider>p.gider?'ekup':'ekdown'}">${esc(PC(pct(s.gider,p.gider)))}</b>`:'ilk ekstre'}.</h2>
  <div class="ekk">${kpi('Önceki bakiye',TL(s.onceki,2))}${kpi('Dönem harcamaları',TL(s.donemHarcama,2),s.faizUcret?'+ '+TL(s.faizUcret)+' ücret':'')}${kpi('Ödemeler',TL(s.odemeler,2))}${kpi('Dönem borcu',TL(s.donemBorc,2),'min. '+TL(s.minOdeme,2))}
  ${kpi('Son ödeme',fd(s.sonOdeme),'kesim '+fd(s.kesim))}${kpi('İşlem sayısı',String(s.n),'işlem başı '+TL(s.gider/s.n),'',{s:s.id})}${kpi('Günlük ortalama',TL(s.gider/s.gun),'ekstre ort. '+TL(avg))}${kpi('Ortalamaya göre',PC(pct(s.gider,avg)),'',s.gider>avg?'ekup':'ekdown')}</div>
  <div class="ekg"><div class="card"><h3>Kategoriler</h3><p>Bu ekstre ve tüm ekstrelerin ortalaması (ince çizgi) · tıklayınca işlemler açılır</p><div class="ekrows">${ct.map(([c,v])=>{const a=(tc[c]||0)/S.length;return`<div class="ekrow" ${DR({c,s:s.id})} data-ektip="${esc(c)}\nBu ekstre: ${esc(TL(v,2))}\nOrtalama: ${esc(TL(a,2))}"><span><i class="ekdot" style="background:${CCOL[c]}"></i>${esc(c)}</span><div class="ekbar"><b style="width:${Math.max(0,v)/mx*100}%;background:${CCOL[c]}"></b><i style="position:absolute;top:-3px;bottom:-3px;left:${a/mx*100}%;width:2px;background:var(--ink)"></i></div><span class="num">${esc(TL(v))} <span class="${v>a?'ekup':'ekdown'}" style="font-size:11px">${esc(PC(pct(v,a)))}</span></span></div>`}).join('')}</div></div>
  <div class="card"><h3>Bu dönemin günlük akışı</h3><p>Dönem içindeki her günün harcaması</p><div class="fig" id="ekf-eday" style="min-height:240px"><svg></svg></div></div></div>
  <div class="card"><h3>İşlemler</h3><p>${canWrite?'Kategoriyi değiştirirseniz o işyerinin tüm işlemleri yeni kategoriye geçer (herkes için).':'Kategori değiştirme yetkiniz yok.'}</p>
  <div class="filters"><input id="ek_eq" placeholder="İşyeri ara" value="${esc(U.eq)}" style="flex:1;min-width:150px"><select id="ek_ec">${catOpts(U.ec,'Tüm kategoriler')}</select></div>
  <div class="tablewrap" style="box-shadow:none"><table><thead><tr><th data-ekes="t">Tarih</th><th data-ekes="d">İşyeri</th><th data-ekes="c">Kategori</th><th>Bankanın sınıfı</th><th class="r" data-ekes="a">Tutar</th></tr></thead><tbody>
  ${r.map(t=>`<tr><td class="num">${esc(fd(t.t))}</td><td>${esc(t.d)}${t.k==='i'?' <span class="ektag">iade</span>':t.k==='o'?' <span class="ektag">ödeme</span>':''}${t.i?` <span class="ektag">${esc(t.i)}</span>`:''}</td><td>${t.k==='o'?'':canWrite?`<select data-ekm="${esc(t.d)}" data-ekbc="${esc(t.bc)}">${catOpts(t.c)}</select>`:`<span class="ektag" style="color:${CCOL[t.c]}">${esc(t.c)}</span>`}</td><td class="muted small">${esc(t.bc)}</td><td class="r num ${t.k!=='h'?'ekdown':''}">${t.k==='h'?'':'+'}${esc(TL(t.a,2))}</td></tr>`).join('')}
  </tbody><tfoot><tr><td></td><td>${r.length} satır</td><td></td><td>Net gider</td><td class="r num"><b>${esc(TL(sum,2))}</b></td></tr></tfoot></table></div></div>`;
}

function mTable(rows,cs,dq){return`<div class="tablewrap" style="box-shadow:none"><table><thead><tr>${cs.map(c=>`<th class="${c[2]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr ${dq?DR(dq(r)):''}>${cs.map(c=>`<td class="${c[2]||''}">${c[1](r)}</td>`).join('')}</tr>`).join(''):`<tr><td class="muted" colspan="${cs.length}">Kayıt yok</td></tr>`}</tbody></table></div>`}
function vComp(){
  if(!S.some(s=>s.id===U.ca))U.ca=(S[S.length-2]||S[0]).id;if(!S.some(s=>s.id===U.cb))U.cb=S[S.length-1].id;
  const a=S.find(s=>s.id===U.ca),b=S.find(s=>s.id===U.cb),opts=v=>S.map(s=>`<option value="${s.id}"${s.id===v?' selected':''}>${esc(s.label)} (${esc(TL(s.gider))})</option>`).join('');
  const row=(l,x,y,f=TL)=>{const d=pct(y,x);return`<div class="kpi"><b class="num" style="font-size:18px">${esc(f(x))} → ${esc(f(y))}</b><span>${l}</span><em class="${d>0?'ekup':'ekdown'}">${Math.abs(x)<100&&f===TL?'önceki tutar çok düşük':esc(PC(d))}</em></div>`};
  const cs=CATS.map(([c])=>c).filter(c=>(a.cat[c]||0)||(b.cat[c]||0)).sort((x,y)=>Math.max(b.cat[y]||0,a.cat[y]||0)-Math.max(b.cat[x]||0,a.cat[x]||0));
  const mx=Math.max(1,...cs.flatMap(c=>[a.cat[c]||0,b.cat[c]||0]));
  const ma=merchants(a.T),mb=merchants(b.T),ia=Object.fromEntries(ma.map(m=>[m.d,m])),ib=Object.fromEntries(mb.map(m=>[m.d,m]));
  const all=[...new Set([...ma,...mb].map(m=>m.d))].map(d=>({d,x:ia[d]?.a||0,y:ib[d]?.a||0,c:(ia[d]||ib[d]).c})).map(m=>({...m,f:m.y-m.x}));
  const ab=a.id+','+b.id,dq=m=>({m:m.d,s:ab});
  const C=[['İşyeri',m=>esc(m.d)],['A',m=>esc(TL(m.x)),'r num'],['B',m=>esc(TL(m.y)),'r num'],['Fark',m=>`<span class="${m.f>0?'ekup':'ekdown'}">${m.f>0?'+':''}${esc(TL(m.f))}</span>`,'r num']];
  const C2=k=>[['İşyeri',m=>esc(m.d)],['Kategori',m=>`<span class="ektag">${esc(m.c)}</span>`],['Tutar',m=>esc(TL(m[k])),'r num']];
  return`<h2 class="ekh">İki ekstreyi <b>karşılaştır</b></h2>
  <div class="filters"><label>A <select id="ek_ca">${opts(a.id)}</select></label><label>B <select id="ek_cb">${opts(b.id)}</select></label><button class="btn" data-ekswap>Yer değiştir</button></div>
  <div class="ekk" style="grid-template-columns:repeat(3,minmax(0,1fr))">${row('Gider',a.gider,b.gider)+row('İşlem sayısı',a.n,b.n,String)+row('İşlem başı',a.gider/a.n,b.gider/b.n)+row('Günlük ortalama',a.gider/a.gun,b.gider/b.gun)+row('Ödemeler',a.odemeler,b.odemeler)+row('Dönem borcu',a.donemBorc,b.donemBorc)}</div>
  <div class="card"><h3>Kategori bazında fark</h3><p>Üst çubuk A (${esc(a.label)}), alt çubuk B (${esc(b.label)}). Sağda B'nin A'ya göre farkı. Satıra tıklayınca iki ayın işlemleri açılır.</p><div class="ekrows">${cs.map(c=>{const x=a.cat[c]||0,y=b.cat[c]||0,d=y-x;return`<div class="ekrow" ${DR({c,s:ab})} data-ektip="${esc(c)}\nA: ${esc(TL(x,2))}\nB: ${esc(TL(y,2))}"><span><i class="ekdot" style="background:${CCOL[c]}"></i>${esc(c)}</span><div class="ekbar two"><b style="width:${Math.max(0,x)/mx*100}%;background:${BAR}"></b><b style="width:${Math.max(0,y)/mx*100}%;background:var(--accent)"></b></div><span class="num ${d>0?'ekup':'ekdown'}">${d>0?'+':''}${esc(TL(d))}</span></div>`}).join('')}</div>
  <div class="legend"><span><i style="background:${BAR}"></i>A · ${esc(a.label)}</span><span><i style="background:var(--accent)"></i>B · ${esc(b.label)}</span></div></div>
  <div class="ekg"><div class="card"><h3>En çok artan işyerleri</h3>${mTable(all.filter(m=>m.f>0).sort((p,q)=>q.f-p.f).slice(0,10),C,dq)}</div><div class="card"><h3>En çok azalan işyerleri</h3>${mTable(all.filter(m=>m.f<0).sort((p,q)=>p.f-q.f).slice(0,10),C,dq)}</div></div>
  <div class="ekg"><div class="card"><h3>Yalnızca A'da olanlar</h3>${mTable(all.filter(m=>m.x&&!ib[m.d]).sort((p,q)=>q.x-p.x).slice(0,12),C2('x'),dq)}</div><div class="card"><h3>Yalnızca B'de olanlar</h3>${mTable(all.filter(m=>m.y&&!ia[m.d]).sort((p,q)=>q.y-p.y).slice(0,12),C2('y'),dq)}</div></div>`;
}

function vMer(){
  const q=up(U.mq),c=U.mc,al=merchants();let m=al.filter(x=>(!q||up(x.d).includes(q))&&(!c||x.c===c));
  m.forEach(x=>{x.avg=x.n?x.a/x.n:0;x.ay=Object.keys(x.per).length});m.sort((a,b)=>(a[U.ms.k]>b[U.ms.k]?1:a[U.ms.k]<b[U.ms.k]?-1:0)*U.ms.d);
  const spark=x=>{const mm=Math.max(...Object.values(x.per));return`<svg width="${S.length*8}" height="20" style="vertical-align:middle">${S.map((s,i)=>{const v=Math.max(0,x.per[s.id]||0),h=v?Math.max(2,v/mm*18):1;return`<rect x="${i*8}" y="${20-h}" width="6" height="${h}" style="fill:${v?CCOL[x.c]:'var(--line)'}"><title>${esc(s.label)}: ${esc(TL(v))}</title></rect>`}).join('')}</svg>`};
  return`<h2 class="ekh">En çok harcanan <b>işyerleri</b></h2><p class="muted small">${al.length} farklı işyeri · ilk 10 işyerinin toplam giderdeki payı %${(al.slice(0,10).reduce((a,x)=>a+x.a,0)/al.reduce((a,x)=>a+x.a,0)*100).toFixed(0)} · satıra tıklayınca işyerinin tüm işlemleri açılır</p>
  <div class="filters"><input id="ek_mq" placeholder="İşyeri ara" value="${esc(U.mq)}" style="flex:1;min-width:150px"><select id="ek_mc">${catOpts(U.mc,'Tüm kategoriler')}</select></div>
  <div class="tablewrap"><table><thead><tr><th>#</th><th data-ekms="d">İşyeri</th><th data-ekms="c">Kategori</th><th class="r" data-ekms="n">İşlem</th><th class="r" data-ekms="ay">Ay</th><th class="r" data-ekms="avg">Ortalama</th><th class="r" data-ekms="a">Toplam</th><th>Aylara göre</th></tr></thead><tbody>
  ${m.slice(0,150).map((x,i)=>`<tr ${DR({m:x.d})}><td class="muted">${i+1}</td><td>${esc(x.d)}</td><td><span class="ektag" style="color:${CCOL[x.c]}">${esc(x.c)}</span></td><td class="r num">${x.n}</td><td class="r num">${x.ay}</td><td class="r num">${esc(TL(x.avg))}</td><td class="r num">${esc(TL(x.a))}</td><td>${spark(x)}</td></tr>`).join('')}</tbody></table></div>`;
}

let tRows=[];
function vTx(){
  const q=up(U.tq),mn=+U.tm||0;
  tRows=allTx().filter(t=>(!U.ts||t.s.id===U.ts)&&(!U.tc||t.c===U.tc)&&(!U.tk||t.k===U.tk)&&t.a>=mn&&(!q||up(t.d).includes(q)));
  const k=U.tsort.k;tRows.sort((a,b)=>{const x=k==='s'?a.s.id:a[k],y=k==='s'?b.s.id:b[k];return(x>y?1:x<y?-1:0)*U.tsort.d});
  const h=tRows.filter(t=>t.k==='h').reduce((a,t)=>a+t.a,0);
  return`<h2 class="ekh">Tüm <b>işlemler</b></h2>
  <div class="filters"><input id="ek_tq" placeholder="Ara" value="${esc(U.tq)}" style="flex:1;min-width:130px"><select id="ek_ts"><option value="">Tüm ekstreler</option>${S.map(s=>`<option value="${s.id}"${s.id===U.ts?' selected':''}>${esc(s.label)}</option>`).join('')}</select><select id="ek_tc">${catOpts(U.tc,'Tüm kategoriler')}</select><select id="ek_tk">${[['','Tüm türler'],['h','Harcama'],['i','İade'],['o','Ödeme']].map(([v,l])=>`<option value="${v}"${v===U.tk?' selected':''}>${l}</option>`).join('')}</select><input id="ek_tm" type="number" placeholder="Min ₺" value="${esc(U.tm)}" style="width:100px"><button class="btn" data-ekcsv>CSV kopyala</button></div>
  <p class="count">${tRows.length} işlem · harcama toplamı ${esc(TL(h,2))}${tRows.length>400?' · ilk 400 satır gösteriliyor':''}</p>
  <div class="tablewrap"><table><thead><tr><th data-ekts="t">Tarih</th><th data-ekts="s">Ekstre</th><th data-ekts="d">Açıklama</th><th data-ekts="c">Kategori</th><th class="r" data-ekts="b">Bonus</th><th class="r" data-ekts="a">Tutar</th></tr></thead><tbody>
  ${tRows.slice(0,400).map(t=>`<tr ${t.k==='o'?'':DR({m:t.d})}><td class="num">${esc(fd(t.t))}</td><td>${esc(t.s.label)}</td><td>${esc(t.d)}${t.k==='i'?' <span class="ektag">iade</span>':t.k==='o'?' <span class="ektag">ödeme</span>':''}</td><td>${t.k==='o'?'':`<span class="ektag" style="color:${CCOL[t.c]}">${esc(t.c)}</span>`}</td><td class="r num muted">${t.b?esc(t.b.toLocaleString('tr-TR',{minimumFractionDigits:2})):''}</td><td class="r num ${t.k!=='h'?'ekdown':''}">${t.k==='h'?'':'+'}${esc(TL(t.a,2))}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ---------- ziyaretlerle eşleştirme: harcama günü ±1 gün içinde personelin ziyareti var mı, harcama yerindeki il tutuyor mu ---------- */
let ILX=null;
const katla=s=>String(s||'').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g,c=>({'ç':'c','ğ':'g','ı':'i','ö':'o','ş':'s','ü':'u','â':'a','î':'i','û':'u'})[c]).replace(/[^a-z0-9]+/g,' ').trim();
function ilIndeks(){
  if(ILX&&ILX.n===ALL.length)return ILX;
  const m=new Map();
  for(const il of Object.keys(IL_KOORD))m.set(katla(il),{il,tur:'il'});
  for(const[k,v]of Object.entries(IL_TAKMA))if(k.length>=4&&!m.has(katla(k)))m.set(katla(k),{il:v,tur:'il'});
  const ilce=new Map();
  for(const v of ALL){if(v.sil||!v.ilce||!v.il)continue;const k=katla(v.ilce),il=ilBul(v.il);if(!il||k.length<5||/^(merkez|yenisehir|merkezefendi)$/.test(k)||m.has(k))continue;const o=ilce.get(k)||new Set();o.add(il);ilce.set(k,o)}
  for(const[k,o]of ilce)if(o.size===1)m.set(k,{il:[...o][0],tur:'ilçe'});
  for(const[k,il]of[['iga','İstanbul'],['sabiha','İstanbul'],['ispark','İstanbul'],['esenboga','Ankara'],['adnan menderes','İzmir'],['burulas','Bursa'],['burfas','Bursa'],['buski','Bursa'],['izsu','İzmir'],['aski','Ankara'],['iski','İstanbul'],['koski','Konya'],['marmarapark','İstanbul'],['korupark','Bursa'],['marmara park','İstanbul']])m.set(k,{il,tur:'yer'});
  ILX={m,n:ALL.length};return ILX;
}
function txIl(d){const{m}=ilIndeks();const w=katla(d).split(' ').filter(Boolean);for(let n=2;n>=1;n--)for(let i=0;i+n<=w.length;i++){const x=m.get(w.slice(i,i+n).join(' '));if(x)return{...x,kelime:w.slice(i,i+n).join(' ')}}return null}
const ZD={tam:['Uyumlu','info','Ziyaret var, harcama yerinin ili ziyaretin iliyle aynı'],tarih:['Tarih uyumlu','info','Ziyaret var; harcama yerinde il adı geçmiyor, il kontrol edilemedi'],il:['İl uyuşmuyor','bad','Ziyaret var ama harcama yerindeki il, o günlerin ziyaret illerinden farklı'],yok:['Ziyaret yok','warn','Harcama günü ve bir gün öncesi/sonrası bu personelin ziyareti yok']};
function zEsle(){
  const P=U.zp;
  const vs=ALL.filter(v=>!v.sil&&v.personel===P&&v.tarih&&!(v.sonuc&&(v.sonuc.durum==='İptal'||v.sonuc.durum==='Ertelendi')));
  const gun=new Map();for(const v of vs){const a=gun.get(v.tarih)||[];a.push(v);gun.set(v.tarih,a)}
  const tx=spend().filter(t=>!U.zs||t.s.id===U.zs);
  return tx.map(t=>{const ayni=gun.get(t.t)||[],yak=[...(gun.get(addDays(t.t,-1))||[]),...(gun.get(addDays(t.t,1))||[])],tum=[...ayni,...yak];
    const il=txIl(t.d);let durum,es;
    if(!tum.length){durum='yok';es=[]}
    else if(il){es=tum.filter(v=>ilBul(v.il)===il.il);durum=es.length?'tam':'il';if(!es.length)es=ayni.length?ayni:yak}
    else{durum='tarih';es=ayni.length?ayni:yak}
    const g=dt(t.t).getDay();return{t,il,durum,tum,es,hs:g===0||g===6}});
}
const zVis=v=>`<a href="#" data-ekvis="${v.no}" title="Ziyaret kaydını aç">#${v.no}</a> ${esc(fd(v.tarih))} · ${esc(v.yer||visitText(v)||'')}${v.il?` <span class="muted">(${esc(v.il)})</span>`:''}`;
function vZiyaret(){
  const PL=uniq([...ALL.filter(v=>!v.sil&&v.personel).map(v=>v.personel)]).filter(p=>!eskiMi(p)).sort((a,b)=>a.localeCompare(b,'tr'));
  if(!PL.includes(U.zp)&&PL.length)U.zp=PL[0];
  const R=zEsle(),top=R.reduce((a,r)=>a+r.t.a,0),grp=k=>R.filter(r=>r.durum===k),sum=a=>a.reduce((q,r)=>q+r.t.a,0);
  const ilk=R.length?R.reduce((m,r)=>r.t.t<m?r.t.t:m,R[0].t.t):null,son=R.length?R.reduce((m,r)=>r.t.t>m?r.t.t:m,R[0].t.t):null;
  const vsAralik=ilk?ALL.filter(v=>!v.sil&&v.personel===U.zp&&v.tarih>=ilk&&v.tarih<=son).length:0;
  const kart=(k)=>{const a=grp(k),pay=top?Math.round(100*sum(a)/top):0;return`<div class="kpi" data-ekzf="${k}" role="button" tabindex="0" style="cursor:pointer;${U.zf===k?'outline:2px solid var(--accent)':''}"><b class="${ZD[k][1]==='bad'?'ekup':''}">${a.length}</b><span>${ZD[k][0]}</span><em>${esc(TL(sum(a)))} · %${pay}</em></div>`};
  const fil=U.zf?R.filter(r=>r.durum===U.zf):R;
  let govde;
  if(U.zg==='ziyaret'){
    const by=new Map();for(const r of R){if(r.durum==='yok')continue;const v=r.es[0];if(!v)continue;const o=by.get(v.no)||{v,L:[]};o.L.push(r);by.set(v.no,o)}
    const L=[...by.values()].sort((a,b)=>a.v.tarih<b.v.tarih?1:-1);
    govde=L.length?`<div class="tablewrap"><table><thead><tr><th>Ziyaret</th><th class="r">Harcama</th><th class="r">Toplam</th><th>Kalemler</th><th>Kontrol</th></tr></thead><tbody>${L.map(({v,L})=>{const k={};for(const r of L)k[r.t.c]=(k[r.t.c]||0)+r.t.a;const kot=L.filter(r=>r.durum==='il').length;
      return`<tr><td>${zVis(v)}</td><td class="r num">${L.length}</td><td class="r num"><b>${esc(TL(L.reduce((q,r)=>q+r.t.a,0)))}</b></td><td class="small">${Object.entries(k).sort((a,b)=>b[1]-a[1]).map(([c,a])=>`<span class="ektag" style="color:${CCOL[c]||'inherit'}">${esc(c)} ${esc(TL(a))}</span>`).join(' ')}</td><td>${kot?`<span class="tag bad">${kot} harcama başka ilde</span>`:'<span class="tag info">uyumlu</span>'}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty">Bu dönemde ziyaretle eşleşen harcama yok.</div>';
  }else{
    const S2=[...fil].sort((a,b)=>a.t.t<b.t.t?1:a.t.t>b.t.t?-1:b.t.a-a.t.a);
    govde=`<p class="count">${S2.length} harcama · ${esc(TL(sum(S2),2))}${S2.length>500?' · ilk 500 satır gösteriliyor':''}</p>
    <div class="tablewrap"><table><thead><tr><th>Tarih</th><th>İşyeri</th><th>Kategori</th><th class="r">Tutar</th><th>Harcama yeri (il)</th><th>Ziyaret (±1 gün)</th><th>Durum</th></tr></thead><tbody>${S2.slice(0,500).map(r=>`<tr>
      <td class="num" style="white-space:nowrap">${esc(fd(r.t.t))} <span class="muted small">${GUN[(dt(r.t.t).getDay()+6)%7]}</span>${r.hs?' <span class="ektag">hafta sonu</span>':''}</td>
      <td ${DR({m:r.t.d})}>${esc(r.t.d)}</td><td><span class="ektag" style="color:${CCOL[r.t.c]||'inherit'}">${esc(r.t.c)}</span></td><td class="r num">${esc(TL(r.t.a,2))}</td>
      <td>${r.il?`${esc(r.il.il)} <span class="muted small" title="İşyeri adındaki “${esc(r.il.kelime)}” kelimesinden">${r.il.tur}</span>`:'<span class="muted">—</span>'}</td>
      <td class="small">${r.tum.length?r.tum.slice(0,3).map(zVis).join('<br>')+(r.tum.length>3?`<br><span class="muted">+${r.tum.length-3}</span>`:''):'<span class="muted">—</span>'}</td>
      <td><span class="tag ${ZD[r.durum][1]}" title="${esc(ZD[r.durum][2])}">${ZD[r.durum][0]}</span></td></tr>`).join('')}</tbody></table></div>`;
  }
  return`<h2 class="ekh">Harcamalar ve <b>ziyaretler</b></h2>
  <div class="filters"><label class="small">Kart sahibi / personel <select id="ek_zp">${PL.map(p=>`<option${p===U.zp?' selected':''}>${esc(p)}</option>`).join('')}</select></label>
    <select id="ek_zs"><option value="">Tüm ekstreler</option>${S.map(s=>`<option value="${s.id}"${s.id===U.zs?' selected':''}>${esc(s.label)}</option>`).join('')}</select>
    <span class="spacer"></span><button class="btn ${U.zg==='islem'?'primary':''}" data-ekzg="islem">Harcama bazında</button><button class="btn ${U.zg==='ziyaret'?'primary':''}" data-ekzg="ziyaret">Ziyaret bazında</button></div>
  <div class="kpis">${kart('tam')}${kart('tarih')}${kart('il')}${kart('yok')}<div class="kpi"><b>${R.filter(r=>r.hs).length}</b><span>Hafta sonu harcaması</span><em>${esc(TL(sum(R.filter(r=>r.hs))))}</em></div></div>
  <p class="small muted">Her harcama, ${esc(U.zp)} için harcama günü ile bir gün öncesi ve sonrasındaki ziyaretlerle eşleştirilir (iptal ve ertelenen planlar sayılmaz). İl, işyeri adında geçen il ya da ilçe adından tahmin edilir; il adı geçmeyen harcamalarda yalnız tarih kontrol edilir. ${ilk?`Bu ekstrelerin kapsadığı ${esc(fd(ilk))} – ${esc(fd(son))} arasında ${vsAralik} ziyaret kaydı var.`:''}${U.zf?` · Filtre: <b>${ZD[U.zf][0]}</b> (karta tekrar tıklayınca kalkar)`:''}</p>
  ${govde}`;
}

const LOG=[];
function vYukle(){
  return`<h2 class="ekh">Yeni ekstre <b>yükle</b></h2>
  <div class="card"><p>Garanti BBVA kurumsal kart ekstresi PDF'lerini bırakın. PDF bu tarayıcıda okunur; yalnızca okunan işlemler ortak veritabanına kaydedilir (PDF'in kendisi saklanmaz). Program okuduğu toplamı bankanın ekstre özetiyle karşılaştırır.</p>
  ${canWrite?`<div class="drop" id="ek_drop"><p style="margin:0 0 10px">PDF dosyalarını sürükleyip bırakın</p><label class="btn primary" style="cursor:pointer">Dosya seç<input type="file" id="ek_file" accept="application/pdf" multiple hidden></label></div>`:'<div class="notice info">Ekstre yükleme yetkiniz yok.</div>'}
  <div style="margin-top:12px;display:grid;gap:6px">${LOG.map(l=>`<div class="small ${l.ok?'':'ekup'}" style="${l.ok?'color:var(--ok-ink)':''}">${esc(l.m)}</div>`).join('')}</div></div>
  <div class="card"><h3>Kayıtlı ekstreler</h3>${mTable([...S].reverse(),[['Ekstre',s=>esc(s.label)],['Kesim',s=>esc(fd(s.kesim)+' '+s.yil)],['İşlem',s=>String(s.T.length),'r num'],['Gider',s=>esc(TL(s.gider,2)),'r num'],['Kaynak',s=>`<span class="ektag">${esc(s.dosya||'')}</span>`],['',s=>canWrite?`<button class="btn" data-ekdel="${s.kesim}">Sil</button>`:'']])}</div>`;
}

/* ---------- ana giriş (ReaktifTakip yönlendiricisi çağırır) ---------- */
window.renderKartEkstre=function(){
  subscribeE();
  if(!loadedE){showMain(`<div class="empty">Ekstreler yükleniyor…</div>`);return}
  if(errE&&!EKS.size){showMain(`<div class="notice warn">Ekstrelere ulaşılamadı (${esc(errE)}). Bu modülü yalnızca uygulama sahibi ve düzenleyiciler görebilir.</div>`);return}
  build();
  const tabs=`<div class="ektabs">${VIEWS.map(([k,l])=>`<button class="${U.v===k?'on':''}" data-ekv="${k}">${l}</button>`).join('')}</div>`;
  post.length=0;
  let body;
  if(!S.length&&U.v!=='yukle')body=`<div class="notice">Henüz ekstre yok. <a href="#" data-ekv="yukle">Ekstre yükle</a> sekmesinden PDF ekleyin.</div>`;
  else body={genel:vGenel,yogunluk:vYog,ekstre:vEkstre,karsilastir:vComp,isyerleri:vMer,islemler:vTx,ziyaret:vZiyaret,yukle:vYukle}[U.v]();
  if(ro)ro.disconnect();ro=new ResizeObserver(es=>es.forEach(e=>{const f=figs.get(e.target);if(f&&e.target.clientWidth)f()}));figs.clear();
  showMain(`<div class="ekm"><h1 style="margin:0 0 10px;font-size:20px">Kredi kartı ekstreleri</h1>${tabs}${body}</div>`);
  post.forEach(f=>f());
  const drop=document.getElementById('ek_drop');
  if(drop){['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over')}));['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over')}));
    drop.addEventListener('drop',e=>handleFiles([...e.dataTransfer.files].filter(f=>/pdf$/i.test(f.name))));document.getElementById('ek_file').onchange=e=>handleFiles([...e.target.files])}
  if(!drOpen())drStack=[];else drRender();
};

/* ---------- olaylar (tek sefer, #main ve çekmece içinde) ---------- */
const inMod=e=>e.target.closest&&(e.target.closest('.ekm')||e.target.closest('.ekdr'));
document.addEventListener('click',async e=>{
  if(!inMod(e))return;const t=e.target;
  const v=t.closest('[data-ekv]');if(v){e.preventDefault();U.v=v.dataset.ekv;render();return}
  const c=t.closest('[data-ekcur]');if(c){U.cur=c.dataset.ekcur;render();return}
  if(t.closest('[data-ekstk]')){U.stk=!U.stk;render();return}
  if(t.closest('[data-ekswap]')){[U.ca,U.cb]=[U.cb,U.ca];render();return}
  const so=t.closest('[data-ekdrsort]');if(so){drSort=so.dataset.ekdrsort;drRender();return}
  if(t.closest('[data-ekback]')){drStack.pop();drRender();return}
  for(const[a,st,def]of[['ekes','es','a'],['ekms','ms','d'],['ekts','tsort','a']]){const th=t.closest(`[data-${a}]`);if(th){const k=th.dataset[a];U[st]={k,d:U[st].k===k?-U[st].d:(k===def||k==='n'||k==='ay'||k==='avg'||k==='b'?-1:1)};render();return}}
  if(t.closest('[data-ekcsv]')){const b=t.closest('[data-ekcsv]');const csv=['Tarih;Ekstre;Açıklama;Kategori;Tür;Tutar',...tRows.map(x=>[x.t,x.s.label,'"'+x.d.replace(/"/g,'""')+'"',x.c,{h:'Harcama',i:'İade',o:'Ödeme'}[x.k],x.a.toFixed(2).replace('.',',')].join(';'))].join('\n');
    try{await navigator.clipboard.writeText(csv);toast(tRows.length+' satır panoya kopyalandı')}catch(_){toast('Kopyalanamadı')}return}
  const del=t.closest('[data-ekdel]');if(del){const k=del.dataset.ekdel,s=S.find(x=>x.kesim===k);if(!(await confirmDlg(`${s?s.label:''} ekstresi (kesim ${fd(k)}) ve tüm işlemleri silinsin mi?`,'Sil')))return;
    try{await queueWrite('ekstre/'+k,()=>db.doc('ekstre/'+k).delete());toast('Ekstre silindi')}catch(err){toast(writeErr(err))}return}
  const zv=t.closest('[data-ekvis]');if(zv){e.preventDefault();openVisit(Number(zv.dataset.ekvis));return}
  const zg=t.closest('[data-ekzg]');if(zg){U.zg=zg.dataset.ekzg;render();return}
  const zf=t.closest('[data-ekzf]');if(zf){U.zf=U.zf===zf.dataset.ekzf?'':zf.dataset.ekzf;U.zg='islem';render();return}
  const d=t.closest('[data-ekd]');if(d&&!t.closest('select')){tip.style.display='none';drillOpen(d.dataset.ekd,!!t.closest('.ekdr'))}
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-ekd]')&&inMod(e)){e.preventDefault();drillOpen(e.target.dataset.ekd,!!e.target.closest('.ekdr'))}});
document.addEventListener('input',e=>{if(!inMod(e))return;const m={ek_eq:'eq',ek_mq:'mq',ek_tq:'tq',ek_tm:'tm'}[e.target.id];if(m){U[m]=e.target.value;render()}});
document.addEventListener('change',async e=>{if(!inMod(e))return;const id=e.target.id;
  const m={ek_ec:'ec',ek_mc:'mc',ek_ts:'ts',ek_tc:'tc',ek_tk:'tk',ek_ca:'ca',ek_cb:'cb',ek_zp:'zp',ek_zs:'zs',ek_zf:'zf'}[id];if(m){U[m]=e.target.value;render();return}
  const mer=e.target.dataset&&e.target.dataset.ekm;if(mer!=null){const v=e.target.value,map={...OVR};if(v===autoCat(mer,e.target.dataset.ekbc))delete map[mer];else map[mer]=v;
    try{await putDoc('ekstreAyar/kategori',{map,duzenleyen:myId,duzenleme:nowStr()});OVR=map;toast(`${mer} → ${v}`);render()}catch(err){toast(writeErr(err))}}});

/* ---------- ayrıntı çekmecesi (uygulamanın çekmecesini kullanır) ---------- */
let drStack=[],drSort='a';
const drOpen=()=>document.getElementById('drawer').classList.contains('on')&&!!document.querySelector('#dBody .ekdr');
const parseQ=q=>{const o=Object.fromEntries(new URLSearchParams(q));delete o.all;return o};
function drFilter(o){const ss=o.s?o.s.split(','):null;return allTx().filter(t=>t.k!=='o'&&(!o.c||t.c===o.c)&&(!ss||ss.includes(t.s.id))&&(!o.d||t.t===o.d)&&(o.wd==null||(dt(t.t).getDay()+6)%7==o.wd)
  &&(o.dom==null||dt(t.t).getDate()==o.dom)&&(o.lo==null||(t.k==='h'&&t.a>=+o.lo&&t.a<+o.hi))&&(!o.w0||(t.t>=o.w0&&t.t<=o.w1))&&(!o.m||t.d===o.m))}
function drTitle(o){const p=[];if(o.m)p.push(o.m);if(o.c)p.push(o.c);
  if(o.d)p.push(fd(o.d)+' '+GUNU[(dt(o.d).getDay()+6)%7]);if(o.wd!=null)p.push(GUNU[o.wd]+' günleri');if(o.dom!=null)p.push('Ayın '+o.dom+'. günü');
  if(o.lo!=null)p.push(+o.hi>1e8?TL(+o.lo)+' ve üzeri işlemler':TL(+o.lo)+' – '+TL(+o.hi)+' arası işlemler');if(o.w0)p.push(fd(o.w0)+' – '+fd(o.w1)+' haftası');
  const sub=o.s?o.s.split(',').map(id=>(S.find(s=>s.id===id)||{}).label+' ekstresi').join(' + '):'Tüm ekstreler';return{title:p.join(' · ')||sub,sub:p.length?sub:''}}
function drRows(g,max,mk){return`<div class="ekrows">${g.map(x=>`<div class="ekrow" ${DR(mk(x))}><span>${x.ekdot?`<i class="ekdot" style="background:${x.ekdot}"></i>`:''}${esc(x.l)}</span><div class="ekbar"><b style="width:${Math.max(0,x.v)/max*100}%;background:${x.ekdot||BAR}"></b></div><span class="num">${esc(TL(x.v))} <span class="muted small">${x.n} işlem</span></span></div>`).join('')}</div>`}
function drRender(){
  const q=drStack[drStack.length-1];if(!q)return;build();const o=parseQ(q),list=drFilter(o),{title,sub}=drTitle(o);
  const tot=list.reduce((a,t)=>a+(t.k==='i'?-t.a:t.a),0),hl=list.filter(t=>t.k==='h'),hn=hl.length;
  const scope=o.s?S.filter(s=>o.s.split(',').includes(s.id)):S,scopeTot=scope.reduce((a,s)=>a+s.gider,0);
  let h=`<div class="ekdr"><p class="muted small" style="margin:0 0 10px">${esc(sub||'Ayrıntı')}</p><div class="ekk">
  <div class="kpi"><b>${esc(TL(tot,2))}</b><span>Net tutar</span><em>${list.some(t=>t.k==='i')?'iadeler düşüldü':'&nbsp;'}</em></div>
  <div class="kpi"><b>${hn}</b><span>İşlem sayısı</span><em>${new Set(list.map(t=>t.d)).size} farklı işyeri</em></div>
  <div class="kpi"><b>${esc(TL(hn?hl.reduce((a,t)=>a+t.a,0)/hn:0))}</b><span>Ortalama işlem</span><em>en büyük ${esc(TL(Math.max(0,...list.map(t=>t.a))))}</em></div>
  <div class="kpi"><b>%${scopeTot?(tot/scopeTot*100).toLocaleString('tr-TR',{maximumFractionDigits:1}):0}</b><span>Toplam içindeki payı</span><em>${o.s?'seçili ekstre(ler)':'tüm ekstreler'} içinde</em></div></div>`;
  if(!list.length)h+='<p class="muted">Bu seçimde işlem yok.</p>';
  const by=fn=>{const g={};for(const t of list){const k=fn(t);(g[k]||(g[k]={k,v:0,n:0}));g[k].v+=t.k==='i'?-t.a:t.a;if(t.k==='h')g[k].n++}return Object.values(g)};
  const sts=by(t=>t.s.id);
  if(sts.length>1){const g=S.filter(s=>sts.some(x=>x.k===s.id)).map(s=>{const x=sts.find(z=>z.k===s.id);return{l:s.label,v:x.v,n:x.n,id:s.id}});h+=`<h4>Ekstrelere göre</h4>`+drRows(g,Math.max(...g.map(x=>x.v)),x=>({...o,s:x.id}))}
  const cs=by(t=>t.c).sort((a,b)=>b.v-a.v);if(!o.c&&cs.length>1)h+=`<h4>Kategorilere göre</h4>`+drRows(cs.map(x=>({l:x.k,v:x.v,n:x.n,dot:CCOL[x.k]})),Math.max(...cs.map(x=>x.v)),x=>({...o,c:x.l}));
  const ms=by(t=>t.d).sort((a,b)=>b.v-a.v);if(!o.m&&ms.length>1)h+=`<h4>En çok harcanan işyerleri${ms.length>10?` (ilk 10 / ${ms.length})`:''}</h4>`+drRows(ms.slice(0,10).map(x=>({l:x.k,v:x.v,n:x.n})),Math.max(...ms.map(x=>x.v)),x=>({...o,m:x.l}));
  if(list.length){const L=[...list].sort((a,b)=>drSort==='a'?b.a-a.a:(a.t<b.t?-1:a.t>b.t?1:0)),multiS=sts.length>1;
    h+=`<h4><span>İşlemler (${list.length})</span><span><button class="btn ${drSort==='a'?'primary':''}" data-ekdrsort="a">Tutara göre</button> <button class="btn ${drSort==='t'?'primary':''}" data-ekdrsort="t">Tarihe göre</button></span></h4>
    <table><tbody>${L.map(t=>`<tr ${o.m?'':DR({...o,m:t.d})}><td class="num">${esc(fd(t.t))}${multiS?`<br><span class="muted small">${esc(t.s.label)}</span>`:''}</td><td>${esc(t.d)}${t.k==='i'?' <span class="ektag">iade</span>':''}${o.c?'':`<br><span class="small" style="color:${CCOL[t.c]}">${esc(t.c)}</span>`}</td><td class="r num ${t.k==='i'?'ekdown':''}">${t.k==='i'?'−':''}${esc(TL(t.a,2))}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td><b>Net toplam</b></td><td class="r num"><b>${esc(TL(tot,2))}</b></td></tr></tfoot></table>`}
  h+='</div>';
  const sc=document.getElementById('dBody').scrollTop;
  openDrawer(title,h,`${drStack.length>1?'<button class="btn ekdr" data-ekback>← Geri</button>':''}<span class="spacer"></span><button class="btn" id="ek_drc">Kapat</button>`);
  document.getElementById('ek_drc').onclick=closeDrawer;
  if(drRender._keep)document.getElementById('dBody').scrollTop=sc;drRender._keep=false;
}
function drillOpen(q,push){if(push&&drOpen())drStack.push(q);else drStack=[q];drRender()}

/* ---------- PDF okuma (pdf.js bu uygulamanın kendi dosyalarından yüklenir) ---------- */
let pdfjs=null;
async function loadPdf(){if(pdfjs)return pdfjs;await import(new URL('ekstre-pdf.worker.min.mjs',location.href).href);pdfjs=await import(new URL('ekstre-pdf.min.mjs',location.href).href);return pdfjs}
async function pdfLines(buf){
  const lib=await loadPdf(),doc=await lib.getDocument({data:buf}).promise,out=[];
  for(let p=1;p<=doc.numPages;p++){const tc=await(await doc.getPage(p)).getTextContent(),rows=[];
    for(const it of tc.items){if(!it.str||!it.str.trim())continue;const y=it.transform[5],x=it.transform[4];let r=rows.find(r=>Math.abs(r.y-y)<2.5);if(!r)rows.push(r={y,it:[]});r.it.push({x,w:it.width,s:it.str})}
    rows.sort((a,b)=>b.y-a.y);for(const r of rows){r.it.sort((a,b)=>a.x-b.x);let s='',end=null;for(const i of r.it){if(end!=null){const g=i.x-end;s+=g>6?'    ':g>0.8?' ':''}s+=i.s;end=i.x+i.w}out.push(s)}}
  return out;
}
const AYN=Object.fromEntries(AYLAR.map((a,i)=>[a,i+1])),nm=s=>parseFloat(s.replace(/\./g,'').replace(',','.')),iso=(d,m,y)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
function parseStatement(lines){
  const txt=lines.join('\n'),g=re=>txt.match(re);
  const ke=g(/Hesap Kesim Tarihi\s+(\d{2})\/(\d{2})\/(\d{4})/),so=g(/Son Ödeme Tarihi\s+(\d{2})\/(\d{2})\/(\d{4})/),pk=g(/önceki hesap kesim tarihiniz\s+(\d{2})\s+(\S+)\s+(\d{4})/i);
  const sm=g(/(-?[\d.]+,\d{2})\s*TL\s*\+\s+([\d.]+,\d{2})\s*TL\s*\+\s+([\d.]+,\d{2})\s*TL\s*-\s+([\d.]+,\d{2})\s*TL\s*=\s+(-?[\d.]+,\d{2})\s*TL\s+([\d.]+,\d{2})\s*TL/);
  const bo=g(/Bu Dönem Kazanılan Bonus\s+([\d.,]+)\s*TL/);
  if(!ke||!sm)throw new Error('Garanti kurumsal kart ekstresi biçiminde görünmüyor (hesap kesim tarihi ya da ekstre özeti bulunamadı).');
  const TXR=new RegExp('^\\s*(\\d{2}) ('+AYLAR.join('|')+') (\\d{4})\\s{2,}(.+?)\\s{2,}(.*?)([\\d.]+,\\d{2})([+-]?)\\s*$');
  let cat='',inTx=false;const tx=[];
  for(const line of lines){const st=line.trim();
    if(/Dönem İçi İşlemler/.test(st)){inTx=true;continue}if(!inTx)continue;if(/^Toplam\s/.test(st))break;
    if(/BONUS PROGRAM ORTAKLARI.NDA/.test(st)){cat='BONUS ORTAKLARI';continue}if(/BONUS PROGRAM ORTAKLARI DI/.test(st)){cat='';continue}
    if(/^[A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ /&]{2,38}$/.test(st)&&!/ÖNCEKİ DÖNEM/.test(st)){cat=st.replace(/\s+/g,' ');continue}
    const m=line.match(TXR);if(!m)continue;let[,d,mo,y,desc,mid,amt,sign]=m;desc=desc.trim();const toks=mid.trim().split(/\s+/).filter(Boolean);let b=0,i='';
    if(toks.length&&/^[\d.]+,\d{2}-?$/.test(toks.at(-1))){const z=toks.pop();b=nm(z.replace('-',''))*(z.endsWith('-')?-1:1)}if(toks.length)i=toks.join(' ');
    const k=/ÖDEMENİZ İÇİN/.test(desc)?'o':sign==='+'?'i':'h';tx.push({t:iso(+d,AYN[mo],+y),d:desc,a:nm(amt),k,bc:k==='o'?'':cat,b,i});
  }
  const v=sm.slice(1).map(nm);
  const r={kesim:iso(+ke[1],+ke[2],+ke[3]),onceKesim:pk?iso(+pk[1],AYN[pk[2]],+pk[3]):null,sonOdeme:so?iso(+so[1],+so[2],+so[3]):iso(+ke[1],+ke[2],+ke[3]),onceki:v[0],donemHarcama:v[1],faizUcret:v[2],odemeler:v[3],donemBorc:v[4],minOdeme:v[5],bonus:bo?nm(bo[1]):0,tx};
  if(!r.onceKesim){const d=dt(r.kesim);d.setMonth(d.getMonth()-1);r.onceKesim=key(d)}
  const h=tx.filter(t=>t.k==='h').reduce((a,t)=>a+t.a,0)-tx.filter(t=>t.k==='i').reduce((a,t)=>a+t.a,0);
  return{r,check:Math.abs(h-(v[1]+v[2]))<0.05,sum:h};
}
window.__ekParse=async buf=>parseStatement(await pdfLines(buf));
async function handleFiles(files){
  for(const f of files){
    try{const{r,check,sum}=parseStatement(await pdfLines(await f.arrayBuffer()));
      if(!check){LOG.unshift({ok:false,m:`${f.name}: okunan toplam ${TL(sum,2)}, bankanın özeti ${TL(r.donemHarcama+r.faizUcret,2)} — tutmadığı için kaydedilmedi.`});render();continue}
      if(EKS.has(r.kesim)&&!(await confirmDlg(`Kesim tarihi ${fd(r.kesim)} olan ekstre zaten kayıtlı. Yenisiyle değiştirilsin mi?`,'Değiştir')))continue;
      await putDoc('ekstre/'+r.kesim,{...r,dosya:f.name,yukleyen:myId,yukleme:nowStr()});
      LOG.unshift({ok:true,m:`${f.name}: ${r.tx.length} işlem kaydedildi (kesim ${fd(r.kesim)}). Toplamlar bankanın özetiyle birebir tutuyor.`});toast('Ekstre kaydedildi');render();
    }catch(err){LOG.unshift({ok:false,m:`${f.name}: okunamadı — ${err.message||err.code||err}`});render()}
  }
}
})();
