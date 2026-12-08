export interface Documento {
  id: string;
  titulo: string;
  fuente: string;
  /** Fecha de publicación en formato ISO (yyyy-mm-dd). */
  fecha: string;
  texto: string;
}

/**
 * Corpus inventado de "Cafetera Norte", una tienda online de cafeteras de especialidad.
 * Un documento = un chunk.
 *
 * Diseñado a propósito con:
 *  - Cadena de tres documentos: catalogo -> garantia-componentes -> proveedores.
 *    (Norte Dúo -> bomba Hidrovelo -> 36 meses de garantía -> fabrica en Zaragoza)
 *  - Documento formal: desistimiento (vocabulario jurídico) frente a preguntas coloquiales
 *    como "¿me devolvéis el dinero?".
 */
export const corpus: readonly Documento[] = [
  {
    id: "catalogo",
    titulo: "Catálogo de cafeteras 2026",
    fuente: "catalogo/cafeteras-2026.pdf",
    fecha: "2026-01-15",
    texto:
      "Cafetera Norte comercializa tres modelos propios. La Norte Uno (149 €) es una cafetera de émbolo manual con caldera de acero fabricada por Termia. La Norte Dúo (329 €) es una espresso semiautomática cuya bomba de presión es de Hidrovelo. La Norte Trío (589 €) es una superautomática con molinillo cónico integrado de Molira y bomba de Hidrovelo. Todos los modelos se entregan con filtro y manual de uso en castellano.",
  },
  {
    id: "garantia-componentes",
    titulo: "Garantía de componentes",
    fuente: "legal/garantia-componentes.pdf",
    fecha: "2026-02-03",
    texto:
      "Cada pieza clave de nuestras cafeteras tiene su propia garantía, que cuenta desde la fecha de entrega. Las bombas de Hidrovelo están cubiertas durante 36 meses. Las calderas de Termia, durante 24 meses. Los molinillos de Molira, durante 12 meses. La garantía cubre defectos de fabricación y no cubre el desgaste por falta de descalcificación ni los golpes.",
  },
  {
    id: "proveedores",
    titulo: "Nuestros proveedores",
    fuente: "empresa/proveedores.md",
    fecha: "2026-02-20",
    texto:
      "Trabajamos con tres fabricantes europeos. Hidrovelo, que suministra las bombas de presión, fabrica en Zaragoza. Termia, especialista en calderas de acero, tiene su planta en Valencia. Molira, que produce los molinillos cónicos, fabrica en Turín. Revisamos las auditorías de calidad de los tres proveedores una vez al año.",
  },
  {
    id: "desistimiento",
    titulo: "Política de desistimiento y reembolso",
    fuente: "legal/desistimiento.pdf",
    fecha: "2026-01-10",
    texto:
      "El consumidor dispone de un plazo de catorce días naturales, contados desde la recepción del bien, para ejercer el derecho de desistimiento sin necesidad de justificación. Comunicado el desistimiento, el bien deberá restituirse en su embalaje original y sin indicios de uso. Verificado su estado, Cafetera Norte procederá al reembolso íntegro del importe abonado, mediante el mismo medio de pago empleado en la compra, en un plazo máximo de catorce días.",
  },
  {
    id: "envios",
    titulo: "Envíos y plazos de entrega",
    fuente: "web/envios.md",
    fecha: "2026-03-01",
    texto:
      "Enviamos a toda la península en 48-72 horas laborables. Los pedidos superiores a 60 € tienen envío gratuito; por debajo de esa cantidad, el envío cuesta 4,90 €. A Baleares el plazo es de 5 días laborables y el coste fijo es de 9,90 €. No realizamos envíos a Canarias, Ceuta ni Melilla por el momento.",
  },
  {
    id: "cafe-en-grano",
    titulo: "Cafés en grano de temporada",
    fuente: "catalogo/cafes-temporada.pdf",
    fecha: "2026-04-05",
    texto:
      "Este trimestre ofrecemos tres cafés de especialidad en bolsas de 250 g. El Sierra Alta (Colombia, tueste medio, notas de caramelo) cuesta 9,50 €. El Bruma Etíope (Etiopía, tueste claro, notas florales y cítricas) cuesta 11,90 €. El Noche Oscura (mezcla de Brasil y Uganda, tueste oscuro, notas de cacao) cuesta 8,90 €. Todos se tuestan la semana del envío.",
  },
  {
    id: "mantenimiento",
    titulo: "Guía de descalcificación y mantenimiento",
    fuente: "web/mantenimiento.md",
    fecha: "2026-03-18",
    texto:
      "Recomendamos descalcificar la cafetera cada dos meses si el agua de tu zona es dura, y cada cuatro meses si es blanda. Usa el descalcificador líquido de Cafetera Norte (6,50 € el frasco) y aclara el circuito con dos depósitos de agua limpia. El filtro de agua se cambia cada tres meses. No descalcificar a tiempo es la causa más habitual de averías en la bomba.",
  },
  {
    id: "servicio-tecnico",
    titulo: "Servicio técnico y reparaciones",
    fuente: "web/servicio-tecnico.md",
    fecha: "2026-03-25",
    texto:
      "Nuestro taller está en Bilbao y atiende de lunes a viernes, de 9:00 a 18:00. Para abrir una incidencia escribe a soporte@cafeteranorte.example o llama al 944 000 123. Dentro de garantía, la reparación y el envío de ida y vuelta son gratuitos. Fuera de garantía, el presupuesto es gratuito y solo se cobra si decides reparar; el plazo habitual es de siete días laborables.",
  },
  {
    id: "tienda-fisica",
    titulo: "Tienda física y horarios",
    fuente: "empresa/tienda-fisica.md",
    fecha: "2026-02-12",
    texto:
      "Además de la tienda online, tenemos un showroom en la calle Gran Vía 28 de Bilbao, donde puedes probar las tres cafeteras antes de comprarlas. Abre de martes a sábado, de 10:00 a 14:00 y de 17:00 a 20:00. Los domingos y lunes permanece cerrado. Los sábados por la mañana ofrecemos catas gratuitas de los cafés de temporada.",
  },
  {
    id: "suscripcion",
    titulo: "Suscripción mensual de café",
    fuente: "web/suscripcion.md",
    fecha: "2026-04-20",
    texto:
      "Con la suscripción recibes cada mes una bolsa de 250 g del café que elijas por 8,50 €, con envío incluido. Puedes cambiar de café o saltarte un mes desde tu cuenta antes del día 25. La suscripción se cancela en cualquier momento sin penalización, y el último cobro es el del mes en curso. La suscripción solo está disponible para clientes con envío a la península.",
  },
];
