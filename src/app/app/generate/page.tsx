"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { generatePlan, type GenerateResult } from "./actions";

function getNextMonday(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? 1 : 8 - day;
  const next = new Date(now);
  next.setDate(now.getDate() + diff);
  return next.toISOString().slice(0, 10);
}

const STEPS = [
  "Cargando platos y reglas",
  "Componiendo plan",
  "Revisando nutricion",
  "Guardando plan",
];

export default function GeneratePage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [weekStart, setWeekStart] = useState(getNextMonday);
  const [people, setPeople] = useState(1);
  const [goal, setGoal] = useState("mantener");
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCurrentStep(0);

    // Simulate step progression while the action runs
    const stepInterval = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev < STEPS.length - 1) return prev + 1;
        return prev;
      });
    }, 8000);

    startTransition(async () => {
      try {
        const result: GenerateResult = await generatePlan({
          weekStart,
          people,
          goal,
        });

        clearInterval(stepInterval);

        if (result.ok) {
          router.push("/app/plan");
        } else {
          setError(result.reason);
        }
      } catch (err) {
        clearInterval(stepInterval);
        setError(
          err instanceof Error ? err.message : "Error generando el plan",
        );
      }
    });
  }

  if (isPending) {
    return (
      <div>
        <h1 className="mb-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Generando...
        </h1>
        <div className="space-y-2 font-mono text-sm">
          {STEPS.map((step, i) => {
            const isDone = i < currentStep;
            const isCurrent = i === currentStep;
            return (
              <div
                key={step}
                className={`flex items-center gap-2 ${
                  isDone
                    ? "text-primary"
                    : isCurrent
                      ? "text-foreground"
                      : "text-muted-foreground/40"
                }`}
              >
                <span className="w-4 text-center">
                  {isDone ? "\u2713" : isCurrent ? "\u00B7" : " "}
                </span>
                <span className={isCurrent ? "animate-pulse" : ""}>
                  {step}
                  {isCurrent ? "..." : ""}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-6 text-xs font-bold uppercase tracking-wider text-muted-foreground">
        Nuevo plan
      </h1>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="weekStart"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            Semana
          </label>
          <input
            id="weekStart"
            type="date"
            value={weekStart}
            onChange={(e) => setWeekStart(e.target.value)}
            className="w-full border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="people"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            Personas
          </label>
          <input
            id="people"
            type="number"
            min={1}
            max={10}
            value={people}
            onChange={(e) => setPeople(Number(e.target.value))}
            className="w-full border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="goal"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
          >
            Objetivo
          </label>
          <select
            id="goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="mantener">Mantener</option>
            <option value="definir">Definir</option>
            <option value="volumen">Volumen</option>
          </select>
        </div>

        {error && (
          <div className="border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="w-full bg-primary py-3 text-xs font-bold uppercase tracking-wider text-primary-foreground"
        >
          Generar
        </button>
      </form>
    </div>
  );
}
