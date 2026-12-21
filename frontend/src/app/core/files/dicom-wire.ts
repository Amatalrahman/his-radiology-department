/**
 * DICOM scan wire contract (pure, no Angular) for the backend's `api/radiology-scans`
 * (teammate branch feat/radiology-scan-upload-and-hospital-communication, commit 67ba22c).
 *
 * The backend stores ONE ROW PER UPLOADED .dcm FILE (one instance). It sends no study or series
 * endpoints, so the frontend groups the flat rows Study -> Series by UID and counts rows per series.
 */
import { DicomSeries, DicomStudy } from './file.models';

/** Exactly what the backend's ScanResponseDto serializes to (camelCase; UID property names keep the "UID" suffix). */
export interface ScanWire {
  id: string;
  patientId: string;
  modality: string | null;
  studyInstanceUID: string | null;
  seriesInstanceUID: string | null;
  uploadedAtUtc: string;
  uploadedByUserId: string;
  /** Relative path: "/api/radiology-scans/{id}/download" (staff) or ".../my/{id}/download" (patient). */
  downloadUrl: string;
}

/** Backend enum names (JsonStringEnumConverter) -> our labels. Anything else is an unsupported value (see modalityLabel). */
const MODALITY_LABEL: Record<string, string> = { MRI: 'MRI', CT: 'CT', XRAY: 'XRay', ULTRASOUND: 'Ultrasound' };
export const UNSUPPORTED_MODALITY = 'Unsupported';

/** null/empty -> 'Unknown'; a value we do not support (old or foreign enum names) -> 'Unsupported'. The raw text is never echoed or named. */
export function modalityLabel(wire: string | null | undefined): string {
  if (!wire) return 'Unknown';
  return MODALITY_LABEL[wire.toUpperCase()] ?? UNSUPPORTED_MODALITY;
}

export const UNGROUPED_STUDY_PREFIX = 'ungrouped:';
export const UNGROUPED_SERIES_PREFIX = 'ungrouped-series:';

/** One instance (= one uploaded file) inside a series. */
export interface ScanInstance { id: string; downloadUrl: string; uploadedAtUtc: string; uploadedByUserId: string }

export interface GroupedStudy {
  study: DicomStudy;
  /** Instances per series id (the order the backend returned, newest first). */
  instances: Record<string, ScanInstance[]>;
  warnings: string[];
}

/** Why a series cannot do more than a single 2D image. null = it can be scrolled as a stack. */
export function twoDOnlyReason(s: Pick<DicomSeries, 'instanceCount' | 'seriesInstanceUid'>): string | null {
  if (!s.seriesInstanceUid) return 'no series UID, so the images cannot be stacked';
  if (s.instanceCount <= 1) return 'single slice';
  return null;
}

/** MPR needs a real stack (>= 3 slices) with grouping metadata. Anything else is a 2D preview. */
export const MIN_MPR_SLICES = 3;
export function mprAvailable(s: Pick<DicomSeries, 'instanceCount' | 'seriesInstanceUid'>): boolean {
  return !!s.seriesInstanceUid && s.instanceCount >= MIN_MPR_SLICES;
}

const newestFirst = (a: ScanWire, b: ScanWire) => b.uploadedAtUtc.localeCompare(a.uploadedAtUtc);

/**
 * Groups flat scan rows of ONE patient into studies and series.
 *  - rows with the same studyInstanceUID form a study; same seriesInstanceUID inside it form a series
 *  - rows with no study UID go to one "ungrouped" study per patient; rows with a study UID but no series UID
 *    go to an "ungrouped" series inside that study. Both carry a warning, never silently merged.
 *  - a series UID that appears under two studies, or a series with mixed modalities, is reported as inconsistent
 */
export function groupScans(rows: ScanWire[], uploaderName: (userId: string) => string = () => 'Unknown'): GroupedStudy[] {
  const byStudy = new Map<string, ScanWire[]>();
  for (const r of [...rows].sort(newestFirst)) {
    const key = r.studyInstanceUID ? r.studyInstanceUID : `${UNGROUPED_STUDY_PREFIX}${r.patientId}`;
    (byStudy.get(key) ?? byStudy.set(key, []).get(key)!).push(r);
  }
  // series UID -> studies that contain it (detects a series claimed by two studies)
  const seriesHome = new Map<string, Set<string>>();
  for (const [k, list] of byStudy) for (const r of list) if (r.seriesInstanceUID) (seriesHome.get(r.seriesInstanceUID) ?? seriesHome.set(r.seriesInstanceUID, new Set()).get(r.seriesInstanceUID)!).add(k);

  const out: GroupedStudy[] = [];
  for (const [key, list] of byStudy) {
    const warnings: string[] = [];
    const ungroupedStudy = key.startsWith(UNGROUPED_STUDY_PREFIX);
    if (ungroupedStudy) warnings.push(`${list.length} image(s) have no Study UID and cannot be grouped into an exam study.`);
    const bySeries = new Map<string, ScanWire[]>();
    for (const r of list) {
      const sk = r.seriesInstanceUID ?? `${UNGROUPED_SERIES_PREFIX}${key}`;
      (bySeries.get(sk) ?? bySeries.set(sk, []).get(sk)!).push(r);
    }
    const instances: Record<string, ScanInstance[]> = {};
    const series: DicomSeries[] = [];
    let n = 0;
    for (const [sk, srows] of bySeries) {
      n++;
      const hasUid = !sk.startsWith(UNGROUPED_SERIES_PREFIX);
      const mods = new Set(srows.map((r) => modalityLabel(r.modality)));
      if (!hasUid && !ungroupedStudy) warnings.push(`${srows.length} image(s) in this study have no Series UID.`);
      if (hasUid && (seriesHome.get(sk)?.size ?? 0) > 1) warnings.push(`Series ${shortUid(sk)} appears under more than one study.`);
      if (mods.has(UNSUPPORTED_MODALITY)) warnings.push(`${hasUid ? `Series ${shortUid(sk)}` : `Series ${n}`} has an unsupported modality.`);
      if (mods.size > 1) warnings.push(`Series ${hasUid ? shortUid(sk) : n} mixes modalities (${[...mods].join(', ')}).`);
      instances[sk] = srows.map((r) => ({ id: r.id, downloadUrl: r.downloadUrl, uploadedAtUtc: r.uploadedAtUtc, uploadedByUserId: r.uploadedByUserId }));
      series.push({
        id: sk, seriesInstanceUid: hasUid ? sk : null, seriesNumber: n,
        description: hasUid ? `Series ${n}` : 'No series UID', modality: [...mods][0] ?? 'Unknown', instanceCount: srows.length,
      });
    }
    const newest = list[0];
    const studyMods = [...new Set(list.map((r) => modalityLabel(r.modality)))];
    out.push({
      study: {
        id: key, studyInstanceUid: ungroupedStudy ? null : key, patientId: newest.patientId, examId: null,
        studyDescription: ungroupedStudy ? 'Images without a Study UID' : `${studyMods.join(' / ')} study`,
        studyDateUtc: list[list.length - 1].uploadedAtUtc, modality: studyMods.join(' / '), series, viewerUrl: null,
        uploadedByName: uploaderName(newest.uploadedByUserId), uploadedAtUtc: newest.uploadedAtUtc, warnings,
      },
      instances, warnings,
    });
  }
  return out.sort((a, b) => b.study.uploadedAtUtc.localeCompare(a.study.uploadedAtUtc));
}

export function shortUid(uid: string): string { return uid.length <= 14 ? uid : `…${uid.slice(-12)}`; }

export interface GroupingSummary {
  studies: number;
  series: number;
  instances: number;
  perSeries: { studyId: string; seriesId: string; label: string; instances: number; twoDOnly: string | null }[];
  warnings: string[];
}

/** The line shown after an upload and in the exam files section. Pure so it can be tested. */
export function summarize(studies: Pick<GroupedStudy, 'study' | 'warnings'>[]): GroupingSummary {
  const perSeries = studies.flatMap(({ study }) => study.series.map((s) => ({
    studyId: study.id, seriesId: s.id,
    label: s.seriesInstanceUid ? `${s.modality} · ${shortUid(s.seriesInstanceUid)}` : `${s.modality} · no Series UID`,
    instances: s.instanceCount, twoDOnly: twoDOnlyReason(s),
  })));
  return {
    studies: studies.length, series: perSeries.length, instances: perSeries.reduce((n, s) => n + s.instances, 0),
    perSeries, warnings: studies.flatMap((s) => s.warnings),
  };
}

/** Same check for studies that did not come through groupScans (the mock store, a future backend endpoint). */
export function studyWarnings(s: DicomStudy): string[] {
  const w: string[] = [...(s.warnings ?? [])];
  if (!s.studyInstanceUid && !w.some((x) => /no Study UID/.test(x))) w.push('This study has no Study UID.');
  if (s.studyInstanceUid) for (const x of s.series) if (!x.seriesInstanceUid && !w.some((m) => /no Series UID/.test(m))) w.push(`Series #${x.seriesNumber} has no Series UID.`);
  const uids = s.series.map((x) => x.seriesInstanceUid).filter((u): u is string => !!u);
  if (new Set(uids).size !== uids.length && !w.some((m) => /more than once/.test(m))) w.push('The same Series UID is listed more than once in this study.');
  return w;
}

/** The deep link an external viewer needs: viewerUrl + the UIDs of what is being shown, only when they exist. */
export function viewerLaunchUrl(base: string | null, studyUid: string | null, seriesUid: string | null): string | null {
  if (!base || !studyUid) return base;
  try {
    const u = new URL(base, 'https://placeholder.invalid');
    u.searchParams.set('StudyInstanceUIDs', studyUid);
    if (seriesUid) u.searchParams.set('initialSeriesInstanceUID', seriesUid);
    return /^https?:/i.test(base) ? u.toString() : `${u.pathname}${u.search}${u.hash}`;
  } catch { return base; }
}

// ---------------- DICOM header reader (mock upload only; the real backend does this with fo-dicom) ----------------

export type DicomHeader = { studyInstanceUid: string; seriesInstanceUid: string; modality: string };
const LONG_VR = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);
/** DICOM Modality (0008,0060) -> backend enum name. Mirrors the backend's mapping; anything else is rejected there. */
const DICOM_TO_ENUM: Record<string, string> = { MR: 'MRI', CT: 'CT', US: 'ULTRASOUND', CR: 'XRAY', DX: 'XRAY' };

/**
 * Reads StudyInstanceUID, SeriesInstanceUID and Modality from a DICOM Part-10 file (explicit VR little endian,
 * which is what almost every file uses). Returns the backend's error text when the file is unusable, so the mock
 * answers exactly like `POST /radiology-scans/upload` does.
 */
export function readDicomHeader(b: Uint8Array): DicomHeader | { error: string } {
  const bad = 'The uploaded file is not a valid DICOM file.';
  if (b.length < 140 || String.fromCharCode(b[128], b[129], b[130], b[131]) !== 'DICM') return { error: bad };
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const txt = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n)).replace(/[\0 ]+$/g, '');
  let pos = 132;
  let study = '', series = '', modality = '';
  while (pos + 8 <= b.length) {
    const group = dv.getUint16(pos, true), elem = dv.getUint16(pos + 2, true);
    if (group > 0x0020 || (group === 0x7fe0)) break;
    const vr = String.fromCharCode(b[pos + 4], b[pos + 5]);
    if (!/^[A-Z]{2}$/.test(vr)) break;
    const long = LONG_VR.has(vr);
    const len = long ? dv.getUint32(pos + 8, true) : dv.getUint16(pos + 6, true);
    const start = pos + (long ? 12 : 8);
    if (len === 0xffffffff || start + len > b.length) break;
    if (group === 0x0008 && elem === 0x0060) modality = txt(start, len);
    if (group === 0x0020 && elem === 0x000d) study = txt(start, len);
    if (group === 0x0020 && elem === 0x000e) series = txt(start, len);
    pos = start + len;
  }
  if (!study) return { error: 'Study Instance UID is missing.' };
  if (!series) return { error: 'Series Instance UID is missing.' };
  if (!modality) return { error: 'DICOM Modality is missing.' };
  const m = DICOM_TO_ENUM[modality.toUpperCase()];
  if (!m) return { error: `Unsupported modality "${modality}".` };
  return { studyInstanceUid: study, seriesInstanceUid: series, modality: m };
}

export const seriesLabel = (s: Pick<DicomSeries, 'seriesNumber' | 'description' | 'modality' | 'instanceCount' | 'seriesInstanceUid'>) =>
  `#${s.seriesNumber} ${s.description} · ${s.modality} · ${s.instanceCount} ${s.instanceCount === 1 ? 'image' : 'images'}${s.seriesInstanceUid ? '' : ' · no UID'}`;

/** The one line under a viewer that says what the user can and cannot do with the selected series. */
export function previewNote(s: Pick<DicomSeries, 'instanceCount' | 'seriesInstanceUid'>, externalViewer: boolean): string {
  const why = twoDOnlyReason(s);
  if (why) return `2D-only preview (${why}). Plane reconstruction (MPR) is not available for this series.`;
  if (!mprAvailable(s)) return `Only ${s.instanceCount} slices: browsable as a stack, too few for plane reconstruction (MPR).`;
  return externalViewer ? 'Plane reconstruction (MPR) is available in the full viewer.' : 'Slice stack only. Plane reconstruction (MPR) needs the external viewer, which the server has not configured.';
}
