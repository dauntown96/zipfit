# 2026-12-14 — fetch-attachment: GH error.html 넘김에 같은 주소 한 번 다시

- 계기: GH_929 위치도 · GH_930 배치도·위치도 받기가 2026-12-13 17:01~17:19 KST에 error.html로 넘겨져 문지기가 「리다이렉트가 허용목록을 벗어난다」로 거절(`board_file_fetch_log` 3행 · GH 전체 기록 33행 중 실패 3).
- 실측(12-14): 같은 selectCtlgFileDown 주소가 바로 받아짐(1,266,208B PNG) → 일시 장애. 요청서 안(같은 atchFileSn을 selectAtchImage로)은 `rcritNmtm`(공고 페이지마다 다른 회차 번호 — GH_929 = 10)이 없으면 GH가 HTML 오류 쪽(1,298B)을 줘서 함수 혼자 못 지음 → 원칙 23 ② 가장 가까운 방법.
- 고침: GH 원본 받기(selectCtlgFileDown · selectFileDown)가 error.html로 넘기면 그 기록 행 결과 `gh_error_page` · 1.5초 뒤 같은 주소를 한 번만 다시(새 기록 행) · 다시도 error.html이면 502 `gh_error_page`. 다른 호스트·경로는 그대로.
- 검사: 타입 지운 뒤 `node --check` 통과 · 판정식 4경우(gh 둘 참 · selectAtchImage·LH 거짓).
