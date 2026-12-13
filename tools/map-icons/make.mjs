// Google マップ（ネイティブ）の印の画像を作る。ネイティブの印は HTML・SVG を使えないので、
// 今の画面と同じ見た目を HTML で描いて、3倍の PNG にする（img/map/）。
// 使い方：node tools/map-icons/make.mjs（Playwright と Chromium が要る）
import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'img', 'map');
const C = { ok: '#1E7F4A', no: '#C8372D', unk: '#A3A8AE', ink: '#1C1D1F' };
const font = "font-family:'Hiragino Sans','Noto Sans JP',Helvetica,Arial,sans-serif;font-weight:700"; // style="…" の中に入れるので、名前は ' で囲む
// [ファイル名, 幅, 高さ（pt）, 中身の HTML]。印の基準点は gmap.js の ICON に書く
const P = c => `<div style="position:absolute;left:2px;top:2px;width:18px;height:18px;box-sizing:border-box;border-radius:5px;border:2px solid #fff;background:${c};color:#fff;display:grid;place-items:center;font:700 10px/1 sans-serif;${font};box-shadow:0 1px 3px rgba(0,0,0,.3)">P</div>`;
const SEL = c => `<div style="position:absolute;left:4px;top:3px;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3))">
  <div style="width:32px;height:32px;box-sizing:border-box;border-radius:9px;border:3px solid #fff;background:${c};color:#fff;display:grid;place-items:center;font-size:16px;${font}">P</div>
  <div style="width:0;height:0;margin-top:-1px;border:6px solid transparent;border-top-color:#fff;border-bottom:0"></div></div>`;
const ICONS = [
  ['p-ok', 22, 22, P(C.ok)], ['p-no', 22, 22, P(C.no)], ['p-unk', 22, 22, P(C.unk)],
  ['psel-ok', 40, 46, SEL(C.ok)], ['psel-no', 40, 46, SEL(C.no)], ['psel-unk', 40, 46, SEL(C.unk)],
  ['dest', 38, 38, `<div style="position:absolute;left:3px;top:3px;width:32px;height:32px;box-sizing:border-box;border-radius:50%;background:${C.ink};border:2px solid #fff;display:grid;place-items:center;box-shadow:0 2px 4px rgba(0,0,0,.3)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/></svg></div>`],
  ['car', 42, 46, `<div style="position:absolute;left:4px;top:3px;width:34px;height:34px;box-sizing:border-box;border-radius:50% 50% 50% 0;transform:translate(0,0) rotate(-45deg);background:${C.ok};border:3px solid #fff;display:grid;place-items:center;box-shadow:0 2px 4px rgba(0,0,0,.3)"><svg viewBox="0 0 24 24" width="16" height="16" style="transform:rotate(45deg)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 16V11l2-5h10l2 5v5M5 16h14M5 16v2M19 16v2M7.5 13h.01M16.5 13h.01"/></svg></div>`],
];

const b = await chromium.launch();
const p = await b.newPage({ deviceScaleFactor: 3 });
for (const [name, w, h, html] of ICONS) {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(`<html><body style="margin:0;background:transparent"><div style="position:relative;width:${w}px;height:${h}px">${html}</div></body></html>`);
  await p.screenshot({ path: join(out, `${name}.png`), omitBackground: true });
}
await b.close();
console.log(`img/map/ に ${ICONS.length} 枚`);
