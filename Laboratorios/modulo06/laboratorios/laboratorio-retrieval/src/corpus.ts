// Corpus inventado de la tienda de bicicletas "Ciclos Brisa".
// Es ficticio a propósito: el modelo no sabe nada de ella, así que cualquier
// dato correcto que dé tiene que venir de estos documentos.
//
// Casos buscados a propósito:
//  - Códigos casi iguales: BK-220 / BK-225 (bicis), SKU-LUZ310 / SKU-LUZ301 (faros),
//    CS-45 / CS-54 (cascos). Solo el código los distingue.
//  - Políticas con vocabulario formal (desistimiento, conformidad, reembolso...)
//    que la gente pregunta de forma coloquial ("¿puedo devolverlo?", "me llegó roto").
//  - Un tema repartido: "el producto llega roto" toca los documentos 14, 15, 16, 17 y 18.

export interface Documento {
  id: number;
  titulo: string;
  fecha: string; // AAAA-MM-DD
  texto: string;
}

// Texto que se convierte en embedding / se indexa para búsqueda léxica.
export function textoIndexable(d: Documento): string {
  return `${d.titulo}\n${d.texto}`;
}

export const corpus: Documento[] = [
  // ---------- Fichas de producto ----------
  {
    id: 1,
    titulo: "Ficha BK-220 · Brisa Urbana 7V talla M",
    fecha: "2026-02-10",
    texto:
      "Código BK-220. Bicicleta urbana Brisa Urbana 7V con cuadro de aluminio, cambio Shimano de 7 velocidades, guardabarros y portabultos trasero incluidos. Talla M, para alturas de 168 a 180 cm. Precio: 429 €, IVA incluido. Stock actual: 12 unidades en almacén central. Se entrega montada al 95 %: el cliente solo debe colocar el manillar y los pedales.",
  },
  {
    id: 2,
    titulo: "Ficha BK-225 · Brisa Urbana 7V talla L",
    fecha: "2026-02-10",
    texto:
      "Código BK-225. Es el mismo modelo Brisa Urbana 7V que la BK-220, pero en talla L, para alturas de 181 a 195 cm. Precio: 439 €, IVA incluido, porque el cuadro grande lleva más aluminio. Stock actual: 0 unidades; reposición prevista en 3 semanas. Se puede reservar con un pago de 50 € que se descuenta del precio final.",
  },
  {
    id: 3,
    titulo: "Ficha BK-310 · Brisa Montaña 21V",
    fecha: "2026-03-02",
    texto:
      "Código BK-310. Bicicleta de montaña Brisa Montaña 21V con horquilla de suspensión de 80 mm, frenos de disco mecánicos y ruedas de 27,5 pulgadas. Talla única ajustable M/L. Precio: 549 €, IVA incluido. Stock actual: 7 unidades. No incluye pedales, que se venden aparte con el código PD-12.",
  },
  {
    id: 4,
    titulo: "Ficha EB-500 · Brisa Eléctrica Trek-E",
    fecha: "2026-03-20",
    texto:
      "Código EB-500. Bicicleta eléctrica con motor central de 250 W y batería extraíble de 418 Wh. Autonomía estimada de 60 km en modo eco. Peso: 23,5 kg. Precio: 1.290 €, IVA incluido. Stock actual: 5 unidades. La batería tiene una garantía distinta a la del resto de la bicicleta; consulta la política de garantía.",
  },
  {
    id: 5,
    titulo: "Ficha SKU-LUZ310 · Faro delantero 400 lúmenes",
    fecha: "2026-01-18",
    texto:
      "Código SKU-LUZ310. Faro delantero recargable por USB-C con 400 lúmenes y tres modos de luz (fijo, intermitente y ahorro). Resistente al agua IPX5. Autonomía de 6 horas en modo fijo. Precio: 24,90 €, IVA incluido. Stock actual: 40 unidades. Incluye soporte de manillar universal.",
  },
  {
    id: 6,
    titulo: "Ficha SKU-LUZ301 · Faro delantero 300 lúmenes",
    fecha: "2026-01-18",
    texto:
      "Código SKU-LUZ301. Faro delantero recargable por micro-USB con 300 lúmenes y dos modos de luz (fijo e intermitente). Resistente a salpicaduras IPX4. Autonomía de 4 horas en modo fijo. Precio: 19,90 €, IVA incluido. Stock actual: 3 unidades, modelo en liquidación sin reposición. Incluye soporte de manillar universal.",
  },
  {
    id: 7,
    titulo: "Ficha CS-45 · Casco urbano Nube",
    fecha: "2026-02-25",
    texto:
      "Código CS-45. Casco urbano Nube, 12 ventilaciones, ajuste rotativo y visera extraíble. Talla única de 54 a 60 cm. Homologado según la norma europea EN 1078. Precio: 39 €, IVA incluido. Stock actual: 22 unidades. Colores disponibles: blanco, grafito y verde salvia.",
  },
  {
    id: 8,
    titulo: "Ficha CS-54 · Casco de montaña Roca",
    fecha: "2026-02-25",
    texto:
      "Código CS-54. Casco de montaña Roca con 18 ventilaciones, visera fija y sistema de protección contra impactos multidirección. Tallas M (54-58 cm) y L (58-62 cm). Homologado según la norma europea EN 1078. Precio: 79 €, IVA incluido. Stock actual: 9 unidades en talla M y 4 en talla L.",
  },
  {
    id: 9,
    titulo: "Ficha CND-90 · Candado de cadena",
    fecha: "2026-01-30",
    texto:
      "Código CND-90. Candado de cadena de acero templado de 90 cm con funda textil y dos llaves. Nivel de seguridad 7 sobre 10 según nuestra escala interna. Precio: 34,50 €, IVA incluido. Stock actual: 18 unidades. No está cubierto por el seguro antirrobo del programa Brisa Protege si no se registra el número de serie grabado en la llave.",
  },
  {
    id: 10,
    titulo: "Ficha KR-08 · Kit de reparación de pinchazos",
    fecha: "2026-01-12",
    texto:
      "Código KR-08. Kit de reparación de pinchazos con 6 parches autoadhesivos, tres desmontables de nylon, lija y una mini bomba de mano de 120 psi. Precio: 9,95 €, IVA incluido. Stock actual: 65 unidades. Es un producto de consumo y no admite devolución una vez abierto el envase.",
  },

  // ---------- Políticas ----------
  {
    id: 11,
    titulo: "Política de desistimiento y devoluciones",
    fecha: "2026-01-05",
    texto:
      "El consumidor dispone de un plazo de 14 días naturales, contados desde la recepción del pedido, para ejercer su derecho de desistimiento sin necesidad de justificación. El producto deberá devolverse en su embalaje original, sin signos de uso y con todos sus accesorios. El consumidor asumirá los costes directos de devolución, salvo que el desistimiento se base en un defecto de origen o en un error de la tienda. La solicitud se tramita desde la cuenta del cliente o escribiendo a devoluciones@ciclosbrisa.example.",
  },
  {
    id: 12,
    titulo: "Productos excluidos del derecho de desistimiento",
    fecha: "2026-01-05",
    texto:
      "No admiten desistimiento: los productos de consumo precintados que hayan sido abiertos (kits de reparación, lubricantes, cámaras de aire), los artículos de higiene como cascos con las almohadillas ya usadas, y las bicicletas configuradas o ensambladas a medida del cliente. Tampoco se aceptan devoluciones de productos que presenten daños causados por un uso o montaje incorrectos tras la entrega.",
  },
  {
    id: 13,
    titulo: "Política de garantía legal y comercial",
    fecha: "2026-01-05",
    texto:
      "Todos los productos cuentan con una garantía legal de 3 años desde la entrega frente a faltas de conformidad que ya existieran en ese momento. Adicionalmente, Ciclos Brisa ofrece una garantía comercial de 5 años sobre los cuadros de aluminio y de 2 años sobre las baterías de las bicicletas eléctricas, con una capacidad mínima garantizada del 70 %. Quedan excluidos el desgaste normal (cubiertas, cadenas, zapatas de freno), los golpes, la falta de mantenimiento y las modificaciones no autorizadas.",
  },
  {
    id: 14,
    titulo: "Condiciones de envío y plazos de entrega",
    fecha: "2026-02-01",
    texto:
      "Los pedidos de la península se entregan en 2 a 4 días hábiles. Los envíos de bicicletas completas se realizan en caja de cartón reforzado con protectores en horquilla y cuadro. El envío es gratuito a partir de 60 € de compra; por debajo de ese importe cuesta 4,95 €. Las bicicletas tienen un recargo de 19 € de transporte especial, salvo la recogida en tienda, que es gratuita. Canarias, Baleares, Ceuta y Melilla tienen plazos y tarifas propios.",
  },
  {
    id: 15,
    titulo: "Recepción del pedido y reclamación por daños en el transporte",
    fecha: "2026-02-01",
    texto:
      "Al recibir el paquete, el cliente debe revisar el embalaje. Si presenta golpes, roturas o señales de manipulación, deberá anotarlo en el albarán del transportista o rechazar la entrega. Aunque no lo haya anotado, dispone de 48 horas desde la recepción para comunicar los daños de transporte escribiendo a incidencias@ciclosbrisa.example con fotografías del embalaje, de la etiqueta y del producto afectado. Pasadas esas 48 horas, la incidencia se tramitará como posible defecto cubierto por la garantía.",
  },
  {
    id: 16,
    titulo: "Procedimiento ante un defecto de origen o producto dañado",
    fecha: "2026-02-15",
    texto:
      "Se considera defecto de origen cualquier falta de conformidad presente en el producto en el momento de la entrega, incluidos los daños de transporte que no se hubieran comunicado a tiempo. Ante un defecto, el cliente puede elegir entre reparación o sustitución del artículo sin coste alguno. Si ninguna de las dos opciones es posible en un plazo razonable de 30 días, podrá optar por la reducción del precio o por la resolución del contrato con reembolso íntegro. El diagnóstico lo realiza el taller de Ciclos Brisa en un máximo de 5 días hábiles.",
  },
  {
    id: 17,
    titulo: "Reembolsos: plazos y medio de pago",
    fecha: "2026-01-05",
    texto:
      "Los reembolsos se efectúan en un máximo de 14 días naturales desde que recibimos el producto devuelto y verificamos su estado, o desde que se acepta la resolución del contrato por defecto. Se abonan por el mismo medio de pago utilizado en la compra. Si el desistimiento es voluntario, se reembolsa el precio del artículo y los gastos de envío estándar de ida, pero no el recargo de transporte especial de las bicicletas. En caso de defecto de origen, el reembolso incluye todos los gastos de envío y devolución.",
  },
  {
    id: 18,
    titulo: "Atención al cliente: canales y horario",
    fecha: "2026-01-05",
    texto:
      "Atendemos en el teléfono 900 555 014 y en el correo hola@ciclosbrisa.example de lunes a viernes de 9:00 a 19:00 y los sábados de 10:00 a 14:00. Para incidencias con un pedido, ten a mano el número de pedido y, si el producto está dañado, las fotografías. Las comunicaciones de daños de transporte deben ir a incidencias@ciclosbrisa.example y las solicitudes de devolución a devoluciones@ciclosbrisa.example.",
  },
  {
    id: 19,
    titulo: "Cancelación de pedidos antes del envío",
    fecha: "2026-02-20",
    texto:
      "Un pedido puede cancelarse sin coste mientras se encuentre en estado 'En preparación'. Una vez que pasa a 'Enviado' ya no es posible cancelarlo y deberá tramitarse como desistimiento tras la recepción. Los pedidos de bicicletas reservadas sin stock, como la BK-225, pueden cancelarse en cualquier momento antes de la reposición, y el pago de reserva se devuelve íntegro.",
  },

  // ---------- Servicios y otros ----------
  {
    id: 20,
    titulo: "Servicio de montaje y puesta a punto en taller",
    fecha: "2026-03-05",
    texto:
      "Ofrecemos montaje final y puesta a punto de bicicletas compradas en la tienda por 25 €. Incluye ajuste de frenos y cambios, presión de cubiertas y revisión de par de apriete. Las bicicletas montadas por un taller ajeno pierden la garantía comercial del cuadro si el daño se debe a un montaje incorrecto. El plazo habitual del taller es de 3 días hábiles.",
  },
  {
    id: 21,
    titulo: "Revisión anual y mantenimiento",
    fecha: "2026-03-05",
    texto:
      "La revisión anual cuesta 39 € e incluye limpieza de transmisión, ajuste de rodamientos, comprobación de frenos y diagnóstico de la batería en las bicicletas eléctricas. Para conservar la garantía comercial de la batería hay que pasar al menos una revisión cada 12 meses y conservar el justificante. Las piezas de desgaste se cobran aparte.",
  },
  {
    id: 22,
    titulo: "Programa Brisa Protege: seguro antirrobo",
    fecha: "2026-03-12",
    texto:
      "El programa Brisa Protege cubre el robo con violencia o con fuerza en el candado de la bicicleta durante 12 meses por 29 €. La indemnización máxima es el 80 % del precio de compra. Es imprescindible haber denunciado el robo en las 72 horas siguientes y registrar el número de serie de la llave del candado y el del cuadro. No cubre el hurto sin forzamiento ni el robo de accesorios sueltos.",
  },
  {
    id: 23,
    titulo: "Recogida en tienda y puntos de entrega",
    fecha: "2026-02-01",
    texto:
      "La recogida en la tienda de la calle Marea 14 es gratuita y está disponible 2 horas después de recibir el correo de confirmación. El pedido se guarda 7 días; pasado ese plazo se cancela y se reembolsa. Hay que presentar el DNI y el número de pedido. Para recoger una bicicleta se puede solicitar gratis el montaje final en el momento, sin recargo de taller.",
  },
  {
    id: 24,
    titulo: "Métodos de pago y financiación",
    fecha: "2026-01-20",
    texto:
      "Se aceptan tarjeta, transferencia y pago aplazado en 3, 6 o 12 cuotas sin intereses para compras superiores a 300 €. Las bicicletas eléctricas pueden financiarse hasta 24 meses con un 6,9 % de TAE. En caso de desistimiento o resolución del contrato, la financiación se cancela y los intereses abonados se reembolsan junto al capital.",
  },
  {
    id: 25,
    titulo: "Programa de puntos Brisa Club",
    fecha: "2026-03-15",
    texto:
      "Cada euro gastado suma 1 punto en Brisa Club. 100 puntos equivalen a 5 € de descuento en la siguiente compra. Los puntos caducan a los 12 meses. Si se devuelve un producto, los puntos obtenidos con esa compra se restan de la cuenta. Los productos en liquidación, como el faro SKU-LUZ301, no acumulan puntos.",
  },
  {
    id: 26,
    titulo: "Guía de tallas de bicicleta",
    fecha: "2026-02-10",
    texto:
      "Para elegir la talla se mide la altura del cliente. Talla S: 155 a 167 cm. Talla M: 168 a 180 cm. Talla L: 181 a 195 cm. Si el cliente está entre dos tallas, recomendamos la menor para uso urbano y la mayor para rutas largas. El cambio de talla por error en la elección se tramita como desistimiento voluntario y los gastos de devolución corren a cargo del cliente.",
  },
];
