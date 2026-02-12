export type Unit = "g" | "ml" | "unidad";

export type UnitConversions = {
  gramsPerUnit?: number;
  gramsPerMl?: number;
};

export type ConvertQuantityResult =
  | { ok: true; quantity: number }
  | { ok: false; reason: string };

export function convertQuantity(params: {
  quantity: number;
  fromUnit: Unit;
  toUnit: Unit;
  conversions: UnitConversions;
}): ConvertQuantityResult {
  const { quantity, fromUnit, toUnit, conversions } = params;

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return {
      ok: false,
      reason: `quantity must be a positive finite number (got ${quantity})`,
    };
  }

  if (fromUnit === toUnit) {
    return { ok: true, quantity };
  }

  if (fromUnit === "unidad" && toUnit === "g") {
    const gramsPerUnit = conversions.gramsPerUnit;
    if (
      gramsPerUnit === undefined ||
      !Number.isFinite(gramsPerUnit) ||
      gramsPerUnit <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerUnit to convert unidad -> g",
      };
    }
    return { ok: true, quantity: quantity * gramsPerUnit };
  }

  if (fromUnit === "g" && toUnit === "unidad") {
    const gramsPerUnit = conversions.gramsPerUnit;
    if (
      gramsPerUnit === undefined ||
      !Number.isFinite(gramsPerUnit) ||
      gramsPerUnit <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerUnit to convert g -> unidad",
      };
    }
    return { ok: true, quantity: quantity / gramsPerUnit };
  }

  if (fromUnit === "ml" && toUnit === "g") {
    const gramsPerMl = conversions.gramsPerMl;
    if (
      gramsPerMl === undefined ||
      !Number.isFinite(gramsPerMl) ||
      gramsPerMl <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerMl to convert ml -> g",
      };
    }
    return { ok: true, quantity: quantity * gramsPerMl };
  }

  if (fromUnit === "g" && toUnit === "ml") {
    const gramsPerMl = conversions.gramsPerMl;
    if (
      gramsPerMl === undefined ||
      !Number.isFinite(gramsPerMl) ||
      gramsPerMl <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerMl to convert g -> ml",
      };
    }
    return { ok: true, quantity: quantity / gramsPerMl };
  }

  if (fromUnit === "unidad" && toUnit === "ml") {
    const gramsPerUnit = conversions.gramsPerUnit;
    const gramsPerMl = conversions.gramsPerMl;
    if (
      gramsPerUnit === undefined ||
      !Number.isFinite(gramsPerUnit) ||
      gramsPerUnit <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerUnit to convert unidad -> ml",
      };
    }
    if (
      gramsPerMl === undefined ||
      !Number.isFinite(gramsPerMl) ||
      gramsPerMl <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerMl to convert unidad -> ml",
      };
    }
    return { ok: true, quantity: (quantity * gramsPerUnit) / gramsPerMl };
  }

  if (fromUnit === "ml" && toUnit === "unidad") {
    const gramsPerUnit = conversions.gramsPerUnit;
    const gramsPerMl = conversions.gramsPerMl;
    if (
      gramsPerMl === undefined ||
      !Number.isFinite(gramsPerMl) ||
      gramsPerMl <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerMl to convert ml -> unidad",
      };
    }
    if (
      gramsPerUnit === undefined ||
      !Number.isFinite(gramsPerUnit) ||
      gramsPerUnit <= 0
    ) {
      return {
        ok: false,
        reason: "missing conversions.gramsPerUnit to convert ml -> unidad",
      };
    }
    return { ok: true, quantity: (quantity * gramsPerMl) / gramsPerUnit };
  }

  return {
    ok: false,
    reason: `unsupported unit conversion: ${fromUnit} -> ${toUnit}`,
  };
}
