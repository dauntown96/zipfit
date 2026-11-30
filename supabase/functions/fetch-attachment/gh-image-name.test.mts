// gh-image-name.ts 단위 시험 — node --experimental-strip-types supabase/functions/fetch-attachment/gh-image-name.test.mts
import { ghImageKey, extForType, pickGhImageLabel, ghImageFileName } from './gh-image-name.ts'
let fail = 0, n = 0
const t = (name: string, got: unknown, want: unknown) => { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++; console.log(`${ok ? '✓' : '✗'} ${name} — ${JSON.stringify(got)}`) }

// GH_844 실물 주소 둘(분석 회차가 받은 selectAtchImage · 수집기가 남긴 selectCtlgFileDown)
const a = new URL('https://apply-cdn.gh.or.kr/sb/sr/sr7150/selectAtchImage.do?bizCd=2021019&rcritNmtm=2&atchFileSn=1798083&atchFlag=main&v=20261124150944')
const c = new URL('https://apply-cdn.gh.or.kr/sr/sr7150/selectCtlgFileDown.do?bizCd=2021019&atchFileSn=1798094&ver=20261124161743&atchFileDtlSn=2')
t('selectAtchImage 주소 → 열쇠(dtl 없음)', ghImageKey(a), { sn: '1798083', dtl: null })
t('selectCtlgFileDown 주소 → 열쇠(dtl 2)', ghImageKey(c), { sn: '1798094', dtl: '2' })
t('공고문 첨부(selectFileDown)는 대상 아님', ghImageKey(new URL('https://apply-cdn.gh.or.kr/sr/sr7155/selectFileDown.do?pbancNo=855&atchFileSn=1')), null)
t('다른 호스트는 대상 아님', ghImageKey(new URL('https://apply.lh.or.kr/x/selectAtchImage.do?atchFileSn=1')), null)
t('atchFileSn 없으면 대상 아님', ghImageKey(new URL('https://apply-cdn.gh.or.kr/sb/sr/sr7150/selectAtchImage.do?bizCd=1')), null)

t('형식 → 확장자 jpeg', extForType('image/jpeg;charset=UTF-8'), '.jpg')
t('모르는 형식 → 빈 글자', extForType('application/octet-stream'), '')

const rows = [{ tab_label: '조감도', atch_file_dtl_sn: 1 }]
t('행 하나 → 그 이름', pickGhImageLabel(rows, null), '조감도')
t('dtl 맞는 행만', pickGhImageLabel([{ tab_label: '위치도', atch_file_dtl_sn: 2 }, { tab_label: '조감도', atch_file_dtl_sn: 1 }], '2'), '위치도')
t('dtl 없이 이름 둘 → 짓지 않음', pickGhImageLabel([{ tab_label: '위치도', atch_file_dtl_sn: 2 }, { tab_label: '조감도', atch_file_dtl_sn: 1 }], null), null)
t('같은 이름 두 행(다른 공고에 같은 파일) → 그 이름', pickGhImageLabel([{ tab_label: '조감도', atch_file_dtl_sn: 1 }, { tab_label: '조감도', atch_file_dtl_sn: 1 }], null), '조감도')
t('행 없음 → 짓지 않음', pickGhImageLabel([], null), null)

t('이름 + 확장자', ghImageFileName('세대평면도(39)', 'image/jpeg'), '세대평면도(39).jpg')
t('이미 확장자가 있으면 그대로', ghImageFileName('조감도.jpg', 'image/jpeg'), '조감도.jpg')
t('형식 모르면 이름만', ghImageFileName('조감도', null), '조감도')

console.log(`gh-image-name ${n - fail}/${n}`)
if (fail) process.exit(1)
