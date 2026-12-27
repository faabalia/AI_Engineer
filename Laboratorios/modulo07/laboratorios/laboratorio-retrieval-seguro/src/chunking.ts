export type Section = {
  section: string; // ruta de títulos, p. ej. "Bandas salariales > Revisión"
  text: string; // lo que se indexa: la ruta más el contenido
};

const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*$/;

// Un chunk por cada título que tenga contenido debajo. La ruta de títulos se
// repite dentro del texto para que el embedding y la búsqueda por palabras
// sepan de qué documento habla un fragmento como "se revisan cada enero".
// Un texto sin títulos (un ticket) sale como un único chunk.
export function splitByHeadings(markdown: string): Section[] {
  const sections: Section[] = [];
  const path: { level: number; title: string }[] = [];
  let lines: string[] = [];

  const closeSection = () => {
    const body = lines.join("\n").trim();
    lines = [];
    if (body === "") return;
    const section = path.map((heading) => heading.title).join(" > ");
    sections.push({ section, text: section ? `${section}\n\n${body}` : body });
  };

  for (const line of markdown.split("\n")) {
    const heading = HEADING.exec(line);
    if (!heading) {
      lines.push(line);
      continue;
    }
    closeSection();
    const level = heading[1]!.length;
    while (path.length > 0 && path.at(-1)!.level >= level) path.pop();
    path.push({ level, title: heading[2]! });
  }
  closeSection();
  return sections;
}
