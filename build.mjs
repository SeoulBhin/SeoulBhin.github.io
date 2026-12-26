// site.json 과 velog 글 목록으로 dist/index.html 을 만든다. 의존성 없음.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const [siteFile = "site.json", out = "dist"] = process.argv.slice(2);
const site = JSON.parse(readFileSync(siteFile, "utf8"));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const blog = `https://velog.io/@${site.velog}`;

async function loadPosts() {
  const query = "query($input:GetPostsInput!){posts(input:$input){id title url_slug released_at is_private series{name url_slug}}}";
  const all = [];
  try {
    for (let cursor; ; ) {
      const res = await fetch("https://v3.velog.io/graphql", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, variables: { input: { username: site.velog, limit: 50, cursor } } }),
        signal: AbortSignal.timeout(20_000),
      });
      const page = (await res.json()).data.posts;
      all.push(...page);
      if (page.length < 50) break;
      cursor = page.at(-1).id;
    }
    if (!all.length) throw new Error("글이 0편");
    const posts = all.filter((p) => !p.is_private).map(({ title, url_slug, released_at, series }) => ({ title: title.trim(), url_slug, released_at, series }));
    writeFileSync("posts.json", JSON.stringify(posts, null, 1) + "\n");
    return posts;
  } catch (e) {
    // velog 가 응답하지 않아도 마지막으로 받은 목록으로 만든다
    console.warn(`velog 글 목록을 못 받음(${e.message}). posts.json 을 씁니다`);
    return JSON.parse(readFileSync("posts.json", "utf8"));
  }
}

function imageSize(name) {
  // WebP(VP8) 머리에서 크기를 읽는다. 자리를 미리 잡아 화면이 밀리지 않게
  const b = readFileSync(`public/img/${name}.webp`);
  if (b.toString("latin1", 12, 16) !== "VP8 ") throw new Error(`${name}.webp: 손실 WebP 가 아님`);
  return `width="${b.readUInt16LE(26) & 0x3fff}" height="${b.readUInt16LE(28) & 0x3fff}"`;
}

const posts = await loadPosts();
const postUrl = (p) => `${blog}/${encodeURIComponent(p.url_slug)}`;
const seriesUrl = (slug) => `${blog}/series/${encodeURIComponent(slug)}`;
const shortTitle = (p) => p.title.split(" — ")[0];

const bySeries = new Map();
for (const p of posts) {
  if (!p.series) continue;
  if (!bySeries.has(p.series.name)) bySeries.set(p.series.name, { slug: p.series.url_slug, posts: [] });
  bySeries.get(p.series.name).posts.push(p);
}

const img = (name, alt, eager) =>
  `<img src="img/${name}.webp" ${imageSize(name)} alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;

function work(w, i) {
  const post = w.post && posts.find((p) => p.title.includes(w.post));
  if (w.post && !post) console.warn(`${w.name}: 제목에 "${w.post}" 가 든 글이 없음`);
  const main = w.open ?? (post && postUrl(post)) ?? `${site.github}/${w.code}`;
  const links = [
    w.open && `<a class="btn" href="${w.open}">${esc(w.openLabel ?? "열어 보기")}<span class="sr"> ${esc(w.name)}</span></a>`,
    post && `<a href="${postUrl(post)}">만든 과정<span class="sr"> ${esc(w.name)}</span></a>`,
    w.code && `<a href="${site.github}/${w.code}">코드<span class="sr"> ${esc(w.name)}</span></a>`,
  ].filter(Boolean);
  return `<article class="work" style="--tint:${w.color}">
<a class="pic" href="${main}" tabindex="-1" aria-hidden="true">${img(w.image, "", i === 0)}</a>
<div><h3>${esc(w.name)}</h3><p>${esc(w.text)}</p><p class="tech">${esc(w.tech)}</p><p class="links">${links.join("")}</p></div>
</article>`;
}

const big = site.works.slice(0, site.bigWorks).map(work).join("\n");
const cells = site.works.slice(site.bigWorks, site.visibleWorks).map((w) => work(w, -1)).join("\n");
const rest = site.works.slice(site.visibleWorks);
const more = rest.length
  ? `<details class="more"><summary>작품 ${rest.length}개 더 보기</summary><div class="cells">${rest.map((w) => work(w, -1)).join("\n")}</div></details>`
  : "";

// site.json 에 적은 순서 먼저, velog 에 새로 생긴 시리즈는 뒤에 붙는다
const known = site.series.filter((s) => bySeries.has(s.name));
const added = [...bySeries.keys()]
  .filter((n) => n !== site.studio.series && !site.series.some((s) => s.name === n))
  .map((name) => ({ name, text: "" }));
const series = [...known, ...added].map((s, i) => {
  const { slug, posts: list } = bySeries.get(s.name);
  const url = seriesUrl(slug);
  const text = s.text ? `<p>${esc(s.text)}</p>` : "";
  if (i >= site.fullSeries) {
    return `<article class="line"><h3><a href="${url}">${esc(s.name)}</a></h3>${text}<span>${list.length}편</span></article>`;
  }
  const titles = list.slice(0, site.titlesPerSeries).map((p) => `<li><a href="${postUrl(p)}">${esc(shortTitle(p))}</a></li>`).join("");
  return `<article><header><h3><a href="${url}">${esc(s.name)}</a></h3>${text}<a class="all" href="${url}">${list.length}편 모두 보기<span class="sr"> ${esc(s.name)}</span></a></header><ul>${titles}</ul></article>`;
}).join("\n");

const video = (id) => `https://www.youtube.com/watch?v=${id}`;
const projects = site.projects.map((p) => `<article>
<a class="pic" href="${video(p.videos[0].id)}" tabindex="-1" aria-hidden="true">${img(p.image, "")}</a>
<div><h3>${esc(p.name)}</h3><p class="role">${esc(p.role)}</p><p>${esc(p.text)}</p>${p.did ? `<p class="tech">${esc(p.did)}</p>` : ""}<p class="links">${p.videos.map((v) => `<a href="${video(v.id)}"><span class="sr">${esc(p.name)} </span>${esc(v.label)}</a>`).join("")}</p></div>
</article>`).join("\n");

const certs = site.certs.map((c) => `<li><a href="${esc(c.url)}">${esc(c.name)}</a><span>${esc(c.by)}</span></li>`).join("");
const studio = bySeries.get(site.studio.series);
const studioTitle = studio ? `<a href="${seriesUrl(studio.slug)}">${esc(site.studio.title)}</a>` : esc(site.studio.title);

// 내용이 없는 구역은 메뉴까지 함께 뺀다
const sections = [
  { id: "work", menu: "작품", show: site.works.length, html: `<section id="work"><div class="wrap intro"><h1>${studioTitle}</h1><p>${esc(site.studio.lead)}</p></div>
${big}
${cells && `<div class="cells">${cells}</div>`}${more}</section>` },
  { id: "series", menu: "시리즈", show: series, html: `<section id="series" class="wrap"><h2>시리즈</h2><p class="lead">하나의 주제를 이어서 쓴 글입니다</p><div class="rows">${series}</div></section>` },
  { id: "project", menu: "프로젝트", show: site.projects.length, html: `<section id="project" class="wrap"><h2>팀, 개인 프로젝트</h2><div class="rows">${projects}</div></section>` },
  { id: "cert", menu: "수료", show: site.certs.length, html: `<section id="cert" class="wrap"><h2>수료한 AI 과정</h2><ul class="certs">${certs}</ul></section>` },
].filter((s) => s.show);

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(site.name)}</title>
<meta name="description" content="${esc(site.description)}">
<meta property="og:title" content="${esc(site.name)}">
<meta property="og:description" content="${esc(site.description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${site.url}">
<meta property="og:image" content="${site.url}img/${(site.works[0] ?? site.projects[0]).image}.webp">
<link rel="icon" href="img/me.png">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<a class="skip" href="#${sections[0].id}">본문으로 건너뛰기</a>
<header class="top wrap"><a class="me" href="./"><img src="img/me.png" width="44" height="44" alt="">${esc(site.name)}</a>
<nav aria-label="페이지 안 이동">${sections.map((s) => `<a href="#${s.id}">${s.menu}</a>`).join("")}</nav></header>
<main>
${sections.map((s) => s.html).join("\n")}
</main>
<footer class="wrap"><a href="${blog}">velog</a><a href="${site.github}">GitHub</a></footer>
</body>
</html>
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync("public", out, { recursive: true });
if (!existsSync(`${out}/style.css`)) throw new Error("public/style.css 없음");
writeFileSync(`${out}/index.html`, html);
console.log(`작품 ${site.works.length}, 시리즈 ${known.length + added.length}, 글 ${posts.length}`);
