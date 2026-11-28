# Guía de Instalación y Ejecución en Visual Studio Code — Crónicas del Crisol

Esta guía detalla todo lo necesario para abrir, instalar y ejecutar **Crónicas del Crisol** en tu ordenador usando **Visual Studio Code**.

---

## 1. Requisitos previos en el sistema

Antes de abrir el proyecto en Visual Studio Code, asegúrate de tener instalado:

1. **Visual Studio Code**: [code.visualstudio.com](https://code.visualstudio.com/)
2. **Node.js (v22 LTS recomendada, o v20.19+)**: [nodejs.org](https://nodejs.org/)
   - Incluye **npm**, necesario para instalar las dependencias y arrancar el servidor.
   - Puedes comprobar que está instalado ejecutando en una terminal:
     ```bash
     node -v
     npm -v
     ```
3. *(Opcional)* **Git**: si vas a clonar el repositorio desde la terminal.

---

## 2. Extensiones recomendadas en Visual Studio Code

Abre la pestaña de **Extensiones** en VS Code (`Ctrl + Shift + X` en Windows/Linux o `Cmd + Shift + X` en macOS) e instala:

- **Tailwind CSS IntelliSense** (`bradlc.vscode-tailwindcss`): autocompletado y validación de clases de Tailwind CSS v4.
- **Prettier - Code formatter** (`esbenp.prettier-vscode`) *(opcional)*: mantiene el formato del código consistente.
- **ESLint** (`dbaeumer.vscode-eslint`) *(opcional)*: ayuda a detectar errores comunes en TypeScript/React.

> **Nota:** VS Code ya incluye soporte nativo para **TypeScript y React (`.tsx`)**, por lo que no necesitas extensiones adicionales para editar el código.

---

## 3. Dependencias del proyecto (`package.json`)

No tienes que instalar los paquetes uno por uno: `npm install` los descarga automáticamente desde `package.json`. Este proyecto utiliza:

- **Frontend**: `react` (^19.0.1), `react-dom` (^19.0.1), `lucide-react`, `motion`, `tailwindcss` (^4.3.3), `@tailwindcss/vite`, `vite` (^8.3.0), `@vitejs/plugin-react`.
- **Backend y tiempo real**: `express` (^4.21.2), `ws` (^8.23.1) para partidas multijugador por WebSocket (`/ws`), `dotenv`.
- **TypeScript y ejecución**: `tsx` (^4.21.0), `typescript` (^7.0.2), `esbuild`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/express`, `@types/ws`.

---

## 4. Pasos para ejecutar el proyecto en VS Code

1. **Abre la carpeta del proyecto** en VS Code:
   - Menú `Archivo` → `Abrir carpeta...` (o `File` → `Open Folder...`) y selecciona la carpeta raíz del proyecto (donde está `package.json`).

2. **Abre la terminal integrada** de VS Code:
   - Menú `Terminal` → `Nueva terminal` (o atajo `` Ctrl + ` `` / `Ctrl + Ñ`).

3. **Instala todas las dependencias**:
   ```bash
   npm install
   ```

4. *(Opcional)* **Configura variables de entorno**:
   - Para jugar en local (multijugador en red local, partidas contra la IA, historial y *Hazañas de Ceniza* en `localStorage`) **no necesitas configurar ninguna clave de API ni base de datos**.
   - Si deseas cambiar el puerto por defecto (`3000`), crea un archivo `.env` en la raíz basado en `.env.example` y define `PORT=3000`.

5. **Arranca la aplicación en modo desarrollo**:
   ```bash
   npm run dev
   ```
   Esto ejecuta `tsx server.ts`, iniciando simultáneamente el servidor Express + WebSockets y Vite en el puerto **3000**.

6. **Abre el juego en tu navegador**:
   - Entra a: `http://localhost:3000`
   - Para probar el **multijugador online** tú solo en tu PC, abre **dos pestañas** (o una ventana normal y una ventana de incógnito) apuntando a `http://localhost:3000` y únete a la misma sala o a la cola de duelo.

---

## 5. Comandos útiles adicionales

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia servidor backend (`Express` + `ws`) y frontend (`Vite`) en `http://localhost:3000`. |
| `npm run lint` | Ejecuta `tsc --noEmit` para verificar que no haya errores de tipos TypeScript. |
| `npm run build` | Compila el frontend de producción en la carpeta `dist/`. |
| `npx tsx server.ts` | Ejecuta el servidor manualmente (útil si usas `NODE_ENV=production` tras `npm run build`). |

---

## 6. Solución rápida de problemas

- **El puerto `3000` está ocupado (`EADDRINUSE`)**: cierra otro proceso que use el puerto 3000 o arranca indicando otro puerto:
  - En PowerShell (Windows): `$env:PORT=3001; npm run dev`
  - En Bash (macOS/Linux): `PORT=3001 npm run dev`
- **Errores de WebSocket al recargar**: asegúrate de acceder siempre a `http://localhost:3000` (y no abrir archivos `.html` directamente ni usar otro puerto como `5173`, ya que el servidor WebSocket `/ws` corre junto a Express en el puerto `3000`).
