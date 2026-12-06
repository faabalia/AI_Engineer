import "dotenv/config";
import { join } from "node:path";
import { abrirAlmacen, crearEmbeddings } from "../almacen.js";
import { Buscador } from "../buscador.js";
import { parsearArgumentos } from "../cli.js";
import { leerConfig } from "../config.js";
import { cargarIndice, categoriasDe } from "../corpus.js";
import { formatearResultados } from "../formato.js";

const { consulta, categoria } = parsearArgumentos(process.argv.slice(2));
const config = leerConfig(process.env);
const categorias = categoriasDe(await cargarIndice(join(import.meta.dirname, "../../datos")));
const buscador = new Buscador(abrirAlmacen(config, crearEmbeddings(config)), categorias);

const resultados = await buscador.buscar(consulta, categoria ? { categoria } : {});
console.log(formatearResultados(consulta, resultados, categoria));
