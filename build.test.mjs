import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const base = JSON.parse(readFileSync("site.json", "utf8"));
const count = (html, text) => html.split(text).length - 1;

function build(change) {
  const dir = mkdtempSync(join(tmpdir(), "portfolio-"));
  const file = join(dir, "site.json");
  writeFileSync(file, JSON.stringify({ ...base, ...change }));
  execFileSync(process.execPath, ["build.mjs", file, join(dir, "out")], { stdio: "pipe" });
  return readFileSync(join(dir, "out", "index.html"), "utf8");
}
const works = (n) => Array.from({ length: n }, (_, i) => ({ ...base.works[i % base.works.length], name: `작품 ${i + 1}` }));

test("작품 수만큼만 칸이 생긴다", () => {
  for (const n of [1, 5, 9]) {
    const html = build({ works: works(n) });
    assert.equal(count(html, 'class="work"'), n);
    assert.equal(count(html, "<details"), 0);
  }
  assert.equal(count(build({ works: works(3) }), 'class="cells"'), 0);
});

test("9개를 넘으면 나머지를 접는다", () => {
  const html = build({ works: works(13) });
  assert.equal(count(html, 'class="work"'), 13);
  assert.match(html, /작품 4개 더 보기/);
});

test("내용이 없는 구역은 메뉴까지 사라진다", () => {
  const html = build({ projects: [], certs: [] });
  for (const id of ["project", "cert"]) assert.equal(count(html, `#${id}"`) + count(html, `id="${id}"`), 0);
  assert.equal(count(html, 'href="#work"'), 2);
});

test("글 목록을 못 받아도 저장된 목록으로 만든다", () => {
  const html = build({ velog: base.velog + "-없는-계정" });
  assert.match(html, /실무 자동화 만들기/);
});
