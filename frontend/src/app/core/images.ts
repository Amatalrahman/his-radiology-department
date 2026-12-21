/**
 * Image slots for the UI — change paths here, nowhere else.
 *
 * Point any slot at a file in `public/img/` (served from `/img/...`) or at a full URL.
 * Each modality has a drawn stand-in that shows until its photo exists, so a missing
 * file never produces a broken image. There is no upload UI: replace the file or the path.
 */

/** Home hero photo (right half of the banner). */
export const HERO_IMAGE = '/img/hero-mri.jpg';

/**
 * One photo per modality card on Home, keyed by the service name used in the UI.
 * Empty = use the drawn stand-in and make no request (no 404 noise). To use a photo, put the file in
 * `public/img/` and set its path, e.g. 'X-ray': '/img/modality-xray.jpg'. Suggested file names:
 * modality-xray.jpg, modality-ct.jpg, modality-mri.jpg, modality-ultrasound.jpg (about 240x210).
 */
export const MODALITY_IMAGES: Record<string, string> = {
  'X-ray': '',
  'CT scan': '',
  MRI: '',
  Ultrasound: '',
};

/**
 * Doctor photos by exact full name, e.g. { 'Dr. Amira Haddad': '/img/doctors/amira-haddad.jpg' }.
 * A doctor not listed here keeps the photo from the API, then the initials badge.
 */
export const DOCTOR_PHOTOS: Record<string, string> = {};

export const doctorPhoto = (fullName: string, apiPhoto: string | null | undefined): string | null =>
  DOCTOR_PHOTOS[fullName] ?? apiPhoto ?? null;

const svg = (body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 100'>${body}</svg>`)}")`;
const line = "stroke='#b9c6d3' stroke-width='1.5'";

/** Stand-in equipment drawings (light studio-render look) used until the photo file exists. */
const FALLBACKS: Record<string, string> = {
  'X-ray': svg(
    `<rect x='14' y='8' width='7' height='82' rx='3' fill='#e4eaf0' ${line}/><rect x='21' y='20' width='44' height='9' rx='4' fill='#f4f7fa' ${line}/>` +
      `<rect x='58' y='14' width='24' height='24' rx='5' fill='#fff' ${line}/><circle cx='70' cy='26' r='6' fill='#cfe0ee'/>` +
      `<rect x='30' y='66' width='78' height='9' rx='4' fill='#f4f7fa' ${line}/><rect x='52' y='75' width='34' height='12' rx='3' fill='#dbe4ec'/>`,
  ),
  'CT scan': svg(
    `<rect x='26' y='12' width='58' height='66' rx='16' fill='#f6f8fb' ${line}/><circle cx='55' cy='45' r='22' fill='#dfe7ee' ${line}/>` +
      `<circle cx='55' cy='45' r='16' fill='#c3d1de'/><circle cx='55' cy='45' r='25' fill='none' stroke='#2baaec' stroke-width='2'/>` +
      `<rect x='44' y='60' width='72' height='8' rx='4' fill='#eef2f6' ${line}/><rect x='62' y='68' width='32' height='16' rx='3' fill='#d6dee6'/>`,
  ),
  MRI: svg(
    `<rect x='16' y='10' width='74' height='72' rx='26' fill='#f6f8fb' ${line}/><circle cx='53' cy='46' r='24' fill='#dfe7ee' ${line}/>` +
      `<circle cx='53' cy='46' r='18' fill='#c3d1de'/><circle cx='53' cy='46' r='27' fill='none' stroke='#25e6c8' stroke-width='2'/>` +
      `<rect x='42' y='62' width='74' height='8' rx='4' fill='#eef2f6' ${line}/><rect x='66' y='70' width='30' height='14' rx='3' fill='#d6dee6'/>`,
  ),
  Ultrasound: svg(
    `<rect x='28' y='8' width='56' height='38' rx='5' fill='#2b4a6b'/><rect x='33' y='13' width='46' height='28' rx='3' fill='#1d6f86'/>` +
      `<path d='M56 15 L40 40 L72 40 Z' fill='#25e6c8' opacity='.45'/><rect x='54' y='46' width='4' height='8' fill='#b9c6d3'/>` +
      `<rect x='32' y='54' width='48' height='28' rx='6' fill='#f6f8fb' ${line}/><rect x='38' y='60' width='36' height='4' rx='2' fill='#dbe4ec'/>` +
      `<circle cx='40' cy='89' r='5' fill='#8fa1b3'/><circle cx='72' cy='89' r='5' fill='#8fa1b3'/><path d='M84 62 q18 0 18 -18' fill='none' stroke='#8fa1b3' stroke-width='2.5'/><rect x='98' y='34' width='8' height='12' rx='3' fill='#2baaec'/>`,
  ),
};

/** CSS `background-image` value for a modality: its photo over the stand-in drawing. */
export const modalityBackground = (name: string): string => {
  const photo = MODALITY_IMAGES[name];
  const stand = FALLBACKS[name] ?? 'none';
  return photo ? `url('${photo}'), ${stand}` : stand;
};

/** CSS `background-image` value for the hero. */
export const HERO_BACKGROUND = `url('${HERO_IMAGE}')`;
