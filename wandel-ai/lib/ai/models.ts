export type Provider = "openai" | "anthropic" | "google" | "custom";

export type ModelDefinition = {
  id: string;
  provider: Provider;
  model: string;
  label: string;
  supportsImages: boolean;
};

type ModelSetting = {
  provider: Provider;
  model: string;
  label?: string;
  supportsImages?: boolean;
};

export function getConfiguredModels(): ModelDefinition[] {
  const raw = process.env.WANDEL_AI_MODELS;
  let settings: ModelSetting[];
  if (raw) {
    try {
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value)) throw new Error("Debe ser una lista de modelos.");
      settings = value.map((entry: unknown) => {
        if (
          typeof entry !== "object" ||
          entry === null ||
          !("provider" in entry) ||
          !("model" in entry) ||
          typeof entry.provider !== "string" ||
          typeof entry.model !== "string" ||
          !["openai", "anthropic", "google", "custom"].includes(entry.provider)
        ) {
          throw new Error("La configuración de modelos contiene una entrada inválida.");
        }
        const setting = entry as ModelSetting;
        return setting;
      });
    } catch (error) {
      throw new Error(
        `WANDEL_AI_MODELS no es válido: ${error instanceof Error ? error.message : "JSON incorrecto."}`,
      );
    }
  } else {
    settings = [];
    if (process.env.OPENAI_API_KEY) {
      settings.push({ provider: "openai", model: "gpt-4o-mini", label: "GPT-4o mini" });
    }
    if (process.env.ANTHROPIC_API_KEY) {
      settings.push({
        provider: "anthropic",
        model: "claude-3-5-sonnet-latest",
        label: "Claude Sonnet",
      });
    }
    if (process.env.GOOGLE_AI_API_KEY) {
      settings.push({ provider: "google", model: "gemini-2.0-flash", label: "Gemini Flash" });
    }
    if (process.env.CUSTOM_AI_API_KEY && process.env.CUSTOM_AI_MODEL) {
      settings.push({
        provider: "custom",
        model: process.env.CUSTOM_AI_MODEL,
        label: process.env.CUSTOM_AI_LABEL || "Modelo compatible",
      });
    }
  }

  return settings
    .filter((setting) => hasProviderKey(setting.provider))
    .map((setting) => ({
      id: `${setting.provider}:${setting.model}`,
      provider: setting.provider,
      model: setting.model,
      label: setting.label || setting.model,
      supportsImages: setting.supportsImages ?? setting.provider !== "custom",
    }));
}

export function hasProviderKey(provider: Provider) {
  switch (provider) {
    case "openai":
      return Boolean(process.env.OPENAI_API_KEY);
    case "anthropic":
      return Boolean(process.env.ANTHROPIC_API_KEY);
    case "google":
      return Boolean(process.env.GOOGLE_AI_API_KEY);
    case "custom":
      return Boolean(process.env.CUSTOM_AI_API_KEY && process.env.CUSTOM_AI_BASE_URL);
  }
}

export function getModelById(id: string) {
  return getConfiguredModels().find((model) => model.id === id);
}
