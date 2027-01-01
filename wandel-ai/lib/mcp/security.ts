import { lookup } from "node:dns/promises";
import type { IncomingHttpHeaders } from "node:http";
import { isIP } from "node:net";
import https from "node:https";
import type { RequestOptions } from "node:https";
import { McpError } from "./errors";

const REQUEST_TIMEOUT_MS = 12_000;
const DNS_TIMEOUT_MS = 5_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

function ipv4Number(address: string) {
  const octets = address.split(".").map(Number);
  if (
    octets.length !== 4 ||
    octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) return null;
  return octets.reduce((result, part) => result * 256 + part, 0);
}
function inIpv4Range(address: string, network: string, prefix: number) {
  const value = ipv4Number(address);
  const base = ipv4Number(network);
  if (value === null || base === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (value & mask) === (base & mask);
}

function publicIpv4(address: string) {
  if (isIP(address) !== 4) return false;
  const denied: [string, number][] = [
    ["0.0.0.0", 8],
    ["10.0.0.0", 8],
    ["100.64.0.0", 10],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.0.0.0", 24],
    ["192.0.2.0", 24],
    ["192.88.99.0", 24],
    ["192.168.0.0", 16],
    ["198.18.0.0", 15],
    ["198.51.100.0", 24],
    ["203.0.113.0", 24],
    ["224.0.0.0", 4],
    ["240.0.0.0", 4],
  ];
  return !denied.some(([network, prefix]) => inIpv4Range(address, network, prefix));
}

function ipv6Words(address: string): number[] | null {
  if (isIP(address) !== 6) return null;
  let normalized = address.toLowerCase();
  if (normalized.includes(".")) {
    const separator = normalized.lastIndexOf(":");
    const embedded = ipv4Number(normalized.slice(separator + 1));
    if (embedded === null) return null;
    normalized = `${normalized.slice(0, separator)}:${((embedded >>> 16) & 0xffff).toString(16)}:${(embedded & 0xffff).toString(16)}`;
  }
  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").map((word) => parseInt(word, 16)) : [];
  const right = halves[1] ? halves[1].split(":").map((word) => parseInt(word, 16)) : [];
  const fill = halves.length === 2 ? 8 - left.length - right.length : 0;
  const words = [...left, ...Array(Math.max(fill, 0)).fill(0), ...right];
  return words.length === 8 && words.every((word) => Number.isInteger(word) && word >= 0 && word <= 0xffff)
    ? words
    : null;
}

export function isPublicAddress(address: string) {
  const version = isIP(address);
  if (version === 4) return publicIpv4(address);
  if (version !== 6) return false;
  const words = ipv6Words(address);
  if (!words) return false;
  // Only global-unicast 2000::/3 addresses are considered routable here.
  if ((words[0] & 0xe000) !== 0x2000) return false;
  if (words[0] === 0x2001 && (words[1] < 0x0200 || words[1] === 0x0db8)) return false;
  if (words[0] === 0x2002) return false;
  return true;
}

const FORBIDDEN_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
  ".lan",
  ".test",
  ".invalid",
  ".example",
  ".onion",
];

export async function validateRemoteUrl(input: string) {
  if (typeof input !== "string" || input.length > 2048 || /[\u0000-\u0020\\]/.test(input)) {
    throw new McpError("Indica una URL HTTPS pública válida.", "MCP_URL_INVALID", 400);
  }
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new McpError("Indica una URL HTTPS pública válida.", "MCP_URL_INVALID", 400);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    url.protocol !== "https:" ||
    !hostname ||
    url.username ||
    url.password ||
    url.hash ||
    url.port === "0" ||
    hostname === "localhost" ||
    FORBIDDEN_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  ) {
    throw new McpError("Solo se permiten URL HTTPS públicas.", "MCP_URL_BLOCKED", 400);
  }
  const credentialQueryNames =
    /(?:token|secret|password|passwd|api[_-]?key|access[_-]?key|authorization|^key$|^credential$)/i;
  if ([...url.searchParams.keys()].some((key) => credentialQueryNames.test(key))) {
    throw new McpError(
      "No incluyas credenciales en la URL del servidor MCP.",
      "MCP_URL_CREDENTIALS_BLOCKED",
      400,
    );
  }

  const ipVersion = isIP(hostname);
  if (!ipVersion && (!hostname.includes(".") || hostname.endsWith("."))) {
    throw new McpError("Solo se permiten nombres de host públicos.", "MCP_URL_BLOCKED", 400);
  }
  let addresses: { address: string; family: number }[];
  try {
    addresses = ipVersion
      ? [{ address: hostname, family: ipVersion }]
      : await new Promise((resolve, reject) => {
          const timer = setTimeout(
            () => reject(new McpError("La resolución DNS MCP agotó el tiempo permitido.", "MCP_DNS_TIMEOUT", 504)),
            DNS_TIMEOUT_MS,
          );
          lookup(hostname, { all: true, verbatim: true })
            .then(
              (result) => {
                clearTimeout(timer);
                resolve(result);
              },
              (error: unknown) => {
                clearTimeout(timer);
                reject(error);
              },
            );
        });
  } catch (error) {
    if (error instanceof McpError) throw error;
    throw new McpError("El host MCP no resuelve a una dirección pública.", "MCP_DNS_BLOCKED", 400);
  }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new McpError("El host MCP resuelve a una dirección no pública.", "MCP_DNS_BLOCKED", 400);
  }
  return { url, hostname, address: addresses[0].address, family: addresses[0].family };
}

export interface SafeHttpResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

export async function safeHttpsRequest(
  input: string,
  options: {
    method: string;
    headers?: Record<string, string>;
    body?: string | Buffer;
    maxResponseBytes?: number;
  },
): Promise<SafeHttpResponse> {
  const { url, hostname, address, family } = await validateRemoteUrl(input);
  const maxBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  return new Promise((resolve, reject) => {
    let received = 0;
    const requestOptions: RequestOptions = {
      protocol: "https:",
      hostname,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method: options.method,
      headers: options.headers,
      lookup: (_hostname, lookupOptions, callback) => {
        if (lookupOptions.all) callback(null, [{ address, family }]);
        else callback(null, address, family);
      },
      maxHeaderSize: 16 * 1024,
    };
    const request = https.request(requestOptions, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer | string) => {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        received += bytes.length;
        if (received > maxBytes) {
          request.destroy(new McpError("La respuesta del servidor MCP supera el límite permitido.", "MCP_RESPONSE_TOO_LARGE", 502));
          return;
        }
        chunks.push(bytes);
      });
      response.on("end", () => {
        clearTimeout(deadline);
        resolve({
          status: response.statusCode ?? 502,
          headers: response.headers,
          body: Buffer.concat(chunks),
        });
      });
      response.on("error", () => {
        clearTimeout(deadline);
        reject(new McpError("Error al recibir la respuesta MCP.", "MCP_REMOTE_ERROR", 502));
      });
      response.on("aborted", () => {
        clearTimeout(deadline);
        reject(new McpError("La respuesta MCP se interrumpió.", "MCP_REMOTE_ERROR", 502));
      });
    });
    const deadline = setTimeout(() => {
      request.destroy(new McpError("El servidor MCP agotó el tiempo de respuesta.", "MCP_TIMEOUT", 504));
    }, REQUEST_TIMEOUT_MS);
    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new McpError("El servidor MCP agotó el tiempo de respuesta.", "MCP_TIMEOUT", 504));
    });
    request.on("error", (error) => {
      clearTimeout(deadline);
      if (error instanceof McpError) reject(error);
      else reject(new McpError("No se pudo conectar de forma segura con el servidor MCP.", "MCP_REMOTE_ERROR", 502));
    });
    if (options.body) request.write(options.body);
    request.end();
  });
}
