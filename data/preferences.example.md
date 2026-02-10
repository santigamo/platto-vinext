# User Preferences (NutriPlan)

Usa este archivo como plantilla para `data/preferences.md`.
Puedes escribir texto libre en cada seccion y NutriPlan aplicara:
- `Global` + `Bootstrap (LLM)` en los prompts LLM (`ingest` y `bootstrap`).
- Solo el bloque `yaml` de `Generate (No-LLM)` para `generate`.

## Global

- Prefiero opciones faciles de encontrar en supermercado.
- Evitar tecnicismos; nombres de producto claros.

## Bootstrap (LLM)

- Cuando corresponda, preferir kefir frente a yogur natural.
- Para legumbres cocidas, priorizar formato en lata.
- Si hay varias opciones equivalentes, elegir la mas comun en Mercadona.

## Generate (No-LLM)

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
```
