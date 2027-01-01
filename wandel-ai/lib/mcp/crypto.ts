import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { McpError } from "./errors";

function encryptionKey() {
  const configured = process.env.WANDEL_MCP_ENCRYPTION_KEY;
  if (!configured) {
    throw new McpError(
      "El almacenamiento seguro de MCP no está configurado.",
      "MCP_SECURE_STORAGE_UNAVAILABLE",
      503,
    );
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    key = Buffer.from(configured, "hex");
  } else {
    try {
      key = Buffer.from(configured, "base64");
    } catch {
      key = Buffer.alloc(0);
    }
    if (key.length !== 32 || key.toString("base64") !== configured) {
      throw new McpError(
        "WANDEL_MCP_ENCRYPTION_KEY must be a 32-byte base64 or 64-character hex key.",
        "MCP_ENCRYPTION_KEY_INVALID",
        503,
      );
    }
  }
  return key;
}

export function encryptSecret(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptSecret<T>(value: string | null | undefined): T | null {
  if (!value) return null;
  const [version, encodedIv, encodedTag, encodedCiphertext, ...rest] = value.split(":");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext || rest.length) {
    throw new McpError("El estado seguro MCP no es válido.", "MCP_SECRET_INVALID", 500);
  }
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      encryptionKey(),
      Buffer.from(encodedIv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(encodedTag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encodedCiphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return JSON.parse(plaintext) as T;
  } catch (error) {
    if (error instanceof McpError) throw error;
    throw new McpError("No se pudo descifrar el estado seguro MCP.", "MCP_SECRET_INVALID", 500);
  }
}
