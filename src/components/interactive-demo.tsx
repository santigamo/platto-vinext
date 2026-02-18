"use client";

import { useEffect, useRef, useState } from "react";

const steps = [
  { id: 1, label: "Upload", title: "Upload your old diet" },
  { id: 2, label: "Plan", title: "Your weekly plan" },
  { id: 3, label: "Shop", title: "Grocery list" },
];

const mealPlan = {
  Monday: {
    Breakfast: "Greek yogurt with walnuts",
    Lunch: "Grilled chicken with rice & veggies",
    Snack: "Protein shake",
    Dinner: "Stuffed peppers with cheese",
  },
  Tuesday: {
    Breakfast: "Oatmeal with banana",
    Lunch: "Lentils with vegetables & serrano ham",
    Snack: "Protein shake",
    Dinner: "Chicken broth with gluten-free noodles",
  },
  Wednesday: {
    Breakfast: "Greek yogurt with oats",
    Lunch: "Grilled pork loin with green beans",
    Snack: "Protein shake",
    Dinner: "Sushi + gelatin",
  },
  Thursday: {
    Breakfast: "Greek yogurt with walnuts",
    Lunch: "Beef burgers with mushrooms",
    Snack: "Protein shake",
    Dinner: "Baked salmon with asparagus",
  },
  Friday: {
    Breakfast: "Apple",
    Lunch: "Lentils with vegetables & serrano ham",
    Snack: "Protein shake",
    Dinner: "Chicken broth with meatballs",
  },
};

const groceryList = [
  { item: "Chicken breast", qty: "1.2 kg", category: "Protein" },
  { item: "Pork loin", qty: "400 g", category: "Protein" },
  { item: "Beef mince", qty: "500 g", category: "Protein" },
  { item: "Salmon fillet", qty: "300 g", category: "Protein" },
  { item: "Serrano ham", qty: "150 g", category: "Protein" },
  { item: "Greek yogurt", qty: "6 units", category: "Dairy" },
  { item: "Cheese", qty: "200 g", category: "Dairy" },
  { item: "Eggs", qty: "6 units", category: "Dairy" },
  { item: "Rice", qty: "500 g", category: "Grains" },
  { item: "Oats", qty: "300 g", category: "Grains" },
  { item: "GF noodles", qty: "250 g", category: "Grains" },
  { item: "Lentils (jar)", qty: "2 units", category: "Grains" },
  { item: "Green beans", qty: "400 g", category: "Vegetables" },
  { item: "Mushrooms", qty: "250 g", category: "Vegetables" },
  { item: "Peppers", qty: "4 units", category: "Vegetables" },
  { item: "Asparagus", qty: "1 bunch", category: "Vegetables" },
  { item: "Bananas", qty: "3 units", category: "Fruit" },
  { item: "Apples", qty: "3 units", category: "Fruit" },
  { item: "Walnuts", qty: "150 g", category: "Other" },
  { item: "Protein powder", qty: "500 g", category: "Other" },
];

const VISIBLE_GROCERY_COUNT = 8;
const visibleGrocery = groceryList.slice(0, VISIBLE_GROCERY_COUNT);
const hiddenCount = groceryList.length - VISIBLE_GROCERY_COUNT;
const visibleCategories = [...new Set(visibleGrocery.map((i) => i.category))];

type DayKey = keyof typeof mealPlan;

function UploadStep({ onSelectSample }: { onSelectSample: () => void }) {
  const [dragging, setDragging] = useState(false);

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-8">
      <button
        type="button"
        onClick={onSelectSample}
        onDragEnter={() => setDragging(true)}
        onDragLeave={() => setDragging(false)}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onSelectSample();
        }}
        className={`flex flex-col items-center justify-center w-full max-w-md border-2 border-dashed p-8 sm:p-12 transition-all cursor-pointer ${
          dragging
            ? "border-primary bg-primary/10"
            : "border-border hover:border-muted-foreground bg-muted/50"
        }`}
      >
        <svg
          aria-hidden="true"
          width="48"
          height="48"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-muted-foreground mb-4"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
        <p className="text-sm font-medium text-foreground">
          Drop your old diet photo here
        </p>
        <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG</p>
      </button>

      <div className="w-full max-w-md">
        <p className="text-xs text-muted-foreground mb-3 uppercase tracking-wider">
          Or try with a sample
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {["Week 12 — Mar 2025", "Week 24 — Jun 2025"].map((label) => (
            <button
              key={label}
              type="button"
              onClick={onSelectSample}
              className="flex items-center gap-3 border border-border px-4 py-3 text-left hover:border-primary hover:bg-primary/10 transition-all"
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-muted-foreground shrink-0"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <span className="text-xs text-muted-foreground">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PlanStep() {
  const days = Object.keys(mealPlan) as DayKey[];
  const [selectedDay, setSelectedDay] = useState<DayKey>("Monday");
  const meals = mealPlan[selectedDay];

  return (
    <div className="py-4">
      <div className="flex gap-1 mb-6 overflow-x-auto pb-1">
        {days.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => setSelectedDay(day)}
            className={`px-3 py-1.5 text-xs whitespace-nowrap transition-all ${
              selectedDay === day
                ? "bg-primary text-primary-foreground font-medium"
                : "bg-muted text-muted-foreground hover:bg-border"
            }`}
          >
            {day.slice(0, 3)}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {Object.entries(meals).map(([meal, dish]) => (
          <div
            key={meal}
            className="flex items-start gap-4 border border-border p-4"
          >
            <span className="text-xs text-muted-foreground uppercase tracking-wider w-20 shrink-0 pt-0.5">
              {meal}
            </span>
            <span className="text-sm text-foreground">{dish}</span>
          </div>
        ))}
      </div>

      <div className="mt-6 border-t border-border pt-4">
        <p className="text-xs text-muted-foreground mb-2">
          Rules applied from your nutritionist:
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            "Milk: always skim, lactose-free",
            "Bread: always whole grain",
            "3L water/day",
            "Legumes: pre-cooked (glass jar)",
          ].map((rule) => (
            <span
              key={rule}
              className="text-xs bg-muted text-muted-foreground px-2 py-1"
            >
              {rule}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function ShoppingStep() {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (item: string) => {
    const next = new Set(checked);
    if (next.has(item)) next.delete(item);
    else next.add(item);
    setChecked(next);
  };

  const toggleCategory = (cat: string) => {
    const next = new Set(collapsed);
    if (next.has(cat)) next.delete(cat);
    else next.add(cat);
    setCollapsed(next);
  };

  const total = groceryList.length;
  const done = checked.size;

  return (
    <div className="py-4">
      <div className="flex items-center gap-3 mb-6">
        <div
          className="flex-1 h-1.5 bg-muted overflow-hidden"
          role="progressbar"
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={total}
        >
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${(done / total) * 100}%` }}
          />
        </div>
        <span className="text-xs text-muted-foreground">
          {done}/{total}
        </span>
      </div>

      <div className="space-y-5">
        {visibleCategories.map((cat) => {
          const items = visibleGrocery.filter((i) => i.category === cat);
          const isCollapsed = collapsed.has(cat);
          return (
            <div key={cat}>
              <button
                type="button"
                onClick={() => toggleCategory(cat)}
                className="flex items-center gap-2 mb-2 group"
              >
                <svg
                  aria-hidden="true"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className={`text-muted-foreground transition-transform ${isCollapsed ? "" : "rotate-90"}`}
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">
                  {cat}
                </span>
                <span className="text-xs text-muted-foreground/60">
                  {items.length}
                </span>
              </button>
              {!isCollapsed && (
                <div className="space-y-1">
                  {items.map(({ item, qty }) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggle(item)}
                      className={`flex items-center justify-between w-full px-3 py-2 text-left transition-all border ${
                        checked.has(item)
                          ? "border-primary/30 bg-primary/10"
                          : "border-border hover:border-muted-foreground/30"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-4 h-4 border flex items-center justify-center shrink-0 ${
                            checked.has(item)
                              ? "border-primary bg-primary"
                              : "border-muted-foreground/40"
                          }`}
                        >
                          {checked.has(item) && (
                            <svg
                              aria-hidden="true"
                              width="10"
                              height="10"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="white"
                              strokeWidth="3"
                            >
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </div>
                        <span
                          className={`text-sm ${
                            checked.has(item)
                              ? "text-muted-foreground line-through"
                              : "text-foreground"
                          }`}
                        >
                          {item}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {qty}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground mt-4">
        … and {hiddenCount} more items
      </p>
    </div>
  );
}

// Plan → Shop → Upload
const CYCLE_ORDER = [2, 3, 1];
const CYCLE_INTERVAL = 5000;

export function InteractiveDemo() {
  const [activeStep, setActiveStep] = useState(2);
  const stoppedRef = useRef(false);

  useEffect(() => {
    if (stoppedRef.current) return;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReducedMotion) return;
    const id = setInterval(() => {
      if (stoppedRef.current) return;
      setActiveStep((prev) => {
        const idx = CYCLE_ORDER.indexOf(prev);
        return CYCLE_ORDER[(idx + 1) % CYCLE_ORDER.length];
      });
    }, CYCLE_INTERVAL);
    return () => clearInterval(id);
  }, []);

  const handleStepClick = (stepId: number) => {
    stoppedRef.current = true;
    setActiveStep(stepId);
  };

  return (
    <div className="w-full border border-border p-4 sm:p-6">
      {/* App header */}
      <div className="flex items-center justify-between mb-8 pb-4 border-b border-border">
        <span className="text-sm font-medium text-foreground tracking-tight">
          platto
        </span>
        <span className="text-xs text-muted-foreground">Week 7 — Feb 2026</span>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-1 mb-8">
        {steps.map((step, i) => (
          <div key={step.id} className="flex items-center gap-1 flex-1">
            <button
              type="button"
              onClick={() => handleStepClick(step.id)}
              className={`flex items-center gap-2 px-3 py-2 text-xs transition-all w-full ${
                activeStep === step.id
                  ? "bg-foreground text-background"
                  : "bg-muted text-muted-foreground hover:bg-border hover:text-foreground"
              }`}
            >
              <span className="font-medium">{step.id}</span>
              <span>{step.label}</span>
            </button>
            {i < steps.length - 1 && (
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-muted-foreground/40 shrink-0 hidden sm:block"
              >
                <polyline points="9 18 15 12 9 6" />
              </svg>
            )}
          </div>
        ))}
      </div>

      {/* Step title */}
      <h2 className="text-lg font-medium text-foreground mb-2">
        {steps[activeStep - 1].title}
      </h2>
      <div className="h-px bg-border mb-4" />

      {/* Step content */}
      {activeStep === 1 && (
        <UploadStep onSelectSample={() => handleStepClick(2)} />
      )}
      {activeStep === 2 && <PlanStep />}
      {activeStep === 3 && <ShoppingStep />}
    </div>
  );
}
