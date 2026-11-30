// GH 단지 이미지 파일 이름 — 2026-11-30(우편함 「코드·운영 — 서른째」 4 · 백로그 「GH 단지 이미지가 Drive에 셋 다 「selectAtchImage.do」 같은 이름으로 올라간다」).
//   GH 이미지 받기 주소(apply-cdn.gh.or.kr …/selectAtchImage.do · …/selectCtlgFileDown.do)는 Content-Disposition 이 없어
//   종전엔 경로 끝 「selectAtchImage.do」가 그대로 Drive 이름이 됐다(GH_844 셋 다 같은 이름 → 이름 겹침 갈래로 빠짐).
//   이름 = 수집기가 남긴 탭 이름(gh_complex_images.tab_label — 원문 페이지 단추 글자 그대로) + 받은 형식의 확장자.
//   찾는 열쇠는 두 주소에 다 있는 atchFileSn(+ 있으면 atchFileDtlSn). 고를 이름이 하나가 아니면 짓지 않는다(종전 이름 · 추측 0).

export const GH_IMAGE_HOST = 'apply-cdn.gh.or.kr'
const GH_IMAGE_PATH = /\/(selectAtchImage|selectCtlgFileDown)\.do$/

/** GH 이미지 받기 주소면 { sn, dtl } — 아니면 null. */
export function ghImageKey(u: URL): { sn: string; dtl: string | null } | null {
  if (u.hostname !== GH_IMAGE_HOST || !GH_IMAGE_PATH.test(u.pathname)) return null
  const sn = u.searchParams.get('atchFileSn')
  if (!sn || !/^\d+$/.test(sn)) return null
  const dtl = u.searchParams.get('atchFileDtlSn')
  return { sn, dtl: dtl && /^\d+$/.test(dtl) ? dtl : null }
}

const EXT: Record<string, string> = {
  'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/pjpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif',
  'image/webp': '.webp', 'image/bmp': '.bmp', 'image/tiff': '.tif', 'application/pdf': '.pdf',
}
/** Content-Type → 확장자(모르면 빈 글자). */
export const extForType = (ct: string | null): string => EXT[(ct ?? '').split(';')[0].trim().toLowerCase()] ?? ''

/** 탭 행들 중 열쇠에 맞는 이름 하나 — dtl 이 있으면 그 행만 · 다른 이름이 둘 이상이면 null. */
export function pickGhImageLabel(rows: { tab_label: string | null; atch_file_dtl_sn: number | string | null }[], dtl: string | null): string | null {
  const hit = rows.filter(r => r.tab_label && r.tab_label.trim() && (dtl == null || String(r.atch_file_dtl_sn) === dtl))
  const names = [...new Set(hit.map(r => r.tab_label!.trim()))]
  return names.length === 1 ? names[0] : null
}

/** 탭 이름 + 확장자(이름이 이미 그 확장자로 끝나면 그대로). */
export function ghImageFileName(label: string, ct: string | null): string {
  const ext = extForType(ct)
  return ext && !label.toLowerCase().endsWith(ext) ? `${label}${ext}` : label
}
