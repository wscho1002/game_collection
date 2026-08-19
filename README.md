# Game Collection Archive — DM1 v0.2

GitHub Pages에서 바로 사용할 수 있는 정적 사이트입니다.

## 포함 기능
- 유희왕 듀얼몬스터즈 DM1 001~365 카드 도감
- 일본어 원명 + 한국어 보조명
- 카드 이미지 원격 표시
- ATK / DEF / 종족 / 카드 종류
- 한국어 입수 방법
- 수집 체크 및 완성률
- 전체 / 수집완료 / 미수집 필터
- 몬스터 / 마법 필터
- 랜덤 드롭 / 승수 보상 / 패스워드 / 통신대전 / 통신융합 / 대회 한정 필터
- 번호·일본어·한국어 검색
- 번호순 / 공격력순 / 수비력순 / 일본어 이름순
- 번호 일괄 등록
- 백업 JSON 내보내기 / 불러오기
- 다크 모드
- 모바일 대응
- localStorage 자동 저장

## 테스트
`index.html`을 직접 열어도 동작하도록 `assets/data.js`에 DB를 함께 넣었습니다.

## GitHub Pages 배포
1. 압축을 푼 파일을 저장소 루트에 업로드
2. GitHub 저장소 Settings → Pages
3. Deploy from a branch
4. `main` / `(root)` 선택
5. 배포 완료 후 생성된 Pages 주소 접속

## 데이터
- 정식 DB: `data/dm1/cards.json`
- 게임 목록: `data/games.json`
- 브라우저 직접 실행용 번들: `assets/data.js`

향후 다른 게임을 추가할 때 `games`와 `cardsByGame`에 새 게임 DB를 추가하는 구조로 확장할 수 있습니다.

## 이미지
현재 이미지는 시각 참고용으로 외부 소스:
`https://yugioh-fm-db.pages.dev/assets/images/cards/card/eu/NNN.webp`
를 사용합니다.

사이트 자체의 일본어 카드명과 DM1 입수법 DB는 별도로 유지합니다.
