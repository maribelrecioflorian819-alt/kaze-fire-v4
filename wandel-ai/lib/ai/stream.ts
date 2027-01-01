import type { ModelDefinition } from "@/lib/ai/models";

export type AIMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
};

export type StreamPart = { text?: string; inputTokens?: number; outputTokens?: number };

function getApiKey(provider: ModelDefinition["provider"]) {
  switch (provider) {
    case "openai":
      return process.env.OPENAI_API_KEY!;
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY!;
    case "google":
      return process.env.GOOGLE_AI_API_KEY!;
    case "custom":
      return process.env.CUSTOM_AI_API_KEY!;
  }
}

async function* readSse(response: Response): AsyncGenerator<Record<string, unknown>> {
  if (!response.body) throw new Error("El proveedor no devolvió un stream.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          const parsed: unknown = JSON.parse(data);
          if (typeof parsed === "object" && parsed !== null) {
            yield parsed as Record<string, unknown>;
          }
        } catch {
          throw new Error("El proveedor envió un evento inválido.");
        }
      }
      if (done) break;
    }
  } finally {
    reader.releaseLock();
  }
}

function openAIContent(message: AIMessage) {
  if (!message.images?.length) return message.content;
  return [
    { type: "text", text: message.content },
    ...message.images.map((url) => ({ type: "image_url", image_url: { url } })),
  ];
}

async function createProviderResponse(
  model: ModelDefinition,
  messages: AIMessage[],
  signal: AbortSignal,
) {
  const key = getApiKey(model.provider);
  if (model.provider === "anthropic") {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: model.model,
        system,
        max_tokens: 4096,
        stream: true,
        messages: messages
          .filter((m) => m.role !== "system")
          .map((m) => ({
            role: m.role,
            content: [
              { type: "text", text: m.content },
              ...(m.images || []).map((url) => {
                const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(url);
                if (!match) throw new Error("La imagen debe adjuntarse como data URL.");
                return {
                  type: "image",
                  source: { type: "base64", media_type: match[1], data: match[2] },
                };
              }),
            ],
          })),
      }),
      signal,
    });
    return response;
  }

  if (model.provider === "google") {
    const url = new URL(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.model)}:streamGenerateContent`,
    );
    url.searchParams.set("alt", "sse");
    url.searchParams.set("key", key);
    const system = messages.find((m) => m.role === "system")?.content;
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: messages
          .filter((m) => m.role !== "system")
          .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [
              { text: m.content },
              ...(m.images || []).map((image) => {
                const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(image);
                if (!match) throw new Error("La imagen debe adjuntarse como data URL.");
                return { inlineData: { mimeType: match[1], data: match[2] } };
              }),
            ],
          })),
        generationConfig: { maxOutputTokens: 4096 },
      }),
      signal,
    });
    return response;
  }

  const baseUrl =
    model.provider === "custom"
      ? process.env.CUSTOM_AI_BASE_URL!
      : "https://api.openai.com/v1";
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: model.model,
      stream: true,
      ...(model.provider === "openai" ? { stream_options: { include_usage: true } } : {}),
      messages: messages.map((message) => ({
        role: message.role,
        content: openAIContent(message),
      })),
      max_tokens: 4096,
    }),
    signal,
  });
  return response;
}

export async function* streamModel(
  model: ModelDefinition,
  messages: AIMessage[],
  signal: AbortSignal,
): AsyncGenerator<StreamPart> {
  const response = await createProviderResponse(model, messages, signal);
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 1200);
    throw new Error(`El proveedor respondió ${response.status}: ${detail}`);
  }
  for await (const event of readSse(response)) {
    if (model.provider === "anthropic") {
      const type = event.type;
      if (type === "content_block_delta") {
        const delta = event.delta as { text?: unknown } | undefined;
        if (typeof delta?.text === "string") yield { text: delta.text };
      } else if (type === "message_start") {
        const message = event.message as { usage?: { input_tokens?: number } } | undefined;
        if (typeof message?.usage?.input_tokens === "number") {
          yield { inputTokens: message.usage.input_tokens };
        }
      } else if (type === "message_delta") {
        const usage = event.usage as { output_tokens?: number } | undefined;
        if (typeof usage?.output_tokens === "number") yield { outputTokens: usage.output_tokens };
      }
    } else if (model.provider === "google") {
      const candidates = event.candidates as
        | Array<{ content?: { parts?: Array<{ text?: unknown }> } }>
        | undefined;
      const text = candidates?.[0]?.content?.parts?.map((part) => part.text).join("");
      if (typeof text === "string" && text) yield { text };
      const usage = event.usageMetadata as
        | { promptTokenCount?: number; candidatesTokenCount?: number }
        | undefined;
      if (usage?.promptTokenCount || usage?.candidatesTokenCount) {
        yield {
          inputTokens: usage.promptTokenCount,
          outputTokens: usage.candidatesTokenCount,
        };
      }
    } else {
      const choices = event.choices as
        | Array<{ delta?: { content?: unknown } }>
        | undefined;
      const text = choices?.[0]?.delta?.content;
      if (typeof text === "string") yield { text };
      const usage = event.usage as
        | { prompt_tokens?: number; completion_tokens?: number }
        | undefined;
      if (usage) yield { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens };
    }
  }
}
