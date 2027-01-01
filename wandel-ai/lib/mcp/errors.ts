export class McpError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 502,
    readonly context?: Record<string, string>,
  ) {
    super(message);
    this.name = "McpError";
  }
}

export function publicError(error: unknown) {
  if (error instanceof McpError) {
    return { error: error.message, code: error.code, status: error.status };
  }
  return {
    error: "No se pudo completar la operación MCP.",
    code: "MCP_OPERATION_FAILED",
    status: 500,
  };
}
