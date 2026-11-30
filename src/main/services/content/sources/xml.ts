// FILE: src/main/services/content/sources/xml.ts
// Tiny helpers for Maven's maven-metadata.xml (no XML library needed).

/** Every <version>…</version> inside the document, in file order. */
export function mavenVersions(xml: string): string[] {
  const out: string[] = [];
  const re = /<version>\s*([^<\s]+)\s*<\/version>/g;
  for (let m = re.exec(xml); m !== null; m = re.exec(xml)) out.push(m[1] as string);
  return out;
}

/** The <release> (or <latest>) element, or null. */
export function mavenRelease(xml: string): string | null {
  const m = /<release>\s*([^<\s]+)\s*<\/release>/.exec(xml) ?? /<latest>\s*([^<\s]+)\s*<\/latest>/.exec(xml);
  return m ? (m[1] as string) : null;
}
