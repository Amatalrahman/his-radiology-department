import { DicomInstanceRef } from './file.models';

export interface ScanFramesWire { scanId: string; frameCount: number; width: number; height: number; renderedFrameUrlTemplate: string }
export interface SeriesInstanceWire extends ScanFramesWire { instanceNumber: number | null; framesUrl: string }
export interface SeriesManifestWire { seriesInstanceUid: string; studyInstanceUid: string | null; patientId: string; ordering: string; instances: SeriesInstanceWire[] }

/** Each entry is a display frame. Preserve the backend's anatomical/instance ordering. */
export function renderedFrames(instances: ScanFramesWire[], apiBaseUrl: string): DicomInstanceRef[] {
  const count = instances.reduce((total, instance) => total + instance.frameCount, 0);
  if (!Number.isSafeInteger(count) || count < 0 || count > 20000) throw new Error('This preview supports up to 20,000 frames. Open a smaller series.');
  let displayIndex = 0;
  return instances.flatMap(instance => {
    if (!Number.isInteger(instance.frameCount) || instance.frameCount < 1) throw new Error('The server returned an invalid frame count.');
    const path = instance.renderedFrameUrlTemplate;
    if (!path.startsWith('/api/radiology-scans/') || !path.endsWith('/frames/{frameIndex}/rendered'))
      throw new Error('The server returned an invalid rendered-frame URL.');
    return Array.from({ length: instance.frameCount }, (_, frameIndex) => ({
      id: `${instance.scanId}:${frameIndex}`, instanceNumber: ++displayIndex,
      renderedUrl: `${apiBaseUrl.replace(/\/$/, '')}${path.slice(4).replace('{frameIndex}', String(frameIndex))}`,
    }));
  });
}
