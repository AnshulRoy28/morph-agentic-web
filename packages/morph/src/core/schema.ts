// Copied from vendor/agentify-website/runtime/actions.js (Apache-2.0, Cognizant AI Labs),
// typed but otherwise unchanged, so Morph rejects at register() time exactly what the
// runtime would reject at boot. test/core/schema.test.ts checks parity with the vendored file.

export type JSONSchema = {
  type: "object" | "array" | "string" | "integer" | "number" | "boolean";
  properties?: Record<string, JSONSchema>;
  required?: string[];
  additionalProperties?: false;
  items?: JSONSchema;
  enum?: unknown[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  format?: "date" | "email";
  title?: string;
  description?: string;
  default?: unknown;
  [extension: `x-${string}`]: unknown;
};

const plain = (v: unknown): boolean =>
  !!v && typeof v === "object" && !Array.isArray(v);

const keywords = new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "format", "title", "description", "default"]);

export function checkSchema(schema: any, depth = 0): void {
  if (!plain(schema) || depth > 8) throw new Error("Invalid action schema.");
  for (const key of Object.keys(schema)) if (!keywords.has(key) && !key.startsWith("x-")) throw new Error(`Unsupported action schema keyword: ${key}`);
  if (!["object", "array", "string", "integer", "number", "boolean"].includes(schema.type)) throw new Error("Action schema requires a supported type.");
  if (schema.enum && (!Array.isArray(schema.enum) || !schema.enum.length)) throw new Error("Invalid enum.");
  if (schema.format && !["date", "email"].includes(schema.format)) throw new Error("Supported formats: date, email.");
  for (const key of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"]) {
    if (schema[key] !== undefined && !Number.isFinite(schema[key])) throw new Error(`Invalid ${key}.`);
  }
  if (schema.type === "object") {
    if (!plain(schema.properties)) throw new Error("Object schema requires properties.");
    if (schema.additionalProperties !== undefined && schema.additionalProperties !== false) throw new Error("Action objects must reject extra fields.");
    if (schema.required && (!Array.isArray(schema.required) || schema.required.some((k: string) => !Object.hasOwn(schema.properties, k)))) throw new Error("Invalid required fields.");
    Object.values(schema.properties).forEach(s => checkSchema(s, depth + 1));
  }
  if (schema.type === "array") checkSchema(schema.items, depth + 1);
}
