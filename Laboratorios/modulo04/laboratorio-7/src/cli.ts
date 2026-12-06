export interface ArgumentosBusqueda {
  consulta: string;
  categoria?: string;
}

/** `buscar "consulta" [--categoria salud]` */
export function parsearArgumentos(argv: string[]): ArgumentosBusqueda {
  const palabras: string[] = [];
  let categoria: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--categoria") {
      categoria = argv[++i];
      if (!categoria) throw new Error("--categoria necesita un valor.");
    } else {
      palabras.push(arg);
    }
  }
  const consulta = palabras.join(" ").trim();
  if (!consulta) throw new Error('Uso: npm run buscar -- "consulta" [--categoria salud]');
  return categoria ? { consulta, categoria } : { consulta };
}
