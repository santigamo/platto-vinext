/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as dietPlanEntries from "../dietPlanEntries.js";
import type * as dietPlans from "../dietPlans.js";
import type * as dishIngredients from "../dishIngredients.js";
import type * as dishes from "../dishes.js";
import type * as imports from "../imports.js";
import type * as ingredients from "../ingredients.js";
import type * as lib_dishMetadata from "../lib/dishMetadata.js";
import type * as lib_normalize from "../lib/normalize.js";
import type * as lib_validators from "../lib/validators.js";
import type * as rules from "../rules.js";
import type * as waitlist from "../waitlist.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  dietPlanEntries: typeof dietPlanEntries;
  dietPlans: typeof dietPlans;
  dishIngredients: typeof dishIngredients;
  dishes: typeof dishes;
  imports: typeof imports;
  ingredients: typeof ingredients;
  "lib/dishMetadata": typeof lib_dishMetadata;
  "lib/normalize": typeof lib_normalize;
  "lib/validators": typeof lib_validators;
  rules: typeof rules;
  waitlist: typeof waitlist;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
