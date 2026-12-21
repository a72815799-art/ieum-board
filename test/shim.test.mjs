// gh-shim.js 시험: 현황판이 커넥터에 기대하는 모양 그대로 돌려주는지.
// 가짜 GitHub으로 시험하고, GH_TOKEN이 있으면 실제 GitHub에서 읽기만 한 번 더 해 본다(쓰지 않음).
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const SRC = readFileSync(new URL("../gh-shim.js", import.meta.url), "utf8");
function load(token, fetchImpl) {
  const st = new Map(token ? [["ieumPhoneToken", token]] : []);
  const ctx = {
    localStorage: { getItem: (k) => (st.has(k) ? st.get(k) : null), setItem: (k, v) => st.set(k, String(v)), removeItem: (k) => st.delete(k) },
    fetch: fetchImpl, TextEncoder, TextDecoder, atob, btoa, URLSearchParams, Blob, URL, setTimeout, console,
    document: { addEventListener() {} },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return ctx;
}
const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
function fake(routes) {
  const calls = [];
  const f = async (url, o = {}) => {
    calls.push({ url, method: o.method || "GET", body: o.body ? JSON.parse(o.body) : null, auth: o.headers && o.headers.Authorization });
    for (const [m, re, fn] of routes) if ((o.method || "GET") === m && re.test(url)) return fn(url, o);
    return res(404, { message: "Not Found" });
  };
  f.calls = calls;
  return f;
}
const text = (r) => r.content.map((c) => c.text).join("");
const W = { owner: "a72815799-art", repo: "claude-settings" };

test("토큰이 없으면 커넥터가 없는 것으로 본다(현황판은 예시 자료를 보여 줌)", async () => {
  const w = load("", fake([]));
  assert.equal(await w.claude.use("mcp"), null);
  assert.ok(await w.claude.use("downloads"));
});

test("파일 읽기: 한글 경로를 바르게 부르고, 내용을 글자 그대로 돌려준다", async () => {
  const f = fake([["GET", /contents\//, () => res(200, { type: "file", encoding: "base64", content: b64('{"a":"한글"}\n'), sha: "s1" })]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("GitHub MCP Server", "get_file_contents", { ...W, path: "전달메모/작업대장.md", ref: "master" });
  assert.equal(r.isError, undefined);
  assert.equal(text(r), '{"a":"한글"}\n');
  assert.equal(f.calls[0].url, "https://api.github.com/repos/a72815799-art/claude-settings/contents/" + encodeURIComponent("전달메모") + "/" + encodeURIComponent("작업대장.md") + "?ref=master");
  assert.equal(f.calls[0].auth, "Bearer T");
});

test("폴더 읽기: 목록을 JSON 글로 돌려준다(이름·경로·sha·주소·종류)", async () => {
  const list = [{ name: "a.json", path: "x/a.json", sha: "1", type: "file", html_url: "https://github.com/o/r/blob/m/x/a.json" }];
  const m = await load("T", fake([["GET", /contents\/x/, () => res(200, list)]])).claude.use("mcp");
  const r = await m.callTool("s", "get_file_contents", { ...W, path: "x", ref: "master" });
  assert.deepEqual(JSON.parse(text(r)), list);
});

test("없는 경로: 실패 표시와 함께 404를 알린다(현황판은 '없음'으로 읽음)", async () => {
  const m = await load("T", fake([])).claude.use("mcp");
  const r = await m.callTool("s", "get_file_contents", { ...W, path: "nope", ref: "master" });
  assert.equal(r.isError, true);
  assert.match(text(r), /\b404\b/);
});

test("권한 없음: 403을 그대로 알린다(현황판은 '권한 없음'으로 읽음)", async () => {
  const m = await load("T", fake([["GET", /contents/, () => res(403, { message: "Resource not accessible by personal access token" })]])).claude.use("mcp");
  const r = await m.callTool("s", "get_file_contents", { ...W, path: "a", ref: "master" });
  assert.equal(r.isError, true);
  assert.match(text(r), /\b403\b/);
});

test("1MB가 넘는 파일: 내용이 비어 오면 같은 파일을 blob으로 다시 받는다", async () => {
  const f = fake([
    ["GET", /contents\/big/, () => res(200, { type: "file", encoding: "none", content: "", sha: "BIG" })],
    ["GET", /git\/blobs\/BIG/, () => res(200, { encoding: "base64", content: b64("큰 파일") })],
  ]);
  const m = await load("T", f).claude.use("mcp");
  assert.equal(text(await m.callTool("s", "get_file_contents", { ...W, path: "big", ref: "master" })), "큰 파일");
});

test("쓰기(있는 파일·sha 없음): 실제 커넥터처럼 덮어쓰지 않고 거절로 알린다(현황판은 거절을 보고 판단)", async () => {
  const f = fake([["PUT", /contents\/d\/a\.json$/, (u, o) => (JSON.parse(o.body).sha ? res(200, {}) : res(422, { message: "Invalid request. \"sha\" wasn't supplied." }))]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("s", "create_or_update_file", { ...W, path: "d/a.json", branch: "master", content: '{"말":"안녕"}\n', message: "m" });
  assert.equal(r.isError, true);
  assert.match(text(r), /422/);
  assert.equal(f.calls.filter((c) => c.method === "GET").length, 0, "몰래 sha를 받아 덮어쓰지 않음");
  const put = f.calls.find((c) => c.method === "PUT").body;
  assert.equal("sha" in put, false);
  assert.equal(put.branch, "master");
  assert.equal(put.message, "m");
  assert.equal(Buffer.from(put.content, "base64").toString("utf8"), '{"말":"안녕"}\n');
});

test("쓰기(sha를 준 경우): 그 sha로 고친다", async () => {
  const f = fake([["PUT", /contents\/d\/a\.json$/, () => res(200, { content: { sha: "NEW" } })]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("s", "create_or_update_file", { ...W, path: "d/a.json", branch: "master", content: "{}", message: "m", sha: "OLD" });
  assert.equal(r.isError, undefined);
  assert.equal(f.calls.find((c) => c.method === "PUT").body.sha, "OLD");
});

test("쓰기(새 파일): sha 없이 만든다", async () => {
  const f = fake([["PUT", /contents\/new\.json$/, () => res(201, { content: { sha: "N" } })]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("s", "create_or_update_file", { ...W, path: "new.json", branch: "master", content: "{}", message: "m" });
  assert.equal(r.isError, undefined);
  assert.equal("sha" in f.calls.find((c) => c.method === "PUT").body, false);
});

test("쓰기 거절(충돌 409 등): 실패로 알린다", async () => {
  const f = fake([["PUT", /contents/, () => res(409, { message: "conflict" })]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("s", "create_or_update_file", { ...W, path: "n.json", branch: "master", content: "{}", message: "m" });
  assert.equal(r.isError, true);
  assert.match(text(r), /409/);
});

test("커밋 목록: 가지·경로·개수를 넘기고, 날짜가 든 JSON을 돌려준다", async () => {
  const f = fake([["GET", /commits\?/, () => res(200, [{ sha: "c", commit: { author: { date: "2026-12-21T05:00:00Z" } } }])]]);
  const m = await load("T", f).claude.use("mcp");
  const r = await m.callTool("s", "list_commits", { ...W, sha: "master", path: "전달메모/a.json", perPage: 1 });
  const q = new URL(f.calls[0].url).searchParams;
  assert.equal(q.get("sha"), "master");
  assert.equal(q.get("path"), "전달메모/a.json");
  assert.equal(q.get("per_page"), "1");
  assert.match(text(r), /"date"\s*:\s*"2026-12-21T05:00:00Z"/);
});

test("인터넷이 끊기면 실패로 알린다(멈추지 않음)", async () => {
  const m = await load("T", async () => { throw new TypeError("Failed to fetch"); }).claude.use("mcp");
  const r = await m.callTool("s", "get_file_contents", { ...W, path: "a", ref: "master" });
  assert.equal(r.isError, true);
});

test("실제 GitHub 읽기(GH_TOKEN 있을 때만, 쓰기 없음)", { skip: !process.env.GH_TOKEN }, async () => {
  const m = await load(process.env.GH_TOKEN, fetch).claude.use("mcp");
  const dir = await m.callTool("s", "get_file_contents", { ...W, path: "전달메모", ref: "master" });
  assert.equal(dir.isError, undefined, text(dir));
  const items = JSON.parse(text(dir));
  assert.ok(Array.isArray(items) && items.length > 0 && items.every((x) => typeof x.name === "string"));
  const file = items.find((x) => x.type === "file");
  if (file) {
    const one = await m.callTool("s", "get_file_contents", { ...W, path: file.path, ref: "master" });
    assert.equal(one.isError, undefined, text(one));
    assert.ok(text(one).length > 0);
  }
  const cm = await m.callTool("s", "list_commits", { ...W, sha: "master", path: "전달메모", perPage: 1 });
  assert.match(text(cm), /"date"\s*:\s*"\d{4}-\d{2}-\d{2}T/);
  const none = await m.callTool("s", "get_file_contents", { ...W, path: "없는-경로-시험", ref: "master" });
  assert.equal(none.isError, true);
  assert.match(text(none), /\b404\b/);
});
