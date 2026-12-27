import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { splitByHeadings } from "./chunking.js";

describe("splitByHeadings", () => {
  it("crea un chunk por sección con la ruta de títulos", () => {
    expect(splitByHeadings("# Doc\n\n## Uno\ntexto uno\n\n## Dos\ntexto dos\n")).toEqual([
      { section: "Doc > Uno", text: "Doc > Uno\n\ntexto uno" },
      { section: "Doc > Dos", text: "Doc > Dos\n\ntexto dos" },
    ]);
  });

  it("respeta la jerarquía al subir y bajar de nivel", () => {
    const sections = splitByHeadings("# A\n## B\n### C\nc\n## D\nd").map((s) => s.section);
    expect(sections).toEqual(["A > B > C", "A > D"]);
  });

  it("conserva el texto que hay bajo el título principal", () => {
    expect(splitByHeadings("# Doc\nintro\n## Uno\nuno").map((s) => s.section)).toEqual(["Doc", "Doc > Uno"]);
  });

  it("un texto sin títulos es un único chunk", () => {
    const ticket = "Ana: no puedo reservar\n\nSoporte: estás bloqueado, ver caso #4";
    expect(splitByHeadings(ticket)).toEqual([{ section: "", text: ticket }]);
  });

  it("un texto vacío o solo con títulos no genera chunks", () => {
    expect(splitByHeadings("")).toEqual([]);
    expect(splitByHeadings("# A\n\n## B\n")).toEqual([]);
  });

  it("en las fuentes sale un chunk por cada ##, sin perder ninguno", () => {
    for (const dir of ["fuentes/wiki", "fuentes/drive"]) {
      for (const file of readdirSync(dir)) {
        const markdown = readFileSync(`${dir}/${file}`, "utf8");
        expect(splitByHeadings(markdown), file).toHaveLength(markdown.match(/^## /gm)!.length);
      }
    }
  });
});
