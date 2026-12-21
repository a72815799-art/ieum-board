# 이음랩 현황판 (핸드폰 설치용 웹)

주소: https://a72815799-art.github.io/ieum-board/

claude.ai 현황판과 같은 화면입니다. claude.ai 없이 핸드폰 브라우저에서 바로 열리고, 홈 화면에 설치할 수 있습니다.

## 설치

- 안드로이드(크롬): 주소를 열고 메뉴(⋮) → **앱 설치** 또는 **홈 화면에 추가**
- 아이폰(사파리): 주소를 열고 공유(□↑) → **홈 화면에 추가**

## 처음 한 번: GitHub 토큰 넣기

현황판 자료는 비공개 저장소에 있어서, 처음 열 때 GitHub 토큰을 한 번 넣어야 합니다.
토큰은 그 핸드폰 브라우저에만 저장되고 GitHub 말고는 어디로도 가지 않습니다. 토큰이 없으면 예시 자료로 보입니다.

토큰 만드는 곳: GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token

- Repository access: **Only select repositories** → `claude-settings`, `ieum-attach`, `ieum-status`
- Permissions → Repository permissions → **Contents: Read and write**
- 기간(Expiration)은 원하는 만큼. 끝나면 새로 만들어 넣으면 됩니다.

핸드폰을 잃어버리면 GitHub에서 그 토큰을 바로 지우세요(Revoke).

## 고치는 방법

현황판 화면 원본은 `ieum-relay/board/v2/index.html` 하나입니다. 원본을 고친 뒤:

```
node build.mjs
node --test test/
```

를 돌리고 올리면 됩니다. `index.html`은 원본에 설치 정보와 연결부(`gh-shim.js`) 줄만 넣은 복사본입니다.
