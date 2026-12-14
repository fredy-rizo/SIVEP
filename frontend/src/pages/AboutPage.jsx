import { LegalLayout, LegalSection, LegalList } from "./legal/LegalLayout";

const AUTORES = [
  "Gherald Duarte",
  "Wilmer Guerrero",
  "Fredy Guerrero",
  "Gabriela Hernández",
  "Stephany Obando",
  "Valentina Pastrana",
];

export function AboutPage() {
  return (
    <LegalLayout title="Acerca de SIVEP" updated="diciembre de 2026">
      <LegalSection title="¿Qué es SIVEP?">
        <p>
          SIVEP es el Sistema de Inventario, Ventas y Producción de la Granja El
          Cairo. Centraliza en una sola plataforma el catálogo de productos, el
          inventario, las ventas, las entregas y los reportes, con análisis
          matemático para apoyar las decisiones de la granja.
        </p>
        <p>
          El sistema reemplaza los registros dispersos en hojas de cálculo por
          una fuente única y trazable: cada movimiento de inventario y cada
          venta queda registrado con su fecha, responsable y motivo.
        </p>
      </LegalSection>

      <LegalSection title="Objetivo">
        <p>
          Ordenar la gestión operativa de la Granja El Cairo mediante una
          plataforma web que permita controlar el inventario, registrar las
          ventas por sus distintos canales, garantizar la entrega correcta de
          los productos y generar información oportuna para la toma de
          decisiones.
        </p>
      </LegalSection>

      <LegalSection title="Autores">
        <p>
          Proyecto desarrollado por el equipo SIVEP de la Universidad Nacional
          de Colombia, Sede Orinoquía:
        </p>
        <LegalList items={AUTORES} />
      </LegalSection>

      <LegalSection title="Créditos de desarrollo">
        <p>
          El historial de commits del repositorio registra a Fredy Rizo como
          autor del desarrollo y de la arquitectura del software.
        </p>
        <p>
          Repositorio del proyecto:{" "}
          <a
            href="https://github.com/fredy-rizo/SIVEP"
            target="_blank"
            rel="noreferrer"
            className="text-unal-primary hover:underline"
          >
            github.com/fredy-rizo/SIVEP
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Instituciones">
        <LegalList
          items={[
            "Universidad Nacional de Colombia — Sede Orinoquía",
            "Granja El Cairo · Arauca, Colombia",
            "Año: 2026 · Versión 1.0",
          ]}
        />
      </LegalSection>

      <LegalSection title="Contacto">
        <p>
          Correo:{" "}
          <a
            href="mailto:graelcairo_ori@unal.edu.co"
            className="text-unal-primary hover:underline"
          >
            graelcairo_ori@unal.edu.co
          </a>
        </p>
      </LegalSection>

      <LegalSection title="Uso y derechos">
        <p>
          El proyecto se desarrolló con fines académicos y operativos para la
          Granja El Cairo. Cualquier uso, reproducción o distribución del
          sistema y de su documentación debe acordarse con sus autores y con la
          institución.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
