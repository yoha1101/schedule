# 촬영 일정 캘린더

필르머가 촬영 가능한 날짜를 열고, 라이더가 신청하는 일정표.

- 화면: GitHub Pages (`index.html`)
- 데이터: 구글 시트 + Apps Script (`apps-script/Code.gs`)

## 접속 주소

| 누구 | 주소 |
| --- | --- |
| 라이더 | `https://yoha1101.github.io/schedule/` |
| 필르머 | `https://yoha1101.github.io/schedule/?pw=비밀번호` |
| 관리자 | `https://yoha1101.github.io/schedule/?pw=admin` |

비밀번호는 `apps-script/Code.gs` 의 `PASSWORDS` 에서만 관리한다. 페이지 소스에는 들어가지 않는다.

## 데이터 서버 설치 (처음 한 번)

1. 새 구글 시트 만들기
2. 확장 프로그램 > Apps Script 에 `apps-script/Code.gs` 내용 붙여넣고 저장
3. 배포 > 새 배포 > 웹 앱 (실행 계정: 나 / 액세스: 모든 사용자)
4. 나온 웹 앱 URL을 `index.html` 의 `API_URL` 에 넣기

`Code.gs` 를 고친 뒤에는 배포 > 배포 관리 > 수정 > 새 버전으로 다시 배포해야 반영된다.
