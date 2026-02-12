# User Preferences (NutriPlan)

Usa este archivo como plantilla para `data/preferences.md`.
Puedes escribir texto libre en cada seccion y NutriPlan aplicara:
- `Global` + `Bootstrap (LLM)` en los prompts LLM (`ingest` y `bootstrap`).
- `Global` + `Generate` como contexto para `generate` (LLM).
- El bloque `yaml` de `Generate` para reglas estructuradas (`hard`, `soft`, `substitutions`, `avoid`).

## Global

- Prefiero opciones faciles de encontrar en supermercado.
- Evitar tecnicismos; nombres de producto claros.

## Bootstrap (LLM)

- Cuando corresponda, preferir kefir frente a yogur natural.
- Para legumbres cocidas, priorizar formato en lata.
- Si hay varias opciones equivalentes, elegir la mas comun en Mercadona.

## Generate

- Los domingos la comida es libre (no planificar en esa franja).
- La cena del domingo debe ser un plato sano de la semana.
- Si usas el generate actual (lunes-sabado), evita preferencias solo de domingo porque no se aplican.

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
