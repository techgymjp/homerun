// Google Play 用のスクリーンショット（各言語のゲーム画面）とフィーチャーグラフィックを作る
//   npm run build && node scripts/store-images/play-shots.js
// 出力：docs/store/play/<locale>/screenshots/1.jpg〜6.jpg（1080×1920）と docs/store/play/<locale>/feature-graphic.png（1024×500）
// あわせて、キャプション付き画像（render.js）の元画像 docs/store/ja-*.png と docs/store/en-*.png（1-pitch・2-impact・3-homerun・4-result）も撮る
// フィーチャーグラフィックの文字は titles_locale.json（Google Play に登録済みの各言語のタイトル）。Noto Sans CJK / Thai / Arabic のフォントが必要
const { chromium } = require(require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const fs = require('fs'), path = require('path');
const REPO = path.resolve(__dirname, '../..'), OUT = REPO + '/docs/store/play';
const titles = JSON.parse(fs.readFileSync(__dirname + '/titles_locale.json', 'utf8'));
// ストアの言語 → ゲームの言語
const GAME_LANG = { 'ja-JP': 'ja', 'en-US': 'en', 'es-419': 'es', 'pt-BR': 'pt', 'de-DE': 'de', 'fr-FR': 'fr', 'it-IT': 'it', 'ko-KR': 'ko', 'zh-TW': 'zh-TW', 'id': 'id', 'ru-RU': 'ru', 'vi': 'vi', 'tr-TR': 'tr', 'th': 'th', 'ar': 'ar' };
const FONT = { 'ja-JP': "'Noto Sans CJK JP'", 'ko-KR': "'Noto Sans CJK KR'", 'zh-TW': "'Noto Sans CJK TC'", 'th': "'Noto Sans Thai'", 'ar': "'Noto Sans Arabic'" };
const font = l => (FONT[l] || "'Noto Sans'") + ",'Noto Sans','Noto Sans CJK JP',sans-serif";
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch();
  const fp = await b.newPage({ viewport: { width: 1024, height: 500 } });
  // ONLY=ja-JP,en-US のように指定すると、その言語だけ作る
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  for (const [loc, lang] of Object.entries(GAME_LANG)) {
    if (only.length && !only.includes(loc)) continue;
    const dir = `${OUT}/${loc}/screenshots`; fs.mkdirSync(dir, { recursive: true });
    // 360×640 の画面を 3 倍で撮る＝1080×1920
    const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: lang });
    await ctx.addInitScript(l => { try { localStorage.setItem('homerun.lang', l); } catch (e) {} Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); }, lang);
    const p = await ctx.newPage();
    await p.goto('file://' + REPO + '/www/index.html');
    await p.evaluate(() => document.fonts.ready);
    // アプリ版の見た目にそろえる（Web 版だけのボタンは隠す）
    await p.addStyleTag({ content: '#playLink,.shareRow{display:none!important}' });
    const shot = n => p.screenshot({ path: `${dir}/${n}.jpg`, type: 'jpeg', quality: 92 });
    // render.js の元画像（日本語と英語だけ）
    const SRC = { 'ja-JP': 'ja', 'en-US': 'en' }[loc];
    const src = async name => { if (SRC) await p.screenshot({ path: `${REPO}/docs/store/${SRC}-${name}.png` }); };
    // 投球を始めて、ボールが pos(0〜1) まで来た瞬間に止める（遠近法でボールは最後に大きく見えるので 0.9 以上がよい）
    const pitchAt = (pos, typeIdx) => p.evaluate(([pos, ti]) => new Promise(res => {
      paused = false; msg = null; marks = null; batted = null; hrBanner = null;
      beginWindup(); releasePitch();
      if (ti != null) pitch.type = PITCHES[ti];
      const chk = () => { if ((now - pitch.t0) / pitch.T / 1000 >= pos) { paused = true; res(); } else requestAnimationFrame(chk); };
      chk();
    }), [pos, typeIdx]);

    // 6. タイトル画面（難易度選び）
    await sleep(300); await shot(6);
    await p.evaluate(() => { startGame('legend'); stats = { hr: 17, hit: 21, longest: 148, just: 6, ab: 56 }; pitchNo = 56; updateHud(); });
    await sleep(1500);
    // 2. 投球（ボールが向かってくる）
    await pitchAt(0.93, 1); await p.evaluate(() => showPitchInfo()); await sleep(120);
    await p.evaluate(() => showPitchInfo()); await sleep(80); await shot(2); await src('1-pitch');
    // 3. ジャストミートの打球（飛距離が伸びていく）
    await p.evaluate(() => { paused = false; pitch.t0 -= (pitch.tArr - now); pitch.tArr = now; swing = { sx: CX, sy: CY, t: now, dt: 0, ex: 0.01, ey: -0.03 }; hitBall(0.05, 0.12, 0.01, -0.03, 0); stats.just++; });
    await sleep(900); await p.evaluate(() => { paused = true; }); await sleep(120); await shot(3);
    // 1. ホームランと花火
    await p.evaluate(() => { paused = false; });
    for (let i = 0; i < 40; i++) { await sleep(150); if (await p.evaluate(() => !!hrBanner && now - hrBanner.t > 1300)) break; }
    await p.evaluate(() => { paused = true; }); await sleep(120); await shot(1); await src('3-homerun');
    // 4. 空振り（ズレた方向とタイミングが出る）
    await p.evaluate(() => { paused = false; nextPitch(); });
    await pitchAt(0.3, 4); await p.evaluate(() => { paused = false; });
    await p.evaluate(() => { const tg = pitch.target, D = 0 - CAM0.z; const sx = CX + (tg.x - CAM0.x) * F0 / D + 70, sy = CY - (tg.y - CAM0.y) * F0 / D + 10; doSwing(sx, sy, pitch.tArr + 60 + calib.ms); });
    for (let i = 0; i < 30; i++) { await sleep(100); if (await p.evaluate(() => state === 'result' && now - stateT > 350)) break; }
    await p.evaluate(() => { paused = true; }); await sleep(120); await shot(4);
    // インパクトの瞬間（元画像の 2-impact）：ボールがバットに当たった直後で止める
    if (SRC) {
      await p.evaluate(() => { paused = false; msg = null; marks = null; batted = null; hrBanner = null; state = 'result'; stateT = now; nextPitch(); });
      await pitchAt(0.97, 0);
      await p.evaluate(() => new Promise(res => { paused = false; pitch.t0 -= (pitch.tArr - now); pitch.tArr = now; swing = { sx: CX, sy: CY, t: now - 0.45 * SWING_MS, dt: 0, ex: 0.01, ey: -0.03 }; hitBall(0.05, 0.12, 0.01, -0.03, 0); stats.just++;
        const t0 = now, chk = () => { if (now - t0 >= 25) { paused = true; res(); } else requestAnimationFrame(chk); }; chk(); }));
      await sleep(120); await src('2-impact');
    }
    // 5. 試合終了（成績と称号）
    await p.evaluate(() => { paused = false; msg = null; stats = { hr: 34, hit: 27, longest: 153, just: 11, ab: 100 }; pitchNo = 100; endGame(); document.getElementById('extraBtn').classList.add('hidden'); });
    await sleep(400); await shot(5);
    // 元画像はアプリ版の見た目（共有メニューの案内）にそろえる
    if (SRC) { await p.evaluate(() => { $('shareMsg').textContent = t('share.noteNative'); }); await sleep(100); await src('4-result'); }
    await ctx.close();

    // フィーチャーグラフィック：試合中の画面（ホームランの場面）を背景に、登録済みタイトルを載せる
    const rtl = loc === 'ar';
    const b64 = f => 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');
    await fp.setContent(`<!doctype html><html lang="${loc}"><body style="margin:0;width:1024px;height:500px;overflow:hidden;background:#050b1e">
      <div style="position:absolute;inset:0;background:url(${b64(dir + '/2.jpg')}) center 40%/cover;filter:blur(3px) brightness(.75)"></div>
      <div style="position:absolute;inset:0;background:linear-gradient(${rtl ? '270deg' : '90deg'},rgba(5,11,30,.95) 0%,rgba(5,11,30,.85) 45%,rgba(5,11,30,.15) 72%,rgba(5,11,30,0) 100%)"></div>
      <div style="position:absolute;${rtl ? 'left' : 'right'}:46px;top:30px;width:236px;height:420px;border-radius:26px;border:6px solid #e8eefc;box-shadow:0 18px 40px rgba(0,0,0,.6);background:url(${b64(dir + '/2.jpg')}) center/cover;transform:rotate(${rtl ? -4 : 4}deg)"></div>
      <div style="position:absolute;${rtl ? 'right' : 'left'}:48px;top:0;bottom:0;width:620px;display:flex;align-items:center" dir="${rtl ? 'rtl' : 'ltr'}">
       <div id="t" style="font-family:${font(loc)};font-weight:900;font-size:84px;line-height:1.18;background:linear-gradient(#fff6c4,#ffd000 55%,#ff8a00);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 5px 0 rgba(0,0,0,.55));width:100%;text-align:${rtl ? 'right' : 'left'}">${titles[loc]}</div></div></body></html>`);
    await fp.evaluate(() => document.fonts.ready);
    await fp.evaluate(() => {
      const t = document.getElementById('t');
      t.style.wordBreak = 'keep-all'; t.style.overflowWrap = 'normal'; t.style.textWrap = 'balance';
      // 「：」「: 」があればその後ろで改行する（文字は変えない）
      const raw = t.textContent, m = raw.match(/^(.*?[：:])\s?(.*)$/);
      if (m) {
        t.textContent = ''; const parts = [m[1], raw.slice(m[1].length)];
        if (document.documentElement.lang === 'ja-JP') { const k = parts[1].indexOf('打ち返す'); if (k > 0) parts.splice(1, 1, parts[1].slice(0, k + 4), parts[1].slice(k + 4)); }
        for (const q of parts) { const d = document.createElement('div'); d.textContent = q; d.style.whiteSpace = /\s/.test(q.trim()) ? 'normal' : 'nowrap'; t.appendChild(d); }
      }
      let s = 84; t.style.fontSize = s + 'px';
      const tooBig = () => t.scrollHeight > 380 || t.scrollWidth > 620 || [...t.children].some(d => d.scrollWidth > 620);
      while (tooBig() && s > 30) { s -= 2; t.style.fontSize = s + 'px'; }
    });
    await fp.screenshot({ path: `${OUT}/${loc}/feature-graphic.png` });
    console.log('done', loc);
  }
  await b.close();
})();
