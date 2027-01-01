import { McpError } from "./errors";
import { safeHttpsRequest } from "./security";

export const MCP_PROTOCOL_VERSION = "2025-03-26";
let requestSequence = 0;

export type McpCredentials = {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  tokenUrl?: string;
  clientId?: string;
  clientSecret?: string;
  clientAuthMethod?: "none" | "client_secret_post" | "client_secret_basic";
  resource?: string;
  sessionId?: string;
  protocolVersion?: string;
};

export type McpServer = {
  id: string;
  name: string;
  server_url: string;
  credentials_encrypted: string | null;
  connected: boolean;
};

export function parseMcpResponse(contentType: string, body: string) {
  if (!body.trim()) return null;
  let candidate: unknown;
  if (contentType.toLowerCase().includes("text/event-stream")) {
    for (const event of body.split(/\r?\n\r?\n/)) {
      const data = event
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).replace(/^ /, ""))
        .join("\n");
      if (!data || data === "[DONE]") continue;
      try {
        candidate = JSON.parse(data);
        break;
      } catch {
        continue;
      }
    }
  } else if (contentType.toLowerCase().includes("application/json")) {
    try {
      candidate = JSON.parse(body);
    } catch {
      throw new McpError("El servidor MCP devolvió JSON no válido.", "MCP_PROTOCOL_ERROR", 502);
    }
  } else {
    throw new McpError("El servidor MCP devolvió un tipo de contenido no compatible.", "MCP_PROTOCOL_ERROR", 502);
  }

  if (candidate === undefined || candidate === null) return null;
  if (
    typeof candidate !== "object" ||
    (candidate as { jsonrpc?: unknown }).jsonrpc !== "2.0"
  ) {
    throw new McpError("La respuesta no cumple JSON-RPC 2.0.", "MCP_PROTOCOL_ERROR", 502);
  }
  return candidate as Record<string, unknown>;
}

async function sendMessage(
  server: McpServer,
  credentials: McpCredentials,
  message: Record<string, unknown>,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (credentials.accessToken) headers.Authorization = `Bearer ${credentials.accessToken}`;
  if (credentials.sessionId) headers["Mcp-Session-Id"] = credentials.sessionId;
  if (credentials.protocolVersion) headers["MCP-Protocol-Version"] = credentials.protocolVersion;
  const encoded = JSON.stringify(message);
  const response = await safeHttpsRequest(server.server_url, {
    method: "POST",
    headers,
    body: encoded,
  });
  if (response.status === 401) {
    const authenticate = response.headers["www-authenticate"];
    const challenge = Array.isArray(authenticate) ? authenticate.join(", ") : authenticate;
    throw new McpError(
      "El servidor MCP requiere autorización OAuth.",
      "MCP_OAUTH_REQUIRED",
      401,
      challenge ? { wwwAuthenticate: challenge.slice(0, 16_384) } : undefined,
    );
  }
  if (response.status === 404 || response.status === 410) {
    throw new McpError("La sesión MCP caducó; vuelve a conectar el servidor.", "MCP_SESSION_EXPIRED", 409);
  }
  if (response.status < 200 || response.status >= 300) {
    throw new McpError(`El servidor MCP respondió HTTP ${response.status}.`, "MCP_REMOTE_STATUS", 502);
  }
  const sessionId = response.headers["mcp-session-id"];
  if (typeof sessionId === "string" && /^[\x21-\x7e]{1,2048}$/.test(sessionId)) {
    credentials.sessionId = sessionId;
  } else if (sessionId !== undefined) {
    throw new McpError("El servidor MCP devolvió un identificador de sesión no válido.", "MCP_PROTOCOL_ERROR", 502);
  }
  return parseMcpResponse(
    String(response.headers["content-type"] ?? ""),
    response.body.toString("utf8"),
  );
}

async function request(
  server: McpServer,
  credentials: McpCredentials,
  method: string,
  params?: unknown,
) {
  const id = ++requestSequence;
  const response = await sendMessage(server, credentials, {
    jsonrpc: "2.0",
    id,
    method,
    ...(params === undefined ? {} : { params }),
  });
  if (!response || response.id !== id) {
    throw new McpError("No se recibió una respuesta MCP válida.", "MCP_PROTOCOL_ERROR", 502);
  }
  if (response.error) {
    throw new McpError(`La solicitud MCP '${method}' falló.`, "MCP_TOOL_ERROR", 502);
  }
  return response.result;
}

export async function initializeMcp(server: McpServer, credentials: McpCredentials) {
  const initialized = await request(server, credentials, "initialize", {
    protocolVersion: MCP_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "Wandel AI", version: "1.0.0" },
  });
  if (!initialized || typeof initialized !== "object") {
    throw new McpError("El servidor MCP no devolvió una inicialización válida.", "MCP_PROTOCOL_ERROR", 502);
  }
  const protocolVersion =
    typeof (initialized as { protocolVersion?: unknown }).protocolVersion === "string"
      ? (initialized as { protocolVersion: string }).protocolVersion
      : MCP_PROTOCOL_VERSION;
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(protocolVersion)) {
    throw new McpError("El servidor MCP devolvió una versión de protocolo no válida.", "MCP_PROTOCOL_ERROR", 502);
  }
  credentials.protocolVersion = protocolVersion;
  await sendMessage(server, credentials, {
    jsonrpc: "2.0",
    method: "notifications/initialized",
  });
  return initialized;
}

export async function listMcpTools(server: McpServer, credentials: McpCredentials) {
  const result = await request(server, credentials, "tools/list", {});
  const tools = result && typeof result === "object" ? (result as { tools?: unknown }).tools : null;
  if (!Array.isArray(tools)) {
    throw new McpError("El servidor MCP devolvió una lista de herramientas no válida.", "MCP_PROTOCOL_ERROR", 502);
  }
  return tools;
}

export async function callMcpTool(
  server: McpServer,
  credentials: McpCredentials,
  name: string,
  arguments_: Record<string, unknown>,
) {
  return request(server, credentials, "tools/call", { name, arguments: arguments_ });
}
