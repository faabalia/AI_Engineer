// Corpus inventado del gimnasio "Fibra Norte".
// Es ficticio a propósito: el modelo no sabe nada de él, así que cualquier
// dato correcto que dé tiene que venir de estos documentos.

export interface Documento {
  id: number;
  titulo: string;
  fuente: string;
  fecha: string; // AAAA-MM-DD
  texto: string;
}

// Texto que se convierte en embedding. Lo usan TODOS los almacenes, para que
// memoria y pgvector indexen exactamente lo mismo.
export function textoIndexable(d: Documento): string {
  return `${d.titulo}\n${d.texto}`;
}

export const corpus: Documento[] = [
  {
    id: 1,
    titulo: "Política de cancelación y bajas (versión 2024)",
    fuente: "Reglamento interno",
    fecha: "2024-03-01",
    texto:
      "Para darse de baja en Fibra Norte, el socio debe comunicarlo por escrito en la recepción del gimnasio con un preaviso mínimo de 30 días. La baja se hace efectiva el último día del mes siguiente a la fecha del aviso, y hasta entonces se seguirá cobrando la cuota con normalidad. No se admiten bajas por teléfono ni por correo electrónico.\n\n" +
      "Todas las altas incluyen una permanencia mínima de 12 meses. Quien cause baja antes de cumplir ese plazo deberá abonar una penalización de 50 €, que se cargará en la misma cuenta donde se domicilian las cuotas.",
  },
  {
    id: 2,
    titulo: "Política de cancelación y bajas (versión 2026)",
    fuente: "Reglamento interno",
    fecha: "2026-01-15",
    texto:
      "A partir del 15 de enero de 2026, las altas en Fibra Norte no tienen permanencia. El socio puede darse de baja en cualquier momento, desde la aplicación del gimnasio o en la recepción, con un preaviso de 7 días. No se aplica ninguna penalización por baja.\n\n" +
      "La cuota deja de cobrarse a partir de la fecha efectiva de la baja. La cuota del mes en curso ya abonada no se prorratea. Esta política sustituye a cualquier versión anterior.",
  },
  {
    id: 3,
    titulo: "Procedimiento de desistimiento y reintegro de cuotas",
    fuente: "Condiciones generales de contratación",
    fecha: "2025-06-10",
    texto:
      "El contratante podrá ejercer su derecho de desistimiento dentro de los 14 días naturales siguientes a la fecha de formalización del alta, mediante solicitud escrita dirigida a la administración del centro. Admitido el desistimiento, se procederá al reintegro de los importes abonados por transferencia bancaria en un plazo máximo de 10 días hábiles.\n\n" +
      "Del importe objeto de reintegro se deducirá la parte proporcional de los servicios efectivamente disfrutados durante el periodo. El importe de la matrícula se considera un cargo no reintegrable, salvo error imputable al centro.",
  },
  {
    id: 4,
    titulo: "Horarios de apertura",
    fuente: "Web de Fibra Norte",
    fecha: "2026-01-15",
    texto:
      "Fibra Norte abre de lunes a viernes de 6:30 a 23:00, los sábados de 8:00 a 21:00 y los domingos y festivos de 9:00 a 14:00.\n\n" +
      "Los días 24 y 31 de diciembre el gimnasio cierra a las 15:00. El 25 de diciembre y el 1 de enero permanece cerrado.",
  },
  {
    id: 5,
    titulo: "Tarifas y cuotas mensuales",
    fuente: "Tarifario 2026",
    fecha: "2026-01-15",
    texto:
      "La matrícula cuesta 30 € y se paga una sola vez al darse de alta. Hay dos planes: el plan Básico cuesta 29,90 € al mes e incluye el acceso a la sala de fitness y a los vestuarios; el plan Plus cuesta 39,90 € al mes e incluye, además, todas las clases dirigidas.\n\n" +
      "Los estudiantes con carné vigente tienen un 10 % de descuento en la cuota mensual de cualquiera de los dos planes. El descuento no se aplica a la matrícula.",
  },
  {
    id: 6,
    titulo: "Clases dirigidas",
    fuente: "Web de Fibra Norte",
    fecha: "2026-02-01",
    texto:
      "Las clases dirigidas están incluidas en el plan Plus. El yoga se imparte los martes y jueves a las 19:00, con un aforo de 15 personas. El spinning se imparte los lunes, miércoles y viernes a las 18:30 y a las 20:00, con un aforo de 20 personas. El entrenamiento funcional es los sábados a las 10:00.\n\n" +
      "Las plazas se reservan desde la aplicación hasta una hora antes del comienzo de la clase. Si no puedes asistir, cancela la reserva para liberar la plaza a otro socio.",
  },
  {
    id: 7,
    titulo: "Taquillas y objetos personales",
    fuente: "Normas del vestuario",
    fecha: "2025-09-05",
    texto:
      "Las taquillas de uso diario son gratuitas, pero cada socio debe traer su propio candado y vaciar la taquilla antes del cierre: los candados que queden puestos al terminar el día serán cortados por el personal. También se pueden alquilar taquillas fijas por 8 € al mes.\n\n" +
      "Los objetos olvidados se guardan en recepción durante 15 días. Fibra Norte no se hace responsable de la pérdida o el robo de objetos personales dejados fuera de las taquillas.",
  },
  {
    id: 8,
    titulo: "Normas de uso de las instalaciones",
    fuente: "Reglamento interno",
    fecha: "2025-09-05",
    texto:
      "Es obligatorio usar toalla en las máquinas y bancos de la sala de fitness, y llevar calzado deportivo limpio que se use solo en interior. Las duchas están disponibles durante todo el horario de apertura. Está prohibido grabar o hacer fotografías en los vestuarios.\n\n" +
      "El acceso está permitido a mayores de 16 años. Los menores de 14 y 15 años pueden entrenar solo con autorización firmada de su padre, madre o tutor.",
  },
  {
    id: 9,
    titulo: "Congelación temporal de la cuota",
    fuente: "Reglamento interno",
    fecha: "2026-01-15",
    texto:
      "El socio puede congelar su cuota hasta un máximo de 2 meses por año natural en caso de lesión, con parte médico, o por viaje de larga duración. Durante la congelación se mantiene la plaza y se cobra una cuota reducida de 5 € al mes.\n\n" +
      "La solicitud se hace en recepción o desde la aplicación, con al menos 5 días de antelación al comienzo del periodo de congelación.",
  },
  {
    id: 10,
    titulo: "Pases de invitado",
    fuente: "Web de Fibra Norte",
    fecha: "2025-11-12",
    texto:
      "Los socios del plan Plus pueden traer hasta 2 invitados al mes sin coste. Quien no sea socio puede comprar un pase de un día por 6 €. Todos los invitados deben ser mayores de 16 años y presentar su DNI en recepción.\n\n" +
      "El socio que trae a un invitado es responsable de que este cumpla las normas de uso de las instalaciones durante toda su visita.",
  },
];
