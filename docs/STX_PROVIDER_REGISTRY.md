# STX Provider Registry

The provider registry gives STX a durable provider identity and provenance layer. It is separate from runtime provider health, adapter capability definitions, and source health. It does not participate in provider ordering, resolution, or playback.

## Provider record

Each provider record is scoped to a workspace and uses a stable normalized `providerKey`. Re-registering the same key updates the existing record rather than creating a duplicate. The record contains:

- `name` and optional `adapterId`
- classification: `authMode`, `validity`, `authorization`, `delivery`, and `playlist`
- `confidence` and evidence references
- linked `sourceIds`

All classification dimensions default to `unknown`. Supported values are validated; unsupported guesses are rejected. Evidence references must resolve to an existing workspace analysis, capture, finding, or evidence-part record.

## Source provenance

`linkSourceProvider` links an existing source to a provider only when the source, playlist, and provider belong to the same workspace and the source belongs to the selected playlist. It updates the source, playlist, provider, and workspace records and emits `source.provider-linked` with the selected confidence.

## Boundaries

- Provider health and capability modules remain runtime/adapter concerns.
- Unknown identity and classification are valid states.
- The registry does not store tokens, cookies, signed URL values, or raw request credentials.
- No provider execution order, adapter behavior, fallback logic, or production playback path is changed.

## Validation

Run `node tests/stx-provider-registry.test.js` or the complete focused STX chain in `.github/workflows/tests.yml`.
