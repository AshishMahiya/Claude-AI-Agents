{
  "version": 1,
  "frameworkVersion": "{{PLUGIN_VERSION}}",
  "namespaces": ["index", "arch", "search", "cache", "git", "docs", "board", "metrics"{{#HAS_DB}}, "db"{{/HAS_DB}}],
  "database": { "enabled": {{HAS_DB_BOOL}}{{#HAS_DB}}, "dumpCommand": "{{DB_DUMP_COMMAND}}"{{/HAS_DB}} },
  "commands": { "build": "{{BUILD_CMD}}", "test": "{{TEST_CMD}}", "lint": "{{LINT_CMD}}", "install": "{{INSTALL_CMD}}" },
  "layers": {
    "frontend": {{FRONTEND_LAYER_GLOBS_JSON}},
    "backend": {{BACKEND_LAYER_GLOBS_JSON}}{{#HAS_DB}},
    "database": {{DATABASE_LAYER_GLOBS_JSON}}{{/HAS_DB}}
  },
  "ignore": {{PROJECT_IGNORE_GLOBS_JSON}},
  "moduleRules": {{MODULE_RULES_JSON}},
  "docs": { "roots": ["docs"]{{#HAS_API_SPEC}}, "apiSpec": "{{API_SPEC_PATH}}"{{/HAS_API_SPEC}} },
  "board": { "commit": true },
  "generated": {
    "frontendLanguage": "{{FRONTEND_LANGUAGE}}",
    "backendLanguage": "{{BACKEND_LANGUAGE}}",
    "database": "{{DATABASE_CHOICE}}",
    "stackPackIds": {{STACK_PACK_IDS_JSON}}
  },
  "overrides": {},
  "_meta": { "generatedAt": "{{ISO_TIMESTAMP}}", "pluginVersion": "{{PLUGIN_VERSION}}" }
}
