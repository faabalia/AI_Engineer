import type { VersionPrompt } from "./agente.js";
import { PROMPTS_AGENTE } from "./agente.js";
import type { PreguntaEvaluacion } from "./preguntas.js";

function versionPrompt(valor: string | undefined): VersionPrompt {
  if (valor === undefined || !(valor in PROMPTS_AGENTE)) {
    throw new Error(`--prompt debe ser ${Object.keys(PROMPTS_AGENTE).join(" o ")} (recibido: ${valor ?? "nada"})`);
  }
  return valor as VersionPrompt;
}

export interface OpcionesScript {
  repeticiones: number;
  pausaMs: number;
  /** Ids de pregunta a lanzar; undefined = todas. */
  ids: string[] | undefined;
  salida: string;
  /** Versión del system prompt del agente. */
  prompt: VersionPrompt;
}

export function leerOpciones(argv: readonly string[], preguntas: readonly PreguntaEvaluacion[]): OpcionesScript {
  const opciones: OpcionesScript = { repeticiones: 3, pausaMs: 4000, ids: undefined, salida: "trazas.json", prompt: "v1" };
  const entero = (nombre: string, valor: string | undefined, minimo: number): number => {
    const n = Number(valor);
    if (valor === undefined || !Number.isInteger(n) || n < minimo) {
      throw new Error(`${nombre} necesita un número entero >= ${minimo} (recibido: ${valor ?? "nada"})`);
    }
    return n;
  };

  for (let i = 0; i < argv.length; i++) {
    const nombre = argv[i]!;
    const valor = argv[i + 1];
    switch (nombre) {
      case "--repeticiones":
        opciones.repeticiones = entero(nombre, valor, 1);
        break;
      case "--pausa":
        opciones.pausaMs = entero(nombre, valor, 0);
        break;
      case "--preguntas":
        opciones.ids = (valor ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        break;
      case "--salida":
        if (!valor) throw new Error("--salida necesita una ruta");
        opciones.salida = valor;
        break;
      case "--prompt":
        opciones.prompt = versionPrompt(valor);
        break;
      default:
        throw new Error(`Opción desconocida: ${nombre}`);
    }
    i++; // todas las opciones llevan un valor
  }

  if (opciones.ids) {
    const conocidas = new Set(preguntas.map((p) => p.id));
    const desconocidas = opciones.ids.filter((id) => !conocidas.has(id));
    if (opciones.ids.length === 0 || desconocidas.length > 0) {
      throw new Error(`--preguntas: ids no válidos (${desconocidas.join(", ") || "lista vacía"})`);
    }
  }
  return opciones;
}

export interface ArgumentosPreguntar {
  pregunta: string;
  /** Archivo donde se añaden las trazas. */
  salida: string;
  prompt: VersionPrompt;
}

/** Argumentos de `npm run preguntar`: la pregunta (todas las palabras sueltas) y `--salida ruta`. */
export function leerArgumentosPreguntar(argv: readonly string[]): ArgumentosPreguntar {
  const palabras: string[] = [];
  let salida = "trazas.json";
  let prompt: VersionPrompt = "v1";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--salida") {
      const ruta = argv[++i];
      if (!ruta || ruta.startsWith("--")) throw new Error("--salida necesita una ruta");
      salida = ruta;
    } else if (argv[i] === "--prompt") {
      prompt = versionPrompt(argv[++i]);
    } else {
      palabras.push(argv[i]!);
    }
  }
  const pregunta = palabras.join(" ").trim();
  if (!pregunta) throw new Error('Falta la pregunta. Uso: npm run preguntar -- "¿tu pregunta?" [--salida ruta.json]');
  return { pregunta, salida, prompt };
}
