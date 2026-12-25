#!/usr/bin/env node
/*
 * 범이의 역사 탐험대 — 오프라인용 파일 목록 만들기
 *
 *   node tools/build-offline.js
 *
 * 저장소의 파일을 훑어서 offline-files.json을 새로 써요.
 *  - core: 첫 화면에 꼭 필요한 파일 (index.html이 부르는 스크립트·스타일, 아이콘) — 처음 열 때 저장돼요
 *  - more: 필요할 때 불러오는 글 파일 (어른용 해설, 세부 연표, 영상 목록)
 *  - images: 저장소에 실린 사진
 *  - bytes: 모두 합친 크기 (설정의 ‘전체 내려받기’ 단추에 보여 줘요)
 * 파일을 더하거나 뺐다면 이 도구를 다시 돌려 주세요. 목록에 없는 파일도 한 번 열어 보면 저장되니,
 * 깜빡해도 ‘전체 내려받기’에서만 빠져요.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => {
  const rel = `${dir}/${e.name}`;
  return e.isDirectory() ? walk(rel) : [rel];
}).sort();
const size = list => list.reduce((n, f) => n + fs.statSync(path.join(ROOT, f)).size, 0);

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const linked = [...html.matchAll(/(?:src|href)="((?:js|css|icons)\/[^"]+|manifest\.webmanifest)"/g)].map(m => m[1]);
const core = [...new Set(['index.html', 'manifest.webmanifest', ...linked, ...walk('icons')])]
  .filter(f => fs.existsSync(path.join(ROOT, f)));
const more = walk('js').concat(walk('css')).filter(f => !core.includes(f));
const images = walk('img').filter(f => /\.(jpe?g|png|gif|webp|svg)$/i.test(f));

const out = { core, more, images, bytes: size(core) + size(more) + size(images) };
fs.writeFileSync(path.join(ROOT, 'offline-files.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`offline-files.json: 꼭 필요한 파일 ${core.length}개, 글 파일 ${more.length}개, 사진 ${images.length}장, 모두 ${(out.bytes / 1048576).toFixed(1)}MB`);
