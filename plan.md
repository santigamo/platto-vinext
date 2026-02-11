# NutriPlan CLI + Convex — Plan ejecutable (paso a paso)

Este documento esta pensado para que lo puedas seguir de principio a fin, con decisiones concretas, comandos, y criterios de aceptacion por fase. El objetivo es evitar datos duplicados, fallos silenciosos del LLM, y una lista de compra poco fiable.

## Objetivo y alcance

**Objetivo**: ingestar dietas (fotos) -> crear platos y reglas -> enriquecer platos con ingredientes/macros -> generar plan semanal -> generar lista de compra.

**No objetivos (por ahora)**:
- UI completa (se puede integrar luego en Next).
- Optimizacion extrema de costes.
- Perfeccion nutricional automatica sin revision humana.

## Prerrequisitos

### Software
- Node 20+ (recomendado).
- Cuenta/proyecto de Convex.
- OCR: Mistral OCR.
- LLM: Vercel AI Gateway (empezando con Gemini; cambiar de modelo/proveedor debe ser solo config).

### Variables de entorno
Define un archivo local (por ejemplo `.env.local`) con (ver `.env.example`):
- `CONVEX_DEPLOYMENT` (Convex).
- `NUTRIPLAN_TZ` (por ejemplo `Europe/Madrid`) para fechar planes de forma consistente.
- `OCR_PROVIDER=mistral`
- `MISTRAL_API_KEY` (para Mistral OCR)
- `LLM_PROVIDER=vercel_ai_gateway`
- `AI_GATEWAY_API_KEY` (API key del Gateway)
- `LLM_MODEL` (modelo por defecto; empieza con Gemini)

Nota sobre `LLM_MODEL`: el identificador exacto depende del Gateway (por ejemplo "gemini-flash" o similar). La idea es que el CLI no tenga el modelo hardcodeado: se lee de env/flags.

### Seguridad y privacidad (obligatorio)
- Las imagenes de dieta NO deben subirse a git. Agrega `data/` a `.gitignore`.
- Decide si vas a guardar en DB: `rawOcrText` y `rawModelOutput`. Recomendado para auditoria, pero puede contener PII. Si lo guardas, que sea con un flag explicito (`--store-raw`).

## Estructura de carpetas (propuesta)

```
nutriplan/
├── convex/
│   ├── schema.ts
│   ├── dishes.ts
│   ├── ingredients.ts
│   ├── dishIngredients.ts
│   ├── rules.ts
│   ├── dietPlans.ts
│   ├── shoppingLists.ts
│   └── actions/
│       ├── ingestDiet.ts
│       ├── bootstrapDish.ts
│       └── generatePlan.ts
├── cli/
│   ├── ingest.ts
│   ├── bootstrap.ts
│   ├── generate.ts
│   ├── shopping.ts
│   ├── list.ts
│   └── utils/
│       ├── env.ts
│       ├── io.ts
│       ├── normalize.ts
│       ├── schemas.ts
│       ├── llm.ts
│       └── ocr.ts
├── prompts/
│   ├── parse-diet-image.txt
│   ├── bootstrap-dish.txt
│   └── generate-plan.txt
└── data/
    └── diets/
```

Notas:
- El plan separa `mutations` (escritura/lectura simple) de `actions` (integraciones con OCR/LLM + orquestacion).
- En CLI, todo output del LLM/OCR pasa por validacion con schema antes de mostrar/guardar.

## Decisiones que hacen el plan "ejecutable"

### 1) Idempotencia y deduplicacion (para no duplicar datos)

Define claves canonicas:
- `dishSlug`: normalizacion del nombre del plato (lowercase, trim, espacios normalizados, sin puntuacion "decorativa"). Mantener `dishNameOriginal` aparte si quieres.
- `ingredientSlug`: lo mismo para ingredientes.
- `ruleNormalized`: normalizacion de texto de regla.
- `importKey`: hash del archivo de imagen + proveedor OCR + version de prompt. Un mismo `importKey` no se re-ingesta salvo `--force`.

Comportamientos:
- `ingest`:
  - Si el `importKey` existe: NO crear nada por defecto; mostrar resumen y salir (a menos que `--force`).
  - Para platos y reglas: `upsert` por `dishSlug`/`ruleNormalized`.
- `bootstrap`:
  - Solo procesa platos con `dishIngredients` vacio.
  - `upsert` ingredientes por `ingredientSlug`.

### 2) Contrato de datos del LLM (para que falle rapido y reintente)

Requisitos:
- Cada prompt define JSON de salida.
- Valida con schema (por ejemplo Zod) y si falla:
  - reintenta hasta `--max-retries` (default 2),
  - si sigue fallando, guarda el error en un log y marca el item como `failed`.

### 3) Unidades, porciones y agregacion (para lista de compra fiable)

Decisiones:
- Las cantidades en `dishIngredients` son por **persona**.
- `shopping` acepta `--people N` (default 1).
- Agregacion:
  - Suma por `ingredientSlug + unit`.
  - Convierte: `g->kg` si >= 1000, `ml->L` si >= 1000.
  - Redondeos configurables (`--round grams=5,ml=10`).
- Unidades permitidas en datos: `g`, `ml`, `unidad`. Evitar `pinch` y `cazo` en lista de compra; mapearlas a notas o convertir a algo cuantificable si defines equivalencias.

### 4) Portabilidad de export

Export a portapapeles:
- macOS: `pbcopy`
- Windows: `clip`
- Linux: `xclip -selection clipboard` (si existe)

El CLI puede tener `--copy` que intenta detectar el sistema y cae a "print".

### 5) Adaptadores de proveedor (para cambiar sin tocar logica)

Decision:
- `cli/utils/ocr.ts` implementa un adaptador para Mistral OCR (input: imagen; output: texto).
- `cli/utils/llm.ts` implementa un adaptador para Vercel AI Gateway (input: prompt + variables; output: JSON).

Regla:
- El resto del CLI trabaja con interfaces (`ocr(image)->text`, `llm(prompt)->json`) y valida con schemas; para cambiar de modelo/proveedor, solo cambias env/flags.

## Fase 0 — Setup del proyecto (Convex + deps CLI)

### 0.1 Crear Convex en el repo
Comandos:
```bash
npx convex init
```

Definicion de hecho:
- Existe carpeta `convex/` con `schema.ts`.
- Puedes ejecutar `npx convex dev` sin errores de auth/proyecto.

### 0.2 Dependencias CLI minimas
Instala (ajusta proveedor LLM/OCR segun tu eleccion):
```bash
npm i convex zod dotenv
npm i -D tsx
```

Definicion de hecho:
- `npx tsx -v` funciona.
- El proyecto puede ejecutar un script TS simple con `tsx`.

### 0.3 Scripts npm (recomendado)
Agregar scripts (ejemplo):
- `convex:dev`: `convex dev`
- `cli:ingest`: `tsx cli/ingest.ts`
- `cli:bootstrap`: `tsx cli/bootstrap.ts`
- `cli:generate`: `tsx cli/generate.ts`
- `cli:shopping`: `tsx cli/shopping.ts`
- `cli:list`: `tsx cli/list.ts`

Definicion de hecho:
- Puedes correr `npm run cli:list -- stats` (aunque aun sea stub) sin romper.

## Fase 1 — Modelo de datos Convex (con indices)

### Tablas minimas
- `dishes`: `{ nameOriginal, slug, tags?, createdAt }` con indice unico por `slug`.
- `ingredients`: `{ name, slug, category, macrosPer100?, createdAt }` con indice unico por `slug`.
- `dishIngredients`: `{ dishId, ingredientId, quantity, unit }` con indice compuesto por `(dishId, ingredientId)`.
- `rules`: `{ text, normalized, active, createdAt }` con indice unico por `normalized`.
- `dietPlans`: `{ startDateISO, tz, source, active, createdAt }`.
- `dietPlanEntries`: `{ planId, dayIndex, mealType, dishId, notes? }` con indice por `planId`.
- `imports`: `{ importKey, filePath, provider, promptVersion, createdAt, status }` con indice unico por `importKey`.

Definicion de hecho:
- Puedes crear un dish y que el segundo intento haga upsert (no duplica).
- Puedes enlazar ingredientes a un dish sin duplicar la relacion.

## Fase 2 — Script 1 `cli/ingest.ts` (imagen -> dieta -> DB)

### Interfaz CLI
```bash
npx tsx cli/ingest.ts data/diets/dieta-01.jpg --dry-run
npx tsx cli/ingest.ts data/diets/dieta-01.jpg --yes
```

Flags obligatorios:
- `--dry-run`: no escribe en DB.
- `--yes`: no pide confirmacion (para runs repetibles).
- `--force`: re-ingesta aunque exista `importKey`.
- `--store-raw`: guarda raw OCR/LLM (si lo permites).
- `--prompt-version v1`: para invalidar caches al cambiar prompts.

### Flujo
1. Leer archivo y calcular `importKey` (hash del binario + proveedor + promptVersion).
2. Si `importKey` existe y no `--force`: mostrar resumen y salir.
3. OCR -> texto.
4. LLM parse -> JSON estructurado (ver contrato abajo).
5. Validar JSON con schema.
6. Mostrar preview (tabla) + reglas + platos nuevos.
7. Escribir:
   - Registrar `imports` como `success/failed`.
   - Upsert rules por `ruleNormalized`.
   - Upsert dishes por `dishSlug`.
   - Crear `dietPlan` + `dietPlanEntries` (sin duplicar si re-ingestas el mismo importKey).

### Contrato de salida (parse de dieta)
Salida del LLM:
```json
{
  "dayGroups": [
    {
      "days": ["Lunes", "Jueves"],
      "meals": {
        "desayuno": ["Yogur natural con nueces"],
        "almuerzo": ["Tortitas de arroz con choco negro"],
        "post_almuerzo": ["30 g pavo frio"],
        "comida": ["Hamburguesas de ternera a la plancha con champinones", "Yogur natural"],
        "merienda": ["Batido x 1.5 cazos"],
        "cena": ["Pimiento al horno relleno de carne de pollo y queso", "Naranja"]
      }
    }
  ],
  "rules": ["Intentar beber 3 litros de agua al dia"]
}
```

Decisiones:
- `meals.*` siempre es array de platos (no string con ". ").
- Las cantidades se preservan en el nombre del plato por ahora.

Definicion de hecho:
- Repetir `ingest` 2 veces con el mismo archivo NO crea duplicados.
- Si el JSON es invalido, el script falla con un error claro y NO escribe.

## Fase 3 — Script 2 `cli/bootstrap.ts` (plato -> ingredientes/macros)

### Interfaz CLI
```bash
npx tsx cli/bootstrap.ts --unmapped
npx tsx cli/bootstrap.ts --dish "Hamburguesas de ternera a la plancha con champinones"
```

Flags:
- `--unmapped` (default): solo platos sin ingredientes.
- `--max N`: limita cuantos procesa.
- `--yes`: no pregunta confirmacion.
- `--edit`: permite editar en terminal antes de guardar (opcional).

### Contrato de salida (bootstrap ingredientes)
Salida del LLM:
```json
{
  "ingredients": [
    { "name": "carne picada de ternera", "quantity": 150, "unit": "g", "category": "carnes" }
  ],
  "totalMacros": { "calories": 320, "protein": 28, "carbs": 3, "fat": 22 }
}
```

Reglas ejecutables:
- `quantity` debe ser numero positivo.
- `unit` debe ser `g|ml|unidad` (si el modelo devuelve `pinch`, convertir a `unidad` + nota o pedir correccion).
- Categorias validas (lista cerrada).

Definicion de hecho:
- `bootstrap` no crea ingredientes duplicados (upsert por slug).
- `bootstrap` no enlaza el mismo ingrediente dos veces al mismo plato.

## Fase 4 — Script 3 `cli/generate.ts` (preferencias -> plan semanal)

### Interfaz CLI
```bash
npx tsx cli/generate.ts --people 1 --goal maintain --variety conservative --week-start 2026-02-16
```

Decisiones:
- `--week-start` es ISO date (YYYY-MM-DD) en `NUTRIPLAN_TZ` y debe ser lunes.
- Siempre se generan 6 dias (lun-sab) con pairing: 0=3, 1=4, 2=5.
- Hard constraints:
  - Solo usar platos con ingredientes mapeados (o incluir `--allow-unmapped` explicitamente).
  - Respetar exclusiones (alergenos, ingredientes).
  - Reglas activas como restricciones (clasificalas: hard vs soft).
- Soft constraints:
  - Variedad (no repetir mismo dish en la misma semana salvo snacks definidos).

Definicion de hecho:
- El plan generado se valida (dias x comidas completas).
- Se guarda como `dietPlan` activo y desactiva el anterior (si decides un unico activo).

## Fase 5 — Script 4 `cli/shopping.ts` (plan -> lista compra)

### Interfaz CLI
```bash
npx tsx cli/shopping.ts --people 1
npx tsx cli/shopping.ts --people 2 --export
npx tsx cli/shopping.ts --people 2 --export --copy
```

Decisiones:
- La lista se genera SI y solo SI el plan activo existe.
- Si faltan ingredientes de algun plato del plan, el script falla con un resumen claro y sugiere `cli/bootstrap`.

Definicion de hecho:
- Para un plan de 6 dias, el total de ingredientes suma correctamente (x people).
- Export produce texto plano (sin emojis) y opcionalmente copia al portapapeles.

## Fase 6 — Script 5 `cli/list.ts` (inspeccion y health checks)

Uso:
```bash
npx tsx cli/list.ts dishes
npx tsx cli/list.ts dishes --unmapped
npx tsx cli/list.ts plans
npx tsx cli/list.ts rules
npx tsx cli/list.ts ingredients
npx tsx cli/list.ts stats
```

Definicion de hecho:
- `stats` muestra: numero de dishes, % mapeados, planes, reglas activas, ultimos imports con status.

## Orden de ejecucion recomendado (2 sesiones)

### Sesion 1 (datos en DB; 3-5h)
1. Fase 0 (setup Convex + deps CLI)
2. Fase 1 (schema + indices + upserts)
3. Fase 2 (ingest 1 dieta con `--dry-run`, luego `--yes`)
4. Ingestar el resto (siempre revisando 1-2 primeras para afinar prompt)
5. Fase 3 (bootstrap de platos no mapeados)
6. Fase 6 (stats/health check)

### Sesion 2 (generacion + lista compra; 1-2h)
1. Fase 4 (generate con `--week-start` fijo; por ejemplo `2026-02-10`)
2. Fase 5 (shopping con `--people`)
3. Ajustes de prompts si hay incoherencias (subir `--prompt-version` y repetir)

## Checklist rapido (si algo se atasca)

- Si ingest duplica platos: revisa `dishSlug` + indice unico + uso de upsert.
- Si el LLM no devuelve JSON valido: agrega reintentos + "repair prompt" y valida con Zod.
- Si shopping da cosas raras: revisa unidades y que todo sea por persona.
- Si cambia un prompt: incrementa `--prompt-version` para evitar usar caches viejas.
