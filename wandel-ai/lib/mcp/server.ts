import { createHash, randomBytes } from "node:crypto";
import { McpError } from "./errors";
import { decryptSecret, encryptSecret } from "./crypto";
import type { McpCredentials, McpServer } from "./protocol";
import { initializeMcp } from "./protocol";
import { safeHttpsRequest, validateRemoteUrl } from "./security";
import { discoverOAuthServer, registerDynamicOAuthClient } from "./oauth-discovery";

type Supabase = Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>;

export type OAuthPending = {
  createdAt: number;
  verifier: string;
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret?: string;
  clientAuthMethod: "none" | "client_secret_post" | "client_secret_basic";
  resource?: string;
  redirectUri: string;
  scopes: string[];
};

export function errorResponse(error: unknown) {
  if (error instanceof McpError) {
    const response = { error: error.message, code: error.code };
    return Response.json(response, { status: error.status, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(
    { error: "No se pudo completar la operación MCP.", code: "MCP_OPERATION_FAILED" },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export async function readJson(request: Request, maxBytes = 64 * 1024) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > maxBytes) {
    throw new McpError("La solicitud es demasiado grande.", "MCP_REQUEST_TOO_LARGE", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new McpError("La solicitud debe incluir JSON.", "MCP_JSON_REQUIRED", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new McpError("La solicitud es demasiado grande.", "MCP_REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof McpError) throw error;
    throw new McpError("El cuerpo JSON no es válido.", "MCP_JSON_INVALID", 400);
  }
}

export async function getOwnedServer(supabase: Supabase, id: string) {
  const { data, error } = await supabase
    .from("mcp_servers")
    .select("id, name, server_url, connected, protocol_version, credentials_encrypted, oauth_pending_encrypted, oauth_state_hash")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new McpError("No se pudo cargar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
  }
  if (!data) throw new McpError("Servidor MCP no encontrado.", "MCP_SERVER_NOT_FOUND", 404);
  return data as McpServer & {
    protocol_version: string | null;
    oauth_pending_encrypted: string | null;
    oauth_state_hash: string | null;
  };
}
export function credentialsFor(server: McpServer) {
  return decryptSecret<McpCredentials>(server.credentials_encrypted) ?? {};
}

export async function saveCredentials(
  supabase: Supabase,
  serverId: string,
  credentials: McpCredentials,
  values: Record<string, unknown> = {},
) {
  const credentials_encrypted = encryptSecret(credentials);
  const { error } = await supabase
    .from("mcp_servers")
    .update({ ...values, credentials_encrypted, updated_at: new Date().toISOString() })
    .eq("id", serverId);
  if (error) throw new McpError("No se pudo guardar el servidor MCP.", "MCP_STORAGE_ERROR", 503);
}

export async function connectMcpServer(
  supabase: Supabase,
  server: McpServer,
  credentials: McpCredentials,
) {
  await validateRemoteUrl(server.server_url);
  credentials.sessionId = undefined;
  credentials.protocolVersion = undefined;
  await initializeMcp(server, credentials);
  await saveCredentials(supabase, server.id, credentials, {
    connected: true,
    protocol_version: credentials.protocolVersion,
    oauth_pending_encrypted: null,
    oauth_state_hash: null,
  });
}

export function appRedirectUri() {
  const redirectUri = process.env.WANDEL_MCP_OAUTH_REDIRECT_URI;
  if (!redirectUri) {
    throw new McpError(
      "WANDEL_MCP_OAUTH_REDIRECT_URI no está configurada.",
      "MCP_OAUTH_NOT_CONFIGURED",
      503,
    );
  }
  const parsed = new URL(redirectUri);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
    throw new McpError("La URI de retorno OAuth debe usar HTTPS.", "MCP_OAUTH_NOT_CONFIGURED", 503);
  }
  return parsed.toString();
}

export async function beginOAuth(
  supabase: Supabase,
  server: McpServer,
  input: Record<string, unknown>,
) {
  const authorizationUrl = input.authorizationUrl ?? input.authorizationEndpoint;
  const tokenUrl = input.tokenUrl ?? input.tokenEndpoint;
  const clientId = input.clientId;
  const clientSecret = input.clientSecret;
  const clientAuthMethod =
    input.clientAuthMethod ??
    (typeof clientSecret === "string" && clientSecret ? "client_secret_post" : "none");
  if (
    typeof authorizationUrl !== "string" ||
    typeof tokenUrl !== "string" ||
    typeof clientId !== "string" ||
    !clientId.trim() ||
    clientId.length > 512 ||
    (clientSecret !== undefined && (typeof clientSecret !== "string" || clientSecret.length > 4096)) ||
    (clientAuthMethod !== "none" &&
      clientAuthMethod !== "client_secret_post" &&
      clientAuthMethod !== "client_secret_basic") ||
    (clientAuthMethod === "client_secret_basic" && !clientSecret)
  ) {
    throw new McpError(
      "Se requieren authorizationUrl (o authorizationEndpoint), tokenUrl (o tokenEndpoint) y clientId OAuth.",
      "MCP_OAUTH_CONFIG_INVALID",
      400,
    );
  }
  await validateRemoteUrl(authorizationUrl);
  await validateRemoteUrl(tokenUrl);
  if (input.resource !== undefined && typeof input.resource !== "string") {
    throw new McpError("resource debe ser una URL HTTPS pública.", "MCP_OAUTH_CONFIG_INVALID", 400);
  }
  let resourceUrl: string | undefined;
  if (typeof input.resource === "string") {
    resourceUrl = (await validateRemoteUrl(input.resource)).url.toString();
  }
  const scopes = Array.isArray(input.scopes)
    ? input.scopes
        .filter(
          (scope): scope is string =>
            typeof scope === "string" && /^[\x21\x23-\x5b\x5d-\x7e]{1,128}$/.test(scope),
        )
        .slice(0, 32)
    : [];
  const redirectUri = appRedirectUri();
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const pending: OAuthPending = {
    createdAt: Date.now(),
    verifier,
    authorizationUrl,
    tokenUrl,
    clientId: clientId.trim(),
    ...(typeof clientSecret === "string" && clientSecret ? { clientSecret } : {}),
    clientAuthMethod,
    ...(resourceUrl ? { resource: resourceUrl } : {}),
    redirectUri,
    scopes,
  };
  const { error } = await supabase
    .from("mcp_servers")
    .update({
      oauth_pending_encrypted: encryptSecret(pending),
      oauth_state_hash: createHash("sha256").update(state).digest("hex"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", server.id);
  if (error) throw new McpError("No se pudo iniciar OAuth MCP.", "MCP_STORAGE_ERROR", 503);

  const url = new URL(authorizationUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", pending.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  if (scopes.length) url.searchParams.set("scope", scopes.join(" "));
  if (resourceUrl) url.searchParams.set("resource", resourceUrl);
  return url.toString();
}

export async function finishOAuth(
  supabase: Supabase,
  userId: string,
  state: string | null,
  code: string | null,
) {
  if (!state || !code || state.length > 1024 || code.length > 4096) {
    throw new McpError("La respuesta OAuth está incompleta.", "MCP_OAUTH_RESPONSE_INVALID", 400);
  }
  const stateHash = createHash("sha256").update(state).digest("hex");
  const { data, error } = await supabase
    .from("mcp_servers")
    .select("id, name, server_url, connected, protocol_version, credentials_encrypted, oauth_pending_encrypted, oauth_state_hash")
    .eq("user_id", userId)
    .eq("oauth_state_hash", stateHash)
    .maybeSingle();
  if (error) throw new McpError("No se pudo cargar la conexión OAuth.", "MCP_STORAGE_ERROR", 503);
  if (!data?.oauth_pending_encrypted || data.oauth_state_hash !== stateHash) {
    throw new McpError("El estado OAuth no es válido o ya se utilizó.", "MCP_OAUTH_STATE_INVALID", 400);
  }
  const server = data as McpServer & { oauth_pending_encrypted: string; protocol_version: string | null };
  const pending = decryptSecret<OAuthPending>(server.oauth_pending_encrypted);
  if (!pending) throw new McpError("El estado OAuth ha caducado.", "MCP_OAUTH_STATE_INVALID", 400);
  if (!pending.createdAt || Date.now() - pending.createdAt > 15 * 60 * 1000) {
    throw new McpError("El estado OAuth ha caducado; inicia la autorización de nuevo.", "MCP_OAUTH_STATE_INVALID", 400);
  }
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: pending.redirectUri,
    code_verifier: pending.verifier,
  });
  if (pending.resource) form.set("resource", pending.resource);
  const tokenHeaders: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  if (pending.clientAuthMethod === "client_secret_basic" && pending.clientSecret) {
    formEncodeClientCredentials(tokenHeaders, pending.clientId, pending.clientSecret);
  } else if (pending.clientAuthMethod === "none") {
    form.set("client_id", pending.clientId);
  } else {
    form.set("client_id", pending.clientId);
    if (pending.clientSecret) form.set("client_secret", pending.clientSecret);
  }
  const response = await safeHttpsRequest(pending.tokenUrl, {
    method: "POST",
    headers: tokenHeaders,
    body: form.toString(),
    maxResponseBytes: 64 * 1024,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new McpError("El proveedor OAuth rechazó el código de autorización.", "MCP_OAUTH_EXCHANGE_FAILED", 502);
  }
  let tokenResult: Record<string, unknown>;
  try {
    tokenResult = JSON.parse(response.body.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new McpError("El proveedor OAuth devolvió una respuesta no válida.", "MCP_OAUTH_EXCHANGE_FAILED", 502);
  }
  if (
    typeof tokenResult.access_token !== "string" ||
    !/^[\x21-\x7e]{1,8192}$/.test(tokenResult.access_token) ||
    typeof tokenResult.token_type !== "string" ||
    tokenResult.token_type.toLowerCase() !== "bearer"
  ) {
    throw new McpError("El proveedor OAuth no devolvió un access token.", "MCP_OAUTH_EXCHANGE_FAILED", 502);
  }
  const credentials: McpCredentials = {
    accessToken: tokenResult.access_token,
    ...(typeof tokenResult.refresh_token === "string" ? { refreshToken: tokenResult.refresh_token } : {}),
    ...(typeof tokenResult.expires_in === "number"
      ? { expiresAt: Date.now() + Math.max(0, tokenResult.expires_in) * 1000 }
      : {}),
    tokenUrl: pending.tokenUrl,
    clientId: pending.clientId,
    ...(pending.clientSecret ? { clientSecret: pending.clientSecret } : {}),
    clientAuthMethod: pending.clientAuthMethod,
    ...(pending.resource ? { resource: pending.resource } : {}),
  };
  await saveCredentials(supabase, server.id, credentials, {
    oauth_pending_encrypted: null,
    oauth_state_hash: null,
    connected: false,
  });
  await connectMcpServer(supabase, server, credentials);
}

export async function refreshAccessToken(
  supabase: Supabase,
  server: McpServer,
  credentials: McpCredentials,
) {
  if (
    !credentials.refreshToken ||
    !credentials.tokenUrl ||
    !credentials.clientId ||
    (credentials.expiresAt && credentials.expiresAt > Date.now() + 60_000)
  ) {
    return credentials;
  }
  const form = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: credentials.refreshToken,
  });
  if (credentials.resource) form.set("resource", credentials.resource);
  const tokenHeaders: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  if (credentials.clientAuthMethod === "client_secret_basic" && credentials.clientSecret) {
    formEncodeClientCredentials(tokenHeaders, credentials.clientId, credentials.clientSecret);
  } else if (credentials.clientAuthMethod === "none") {
    form.set("client_id", credentials.clientId);
  } else {
    form.set("client_id", credentials.clientId);
    if (credentials.clientSecret) form.set("client_secret", credentials.clientSecret);
  }
  const response = await safeHttpsRequest(credentials.tokenUrl, {
    method: "POST",
    headers: tokenHeaders,
    body: form.toString(),
    maxResponseBytes: 64 * 1024,
  });
  let result: Record<string, unknown> = {};
  try {
    result = JSON.parse(response.body.toString("utf8")) as Record<string, unknown>;
  } catch {
    // The generic failure below intentionally does not expose provider responses.
  }
  if (
    response.status < 200 ||
    response.status >= 300 ||
    typeof result.access_token !== "string" ||
    !/^[\x21-\x7e]{1,8192}$/.test(result.access_token) ||
    (typeof result.token_type === "string" && result.token_type.toLowerCase() !== "bearer")
  ) {
    throw new McpError("La autorización MCP caducó; vuelve a autorizar el servidor.", "MCP_OAUTH_EXPIRED", 401);
  }
  credentials.accessToken = result.access_token;
  if (typeof result.refresh_token === "string") credentials.refreshToken = result.refresh_token;
  credentials.expiresAt =
    typeof result.expires_in === "number"
      ? Date.now() + Math.max(0, result.expires_in) * 1000
      : undefined;
  await saveCredentials(supabase, server.id, credentials);
  return credentials;
}

function formEncode(value: string) {
  return new URLSearchParams([["value", value]]).toString().slice("value=".length);
}

function formEncodeClientCredentials(headers: Record<string, string>, clientId: string, clientSecret: string) {
  const encoded = `${formEncode(clientId)}:${formEncode(clientSecret)}`;
  headers.Authorization = `Basic ${Buffer.from(encoded).toString("base64")}`;
}

export async function discoverAndStartOAuth(
  supabase: Supabase,
  server: McpServer,
  challenge?: string,
) {
  encryptSecret({});
  const discovery = await discoverOAuthServer(server.server_url, challenge);
  const redirectUri = appRedirectUri();
  let registrationErrorCode: string | undefined;
  let client: Awaited<ReturnType<typeof registerDynamicOAuthClient>> = null;
  try {
    client = await registerDynamicOAuthClient(discovery, redirectUri);
  } catch (error) {
    registrationErrorCode =
      error instanceof McpError ? error.code : "MCP_OAUTH_REGISTRATION_FAILED";
  }
  if (client) {
    const authorizationUrl = await beginOAuth(supabase, server, {
      authorizationEndpoint: discovery.authorizationEndpoint,
      tokenEndpoint: discovery.tokenEndpoint,
      clientId: client.clientId,
      clientSecret: client.clientSecret,
      clientAuthMethod: client.clientAuthMethod,
      scopes: discovery.scopes,
      resource: discovery.resource,
    });
    return { connected: false, oauthRequired: true, dynamicRegistration: true, authorizationUrl };
  }
  if (!registrationErrorCode) registrationErrorCode = "MCP_OAUTH_REGISTRATION_UNAVAILABLE";
  const clientAuthMethods = discovery.tokenEndpointAuthMethods;
  const recommendedClientAuthMethod = clientAuthMethods.includes("none")
    ? "none"
    : clientAuthMethods.includes("client_secret_basic")
      ? "client_secret_basic"
      : clientAuthMethods.includes("client_secret_post")
        ? "client_secret_post"
        : clientAuthMethods.length
          ? null
          : "client_secret_basic";

  return {
    connected: false,
    oauthRequired: true,
    dynamicRegistration: false,
    oauth: {
      authorizationEndpoint: discovery.authorizationEndpoint,
      tokenEndpoint: discovery.tokenEndpoint,
      clientIdRequired: true,
      clientAuthMethods,
      recommendedClientAuthMethod,
      scopes: discovery.scopes,
      resource: discovery.resource,
    },
    registrationError: {
      code: registrationErrorCode ?? "MCP_OAUTH_REGISTRATION_UNAVAILABLE",
      error: "No se pudo registrar automáticamente el cliente OAuth. Introduce un cliente OAuth previamente registrado.",
    },
  };
}
