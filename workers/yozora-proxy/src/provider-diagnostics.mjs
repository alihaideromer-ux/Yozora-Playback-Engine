/**
 * Shared provider-stage diagnostics. Keep details compact and avoid storing
 * full upstream URLs or response bodies in routine diagnostic records.
 */
export function createProviderDiagnostics(provider) {
  const stages = [];
  function snapshot() {
    return { provider, stages: stages.map(stage => ({ ...stage })) };
  }
  return {
    async run(name, operation) {
      const startedAt = Date.now();
      try {
        const value = await operation();
        stages.push({ name, status: "success", durationMs: Date.now() - startedAt });
        return value;
      } catch (error) {
        const message = String(error?.message || error || "Unknown provider error").slice(0, 240);
        const stage = { name, status: "failed", durationMs: Date.now() - startedAt, message };
        if (Number.isFinite(Number(error?.status))) stage.upstreamStatus = Number(error.status);
        stages.push(stage);
        if (error && typeof error === "object") {
          error.provider = error.provider || provider;
          error.stage = error.stage || name;
          error.diagnostics = error.diagnostics || snapshot();
        }
        throw error;
      }
    },
    snapshot
  };
}
