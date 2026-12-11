# Silogia Web (`apps/web`)

**Interfaz web en Next.js 16 (App Router) para redacción académica, análisis interactivo de argumentos, comparación de versiones y consolidación del documento final.**

---

## Funcionalidades Principales

- **Analizador Iterativo (`/analyzer`):** Editor enriquecido **Tiptap** con resaltado de premisas y conclusiones, clic bidireccional Editor ↔ Paneles, vista de coherencia global, aplicación directa de `suggested_rewrite` al texto, aviso de cambios pendientes y evaluación por párrafo.
- **Historial y Evolución (`/history`):** Conversaciones agrupadas por sección académica con cálculo de deltas entre versiones y diff palabra por palabra.
- **Documento Final Consolidado (`/document`):** Reúne las secciones marcadas como versión final en orden académico estándar y permite copiar o descargar en `.md`, `.docx` y `.pdf`.
- **Perfil y Seguridad (`/profile`):** Gestión de perfil académico y cambio de contraseña propia con revocación de otras sesiones activas.
- **Panel de Administración (`/admin`):** Dashboard con KPIs y gráfica (`recharts`), gestión paginada/filtrada de usuarios, reportes Excel/PDF y bitácora de auditoría.

---

## Stack Tecnológico

- **Next.js `16.2.0`** (App Router + Turbopack + `output: 'standalone'`) + **React `18.3.1`** + **TypeScript `5`**
- **TailwindCSS `3.4.1`** + **shadcn/ui** + **Radix UI** + **Lucide Icons**
- **Tiptap `2.5.7`** + **Recharts `2.15.1`** + **Playwright** (`@playwright/test`) + **ESLint 9** (`eslint-config-next`)

---

## Scripts Disponibles

```bash
cd apps/web
npm install

npm run dev        # Servidor de desarrollo (http://localhost:9002)
npm run typecheck  # Verificación estricta TypeScript (tsc --noEmit)
npm run lint       # Análisis estático ESLint 9
npm run build      # Compilación standalone para producción
npm run test:e2e   # Suite Playwright E2E (levanta API y Web aislados)
```

> [!NOTE]
> En desarrollo local y Docker, `next.config.ts` redirige `/api/*` al backend configurado en `INTERNAL_API_URL` (por defecto `http://localhost:8000`), manteniendo las cookies `HttpOnly` bajo el mismo origen sin almacenar tokens en `localStorage`.

---

## Autores

- **Joel David González Barros** (Universidad Tecnológica de Bolívar)
- **Dr. Jesús Miguel García-Gorrostieta** (Universidad de la Sierra)
- **Dr. Aurelio López-López** (INAOE)
- **Dr. Samuel González-López** (TecNM Campus Nogales)

Licencia MIT — ver [LICENSE](LICENSE).
