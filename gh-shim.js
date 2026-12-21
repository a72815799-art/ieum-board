// 이음랩 현황판(핸드폰 웹) 연결부.
// claude.ai 안에서는 Claude의 GitHub 커넥터(window.claude.use("mcp"))로 자료를 읽고 쓴다.
// 이 웹에서는 같은 이름의 연결부를 만들어, 이 기기에 저장한 GitHub 토큰으로 GitHub에 직접 묻는다.
// 현황판 화면(index.html)은 고치지 않고 그대로 쓴다. 토큰은 이 기기의 브라우저에만 있고 GitHub 말고는 어디로도 보내지 않는다.
(() => {
  const KEY = "ieumPhoneToken";
  const tok = () => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } };
  const setTok = (v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} };

  const enc = (s) => { const b = new TextEncoder().encode(String(s)); let x = ""; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(x); };
  const dec = (s) => { const bin = atob(String(s).replace(/\s+/g, "")); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); };
  const P = (p) => String(p || "").split("/").filter(Boolean).map(encodeURIComponent).join("/");
  const R = (a) => `/repos/${encodeURIComponent(a.owner)}/${encodeURIComponent(a.repo)}`;

  async function gh(method, url, body) {
    const r = await fetch("https://api.github.com" + url, {
      method, cache: "no-store",
      headers: { Authorization: "Bearer " + tok(), Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { ok: r.ok, status: r.status, j, t };
  }
  // 커넥터와 같은 모양으로 돌려준다: { content: [{ type: "text", text }] }, 실패는 isError + "상태번호 이유"
  const ok = (text) => ({ content: [{ type: "text", text }] });
  const bad = (status, msg) => ({ isError: true, content: [{ type: "text", text: `${status} ${msg || ""}`.trim() }] });
  const why = (r) => (r.j && r.j.message) || "";

  const mcp = {
    async callTool(server, tool, a = {}) {
      if (!tok()) return bad(401, "토큰 없음");
      try {
        if (tool === "get_file_contents") {
          const q = a.ref ? `?ref=${encodeURIComponent(a.ref)}` : "";
          const r = await gh("GET", `${R(a)}/contents/${P(a.path)}${q}`);
          if (!r.ok) return bad(r.status, why(r));
          if (Array.isArray(r.j)) return ok(JSON.stringify(r.j)); // 폴더: 목록(JSON)
          if (r.j && r.j.encoding === "base64" && typeof r.j.content === "string") return ok(dec(r.j.content)); // 파일: 내용 그대로
          if (r.j && r.j.sha) { // 1MB가 넘는 파일은 내용이 비어 온다 — 같은 파일을 git blob으로 다시 받는다
            const b = await gh("GET", `${R(a)}/git/blobs/${encodeURIComponent(r.j.sha)}`);
            return b.ok && b.j && typeof b.j.content === "string" ? ok(dec(b.j.content)) : bad(b.status, why(b));
          }
          return ok(r.t);
        }
        if (tool === "create_or_update_file") {
          const base = `${R(a)}/contents/${P(a.path)}`;
          const g = await gh("GET", `${base}?ref=${encodeURIComponent(a.branch || "")}`);
          let sha;
          if (g.ok && g.j && !Array.isArray(g.j)) sha = g.j.sha;
          else if (g.status !== 404) return bad(g.status, why(g));
          const r = await gh("PUT", base, { message: a.message || "현황판(핸드폰)에서 고침", content: enc(a.content || ""), branch: a.branch, ...(sha ? { sha } : {}) });
          return r.ok ? ok(r.t) : bad(r.status, why(r));
        }
        if (tool === "list_commits") {
          const q = new URLSearchParams();
          if (a.sha) q.set("sha", a.sha);
          if (a.path) q.set("path", a.path);
          q.set("per_page", String(a.perPage || a.per_page || 30));
          const r = await gh("GET", `${R(a)}/commits?${q}`);
          return r.ok ? ok(r.t) : bad(r.status, why(r));
        }
        return bad(400, "모르는 도구 " + tool);
      } catch (e) {
        return bad(0, "인터넷 연결 실패 " + ((e && e.message) || ""));
      }
    },
  };

  // 첨부 저장: 이 웹에서는 브라우저 내려받기로 바로 저장한다
  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const u = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = u; a.download = filename || "첨부"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 10000);
    },
  };

  window.claude = { use: async (k) => (k === "mcp" ? (tok() ? mcp : null) : k === "downloads" ? downloads : null) };

  // ---- 토큰 넣는 화면 ----
  const css = `#ieumTok{position:fixed;inset:0;z-index:9999;background:rgba(36,33,27,.55);display:flex;align-items:center;justify-content:center;padding:16px}
#ieumTok form{background:#fffaf0;color:#24211b;border-radius:16px;max-width:420px;width:100%;padding:20px;font:16px/1.5 system-ui,sans-serif}
#ieumTok h2{margin:0 0 8px;font-size:20px}#ieumTok p{margin:0 0 12px;font-size:14px}
#ieumTok input{width:100%;box-sizing:border-box;font-size:16px;padding:12px;border:1px solid #c9b48a;border-radius:10px;margin:4px 0 12px}
#ieumTok .row{display:flex;gap:8px;flex-wrap:wrap}#ieumTok button{flex:1;min-height:44px;font-size:16px;border-radius:10px;border:1px solid #8a4b32;background:#8a4b32;color:#fff}
#ieumTok button.sub{background:#fff;color:#8a4b32}#ieumTok .err{color:#b3261e;font-size:14px;min-height:20px}
#ieumSet{position:fixed;right:10px;bottom:10px;z-index:9998;min-height:36px;padding:0 12px;border-radius:18px;border:1px solid #c9b48a;background:#fffaf0;color:#5a4a33;font:13px system-ui,sans-serif}`;
  function panel() {
    if (document.getElementById("ieumTok")) return;
    const has = !!tok();
    const d = document.createElement("div"); d.id = "ieumTok";
    d.innerHTML = `<form><h2>GitHub 토큰</h2>
<p>현황판 자료(비공개 저장소)를 읽고 쓰려면 GitHub 토큰이 필요해요. 토큰은 이 핸드폰에만 저장돼요.</p>
<label for="ieumTokIn">토큰</label><input id="ieumTokIn" type="password" autocomplete="off" placeholder="github_pat_로 시작하는 글">
<div class="err" id="ieumTokErr"></div>
<div class="row"><button type="submit">저장하고 열기</button>${has ? '<button type="button" class="sub" id="ieumTokDel">토큰 지우기</button>' : ""}<button type="button" class="sub" id="ieumTokNo">${has ? "닫기" : "예시로 보기"}</button></div></form>`;
    document.body.appendChild(d);
    const f = d.querySelector("form"), inp = d.querySelector("#ieumTokIn"), err = d.querySelector("#ieumTokErr");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const v = inp.value.trim(); if (!v) { err.textContent = "토큰을 넣어 주세요"; return; }
      err.textContent = "확인 중…";
      try {
        const r = await fetch("https://api.github.com/repos/a72815799-art/claude-settings", { headers: { Authorization: "Bearer " + v, Accept: "application/vnd.github+json" }, cache: "no-store" });
        if (!r.ok) { err.textContent = r.status === 401 ? "토큰이 맞지 않아요" : r.status === 404 ? "이 토큰으로는 claude-settings 저장소가 안 보여요" : `GitHub가 거절했어요(${r.status})`; return; }
      } catch (x) { err.textContent = "인터넷 연결을 확인해 주세요"; return; }
      setTok(v); location.reload();
    });
    inp.addEventListener("input", () => { err.textContent = ""; });
    const del = d.querySelector("#ieumTokDel"); if (del) del.addEventListener("click", () => { setTok(""); location.reload(); });
    d.querySelector("#ieumTokNo").addEventListener("click", () => d.remove());
    inp.focus();
  }
  document.addEventListener("DOMContentLoaded", () => {
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    const b = document.createElement("button"); b.id = "ieumSet"; b.type = "button"; b.textContent = tok() ? "토큰 설정" : "토큰 넣기"; b.addEventListener("click", panel); document.body.appendChild(b);
    if (!tok()) panel();
  });
})();
