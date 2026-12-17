"""ReaktifTakip duman testi: uygulamayı sahte Supabase (tests/fakesb.js) ile açar, tüm ana ekranları
masaüstü ve telefon boyutunda gezer; sayfa hatası ya da takılan ekran varsa başarısız olur.
Çalıştırma:  pip install playwright && playwright install chromium && python tests/smoke.py"""
import asyncio, os, sys, subprocess, time, pathlib
from playwright.async_api import async_playwright
KOK = pathlib.Path(__file__).resolve().parent.parent
T = KOK / "tests"
ROTALAR = ["benim","program","kayitlar","rota","sessiz","cariler","gorevler","talepler","takvim","rapor",
           "hizlifis","uretimfis","uretimpanel","stok","kalip","urunler","kalitekontrol","uretim","sirketozet","genel"]
PANEL = ["genel","hedef","karsi","tip","urun","proje","bagla","risk","fire","ekip","hat","durus"]
async def calis(p, w, h, mobil):
    b = await p.chromium.launch(executable_path=os.environ.get("CHROME") or None)
    pg = await b.new_page(viewport={"width":w,"height":h}, is_mobile=mobil, has_touch=mobil)
    hatalar = []
    pg.on("pageerror", lambda e: hatalar.append(str(e)))
    async def yol(r):
        u = r.request.url
        if "supabase-js" in u: await r.fulfill(path=str(T/"fakesb.js"), content_type="application/javascript")
        elif u.startswith("http://localhost"): await r.continue_()
        else: await r.fulfill(body="", content_type="application/javascript")
    await pg.route("**/*", yol)
    await pg.goto("http://localhost:8799/index.html"); await pg.wait_for_timeout(1500)
    ev = pg.evaluate
    await pg.fill("#lu","yalcin"); await pg.fill("#lp","dogru-sifre1"); await pg.click("#rgate button"); await pg.wait_for_timeout(800)
    await pg.fill("#p1","yenisifre123"); await pg.fill("#p2","yenisifre123"); await pg.click("#rgate button[type=submit]"); await pg.wait_for_timeout(2500)
    await ev('document.getElementById("rehber").classList.remove("on")')
    await ev('(async()=>{const no=await nextNo(); await putRec({no,tarih:todayStr(),personel:"Test",kayitTuru:"Görüşme",yer:"X",giris:nowStr(),ekleyen:myId,sil:false});})()')
    await ev('async (s)=>{ const D=JSON.parse(s); for(const [k,v] of Object.entries(D)) await putDoc(k,v); }', (T/"seed_uretim.json").read_text(encoding="utf-8"))
    await pg.wait_for_timeout(1200)
    sorun = []
    for r in ROTALAR:
        await ev(f'location.hash="{r}"'); await pg.wait_for_timeout(500)
        metin = await ev('document.getElementById("main").innerText')
        if "yükleniyor" in metin.lower()[:200]: sorun.append(f"{r}: ekran yüklenmedi")
    await ev('location.hash="uretimpanel"'); await pg.wait_for_timeout(400)
    await ev('(()=>{const s=document.getElementById("u_donem"); s.value="tum"; s.onchange({target:s});})()'); await pg.wait_for_timeout(300)
    for t in PANEL:
        await ev(f'(()=>{{const a=document.querySelector("[data-upt={t}]"); if(a) a.click();}})()'); await pg.wait_for_timeout(300)
    await b.close()
    return hatalar, sorun
async def main():
    srv = subprocess.Popen([sys.executable,"-m","http.server","8799","--directory",str(KOK)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            toplam = []
            for ad,(w,h,m) in {"masaüstü":(1300,900,False),"telefon":(390,844,True)}.items():
                hatalar, sorun = await calis(p,w,h,m)
                for x in hatalar+sorun: toplam.append(f"[{ad}] {x}")
            if toplam:
                print("BAŞARISIZ:\n"+"\n".join(toplam)); sys.exit(1)
            print("Tüm ekranlar hatasız açıldı.")
    finally: srv.kill()
asyncio.run(main())
