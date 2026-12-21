// Google Play のストア画像（15 言語）を作る：node scripts/store-images/render.js
// captions.json＝各言語のキャプション 4 文、titles_locale.json＝Google Play に登録済みの各言語のタイトル（2026-12-21 に公開ページから取得）
// 元画像は docs/store/ja-*.png（ja-JP 用）と docs/store/en-*.png（その他の言語用）。Noto Sans CJK / Thai / Arabic のフォントが必要
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright');
const fs=require('fs'),path=require('path');
const REPO=path.resolve(__dirname,'../..'), OUT=REPO+'/fastlane/metadata/android';
const caps=JSON.parse(fs.readFileSync(__dirname+'/captions.json','utf8'));
const titles=JSON.parse(fs.readFileSync(__dirname+'/titles_locale.json','utf8'));
const FONT={'ja-JP':"'Noto Sans CJK JP'",'ko-KR':"'Noto Sans CJK KR'",'zh-TW':"'Noto Sans CJK TC'",'th':"'Noto Sans Thai'",'ar':"'Noto Sans Arabic'"};
const font=l=>(FONT[l]||"'Noto Sans'")+",'Noto Sans','Noto Sans CJK JP',sans-serif";
const shots=['1-pitch','2-impact','3-homerun','4-result'];
const b64=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
(async()=>{const b=await chromium.launch();
 // stadium background for the feature graphic (rendered from the game itself)
 const g=await b.newPage({viewport:{width:1024,height:500},deviceScaleFactor:2});
 await g.goto('file://'+REPO+'/index.html');
 await g.evaluate(()=>{document.getElementById('title').classList.add('hidden');state='ready';stateT=now+1e9;pitchNo=1;hrBanner={t:now,dist:0,count:0};launchFireworks(14);});
 await g.waitForTimeout(2300);await g.evaluate(()=>{hrBanner=null;paused=true;});await g.waitForTimeout(100);
 const bg='data:image/png;base64,'+(await g.screenshot()).toString('base64');await g.close();
 const pg=await b.newPage({viewport:{width:1080,height:1920}});
 const fp=await b.newPage({viewport:{width:1024,height:500}});
 for(const loc of Object.keys(caps)){
  const lang=loc==='ja-JP'?'ja':'en', rtl=loc==='ar';
  const dir=`${OUT}/${loc}/images/phoneScreenshots`; fs.mkdirSync(dir,{recursive:true});
  for(let i=0;i<4;i++){
   const img=b64(`${REPO}/docs/store/${lang}-${shots[i]}.png`);
   await pg.setContent(`<!doctype html><html lang="${loc}" dir="${rtl?'rtl':'ltr'}"><body style="margin:0;width:1080px;height:1920px;background:linear-gradient(#0a1638,#050b1e);overflow:hidden">
    <div id="band" style="height:300px;display:flex;align-items:center;justify-content:center;padding:0 60px;box-sizing:border-box">
     <div id="cap" style="font-family:${font(loc)};font-weight:900;color:#fff;text-align:center;line-height:1.25;font-size:78px;text-shadow:0 4px 0 rgba(0,0,0,.5)">${caps[loc][i]}</div></div>
    <div style="height:8px;background:linear-gradient(90deg,#ffd000,#ff8a00)"></div>
    <img src="${img}" style="display:block;height:1612px;margin:0 auto"></body></html>`);
   await pg.evaluate(()=>document.fonts.ready);
   await pg.evaluate(()=>{const c=document.getElementById('cap');
     // まず 1 行で収まるか（最小 60px まで縮める）
     c.style.whiteSpace='nowrap';c.style.width='max-content';let s=78;c.style.fontSize=s+'px';
     while(c.offsetWidth>960&&s>60){s-=2;c.style.fontSize=s+'px';}
     if(c.offsetWidth>960){ // 2 行にする：単語の途中で切らず、行の長さをそろえる
       c.style.whiteSpace='normal';c.style.width='960px';if(document.documentElement.lang==='ko-KR')c.style.wordBreak='keep-all';c.style.overflowWrap='normal';c.style.textWrap='balance';
       s=78;c.style.fontSize=s+'px';while((c.offsetHeight>250||c.scrollWidth>960)&&s>36){s-=2;c.style.fontSize=s+'px';}
     }});
   await pg.screenshot({path:`${dir}/${i+1}.png`});
  }
  const shot=b64(`${REPO}/docs/store/${lang}-1-pitch.png`);
  await fp.setContent(`<!doctype html><html lang="${loc}"><body style="margin:0;width:1024px;height:500px;overflow:hidden;background:#050b1e">
   <div style="position:absolute;inset:0;background:url(${bg}) center/cover"></div>
   <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,11,30,.95) 0%,rgba(5,11,30,.85) 45%,rgba(5,11,30,.15) 72%,rgba(5,11,30,0) 100%)"></div>
   <div style="position:absolute;right:46px;top:30px;width:236px;height:420px;border-radius:26px;border:6px solid #e8eefc;box-shadow:0 18px 40px rgba(0,0,0,.6);background:url(${shot}) center/cover;transform:rotate(4deg)"></div>
   <div id="tw" style="position:absolute;left:48px;top:0;bottom:0;width:620px;display:flex;align-items:center" dir="${rtl?'rtl':'ltr'}">
    <div id="t" style="font-family:${font(loc)};font-weight:900;font-size:84px;line-height:1.18;background:linear-gradient(#fff6c4,#ffd000 55%,#ff8a00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 5px 0 rgba(0,0,0,.55));width:100%;text-align:${rtl?'right':'left'}">${titles[loc]}</div></div></body></html>`);
  await fp.evaluate(()=>document.fonts.ready);
  await fp.evaluate(()=>{const t=document.getElementById('t');
    t.style.wordBreak='keep-all';t.style.overflowWrap='normal';t.style.textWrap='balance';
    // 「：」「: 」があればその後ろで改行し（文字は変えない）、各行は 1 行に収める
    const raw=t.textContent, m=raw.match(/^(.*?[：:])\s?(.*)$/);
    if(m){t.textContent='';const parts=[m[1],raw.slice(m[1].length)];
      // 日本語のタイトルは 2 行目が長いので「打ち返す」の後ろでも改行する（文字は変えない）
      if(document.documentElement.lang==='ja-JP'){const k=parts[1].indexOf('打ち返す');if(k>0)parts.splice(1,1,parts[1].slice(0,k+4),parts[1].slice(k+4));}
      for(const p of parts){const d=document.createElement('div');d.textContent=p;d.style.whiteSpace=/\s/.test(p.trim())?'normal':'nowrap';t.appendChild(d);} }
    let s=84;t.style.fontSize=s+'px';
    const tooBig=()=>t.scrollHeight>380||t.scrollWidth>620||[...t.children].some(d=>d.scrollWidth>620);
    while(tooBig()&&s>30){s-=2;t.style.fontSize=s+'px';}});
  await fp.screenshot({path:`${OUT}/${loc}/images/featureGraphic.png`});
  console.log('done',loc);
 }
 await b.close();})();
