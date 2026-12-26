// Genera los PDFs de ejemplo y el fichero trampa de la carpeta fuentes/.
// No forma parte del pipeline: solo crea los datos de entrada del laboratorio.
// Uso: npm run generar-fuentes
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";

type Section = { heading: string; paragraphs?: string[]; bullets?: string[] };
type PdfContent = { file: string; title: string; sections: Section[] };

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pdfDir = join(root, "fuentes", "pdf");

const pdfs: PdfContent[] = [
  {
    file: "politica-privacidad.pdf",
    title: "Política de privacidad y protección de datos",
    sections: [
      {
        heading: "1. Objeto",
        paragraphs: [
          "Esta política regula cómo la Clínica Veterinaria Huellas trata los datos personales de sus clientes y los datos clínicos de sus pacientes.",
          "Se aplica a todo el personal, incluidos los becarios y el servicio de guardia.",
        ],
      },
      {
        heading: "2. Datos que se recogen",
        paragraphs: ["Solo se recogen los datos necesarios para prestar el servicio:"],
        bullets: [
          "Nombre, teléfono y correo del titular de la mascota.",
          "Número de microchip, especie, raza y fecha de nacimiento del animal.",
          "Historial clínico, vacunas y tratamientos.",
        ],
      },
      {
        heading: "3. Conservación",
        paragraphs: [
          "Los historiales clínicos se conservan durante diez años desde la última visita. Los datos de contacto se eliminan a petición del titular, salvo obligación legal de conservarlos.",
        ],
      },
      {
        heading: "4. Derechos del titular",
        paragraphs: [
          "El titular puede pedir acceso, rectificación o supresión de sus datos escribiendo a privacidad@huellas.example. La clínica responde en un máximo de treinta días.",
        ],
      },
    ],
  },
  {
    file: "manual-urgencias.pdf",
    title: "Manual de urgencias veterinarias",
    sections: [
      {
        heading: "1. Clasificación de la urgencia",
        paragraphs: [
          "Al llegar un paciente, el auxiliar de recepción avisa al veterinario de guardia y asigna un nivel de urgencia.",
        ],
        bullets: [
          "Nivel rojo: atención inmediata (atropello, convulsiones, dificultad respiratoria).",
          "Nivel naranja: atención en menos de treinta minutos (vómitos persistentes, heridas profundas).",
          "Nivel verde: atención por orden de llegada (cojera leve, picores).",
        ],
      },
      {
        heading: "2. Intoxicaciones",
        paragraphs: [
          "Ante una sospecha de intoxicación se pregunta al titular qué ha ingerido el animal, cuánto y cuándo. No se induce el vómito sin indicación del veterinario.",
          "Los productos más frecuentes son chocolate, uvas, raticidas y medicamentos humanos.",
        ],
      },
      {
        heading: "3. Golpe de calor",
        paragraphs: [
          "Se traslada al animal a una zona fresca y se le moja con agua tibia, nunca helada. Se mide la temperatura rectal cada cinco minutos hasta que baje de 39,5 grados.",
        ],
      },
      {
        heading: "4. Contacto fuera de horario",
        paragraphs: [
          "El teléfono de guardia es el mismo que el de la clínica. La llamada se desvía automáticamente al veterinario de turno.",
        ],
      },
    ],
  },
  {
    file: "politica-retribucion-guardias.pdf",
    title: "Política de retribución de guardias",
    sections: [
      {
        heading: "1. Ámbito",
        paragraphs: [
          "Documento reservado a la dirección. Define cómo se compensan las guardias nocturnas y de fin de semana del equipo veterinario.",
        ],
      },
      {
        heading: "2. Tarifas por guardia",
        bullets: [
          "Guardia nocturna entre semana: 90 euros brutos.",
          "Guardia de sábado o domingo: 140 euros brutos.",
          "Guardia en festivo: 180 euros brutos.",
        ],
      },
      {
        heading: "3. Intervenciones durante la guardia",
        paragraphs: [
          "Cada intervención urgente se compensa con una hora de descanso, que debe disfrutarse en los treinta días siguientes. Si no es posible, se abona como hora extra.",
        ],
      },
      {
        heading: "4. Revisión",
        paragraphs: ["La dirección revisa estas tarifas cada mes de enero según el IPC."],
      },
    ],
  },
];

function writePdf(content: PdfContent): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 60 });
    const out = createWriteStream(join(pdfDir, content.file));
    out.on("finish", resolve);
    out.on("error", reject);
    doc.pipe(out);

    doc.font("Helvetica-Bold").fontSize(22).text(content.title).moveDown(1);
    for (const section of content.sections) {
      doc.font("Helvetica-Bold").fontSize(15).text(section.heading).moveDown(0.4);
      doc.font("Helvetica").fontSize(11);
      for (const p of section.paragraphs ?? []) doc.text(p, { align: "left" }).moveDown(0.5);
      for (const b of section.bullets ?? []) doc.text(`•  ${b}`, { indent: 10 }).moveDown(0.2);
      doc.moveDown(0.8);
    }
    doc.end();
  });
}

mkdirSync(pdfDir, { recursive: true });
for (const pdf of pdfs) await writePdf(pdf);

// El fichero trampa: texto plano con extensión .pdf. Empieza por "Calendario",
// no por "%PDF-", así que la validación de magic bytes tiene que rechazarlo.
writeFileSync(
  join(pdfDir, "calendario-vacunacion.pdf"),
  [
    "Calendario de vacunación",
    "",
    "Perros: primera dosis a las 8 semanas, refuerzo a las 12 y anual.",
    "Gatos: primera dosis a las 9 semanas, refuerzo a las 13 y anual.",
    "",
  ].join("\n"),
);

console.log(`PDFs generados en ${pdfDir}`);
