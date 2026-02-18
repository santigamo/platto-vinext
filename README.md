# NutriPlan

CLI pipeline para planificacion de comidas: ingestas fotos de dietas, extrae platos e ingredientes, genera planes semanales y listas de compra.

**Stack**: Next.js + Convex + Mistral OCR + Vercel AI SDK + AI Gateway (default: GPT-5.2) + Vercel Analytics + Vercel Speed Insights

## Flujo de trabajo

```
Foto de dieta
    |
    v
1. ingest     ->  OCR + LLM  ->  platos y reglas en DB
    |
    v
2. bootstrap  ->  LLM  ->  ingredientes + macros + metadata (mealTypes/season)
    |
    v
3. generate   ->  filtro + LLM  ->  plan semanal activo
    |
    v
4. shopping   ->  agregacion  ->  lista de compra
```

## Requisitos

- Node.js 20+
- pnpm 10+
- Cuenta de Convex

## Setup

```bash
pnpm install
cp .env.example .env.local
```

Edita `.env.local` con tus claves:

```env
NEXT_PUBLIC_CONVEX_URL=https://tu-deployment.convex.cloud
MISTRAL_API_KEY=sk-...
AI_GATEWAY_API_KEY=sk-...
```

El resto de variables tienen defaults razonables (ver `.env.example`).

### Preferencias de usuario (memory)

```bash
cp data/preferences.example.md data/preferences.md
```

- `data/preferences.md` esta gitignored y es editable por usuario.
- `data/preferences.example.md` es la plantilla versionada.
- Resolucion de archivo (prioridad): `--preferences` > `NUTRIPLAN_PREFERENCES` > `data/preferences.md`.
- Si el archivo no existe, el flujo sigue igual que hoy (fallback seguro a preferencias vacias).
- Para controlar tokens, el loader aplica limite determinista: primeras 120 lineas y despues primeros 6000 caracteres (con aviso en logs si truncó).
- `generate` usa `Global` + `Generate` como contexto LLM y sigue leyendo el bloque `yaml` para reglas estructuradas (`hard`, `soft`, `substitutions`, `avoid`, `freeSlots`, `requireProteinShakeDaily`).
- Compatibilidad: si el archivo aun usa `## Generate (No-LLM)`, se sigue parseando igual.

#### Como se usa en cada comando

- `cli:ingest`: inyecta `Global` + `Bootstrap (LLM)` dentro del system prompt (delimitado con `[USER_PREFERENCES_BEGIN] ... [USER_PREFERENCES_END]`).
- `cli:bootstrap`: igual que ingest, usa `Global` + `Bootstrap (LLM)` para guiar nombres/sustituciones.
- `cli:generate` (modo LLM por defecto):
  - usa texto libre de `Global` + `Generate` como contexto del prompt.
  - aplica el bloque YAML de `Generate`:
  - `hard`: se suma como reglas duras.
  - `soft`: se suma como reglas blandas.
  - `avoid`: se convierte a reglas duras tipo `evitar X`.
  - `freeSlots`: slots de comida que deben quedar vacios cada dia (ej. `post_almuerzo`).
  - `requireProteinShakeDaily`: obliga un batido de proteina diario en `merienda` (si existe un candidato compatible).
  - `substitutions`: se carga pero actualmente solo se informa en logs (no altera el planner en esta iteracion).
- `--no-llm`: activa el planner algorítmico legacy (determinista) sin llamada a LLM.

#### Formato recomendado

- Mantener frases cortas y concretas (producto preferido, marca/corte, sustitucion exacta).
- Poner restricciones deterministas en YAML y usar texto libre para reglas semanticas (ej. "domingo comida libre").
- Evitar contradicciones internas (por ejemplo pedir a la vez `kefir` y `sin lacteos`).

Ejemplo de bloque YAML valido:

```yaml
hard:
  - "Sin lactosa"
soft:
  - "Priorizar cenas ligeras"
substitutions:
  "yogur natural": "kefir"
  "lentejas cocidas": "lentejas en lata"
avoid:
  - "higado"
freeSlots:
  - "post_almuerzo"
requireProteinShakeDaily: true
```

## Uso

### 0. Preparar archivos (MP4/HEIC -> JPG)

Algunas dietas vienen como video (`.mp4`) o como foto (`.heic`). Para ingestarlas, primero conviene sacar un frame / convertir a JPEG:

```bash
# MP4 -> captura de frame (default: 00:00:01)
pnpm cli:prepare-image data/diets/dieta-mala.mp4

# Elegir timestamp
pnpm cli:prepare-image data/diets/dieta-mala.mp4 --time 00:00:03

# HEIC -> JPEG
pnpm cli:prepare-image data/diets/dieta-mala.heic

# Output path custom
pnpm cli:prepare-image data/diets/dieta-mala.heic --out data/diets/dieta-mala.jpg
```

Requisitos:
- Para MP4: `ffmpeg` instalado.
- Para HEIC: macOS `sips` (incluido por defecto en macOS).

### 1. Ingestar una dieta

```bash
# Preview sin escribir en DB
pnpm cli:ingest data/diets/dieta-01.jpg --dry-run

# Escribir en DB
pnpm cli:ingest data/diets/dieta-01.jpg --yes
```

Formatos de imagen probados para OCR: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`.

| Flag | Descripcion |
|------|-------------|
| `--dry-run` | No escribe en DB |
| `--yes` | Salta confirmacion |
| `--force` | Re-ingesta aunque ya exista el importKey |
| `--store-raw` | Guarda OCR/LLM raw en la tabla imports |
| `--ocr-only` | Ejecuta solo OCR y muestra el texto (no llama al LLM ni escribe en DB) |
| `--ocr-text ruta.txt` | Usa un OCR ya extraido (salta el OCR y pasa el texto directo al LLM) |
| `--prompt-version v1` | Selecciona `prompts/parse-diet-image.v1.txt` (tambien se guarda su hash en `imports.promptHash`) |
| `--max-retries 2` | Reintentos si el LLM devuelve JSON invalido |
| `--preferences ruta.md` | Override del archivo de preferencias (default: `data/preferences.md`) |

Internamente, el preview y los upserts por item en Convex se ejecutan con paralelismo acotado (concurrencia 5) para reducir latencia sin saturar la API.
Si necesitas tunearlo por rate-limit/timeouts, usa `NUTRIPLAN_INGEST_CONCURRENCY` en `.env.local` (ej. `3`).

Para crear una nueva version de prompt, añade `prompts/parse-diet-image.v2.txt` (o la version que corresponda) y ejecútala con `--prompt-version v2`.

### 2. Enriquecer platos con ingredientes

```bash
# Todos los platos sin ingredientes
pnpm cli:bootstrap

# Un plato especifico
pnpm cli:bootstrap --dish "Hamburguesas de ternera"
```

Notas:
- Reglas de unidad (estrictas) en bootstrap: `bebidas -> ml`, `huevos -> unidad`, `lacteos -> g|ml` y el resto `-> g`. La consistencia final se hace por ingrediente via `canonicalUnit` (si un ingrediente ya existe, bootstrap debe respetar esa unidad).
- Bootstrap asume cantidades por 1 persona y 1 racion. Si el LLM propone porciones absurdas (p. ej. sushi con demasiado arroz/nori/soja), el schema lo rechaza para evitar listas de compra infladas; reintenta con el error como feedback y corrige.
- Bootstrap tambien guarda metadata del plato:
  - `mealTypes` (obligatorio, uno o mas de: `desayuno|almuerzo|post_almuerzo|comida|merienda|cena`)
  - `season` (`verano|invierno|any`)

| Flag | Descripcion |
|------|-------------|
| `--unmapped` | Solo platos sin ingredientes (default) |
| `--dish "nombre"` | Procesar un plato concreto |
| `--max N` | Limitar cuantos platos procesar |
| `--yes` | Salta confirmacion |
| `--edit` | Permite editar el JSON antes de guardar |
| `--max-retries 2` | Reintentos si el LLM devuelve JSON invalido |
| `--preferences ruta.md` | Override del archivo de preferencias (default: `data/preferences.md`) |

### 3. Generar plan semanal

```bash
pnpm cli:generate --week-start 2026-02-16 --people 2 --goal maintain --variety balanced
pnpm cli:generate --week-start 2026-02-16 --no-llm
```

| Flag | Descripcion |
|------|-------------|
| `--week-start YYYY-MM-DD` | Fecha de inicio (obligatorio, debe ser lunes) |
| `--people N` | Personas (se guarda en el plan) |
| `--goal maintain\|cut\|bulk` | Objetivo nutricional |
| `--variety conservative\|balanced\|aggressive` | Nivel de variedad |
| `--allow-unmapped` | Incluir platos sin ingredientes mapeados |
| `--exclude-ingredient "nombre"` | Excluir platos con ese ingrediente |
| `--no-llm` | Usar planner algorítmico (fallback sin LLM) |
| `--yes` | Salta confirmacion |
| `--preferences ruta.md` | Override del archivo de preferencias (default: `data/preferences.md`) |

Siempre genera 6 dias (lun-sab) con pairing para meal prep: 0=3 (lun=jue), 1=4 (mar=vie), 2=5 (mie=sab).

El modo LLM usa reasoning nativo del modelo (`reasoningEffort: low`) para mejorar la calidad del plan. El reasoning se persiste en el plan y se muestra con `cli:list plans`.

`cli:generate` en modo LLM usa 2 pasadas:
- composicion inicial del plan.
- revision guiada por issues detectados (slots libres, batido diario, repeticion de kefir, etc.) antes de guardar.

`cli:generate` usa metadata de platos para mejorar relevancia:
- Filtra por temporada inferida desde `--week-start`:
  - `invierno`: noviembre-marzo
  - `verano`: mayo-septiembre
  - abril/octubre: transicion (sin filtro)
- El pool para LLM se recorta con shuffle deterministico (seed=`weekStart|goal|variety|people`) para evitar sesgo alfabetico.
- En modo `--no-llm`, cada slot elige solo platos cuyo `mealTypes` contiene ese slot; si no hay candidatos, falla con remediation clara.

### 4. Generar lista de compra

```bash
# Usa el numero de personas del plan
pnpm cli:shopping --export

# Override de personas + copiar al portapapeles
pnpm cli:shopping --people 3 --export --copy
```

| Flag | Descripcion |
|------|-------------|
| `--people N` | Override de personas (default: el del plan, o 1) |
| `--export` | Imprimir lista en texto plano |
| `--copy` | Copiar al portapapeles |
| `--round grams=5,ml=10` | Redondeo de cantidades |

Si `shopping` falla por "unit conflicts", inspecciona con `pnpm cli:list stats --detail` y corrige re-bootstrapeando o normalizando unidades.

### 5. Inspeccionar datos

```bash
pnpm cli:list dishes
pnpm cli:list dishes --unmapped
pnpm cli:list ingredients
pnpm cli:list rules
pnpm cli:list plans
pnpm cli:list plans --detail
pnpm cli:list dishes --detail
pnpm cli:list stats
```

| Flag | Descripcion |
|------|-------------|
| `--limit N` | Limitar resultados (default 20) |
| `--unmapped` | Solo para `dishes`: sin ingredientes mapeados |
| `--detail` | Para `plans` y `dishes`: imprime detalle (plan dia/comida o ingredientes/macros) |

## Desarrollo

```bash
pnpm convex:dev     # Convex en modo desarrollo
pnpm typecheck      # Verificar tipos
pnpm lint           # Biome
pnpm test           # Vitest (85 tests)
pnpm convex run admin:wipeAll   # Reset completo de la DB
pnpm convex run admin:backfillDishMetadataDefaults '{"dryRun":false}' # Backfill mealTypes por defecto
```

## Estructura del proyecto

```
convex/           # Schema, mutaciones y queries de Convex
cli/              # Scripts CLI (ingest, bootstrap, generate, shopping, list)
cli/providers/    # Adapters por proveedor (OCR/LLM) + registro
cli/utils/        # Utilidades compartidas (env, schemas, routers OCR/LLM, etc.)
shared/           # Normalizacion compartida entre CLI y Convex
prompts/          # Prompts versionados para OCR/LLM
data/preferences.example.md # Plantilla de preferencias (la copia editable data/preferences.md esta gitignored)
data/diets/       # Imagenes de dieta (gitignored)
```
