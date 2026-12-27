export type CanonicalDocument = {
  id: string;
  source: string;
  title: string;
  text: string; // Markdown ya enmascarado y normalizado
  updatedAt: string; // ISO 8601
  allowedGroups: string[];
};
