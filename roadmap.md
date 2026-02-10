# Roadmap

## Memoria de usuario (preferencias y gustos)

**Objetivo**: que el sistema recuerde preferencias, restricciones y gustos del usuario para personalizar la generacion de planes y la seleccion de platos sin tener que repetirlos en cada ejecucion.

### Datos a recordar

- **Alergias / intolerancias**: lactosa, gluten, frutos secos, etc.
- **Ingredientes no deseados**: "no me gusta el brocoli", "evitar higado"
- **Ingredientes preferidos**: "me encanta el aguacate", "prefiero pollo a ternera"
- **Objetivos nutricionales**: calorias diarias, ratio de macros, objetivo actual (cut/bulk/maintain)
- **Restricciones dieteticas**: vegetariano, vegano, pescetariano, sin cerdo, etc.
- **Preferencias de comida**: "desayunos ligeros", "cenas sin carbohidratos", "meriendas dulces"
- **Personas habituales**: cuantas personas comen normalmente
- **Presupuesto**: rango de gasto semanal en compra (si aplica)
- **Notas libres**: cualquier preferencia que no encaje en las categorias anteriores

### Enfoque propuesto

1. **Archivo local `data/profile.json`** (o `.nutriplan/profile.json`)
   - El usuario edita sus preferencias en un JSON estructurado
   - No requiere DB ni auth
   - Se valida con schema Zod al cargar
   - Se pasa como contexto al LLM en generate/bootstrap

2. **Convex `userPreferences` table** (futuro, si hay multi-usuario)
   - Persistir en DB cuando haya autenticacion
   - Migrar del archivo local a la tabla

### Integracion con CLI existente

- `cli/generate.ts`: inyectar preferencias como constraints adicionales (hard/soft) al seleccionar platos
- `cli/bootstrap.ts`: usar preferencias para ajustar porciones o sugerir sustituciones
- `cli/shopping.ts`: aplicar personas habituales como default si no hay `--people` ni `people` en el plan
- Nuevo comando `cli/profile.ts`: ver/editar preferencias desde terminal

### Comandos propuestos

```bash
# Ver perfil actual
pnpm cli:profile

# Editar interactivamente
pnpm cli:profile -- --edit

# Setear valores puntuales
pnpm cli:profile -- --set "alergias=lactosa,gluten"
pnpm cli:profile -- --set "personas=2"
pnpm cli:profile -- --set "objetivo=cut"

# Importar desde archivo
pnpm cli:profile -- --import data/mi-perfil.json
```

### Schema tentativo

```json
{
  "allergies": ["lactosa", "gluten"],
  "dislikedIngredients": ["brocoli", "higado"],
  "preferredIngredients": ["aguacate", "pollo"],
  "dietaryRestrictions": ["sin cerdo"],
  "mealPreferences": {
    "desayuno": "ligero",
    "cena": "sin carbohidratos"
  },
  "defaultPeople": 2,
  "goal": "maintain",
  "notes": "Prefiero cocinar en batch los domingos"
}
```

### Prioridad

Alta - es la funcionalidad que mas impacto tiene en la experiencia de uso diario.

---

## Precios de Mercadona (backlog — fase 2+)

**Objetivo**: estimar el coste real de la lista de la compra semanal usando precios de Mercadona ("tu dieta semanal por 45€").

### Por que no ahora

- Mercadona **no tiene API publica**; habria que hacer scraping, que se rompe constantemente con cambios de frontend.
- Requiere mantenimiento continuo del scraper y un pipeline de actualizacion de precios.
- No tiene sentido invertir aqui hasta que el core (ingest → generate → shopping) funcione de forma solida.

### Potencial

Alto — es un feature con mucho potencial de diferenciacion. Pocos competidores ofrecen presupuesto real vinculado a un supermercado concreto.

### Prioridad

Baja (backlog) — no tocar hasta que el flujo principal este estable y las preferencias de usuario esten implementadas.
