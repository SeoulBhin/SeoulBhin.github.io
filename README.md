# 포트폴리오

작품과 글을 모아 둔 개인 웹페이지입니다.

**https://seoulbhin.github.io/**

## 내용 바꾸기

`site.json` 만 고쳐서 올리면 됩니다.

- **작품**: `works` 에 한 칸 추가하고 화면 그림을 `public/img/<image>.webp` 로 넣습니다. 앞의 4개는 크게, 9개를 넘으면 "더 보기" 안에 나옵니다.
- **프로젝트와 영상**: `projects` 에 추가합니다. `videos` 의 `id` 는 유튜브 주소 끝의 값입니다.
- **수료 과정**: `certs` 에 추가합니다.

시리즈와 글 제목은 매일 한 번 velog 에서 가져옵니다. 내용이 없는 구역은 화면에 나오지 않습니다.

## 실행

Node.js 22 이상이 필요합니다. 설치할 패키지는 없습니다.

```bash
npm run build   # dist/ 에 만들기
npm test
```
