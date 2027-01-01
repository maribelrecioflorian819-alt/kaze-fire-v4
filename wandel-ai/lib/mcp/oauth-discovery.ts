import { McpError } from "./errors";
import { safeHttpsRequest, validateRemoteUrl } from "./security";

const MAX_METADATA_BYTES = 64 * 1024;

export type DiscoveredOAuthServer = {
  resource?: string;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  scopes: string[];
  tokenEndpointAuthMethods: string[];
  codeChallengeMethods: string[];
};

function objectValue(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new McpError("El servidor OAuth devolvió metadatos no válidos.", "MCP_OAUTH_METADATA_INVALID", 502);
  }
  return value as Record<string, unknown>;
}

function stringList(value: unknown, maximum = 32) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && /^[\x21\x23-\x5b\x5d-\x7e]{1,128}$/.test(entry),
    )
    .slice(0, maximum);
}

export function extractProtectedResourceMetadataUrl(challenge?: string) {
  if (!challenge) return null;
  const match = /(?:^|[\s,])resource_metadata\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^,\s]+))/i.exec(challenge);
  const value = match?.[1]?.replace(/\\(["\\])/g, "$1") ?? match?.[2];
  return value && value.length <= 2048 ? value : null;
}

export function protectedResourceMetadataUrl(resourceUrl: string) {
  const resource = new URL(resourceUrl);
  const path = resource.pathname === "/" ? "" : resource.pathname;
  return new URL(`/.well-known/oauth-protected-resource${path}`, resource.origin).toString();
}

export function authorizationServerMetadataUrl(issuer: string) {
  const issuerUrl = new URL(issuer);
  if (issuerUrl.protocol !== "https:" || issuerUrl.username || issuerUrl.password || issuerUrl.search || issuerUrl.hash) {
    throw new McpError("El emisor OAuth debe ser una URL HTTPS válida.", "MCP_OAUTH_METADATA_INVALID", 502);
  }
  const path = issuerUrl.pathname.replace(/\/+$/, "");
  return new URL(`/.well-known/oauth-authorization-server${path}`, issuerUrl.origin).toString();
}

async function fetchMetadata(url: string, metadataType: string) {
  const response = await safeHttpsRequest(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    maxResponseBytes: MAX_METADATA_BYTES,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new McpError(
      `No se pudieron obtener los metadatos ${metadataType} (HTTP ${response.status}).`,
      "MCP_OAUTH_METADATA_UNAVAILABLE",
      502,
    );
  }
  try {
    return objectValue(JSON.parse(response.body.toString("utf8")));
  } catch (error) {
    if (error instanceof McpError) throw error;
    throw new McpError(`Los metadatos ${metadataType} no contienen JSON válido.`, "MCP_OAUTH_METADATA_INVALID", 502);
  }
}

export async function discoverOAuthServer(resourceUrl: string, challenge?: string) {
  const explicitMetadataUrl = extractProtectedResourceMetadataUrl(challenge);
  const metadataUrl = explicitMetadataUrl ?? protectedResourceMetadataUrl(resourceUrl);
  const protectedResource = await fetchMetadata(metadataUrl, "del recurso protegido");
  const advertisedResource =
    typeof protectedResource.resource === "string" ? protectedResource.resource : resourceUrl;
  await validateRemoteUrl(advertisedResource);

  const issuers = stringList(protectedResource.authorization_servers, 10);
  if (!issuers.length) {
    throw new McpError(
      "El servidor MCP no anunció un servidor OAuth compatible.",
      "MCP_OAUTH_AUTH_SERVER_MISSING",
      422,
    );
  }

  let lastError: unknown;
  for (const issuer of issuers) {
    try {
      await validateRemoteUrl(issuer);
      const metadataUrl = authorizationServerMetadataUrl(issuer);
      const metadata = await fetchMetadata(metadataUrl, "del servidor de autorización");
      if (metadata.issuer !== issuer) {
        throw new McpError(
          "El emisor de los metadatos OAuth no coincide con el emisor anunciado.",
          "MCP_OAUTH_ISSUER_MISMATCH",
          502,
        );
      }
      if (typeof metadata.authorization_endpoint !== "string" || typeof metadata.token_endpoint !== "string") {
        throw new McpError(
          "Faltan endpoints OAuth requeridos en los metadatos.",
          "MCP_OAUTH_METADATA_INVALID",
          502,
        );
      }
      await validateRemoteUrl(metadata.authorization_endpoint);
      await validateRemoteUrl(metadata.token_endpoint);
      const challengeMethods = stringList(metadata.code_challenge_methods_supported);
      if (challengeMethods.length && !challengeMethods.includes("S256")) {
        throw new McpError(
          "El servidor OAuth no anuncia PKCE S256, que es obligatorio para conectar.",
          "MCP_OAUTH_PKCE_UNSUPPORTED",
          422,
        );
      }
      const registrationEndpoint =
        typeof metadata.registration_endpoint === "string" ? metadata.registration_endpoint : undefined;
      if (registrationEndpoint) await validateRemoteUrl(registrationEndpoint);
      return {
        resource: advertisedResource,
        issuer,
        authorizationEndpoint: metadata.authorization_endpoint,
        tokenEndpoint: metadata.token_endpoint,
        registrationEndpoint,
        scopes: stringList(protectedResource.scopes_supported).length
          ? stringList(protectedResource.scopes_supported)
          : stringList(metadata.scopes_supported),
        tokenEndpointAuthMethods: stringList(metadata.token_endpoint_auth_methods_supported),
        codeChallengeMethods: challengeMethods,
      } satisfies DiscoveredOAuthServer;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError instanceof McpError) throw lastError;
  throw new McpError(
    "No se pudieron descubrir endpoints OAuth compatibles.",
    "MCP_OAUTH_METADATA_UNAVAILABLE",
    502,
  );
}

function selectedClientAuthMethod(supported: string[]) {
  if (supported.includes("none")) return "none";
  if (supported.includes("client_secret_basic")) return "client_secret_basic";
  if (supported.includes("client_secret_post")) return "client_secret_post";
  if (!supported.length) return "client_secret_basic";
  throw new McpError(
    "El servidor OAuth no anuncia un método de autenticación de cliente compatible.",
    "MCP_OAUTH_CLIENT_AUTH_UNSUPPORTED",
    422,
  );
}

export type DynamicClient = {
  clientId: string;
  clientSecret?: string;
  clientAuthMethod: "none" | "client_secret_post" | "client_secret_basic";
};

export async function registerDynamicOAuthClient(
  discovery: DiscoveredOAuthServer,
  redirectUri: string,
): Promise<DynamicClient | null> {
  if (!discovery.registrationEndpoint) return null;
  const requestedAuthMethod = selectedClientAuthMethod(discovery.tokenEndpointAuthMethods);
  const registrationResponse = await safeHttpsRequest(discovery.registrationEndpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "Wandel AI",
      application_type: "web",
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: requestedAuthMethod,
      ...(discovery.scopes.length ? { scope: discovery.scopes.join(" ") } : {}),
    }),
    maxResponseBytes: MAX_METADATA_BYTES,
  });
  if (registrationResponse.status < 200 || registrationResponse.status >= 300) return null;

  let registration: Record<string, unknown>;
  try {
    registration = objectValue(JSON.parse(registrationResponse.body.toString("utf8")));
  } catch {
    return null;
  }
  if (typeof registration.client_id !== "string" || !registration.client_id || registration.client_id.length > 512) {
    return null;
  }
  const returnedAuthMethod =
    typeof registration.token_endpoint_auth_method === "string"
      ? registration.token_endpoint_auth_method
      : requestedAuthMethod;
  if (
    returnedAuthMethod !== "none" &&
    returnedAuthMethod !== "client_secret_post" &&
    returnedAuthMethod !== "client_secret_basic"
  ) {
    return null;
  }
  const clientSecret =
    typeof registration.client_secret === "string" && registration.client_secret.length <= 4096
      ? registration.client_secret
      : undefined;
  if (returnedAuthMethod !== "none" && !clientSecret) return null;
  return {
    clientId: registration.client_id,
    ...(clientSecret ? { clientSecret } : {}),
    clientAuthMethod: returnedAuthMethod,
  };
}
