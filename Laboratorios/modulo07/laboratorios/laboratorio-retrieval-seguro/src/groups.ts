// Grupos conocidos, ordenados del más restringido al más abierto.
export const GROUPS = ["directivos", "empleados"] as const;

// Lo abierto que es un documento lo marca su grupo más amplio.
function openness(groups: string[]): number {
  return Math.max(...groups.map((group) => (GROUPS as readonly string[]).indexOf(group)));
}

// Entre los permisos de dos copias del mismo texto, los que dejan verlo a
// menos gente.
export function mostRestrictive(a: string[], b: string[]): string[] {
  return openness(b) < openness(a) ? b : a;
}

// Un grupo mal escrito o una lista vacía dejaría permisos sin sentido.
export function assertValidGroups(groups: string[] | undefined, id: string): void {
  const known = groups?.every((group) => (GROUPS as readonly string[]).includes(group));
  if (!groups?.length || !known) throw new Error(`allowedGroups no válidos en "${id}"`);
}
