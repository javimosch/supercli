"use strict";

function invalid(message) {
  return Object.assign(new Error(message), { code: 85, type: "invalid_argument", recoverable: false });
}

function requireValueFlags(flags, names) {
  for (const name of names) {
    if (typeof flags[name] === "boolean") throw invalid(`--${name} requires a value`);
  }
}

function matchesType(value, type) {
  if (Array.isArray(type)) return type.some(item => matchesType(value, item));
  switch (type) {
    case "string": return typeof value === "string";
    case "boolean": return typeof value === "boolean" || value === "true" || value === "false";
    case "number":
    case "integer": {
      if (typeof value !== "number" && typeof value !== "string") return false;
      if (typeof value === "string" && value.trim() === "") return false;
      const number = Number(value);
      return Number.isFinite(number) && (type !== "integer" || Number.isInteger(number));
    }
    case "array":
    case "object": {
      let parsed = value;
      if (typeof value === "string") {
        try { parsed = JSON.parse(value); } catch { return false; }
      }
      return type === "array" ? Array.isArray(parsed) : parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
    }
    case "null": return value === null;
    // Existing manifests can name application-specific types.
    default: return true;
  }
}

function validateCommandArguments(command, values) {
  const definitions = Array.isArray(command.args) ? command.args : [];
  const missing = definitions.filter(arg => {
    const nullable = arg.type === "null" || (Array.isArray(arg.type) && arg.type.includes("null"));
    return arg.required && (values[arg.name] === undefined || (values[arg.name] === null && !nullable) || values[arg.name] === "");
  });
  if (missing.length) {
    throw Object.assign(new Error(`Missing required arguments: ${missing.map(arg => "--" + arg.name).join(", ")}`), {
      code: 82, type: "validation_error", recoverable: false,
      suggestions: [`Run: supercli inspect ${command.namespace} ${command.resource} ${command.action}`],
    });
  }

  // Unspecified schemas and explicit passthrough commands retain free-form arguments.
  if (!Array.isArray(command.args) || command.adapterConfig?.passthrough === true) return;
  if (values.__positionalArgs !== undefined) throw invalid("Unexpected positional arguments");
  const positional = command.adapterConfig?.positionalArgs || [];
  const known = new Set([...definitions.map(arg => arg.name), ...positional]);
  for (const name of Object.keys(values)) {
    if (!known.has(name) && command.input_schema?.additionalProperties !== true) throw invalid(`Unknown argument: --${name}`);
  }
  for (const arg of definitions) {
    if (values[arg.name] !== undefined && !matchesType(values[arg.name], arg.type || "string")) {
      throw invalid(`Invalid value for --${arg.name}: expected ${Array.isArray(arg.type) ? arg.type.join(" or ") : arg.type || "string"}`);
    }
  }
}

module.exports = { requireValueFlags, validateCommandArguments };
