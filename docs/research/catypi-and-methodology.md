# Contexto de Investigación y Metodología — Silogia

## 1. Origen Académico

**Silogia** evoluciona a partir de la línea de investigación desarrollada en el marco del **Programa Delfín** (*Analizador de Argumentos en Textos Académicos*), orientada a apoyar la escritura científica y argumentativa en educación superior mediante Procesamiento de Lenguaje Natural (PLN) y Modelos de Lenguaje (LLMs).

### Corpus Base: CATyPI
El modelo **CRF (Conditional Random Fields)** integrado (`apps/api/crf_model_fold_3_7.pkl`) fue entrenado con el **Corpus de Argumentos de Tesis y Propuestas de Investigación (CATyPI)**:
- **Referencia:** García-Gorrostieta, J. M., y López-López, A. (2020). *Argument corpus development and argument component classification: A study in academic Spanish*.
- **Dominio:** Secciones argumentativas de tesis y propuestas de investigación en español (especialmente del área de tecnologías de la información), anotadas manualmente con etiquetas BIO para **premisas** (`B-P`, `I-P`), **conclusiones** (`B-C`, `I-C`) y **otros** (`O`).

---

## 2. Autores e Investigadores

| Investigador | Institución de Afiliación | Ubicación | Contacto |
| :--- | :--- | :--- | :--- |
| **Joel David González Barros** | Universidad Tecnológica de Bolívar | Cartagena de Indias, Colombia | `joegonzalez@utb.edu.co` |
| **Dr. Jesús Miguel García-Gorrostieta** | Universidad de la Sierra | Sonora, México | `jgarcia@unisierra.edu.mx` |
| **Dr. Aurelio López-López** | Instituto Nacional de Astrofísica, Óptica y Electrónica (INAOE) | Puebla, México | `allopez@inaoep.mx` |
| **Dr. Samuel González-López** | Tecnológico Nacional de México Campus Nogales | Nogales, Sonora, México | `samuel.gl@nogales.tecnm.mx` |

---

## 3. Pipeline Metodológico en Silogia v2

1. **Extracción estructural (CRF + Stanza + spaCy):**
   - Segmentación, lematización y etiquetado POS en español con Stanza, más rasgos de contexto en ventana $(-3\dots+3)$, lemas y polaridad (`sentiment-analysis-spanish`).
   - El modelo CRF identifica los tramos exactos de premisas y conclusiones preservando sus offsets en el texto original.
2. **Retroalimentación pedagógica contextual (`AsyncOpenAI` Structured Outputs):**
   - A partir del texto completo, el tipo de sección académica (`Introducción`, `Planteamiento del problema`, `Metodología`, etc.) y los componentes detectados, una llamada única estructurada produce una **evaluación global de coherencia** y propuestas concretas de **reescritura académica** aplicables directamente en el editor.
3. **Evaluación Heurística por Párrafo (`apps/api/app/services/paragraph_service.py`):**
   - Cada párrafo ($\ge 10$ palabras, separado por `\n\n`) recibe:
     - **Densidad argumentativa:** proporción de componentes detectados (`premisas + conclusiones`) frente al conteo total de palabras del párrafo.
     - **Puntaje de fuerza (`0–100`):**
       $$\text{Score} = \text{clamp}_{0}^{100}\big(15 \cdot P + 20 \cdot C + 20 \cdot \mathbb{I}[\text{densidad} > 0.15] + 10 \cdot \mathbb{I}[P > 0 \land C > 0] - 5 \cdot \lfloor W / 50 \rfloor \cdot \mathbb{I}[P + C = 0]\big)$$
       donde $P$ es el número de premisas, $C$ el de conclusiones y $W$ el número de palabras.
     - **Niveles:** `muy fuerte` ($\ge 70$), `fuerte` ($50\text{--}69$), `moderada` ($30\text{--}49$), `débil` ($< 30$).
4. **Trazabilidad y Consolidación Longitudinal:**
   - Cada iteración de análisis queda versionada con deltas de premisas, conclusiones y fuerza promedio, y las versiones finales de cada sección se ensamblan en un documento académico unificado exportable a Markdown, Word (`.docx`) y PDF.

---

## 4. Consideraciones Éticas y Privacidad en Investigación

- Los perfiles académicos registran universidad, carrera/área, semestre, curso y experiencia previa para facilitar análisis agregados por cohorte.
- Las exportaciones administrativas en Excel (`.xlsx`) y PDF permiten analizar desempeño institucional; antes de publicar conjuntos de datos en artículos externos, se recomienda seudonimizar o remover identificadores directos (`username`, `email`, `full_name`).

---

## 5. Cómo Citar este Proyecto

```bibtex
@software{silogia_v2_2026,
  author       = {González Barros, Joel David and García-Gorrostieta, Jesús Miguel and López-López, Aurelio and González-López, Samuel},
  title        = {Silogia v2: Plataforma de Análisis y Mejora de Argumentos Académicos en Español},
  year         = {2026},
  version      = {2.0.0},
  url          = {https://github.com/JoelGonzalez08/Silogia}
}
```
