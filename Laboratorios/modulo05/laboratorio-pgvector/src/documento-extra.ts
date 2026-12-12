// Documento que NO está en el corpus. Lo añadiremos durante el laboratorio
// para comprobar que, antes de indexarlo, el sistema no sabe responder
// "¿hay escalada?" y, después, sí.

import type { Documento } from "./corpus.js";

export const documentoExtra: Documento = {
  id: 11,
  titulo: "Nueva sala de escalada (boulder)",
  fuente: "Comunicado a socios",
  fecha: "2026-11-20",
  texto:
    "Desde el 2 de diciembre de 2026, Fibra Norte cuenta con una sala de escalada de tipo boulder de 120 metros cuadrados. Está abierta de lunes a viernes de 17:00 a 22:00 y es gratuita para los socios del plan Plus. Los socios del plan Básico pueden usarla con un suplemento de 9 € al mes.\n\n" +
    "El alquiler de zapatillas de escalada cuesta 2 € por sesión. Los sábados a las 12:00 hay una clase de iniciación, con reserva previa desde la aplicación.",
};
