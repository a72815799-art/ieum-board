// 핸드폰 설치용 현황판 만들기: 현황판 원본(ieum-relay/board/v2/index.html)을 고치지 않고 복사해서
// 설치 정보(manifest)·아이콘·연결부(gh-shim.js)·오프라인 파일(sw.js) 줄만 넣는다.
// 실행: node build.mjs   (현황판 원본을 고친 뒤 다시 실행하면 같은 판이 된다)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = process.argv[2] || join(here, "..", "ieum-relay", "board", "v2", "index.html");
let h = readFileSync(src, "utf8");

const VIEW = '<meta name="viewport" content="width=device-width,initial-scale=1">';
if (!h.includes(VIEW)) throw new Error("viewport 줄을 찾지 못함 — 원본 모양이 바뀜");
const head = [
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<link rel="manifest" href="manifest.webmanifest">',
  '<meta name="theme-color" content="#8a4b32">',
  '<link rel="icon" href="icon-192.png">',
  '<link rel="apple-touch-icon" href="apple-touch-icon.png">',
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="이음랩 현황판">',
  '<script src="gh-shim.js"></script>',
].join("\n");
h = h.replace(VIEW, head);

if (!h.includes("</body>")) throw new Error("</body>를 찾지 못함");
h = h.replace("</body>", '<script>if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));</script>\n</body>');

writeFileSync(join(here, "index.html"), h);
console.log("만듦: index.html", h.length, "글자 (원본:", src + ")");
