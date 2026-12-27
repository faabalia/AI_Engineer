import { fingerprint } from "./fingerprint.js";
import { mostRestrictive } from "./groups.js";
import { findNearDuplicates, type NearDuplicate } from "./similarity.js";
import type { CanonicalDocument } from "./types.js";

export type PlannedDocument = CanonicalDocument & { fingerprint: string };

export type Ignored = {
  id: string;
  duplicateOf: string;
  // Solo si las copias tenían permisos distintos.
  permissions?: { ofKept: string[]; ofIgnored: string[]; applied: string[] };
};

export type Plan = { documents: PlannedDocument[]; ignored: Ignored[]; nearDuplicates: NearDuplicate[] };

// Decide qué se guarda, sin tocar la base de datos. Gana la primera copia en el
// orden de fuentes.json, pero hereda el permiso más restrictivo de todas.
export function planIngest(documents: CanonicalDocument[]): Plan {
  const byFingerprint = new Map<string, PlannedDocument>();
  const ignored: Ignored[] = [];

  for (const document of documents) {
    const hash = fingerprint(document.text);
    const kept = byFingerprint.get(hash);
    if (!kept) {
      byFingerprint.set(hash, { ...document, fingerprint: hash });
      continue;
    }
    const entry: Ignored = { id: document.id, duplicateOf: kept.id };
    if ([...kept.allowedGroups].sort().join() !== [...document.allowedGroups].sort().join()) {
      const applied = mostRestrictive(kept.allowedGroups, document.allowedGroups);
      entry.permissions = { ofKept: kept.allowedGroups, ofIgnored: document.allowedGroups, applied };
      kept.allowedGroups = applied;
    }
    ignored.push(entry);
  }

  const unique = [...byFingerprint.values()];
  return { documents: unique, ignored, nearDuplicates: findNearDuplicates(unique) };
}
