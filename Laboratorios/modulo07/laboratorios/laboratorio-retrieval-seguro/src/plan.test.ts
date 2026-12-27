import { describe, expect, it } from "vitest";
import { planIngest } from "./plan.js";
import type { CanonicalDocument } from "./types.js";

const doc = (id: string, text: string, groups = ["empleados"]): CanonicalDocument => ({
  id, text, source: "wiki", title: id, updatedAt: "2026-01-01T00:00:00Z", allowedGroups: groups,
});

describe("planIngest", () => {
  it("ignora el duplicado y se queda con el primero", () => {
    const plan = planIngest([doc("a", "hola"), doc("b", "hola  ")]);
    expect(plan.documents.map((d) => d.id)).toEqual(["a"]);
    expect(plan.ignored).toEqual([{ id: "b", duplicateOf: "a" }]);
  });

  it.each([
    ["la copia restringida llega después", ["empleados"], ["directivos"]],
    ["la copia restringida llega antes", ["directivos"], ["empleados"]],
  ])("aplica el permiso más restrictivo: %s", (_name, first, second) => {
    const plan = planIngest([doc("a", "x", first), doc("b", "x", second)]);
    expect(plan.documents[0]!.allowedGroups).toEqual(["directivos"]);
    expect(plan.ignored[0]!.permissions?.applied).toEqual(["directivos"]);
  });
});
