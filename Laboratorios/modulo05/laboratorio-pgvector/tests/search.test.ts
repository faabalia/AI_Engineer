import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Sustituimos los dos almacenes por marcadores: solo nos interesa CUÁL elige
// createSearch, no cómo busca cada uno.
const buscadorMemoria = vi.fn(async () => []);
const buscadorPg = vi.fn(async () => []);

vi.mock("../src/memoria.js", () => ({
  createMemorySearch: vi.fn(async () => buscadorMemoria),
}));
vi.mock("../src/pgvector.js", () => ({
  createPgSearch: vi.fn(() => buscadorPg),
}));

import { createMemorySearch } from "../src/memoria.js";
import { createPgSearch } from "../src/pgvector.js";
import { createSearch } from "../src/search.js";

describe("createSearch", () => {
  const original = process.env.DATABASE_URL;

  beforeEach(() => {
    vi.mocked(createMemorySearch).mockClear();
    vi.mocked(createPgSearch).mockClear();
  });

  afterEach(() => {
    // Restauramos el entorno para no afectar a otros tests.
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
  });

  it("con DATABASE_URL devuelve el buscador de pgvector", async () => {
    process.env.DATABASE_URL = "postgresql://usuario:clave@host:1234/bd";
    const search = await createSearch();
    expect(search).toBe(buscadorPg);
    expect(createPgSearch).toHaveBeenCalledExactlyOnceWith("postgresql://usuario:clave@host:1234/bd");
    expect(createMemorySearch).not.toHaveBeenCalled();
  });

  it("sin DATABASE_URL devuelve el buscador en memoria", async () => {
    delete process.env.DATABASE_URL;
    const search = await createSearch();
    expect(search).toBe(buscadorMemoria);
    expect(createMemorySearch).toHaveBeenCalledOnce();
    expect(createPgSearch).not.toHaveBeenCalled();
  });

  it("con DATABASE_URL vacía también usa memoria", async () => {
    process.env.DATABASE_URL = "";
    const search = await createSearch();
    expect(search).toBe(buscadorMemoria);
    expect(createPgSearch).not.toHaveBeenCalled();
  });
});
