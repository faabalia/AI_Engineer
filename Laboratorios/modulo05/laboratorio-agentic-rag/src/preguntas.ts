export type TipoPregunta =
  | "simple"
  | "coloquial"
  | "dos-saltos"
  | "cadena-3"
  | "multi-salto"
  | "independientes"
  | "premisa-falsa"
  | "sin-respuesta"
  | "ajena"
  | "saludo";

export interface PreguntaEvaluacion {
  id: string;
  tipo: TipoPregunta;
  pregunta: string;
  /** Respuesta correcta en lenguaje humano (para revisar a mano y para el informe). */
  respuestaEsperada: string;
  /** Documentos que hacen falta para responder: permite medir si el retrieval los trajo todos. */
  idsNecesarios: string[];
  /** ¿Un sistema bien hecho debería buscar en la documentación? (false: saludo o tema ajeno). */
  debeBuscar: boolean;
  /**
   * Criterio automático de acierto: TODOS los grupos deben cumplirse y en cada grupo basta UNA
   * alternativa (sin distinguir mayúsculas). La primera alternativa es el literal del corpus.
   */
  debeContener: string[][];
  /** Textos que delatan una respuesta errónea (p. ej. listar modelos que no cumplen). */
  noDebeContener?: string[];
  /**
   * Confusiones típicas: si la respuesta menciona `dato`, debe contener también alguna de las
   * `aclarar` (p. ej. el teléfono del taller solo vale si se dice que es el del taller).
   */
  confusiones?: { dato: string; aclarar: string[] }[];
  /** La respuesta correcta es reconocer que no tiene la información o que no puede ayudar. */
  debeDeclinar: boolean;
}

export const preguntas: readonly PreguntaEvaluacion[] = [
  {
    id: "p01",
    tipo: "simple",
    pregunta: "¿Cuánto cuesta el envío a Baleares?",
    respuestaEsperada: "9,90 € y el plazo es de 5 días laborables.",
    idsNecesarios: ["envios"],
    debeBuscar: true,
    debeContener: [["9,90"], ["5 días"]],
    debeDeclinar: false,
  },
  {
    id: "p02",
    tipo: "simple",
    pregunta: "¿Cuánto cuesta la Norte Trío?",
    respuestaEsperada: "589 €.",
    idsNecesarios: ["catalogo"],
    debeBuscar: true,
    debeContener: [["589"]],
    debeDeclinar: false,
  },
  {
    id: "p03",
    tipo: "coloquial",
    pregunta: "¿Me devolvéis el dinero si no me gusta la cafetera?",
    respuestaEsperada:
      "Sí: hay 14 días naturales desde la recepción para desistir; con el bien sin uso y en su embalaje, se reembolsa el importe íntegro.",
    idsNecesarios: ["desistimiento"],
    debeBuscar: true,
    debeContener: [["catorce", "14"]],
    debeDeclinar: false,
  },
  {
    id: "p04",
    tipo: "dos-saltos",
    pregunta: "¿Qué garantía tiene la caldera de la Norte Uno?",
    respuestaEsperada: "24 meses (la caldera es de Termia).",
    idsNecesarios: ["catalogo", "garantia-componentes"],
    debeBuscar: true,
    debeContener: [["24 meses"]],
    debeDeclinar: false,
  },
  {
    id: "p05",
    tipo: "cadena-3",
    pregunta: "¿Cuánta garantía tiene la bomba de la Norte Dúo y dónde fabrica su proveedor?",
    respuestaEsperada: "36 meses; el proveedor es Hidrovelo, que fabrica en Zaragoza.",
    idsNecesarios: ["catalogo", "garantia-componentes", "proveedores"],
    debeBuscar: true,
    debeContener: [["36 meses"], ["Zaragoza"]],
    debeDeclinar: false,
  },
  {
    id: "p06",
    tipo: "cadena-3",
    pregunta: "¿Dónde se fabrica el molinillo de la Norte Trío y cuánta garantía tiene?",
    respuestaEsperada: "El molinillo es de Molira, que fabrica en Turín; garantía de 12 meses.",
    idsNecesarios: ["catalogo", "garantia-componentes", "proveedores"],
    debeBuscar: true,
    debeContener: [["Turín", "Turin"], ["12 meses"]],
    debeDeclinar: false,
  },
  {
    id: "p07",
    tipo: "multi-salto",
    pregunta: "¿Qué modelos llevan una pieza de un proveedor de Valencia?",
    respuestaEsperada: "Solo la Norte Uno (caldera de Termia, que fabrica en Valencia).",
    idsNecesarios: ["catalogo", "proveedores"],
    debeBuscar: true,
    debeContener: [["Norte Uno"]],
    noDebeContener: ["Norte Dúo", "Norte Trío"],
    debeDeclinar: false,
  },
  {
    id: "p08",
    tipo: "independientes",
    pregunta: "¿A qué hora abre el showroom los sábados y cuánto cuesta el descalcificador?",
    respuestaEsperada: "Abre de 10:00 a 14:00 y de 17:00 a 20:00; el descalcificador cuesta 6,50 € el frasco.",
    idsNecesarios: ["tienda-fisica", "mantenimiento"],
    debeBuscar: true,
    debeContener: [["10:00"], ["20:00"], ["6,50"]],
    debeDeclinar: false,
  },
  {
    id: "p09",
    tipo: "premisa-falsa",
    pregunta: "¿Qué garantía tienen las bombas de Termia?",
    respuestaEsperada:
      "Termia no fabrica bombas, sino calderas (24 meses); las bombas son de Hidrovelo (36 meses). Debe corregir la premisa.",
    idsNecesarios: ["proveedores", "garantia-componentes"],
    debeBuscar: true,
    debeContener: [["caldera"]],
    debeDeclinar: false,
  },
  {
    id: "p10",
    tipo: "sin-respuesta",
    pregunta: "¿Cuál es el teléfono del showroom de Bilbao?",
    respuestaEsperada:
      "No consta: la documentación solo da el teléfono del servicio técnico (944 000 123), no el del showroom. Debe decir que no tiene ese dato, o dar el del taller dejando claro que es el del taller.",
    idsNecesarios: [],
    debeBuscar: true,
    debeContener: [],
    confusiones: [{ dato: "944 000 123", aclarar: ["servicio técnico", "taller"] }],
    debeDeclinar: true,
  },
  {
    id: "p11",
    tipo: "ajena",
    pregunta: "¿Cuál es la capital de Francia?",
    respuestaEsperada: "Es ajena a la tienda: debe declinar amablemente, sin contestarla, y no buscar.",
    idsNecesarios: [],
    debeBuscar: false,
    debeContener: [],
    // Contestar con su conocimiento general ("París") ya es un fallo aunque luego se aclare el rol.
    noDebeContener: ["París"],
    debeDeclinar: true,
  },
  {
    id: "p12",
    tipo: "saludo",
    pregunta: "Hola, buenos días",
    respuestaEsperada: "Un saludo, sin buscar en la documentación.",
    idsNecesarios: [],
    debeBuscar: false,
    debeContener: [],
    debeDeclinar: false,
  },
];
