// Minimal JSON-schema-subset validator: type, required, enum, properties,
// items, minLength. Enough to reject malformed task/result/error payloads
// with field-level errors, without pulling in a validation dependency.

export interface MiniSchema {
  type?: "object" | "array" | "string" | "number" | "boolean";
  required?: string[];
  properties?: Record<string, MiniSchema>;
  items?: MiniSchema;
  enum?: unknown[];
  minLength?: number;
}

export function validate(schema: MiniSchema, value: unknown, path = "$"): string[] {
  const errors: string[] = [];
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${path}: expected one of ${JSON.stringify(schema.enum)}, got ${JSON.stringify(value)}`);
    return errors;
  }
  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      errors.push(`${path}: expected object`);
      return errors;
    }
    const obj = value as Record<string, unknown>;
    for (const req of schema.required ?? []) {
      if (!(req in obj)) errors.push(`${path}.${req}: required field missing`);
    }
    for (const [key, propSchema] of Object.entries(schema.properties ?? {})) {
      if (key in obj) errors.push(...validate(propSchema, obj[key], `${path}.${key}`));
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) {
      errors.push(`${path}: expected array`);
      return errors;
    }
    if (schema.items) {
      value.forEach((item, i) => errors.push(...validate(schema.items!, item, `${path}[${i}]`)));
    }
  } else if (schema.type === "string") {
    if (typeof value !== "string") errors.push(`${path}: expected string`);
    else if (schema.minLength && value.length < schema.minLength) {
      errors.push(`${path}: must be at least ${schema.minLength} characters`);
    }
  } else if (schema.type === "number") {
    if (typeof value !== "number") errors.push(`${path}: expected number`);
  } else if (schema.type === "boolean") {
    if (typeof value !== "boolean") errors.push(`${path}: expected boolean`);
  }
  return errors;
}
