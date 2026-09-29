/**
 * Brand identity for the public-facing surfaces (auth shell, support-letter
 * verification, favicon/PWA assets).
 *
 * The university and college names mirror the active row in the
 * `university_branding_configs` table. The seal is a static asset in
 * `client/public`, so it is referenced by path rather than by the
 * `logoFilePath` column.
 */
export const BRAND = {
  universityName: 'Wollo University',
  collegeName: 'KIOT',
  systemName: 'UIMMS',
  systemFullName: 'University Internship Management and Monitoring System',
  systemShortName: 'Internship Management and Monitoring System',
  logo: '/logo.png',
  /** Base of the public verification links printed on support letters. */
  verifyPath: '/verify',
};

/** e.g. "Wollo University · KIOT" */
export const brandOrgLine = [BRAND.universityName, BRAND.collegeName].filter(Boolean).join(' · ');

/** e.g. "Wollo University KIOT — UIMMS" for document titles. */
export const brandTitle = `${brandOrgLine} — ${BRAND.systemName}`;
