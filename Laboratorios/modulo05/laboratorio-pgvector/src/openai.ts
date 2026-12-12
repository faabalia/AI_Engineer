import "dotenv/config";
import OpenAI from "openai";

// El cliente lee la clave y la URL base del .env (OPENAI_API_KEY, OPENAI_BASE_URL).
export const cliente = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

export const MODELO = process.env.MODELO ?? "fast";
export const MODELO_EMBEDDING = process.env.MODELO_EMBEDDING ?? "embed";

// Convierte una lista de textos en una lista de vectores (uno por texto).
// encoding_format: "float" es obligatorio: con el formato por defecto el
// servicio del curso devuelve vectores que no sirven.
export async function embeber(textos: string[]): Promise<number[][]> {
  const respuesta = await cliente.embeddings.create({
    model: MODELO_EMBEDDING,
    input: textos,
    encoding_format: "float",
  });
  return respuesta.data.map((d) => d.embedding);
}
