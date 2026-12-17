import "dotenv/config";
import { Langfuse } from "langfuse";

// Lo mínimo que usamos de los clientes de Langfuse (traza, span y generación).
interface Observacion {
  span(body: Record<string, unknown>): Observacion;
  generation(body: Record<string, unknown>): Observacion;
  end(body?: Record<string, unknown>): unknown;
}

// Si no hay claves de Langfuse, el código funciona igual pero sin enviar trazas.
const lf =
  process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY
    ? new Langfuse({
        publicKey: process.env.LANGFUSE_PUBLIC_KEY,
        secretKey: process.env.LANGFUSE_SECRET_KEY,
        // Este SDK no lee LANGFUSE_HOST: hay que pasar la URL como baseUrl.
        baseUrl: process.env.LANGFUSE_HOST,
      })
    : null;

export interface Uso {
  input: number;
  output: number;
}

// Tokens acumulados de toda una ejecución (los comparten todas las fases).
class Contador {
  tokens = 0;
}

// Una fase del pipeline. Cada fase se registra en Langfuse como un span (o una
// generation si es una llamada a un modelo) con su input, output y duración.
export class Fase {
  private uso: Uso | null = null;

  private constructor(
    private readonly obs: Observacion | null,
    private readonly contador: Contador,
  ) {}

  // Fase que no registra nada: es el valor por defecto de las funciones de búsqueda.
  static nula(): Fase {
    return new Fase(null, new Contador());
  }

  static raiz(obs: Observacion | null, contador = new Contador()): Fase {
    return new Fase(obs, contador);
  }

  get tokens(): number {
    return this.contador.tokens;
  }

  // Una llamada a un modelo declara aquí sus tokens.
  usar(uso: Uso): void {
    this.uso = uso;
    this.contador.tokens += uso.input + uso.output;
  }

  // Ejecuta fn como una fase hija. Con `modelo` se registra como generation y
  // con los tokens que fn haya declarado con usar().
  async fase<T>(
    nombre: string,
    input: unknown,
    fn: (fase: Fase) => Promise<T>,
    opciones: { modelo?: string; salida?: (resultado: T) => unknown } = {},
  ): Promise<T> {
    const base = { name: nombre, input, startTime: new Date() };
    const obs = this.obs
      ? opciones.modelo
        ? this.obs.generation({ ...base, model: opciones.modelo })
        : this.obs.span(base)
      : null;
    const hija = new Fase(obs, this.contador);
    try {
      const resultado = await fn(hija);
      const salida = opciones.salida ? opciones.salida(resultado) : resultado;
      const usage = hija.uso
        ? {
            input: hija.uso.input,
            output: hija.uso.output,
            total: hija.uso.input + hija.uso.output,
            unit: "TOKENS",
          }
        : undefined;
      obs?.end({ output: salida, ...(usage ? { usage } : {}) });
      return resultado;
    } catch (error) {
      obs?.end({ level: "ERROR", statusMessage: String(error) });
      throw error;
    }
  }
}

export interface Traza {
  raiz: Fase;
  id: string | null;
  cerrar(salida: unknown): void;
}

// Abre una traza de Langfuse. El session_id agrupa varias trazas en una sesión.
export function abrirTraza(nombre: string, sessionId: string, input: unknown): Traza {
  const trace = lf?.trace({ name: nombre, sessionId, input }) ?? null;
  return {
    raiz: Fase.raiz(trace as unknown as Observacion | null),
    id: trace?.id ?? null,
    cerrar: (salida) => {
      trace?.update({ output: salida });
    },
  };
}

// Las trazas se envían en segundo plano: hay que vaciar la cola antes de salir.
export async function volcarTrazas(): Promise<void> {
  await lf?.flushAsync();
}
