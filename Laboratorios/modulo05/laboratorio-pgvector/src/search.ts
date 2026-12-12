import "dotenv/config";
import { createMemorySearch } from "./memoria.js";
import { createPgSearch } from "./pgvector.js";
import type { Search } from "./tipos.js";

// ÚNICO sitio donde se elige el almacén. El resto del código pide un Search
// y no sabe cuál le ha tocado.
export async function createSearch(): Promise<Search> {
  const url = process.env.DATABASE_URL;
  return url ? createPgSearch(url) : createMemorySearch();
}
