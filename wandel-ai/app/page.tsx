"use client";

import {
  ChangeEvent,
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import Link from "next/link";

type Mode = "normal" | "code";
type Role = "user" | "assistant";
type ApiState = "checking" | "connected" | "unavailable";
type AuthView = "login" | "signup" | "reset" | "update";

type Attachment = {
  name: string;
  type: string;
  size: number;
  data: string;
  text?: string;
};

type Message = {
  id: string;
  role: Role;
  content: string;
  attachment?: Pick<Attachment, "name" | "type" | "size"> & { url?: string };
};

type Conversation = {
  id: string;
  title: string;
  mode: Mode;
  modelId?: string | null;
  updatedAt?: string;
  messages: Message[];
};

type Model = {
  id: string;
  provider: string;
  model: string;
  label: string;
  supportsImages: boolean;
};

type SkillCategory = "custom" | "app" | "photo" | "video";

type UserSkill = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  category: SkillCategory;
};

type McpServer = {
  id: string;
  name: string;
  server_url: string;
  connected: boolean;
  protocol_version?: string | null;
};

type McpTool = {
  name: string;
  description?: string;
  inputSchema?: unknown;
};

type SelectedMcpTool = {
  serverId: string;
  name: string;
  description?: string;
};

type McpOAuthDraft = {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  clientAuthMethod: string;
  scopes: string;
  resource: string;
};

type UsageSummary = {
  totalTokens: number;
  dailyLimit: number;
};

type AdminUser = {
  id: string;
  email?: string;
  createdAt: string;
  isSuspended: boolean;
  profile?: { display_name?: string; daily_token_limit?: number; is_admin?: boolean } | null;
};

const TOOLS = [
  { id: "web", icon: "globe", label: "Web search", detail: "Find current information" },
  { id: "image", icon: "image", label: "Image generation", detail: "Create visuals from a prompt" },
  { id: "document", icon: "file", label: "Document analysis", detail: "Ask questions about a file" },
  { id: "calculator", icon: "calculator", label: "Calculator", detail: "Work through calculations" },
  { id: "data", icon: "chart", label: "Data analysis", detail: "Explore tables and datasets" },
];

const MCP_CLIENT_AUTH_LABELS: Record<string, string> = {
  none: "Sin secreto (PKCE)",
  client_secret_post: "Client secret en el cuerpo",
  client_secret_basic: "Client secret Basic",
};

const ICONS: Record<string, ReactNode> = {
  add: <><path d="M12 5v14M5 12h14" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  chevron: <><path d="m9 18 6-6-6-6" /></>,
  down: <><path d="m7 10 5 5 5-5" /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  close: <><path d="m18 6-12 12M6 6l12 12" /></>,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  stop: <><rect x="6" y="6" width="12" height="12" rx="2" /></>,
  attach: <><path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l8.5-8.5a4 4 0 0 1 5.7 5.7l-8.5 8.5a2 2 0 0 1-2.8-2.8l7.8-7.8" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  edit: <><path d="m15 5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" /></>,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.4-3" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  calculator: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 16h.01M12 16h.01M16 16h.01" /></>,
  chart: <><path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1a2 2 0 1 1-2.8 2.8l-.1-.1a2 2 0 0 0-3.4 1.4v.3a2 2 0 1 1-4 0v-.2a2 2 0 0 0-3.4-1.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A2 2 0 0 0 1.6 12h-.2a2 2 0 1 1 0-4h.2A2 2 0 0 0 3 4.6l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A2 2 0 0 0 9.2.4V.2a2 2 0 1 1 4 0v.2a2 2 0 0 0 3.4 1.4l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A2 2 0 0 0 20.8 8h.2a2 2 0 1 1 0 4h-.2a2 2 0 0 0-1.4 3Z" transform="translate(2 2) scale(.82)" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
  wand: <><path d="m15 4 5 5M4 20 18 6M6 4v4M4 6h4M17 15v5M14.5 17.5h5" /></>,
  check: <><path d="m5 12 4 4L19 6" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
};

function Icon({ name, size = 18, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name] ?? ICONS.wand}
    </svg>
  );
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function initialMcpArguments(tool: McpTool) {
  const schema = isRecord(tool.inputSchema) ? tool.inputSchema : {};
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required)
    ? schema.required.filter((name): name is string => typeof name === "string")
    : [];
  const initial: Record<string, unknown> = {};
  for (const name of required) {
    const property = isRecord(properties[name]) ? properties[name] : {};
    if (property.type === "string") initial[name] = "";
    else if (property.type === "number" || property.type === "integer") initial[name] = 0;
    else if (property.type === "boolean") initial[name] = false;
    else if (property.type === "array") initial[name] = [];
    else if (property.type === "object") initial[name] = {};
  }
  return JSON.stringify(initial, null, 2);
}

function stringifyMcpData(value: unknown) {
  return JSON.stringify(value, (key, item: unknown) =>
    ["data", "blob", "image", "audio"].includes(key) && typeof item === "string" && item.length > 1000
      ? "[binary output omitted]"
      : item,
  ) ?? "null";
}

function addPromptArgument(args: Record<string, unknown>, tool: McpTool | undefined, prompt: string) {
  const schema = tool && isRecord(tool.inputSchema) ? tool.inputSchema : {};
  const properties = isRecord(schema.properties) ? schema.properties : {};
  const promptProperty = properties.prompt;
  if (isRecord(promptProperty) && promptProperty.type === "string" && (args.prompt === undefined || args.prompt === "")) {
    return { ...args, prompt };
  }
  return args;
}

function formatMcpResult(value: unknown) {
  let output: string;
  if (typeof value === "string") {
    output = value;
  } else if (isRecord(value) && Array.isArray(value.content)) {
    const content = value.content.flatMap((item) => {
      if (!isRecord(item)) return [];
      if (item.type === "text" && typeof item.text === "string") return [item.text];
      if (item.type === "resource" && isRecord(item.resource) && typeof item.resource.uri === "string") {
        return [`Resource: ${item.resource.uri}`];
      }
      if (item.type === "image" || item.type === "audio" || item.type === "embeddedResource") {
        return [`[${item.type} output omitted]`];
      }
      return [];
    }).join("\n");
    const structured = value.structuredContent === undefined
      ? ""
      : `\nStructured output: ${stringifyMcpData(value.structuredContent)}`;
    output = `${value.isError === true ? "MCP reported a tool error.\n" : ""}${content}${structured}`.trim();
  } else {
    output = stringifyMcpData(value);
  }
  return output.length > 12000 ? `${output.slice(0, 12000)}\n…resultado truncado` : output;
}

function normalizeMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const message = item as Record<string, unknown>;
    const role = message.role === "assistant" ? "assistant" : message.role === "user" ? "user" : null;
    const content = typeof message.content === "string" ? message.content : typeof message.text === "string" ? message.text : "";
    if (!role || !content) return [];
    const rawAttachments = Array.isArray(message.attachments) ? message.attachments : [];
    const first = rawAttachments[0];
    const attachment =
      typeof first === "object" && first !== null
        ? {
            name: typeof first.name === "string" ? first.name : "Adjunto",
            type: typeof first.type === "string" ? first.type : "application/octet-stream",
            size: typeof first.size === "number" ? first.size : 0,
            ...(typeof first.url === "string" ? { url: first.url } : {}),
          }
        : undefined;
    return [{
      id: typeof message.id === "string" ? message.id : `loaded-${index}-${makeId()}`,
      role,
      content,
      ...(attachment ? { attachment } : {}),
    }];
  });
}

function normalizeConversations(payload: unknown): Conversation[] {
  const candidates = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object" && Array.isArray((payload as { conversations?: unknown }).conversations)
      ? (payload as { conversations: unknown[] }).conversations
      : [];
  return candidates.flatMap((item, index) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string") return [];
    return [{
      id: row.id,
      title: typeof row.title === "string" && row.title.trim() ? row.title : `Conversation ${index + 1}`,
      mode: row.mode === "code" ? "code" : "normal",
      modelId: typeof row.model_id === "string" ? row.model_id : null,
      updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : typeof row.updated_at === "string" ? row.updated_at : undefined,
      messages: normalizeMessages(row.messages),
    }];
  });
}

async function fetchSkillList(): Promise<UserSkill[]> {
  const response = await fetch("/api/skills", { cache: "no-store" });
  const payload = await response.json() as { skills?: UserSkill[]; error?: string };
  if (!response.ok) throw new Error(payload.error || "No se pudieron cargar tus skills.");
  return Array.isArray(payload.skills) ? payload.skills : [];
}

function titleFor(content: string) {
  const trimmed = content.trim().replace(/\s+/g, " ");
  return trimmed.length > 36 ? `${trimmed.slice(0, 36)}…` : trimmed || "New conversation";
}

function timeLabel(date?: string) {
  if (!date) return "Recent";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "Recent";
  const age = Date.now() - parsed.getTime();
  if (age < 86_400_000) return "Today";
  if (age < 172_800_000) return "Yesterday";
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function downloadText(name: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function MessageContent({ content, onPreview }: { content: string; onPreview: (html: string) => void }) {
  const blocks = content.split(/(```[\w-]*(?:[ \t]+[^\n]*)?\n[\s\S]*?```)/g);
  return (
    <div className="message-copy">
      {blocks.map((block, index) => {
        const match = block.match(/^```([\w-]*)(?:[ \t]+([^\n]*))?\n([\s\S]*?)```$/);
        if (match) {
          const language = match[1] || "code";
          const filename = match[2]?.replace(/^path=/i, "").trim();
          const code = match[3].replace(/\n$/, "");
          return (
            <CodeBlock key={`${index}-${language}`} language={language} filename={filename} code={code} onPreview={onPreview} />
          );
        }
        return block.split(/\n{2,}/).filter(Boolean).map((paragraph, paragraphIndex) => (
          <p key={`${index}-${paragraphIndex}`}>{paragraph}</p>
        ));
      })}
    </div>
  );
}

function CodeBlock({ language, filename, code, onPreview }: { language: string; filename?: string; code: string; onPreview: (html: string) => void }) {
  const [copied, setCopied] = useState(false);
  const isHtml = ["html", "htm", "xhtml"].includes(language.toLowerCase());
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="code-block">
      <div className="code-head">
        <span className="code-lang"><span className="code-dot" />{filename || language}</span>
        <div className="code-actions">
          {isHtml && <button type="button" onClick={() => onPreview(code)}><span className="preview-glyph">◉</span> Preview</button>}
          <button type="button" onClick={() => {
            const safeName = filename?.replace(/\\/g, "/").split("/").pop()?.replace(/[^a-zA-Z0-9._-]/g, "_");
            downloadText(isHtml ? "preview.html" : safeName || `snippet.${language}`, code, isHtml ? "text/html" : "text/plain");
          }}><Icon name="download" size={14} /> Download</button>
          <button type="button" onClick={copy}><Icon name={copied ? "check" : "copy"} size={14} />{copied ? "Copied" : "Copy"}</button>
        </div>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

export default function Home() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState("");
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<Mode>("normal");
  const [models, setModels] = useState<Model[]>([]);
  const [model, setModel] = useState("");
  const [apiState, setApiState] = useState<ApiState>("checking");
  const [apiNotice, setApiNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<Attachment | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [toolSelection, setToolSelection] = useState("");
  const [skills, setSkills] = useState<UserSkill[]>([]);
  const [selectedSkillId, setSelectedSkillId] = useState("");
  const [skillNotice, setSkillNotice] = useState("");
  const [skillSaving, setSkillSaving] = useState(false);
  const [editingSkillId, setEditingSkillId] = useState<string | null>(null);
  const [skillDraft, setSkillDraft] = useState({
    name: "",
    description: "",
    instructions: "",
    category: "custom" as SkillCategory,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authView, setAuthView] = useState<AuthView | null>(null);
  const [authNotice, setAuthNotice] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"preferences" | "account" | "skills" | "mcp">("preferences");
  const [compact, setCompact] = useState(false);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(false);
  const [memoryText, setMemoryText] = useState("");
  const [theme, setTheme] = useState<"dark" | "light" | "system">("dark");
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUser[] | null>(null);
  const [adminModels, setAdminModels] = useState<Model[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServer[]>([]);
  const [mcpToolsByServer, setMcpToolsByServer] = useState<Record<string, McpTool[]>>({});
  const [mcpServersLoading, setMcpServersLoading] = useState(false);
  const [mcpBusy, setMcpBusy] = useState("");
  const [mcpNotice, setMcpNotice] = useState("");
  const [mcpDraft, setMcpDraft] = useState({ name: "", serverUrl: "" });
  const [oauthServerId, setOauthServerId] = useState("");
  const [oauthClientAuthMethods, setOauthClientAuthMethods] = useState<string[]>([]);
  const [oauthDraft, setOauthDraft] = useState<McpOAuthDraft>({
    authorizationUrl: "",
    tokenUrl: "",
    clientId: "",
    clientSecret: "",
    clientAuthMethod: "client_secret_post",
    scopes: "",
    resource: "",
  });
  const [mcpArguments, setMcpArguments] = useState<Record<string, string>>({});
  const [mcpResults, setMcpResults] = useState<Record<string, string>>({});
  const [selectedMcpTool, setSelectedMcpTool] = useState<SelectedMcpTool | null>(null);
  const [mcpArgumentsJson, setMcpArgumentsJson] = useState("{}");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<string | null>(null);
  const streamErrorRef = useRef(false);
  const lastUserRef = useRef<{
    content: string;
    attachment?: Attachment;
    tool?: string;
    skillId?: string;
    mcpTool?: SelectedMcpTool | null;
    mcpArguments?: string;
    toolContext?: string;
  } | null>(null);

  const currentConversation = conversations.find((conversation) => conversation.id === conversationId);
  const activeSkill = skills.find((skill) => skill.id === selectedSkillId);
  const visibleConversations = conversations
    .filter((conversation) => conversation.mode === mode)
    .filter((conversation) => conversation.title.toLowerCase().includes(query.toLowerCase()));

  const loadMcpServers = useCallback(async () => {
    setMcpServersLoading(true);
    try {
      const response = await fetch("/api/mcp", { cache: "no-store" });
      const payload = await response.json() as { servers?: unknown; error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudieron cargar los servidores MCP.");
      const servers = Array.isArray(payload.servers)
        ? payload.servers.filter((server): server is McpServer =>
            isRecord(server) &&
            typeof server.id === "string" &&
            typeof server.name === "string" &&
            typeof server.server_url === "string" &&
            typeof server.connected === "boolean")
        : [];
      setMcpServers(servers);
      const toolErrors: string[] = [];
      const toolResults = await Promise.all(servers.filter((server) => server.connected).map(async (server) => {
        try {
          const toolsResponse = await fetch(`/api/mcp/${encodeURIComponent(server.id)}/tools`, { cache: "no-store" });
          const toolsPayload = await toolsResponse.json() as { tools?: unknown; error?: string };
          if (!toolsResponse.ok) throw new Error(toolsPayload.error || `No se pudieron cargar las herramientas de ${server.name}.`);
          const tools = Array.isArray(toolsPayload.tools)
            ? toolsPayload.tools.filter((tool): tool is McpTool => isRecord(tool) && typeof tool.name === "string")
            : [];
          return [server.id, tools] as const;
        } catch (error) {
          toolErrors.push(error instanceof Error ? error.message : `No se pudieron cargar las herramientas de ${server.name}.`);
          return [server.id, []] as const;
        }
      }));
      setMcpToolsByServer(Object.fromEntries(toolResults));
      if (toolErrors.length) throw new Error(toolErrors.join(" "));
    } finally {
      setMcpServersLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [modelResponse, profileResponse] = await Promise.all([
          fetch("/api/models", { cache: "no-store" }),
          fetch("/api/auth/me", { cache: "no-store" }),
        ]);
        const modelPayload = await modelResponse.json() as { models?: Model[]; error?: string };
        if (!modelResponse.ok) throw new Error(modelPayload.error || "No se pudo cargar el catálogo de modelos.");
        if (!active) return;
        const configuredModels = Array.isArray(modelPayload.models) ? modelPayload.models : [];
        setModels(configuredModels);
        if (configuredModels.length) setModel(configuredModels[0].id);

        const profilePayload = await profileResponse.json() as {
          user?: {
            email?: string;
            displayName?: string;
            profile?: { isAdmin?: boolean; memoryEnabled?: boolean; memory?: string; theme?: "dark" | "light" | "system" };
          } | null;
          error?: string;
        };
        if (!profileResponse.ok) throw new Error(profilePayload.error || "No se pudo comprobar la sesión.");
        const signedInUser = profilePayload.user;
        if (!active) return;
        if (signedInUser) {
          setUserEmail(signedInUser.email || "");
          setUserName(signedInUser.displayName || "Usuario");
          setIsAdmin(Boolean(signedInUser.profile?.isAdmin));
          setMemoryEnabled(Boolean(signedInUser.profile?.memoryEnabled));
          setMemoryText(signedInUser.profile?.memory || "");
          setTheme(signedInUser.profile?.theme || "dark");
          const response = await fetch("/api/conversations", { cache: "no-store" });
          const payload = await response.json() as { conversations?: unknown; error?: string };
          if (!response.ok) throw new Error(payload.error || "No se pudo cargar el historial.");
          if (!active) return;
          const loaded = normalizeConversations(payload);
          setConversations(loaded);
          const first = loaded.find((item) => item.mode === "normal");
          if (first) {
            setConversationId(first.id);
            const detailResponse = await fetch(`/api/conversations/${first.id}`, { cache: "no-store" });
            const detail = await detailResponse.json() as { messages?: unknown; error?: string };
            if (!detailResponse.ok) throw new Error(detail.error || "No se pudo cargar la conversación.");
            if (active) setMessages(normalizeMessages(detail.messages));
          }
          const usageResponse = await fetch("/api/usage", { cache: "no-store" });
          const usagePayload = await usageResponse.json() as UsageSummary;
          if (active && usageResponse.ok) setUsage(usagePayload);
          try {
            const loadedSkills = await fetchSkillList();
            if (active) setSkills(loadedSkills);
          } catch (error) {
            if (active) setSkillNotice(error instanceof Error ? error.message : "No se pudieron cargar tus skills.");
          }
        } else {
          setConversationId(null);
          setConversations([]);
          setMessages([]);
        }
        setApiState(configuredModels.length && signedInUser ? "connected" : "unavailable");
        setApiNotice(
          !configuredModels.length
            ? "No hay modelos reales configurados. Añade una clave de proveedor y WANDEL_AI_MODELS en el servidor. MCP no es necesario para chatear."
            : signedInUser
              ? ""
              : "Inicia sesión para usar los modelos y sincronizar chats. MCP es opcional; configura Supabase para habilitar cuentas.",
        );
      } catch (error) {
        if (!active) return;
        setApiState("unavailable");
        setApiNotice(error instanceof Error ? error.message : "No se pudo conectar con WANDEL AI.");
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!settingsOpen || settingsTab !== "mcp" || !userName) return;
    const timeout = window.setTimeout(() => {
      void loadMcpServers().catch((error) => {
        setMcpNotice(error instanceof Error ? error.message : "No se pudieron cargar los servidores MCP.");
      });
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [loadMcpServers, settingsOpen, settingsTab, userName]);

  useEffect(() => {
    const parameters = new URLSearchParams(window.location.search);
    if (parameters.has("passwordReset")) {
      window.setTimeout(() => setAuthView("update"), 0);
      window.history.replaceState({}, "", window.location.pathname);
    }
    const authError = parameters.get("authError");
    if (authError) {
      window.setTimeout(() => setApiNotice(authError), 0);
      window.history.replaceState({}, "", window.location.pathname);
    }
    if (parameters.get("mcp") === "connected") {
      window.setTimeout(() => {
        setMcpNotice("Autorización completada. El servidor MCP está conectado.");
        setSettingsTab("mcp");
        setSettingsOpen(true);
      }, 0);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      document.documentElement.dataset.theme = theme === "system"
        ? preference.matches ? "dark" : "light"
        : theme;
    };
    applyTheme();
    preference.addEventListener("change", applyTheme);
    return () => preference.removeEventListener("change", applyTheme);
  }, [theme]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
  }, [prompt]);

  const makeConversation = useCallback(async () => {
    setApiNotice("");
    try {
      const response = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ title: "Nueva conversación", mode, modelId: model }),
      });
      if (!response.ok) throw new Error(`Conversation service returned ${response.status}.`);
      const payload = await response.json() as Record<string, unknown>;
      const created = payload.conversation as Record<string, unknown> | undefined;
      const id = typeof created?.id === "string" ? created.id : typeof payload.id === "string" ? payload.id : typeof payload.conversationId === "string" ? payload.conversationId : null;
      if (!id) throw new Error("The conversation service did not return an ID.");
      const conversation: Conversation = { id, title: "Nueva conversación", mode, modelId: model, messages: [] };
      setConversations((existing) => [conversation, ...existing.filter((item) => item.id !== id)]);
      setConversationId(id);
      setMessages([]);
      setApiState("connected");
      setToolSelection("");
      setSelectedMcpTool(null);
      setPendingAttachment(null);
      setPrompt("");
      setSidebarOpen(false);
    } catch (error) {
      setApiState("unavailable");
      setApiNotice(error instanceof Error ? `${error.message} A new chat wasn’t saved.` : "A new chat couldn’t be saved.");
      setConversationId(null);
      setMessages([]);
      setPendingAttachment(null);
      setPrompt("");
      setSidebarOpen(false);
    }
  }, [mode, model]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        void makeConversation();
      } else if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [makeConversation]);

  const selectConversation = async (conversation: Conversation) => {
    if (busy) return;
    setMode(conversation.mode);
    setConversationId(conversation.id);
    setMessages([]);
    try {
      const response = await fetch(`/api/conversations/${conversation.id}`, { cache: "no-store" });
      const payload = await response.json() as { messages?: unknown; error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo cargar el historial.");
      setMessages(normalizeMessages(payload.messages));
    } catch (error) {
      setApiNotice(error instanceof Error ? error.message : "No se pudo cargar la conversación.");
    }
    const latestUser = [...conversation.messages].reverse().find((message) => message.role === "user");
    lastUserRef.current = latestUser ? { content: latestUser.content } : null;
    setToolSelection("");
    setSelectedMcpTool(null);
    setApiNotice("");
    setSidebarOpen(false);
  };

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    const first = conversations.find((conversation) => conversation.mode === nextMode);
    if (first) {
      void selectConversation(first);
    } else {
      setConversationId(null);
      setMessages([]);
      setToolSelection("");
      setSelectedMcpTool(null);
    }
  };

  const processSseData = useCallback((line: string, update: (text: string) => void) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return false;
    const data = trimmed.slice(5).trim();
    if (!data) return false;
    if (data === "[DONE]") return true;
    try {
      const parsed: unknown = JSON.parse(data);
      if (typeof parsed === "string") {
        update(parsed);
        return false;
      }
      if (!parsed || typeof parsed !== "object") return false;
      const payload = parsed as Record<string, unknown>;
      if (payload.type === "done" && typeof payload.inputTokens === "number" && typeof payload.outputTokens === "number") {
        const tokenCount = payload.inputTokens + payload.outputTokens;
        setUsage((current) => current
          ? { ...current, totalTokens: current.totalTokens + tokenCount }
          : current);
      }
      if (payload.type === "error" || typeof payload.error === "string") {
        streamErrorRef.current = true;
        setApiNotice(typeof payload.error === "string" ? payload.error : "El proveedor de IA no pudo completar la respuesta.");
        return true;
      }
      const responseRequestId = payload.requestId ?? payload.request_id ?? payload.id;
      if (typeof responseRequestId === "string") requestIdRef.current = responseRequestId;
      const choices = Array.isArray(payload.choices) ? payload.choices : [];
      const choice = choices[0] as Record<string, unknown> | undefined;
      const delta = (choice?.delta ?? payload.delta) as Record<string, unknown> | undefined;
      const content = typeof payload.content === "string"
        ? payload.content
        : typeof payload.text === "string"
          ? payload.text
          : typeof delta?.content === "string"
            ? delta.content
            : typeof delta?.text === "string"
              ? delta.text
            : typeof choice?.text === "string"
              ? choice.text
              : typeof payload.token === "string"
                ? payload.token
                : "";
      if (content) update(content);
      if (payload.done === true || choice?.finish_reason) return true;
    } catch {
      update(data);
    }
    return false;
  }, []);

  const runChat = useCallback(async (
    userContent: string,
    attachment?: Attachment,
    priorMessages?: Message[],
    tool = toolSelection,
    skillId = selectedSkillId,
    mcpTool: SelectedMcpTool | null = selectedMcpTool,
    mcpArgumentsText = mcpArgumentsJson,
    previousToolContext = "",
  ) => {
    if (!userContent.trim() && !attachment) return;
    if (!model && tool !== "image") {
      setApiNotice("Para conversar necesitas un proveedor real de IA configurado. MCP es opcional y no sustituye al modelo.");
      return;
    }
    let activeConversationId = conversationId;
    if (!activeConversationId) {
      try {
        const response = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ title: titleFor(userContent || attachment?.name || "Nueva conversación"), mode, modelId: model || null }),
        });
        if (!response.ok) throw new Error(`Conversation service returned ${response.status}.`);
        const payload = await response.json() as Record<string, unknown>;
        const created = payload.conversation as Record<string, unknown> | undefined;
        activeConversationId = typeof created?.id === "string" ? created.id : typeof payload.id === "string" ? payload.id : typeof payload.conversationId === "string" ? payload.conversationId : null;
        if (!activeConversationId) throw new Error("The conversation service did not return an ID.");
        const createdConversation: Conversation = {
          id: activeConversationId,
          title: titleFor(userContent || attachment?.name || "Nueva conversación"),
          mode,
          modelId: model || null,
          messages: [],
        };
        setConversations((existing) => [createdConversation, ...existing]);
        setConversationId(activeConversationId);
      } catch (error) {
        setApiState("unavailable");
        setApiNotice(error instanceof Error ? error.message : "Couldn’t create a conversation.");
        return;
      }
    }

    const userMessage: Message = {
      id: makeId(),
      role: "user",
      content: userContent,
      ...(attachment ? { attachment: { name: attachment.name, type: attachment.type, size: attachment.size } } : {}),
    };
    const assistantId = makeId();
    const assistantMessage: Message = { id: assistantId, role: "assistant", content: "" };
    const history = priorMessages ?? messages;
    const conversationMessages = [...history, userMessage];
    const clientRequestId = makeId();
    setMessages([...conversationMessages, assistantMessage]);
    setConversations((existing) => existing.map((item) => item.id === activeConversationId
      ? { ...item, title: item.messages.length ? item.title : titleFor(userContent || attachment?.name || "New conversation"), messages: conversationMessages }
      : item));
    setApiNotice("");
    setBusy(true);
    streamErrorRef.current = false;
    const controller = new AbortController();
    abortRef.current = controller;
    requestIdRef.current = clientRequestId;
    lastUserRef.current = {
      content: userContent,
      attachment,
      tool,
      skillId,
      mcpTool,
      mcpArguments: mcpArgumentsText,
      toolContext: previousToolContext,
    };
    let mcpCallStarted = false;
    let mcpCallCompleted = Boolean(mcpTool && previousToolContext);
    try {
      let toolContext = previousToolContext;
      if (mcpTool && !toolContext) {
        let args: unknown;
        try {
          args = JSON.parse(mcpArgumentsText);
        } catch {
          throw new Error("Los argumentos de la herramienta MCP deben ser JSON válido.");
        }
        if (!isRecord(args)) throw new Error("Los argumentos de la herramienta MCP deben ser un objeto JSON.");
        const mcpToolInfo = mcpToolsByServer[mcpTool.serverId]?.find((item) => item.name === mcpTool.name);
        args = addPromptArgument(args, mcpToolInfo, userContent);
        setApiNotice(`Ejecutando ${mcpTool.name} en el servidor MCP seleccionado…`);
        mcpCallStarted = true;
        const response = await fetch(`/api/mcp/${encodeURIComponent(mcpTool.serverId)}/call`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: mcpTool.name, arguments: args }),
          signal: controller.signal,
        });
        const payload = await response.json() as { result?: unknown; error?: string };
        if (!response.ok) throw new Error(payload.error || `No se pudo ejecutar ${mcpTool.name}.`);
        mcpCallCompleted = true;
        const serverName = mcpServers.find((server) => server.id === mcpTool.serverId)?.name || "MCP";
        toolContext = `Resultado de ${mcpTool.name} (${serverName}):\n${formatMcpResult(payload.result)}`;
        lastUserRef.current = { content: userContent, attachment, tool, skillId, mcpTool, mcpArguments: mcpArgumentsText, toolContext };
      }
      if (tool === "calculator") {
        const response = await fetch("/api/tools/calculate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expression: userContent }),
          signal: controller.signal,
        });
        const payload = await response.json() as { result?: number; error?: string };
        if (!response.ok || typeof payload.result !== "number") {
          throw new Error(payload.error || "No se pudo calcular la expresión.");
        }
        toolContext = `Resultado exacto de la calculadora: ${payload.result}`;
      } else if (tool === "data") {
        if (!attachment?.text) {
          throw new Error("Adjunta un CSV para analizarlo con la herramienta de datos.");
        }
        const response = await fetch("/api/tools/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: attachment.text }),
          signal: controller.signal,
        });
        const payload = await response.json() as { error?: string; rowCount?: number; columnCount?: number; columns?: unknown[]; preview?: unknown[] };
        if (!response.ok) throw new Error(payload.error || "No se pudo analizar el CSV.");
        toolContext = `Resumen estadístico generado por WANDEL DATA:\n${JSON.stringify(payload)}`;
      } else if (tool === "image") {
        const response = await fetch("/api/tools/images", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: userContent, conversationId: activeConversationId, mode, skillId }),
          signal: controller.signal,
        });
        const payload = await response.json() as {
          error?: string;
          conversationId?: string;
          image?: { url: string; name: string; type: string; size: number };
        };
        if (!response.ok || !payload.image) throw new Error(payload.error || "No se pudo generar la imagen.");
        const assistantImage: Message = {
          id: makeId(),
          role: "assistant",
          content: "Imagen generada por WANDEL AI.",
          attachment: payload.image,
        };
        setMessages([...conversationMessages, assistantImage]);
        setConversationId(payload.conversationId || activeConversationId);
        setConversations((existing) => existing.map((item) => item.id === activeConversationId
          ? { ...item, messages: [...conversationMessages, assistantImage] }
          : item));
        return;
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream, application/json" },
        body: JSON.stringify({
          conversationId: activeConversationId,
          mode,
          modelId: model,
          skillId,
          requestId: clientRequestId,
          messages: conversationMessages.map(({ role, content }) => ({ role, content })),
          ...(attachment ? {
            attachments: [{
              name: attachment.name,
              type: attachment.type,
              size: attachment.size,
              dataUrl: attachment.data,
              text: attachment.text || "",
            }],
          } : {}),
          useWebSearch: tool === "web",
          toolContext,
        }),
        signal: controller.signal,
      });
      requestIdRef.current = response.headers.get("x-wandel-request-id") ?? response.headers.get("x-request-id") ?? response.headers.get("x-chat-request-id") ?? requestIdRef.current;
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error || `Chat service returned ${response.status}.`);
      }
      if (!response.body) throw new Error("The chat service didn’t return a response stream.");
      setApiState("connected");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let received = false;
      let assistantContent = "";
      const update = (text: string) => {
        received = true;
        assistantContent += text;
        setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: message.content + text } : message));
        setConversations((existing) => existing.map((item) => item.id === activeConversationId
          ? { ...item, messages: [...conversationMessages, { ...assistantMessage, content: assistantContent }] }
          : item));
      };
      let done = false;
      while (!done) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (processSseData(line, update)) {
            done = true;
            break;
          }
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) processSseData(buffer, update);
      if (!received && !controller.signal.aborted && !streamErrorRef.current) {
        setMessages((current) => current.filter((message) => message.id !== assistantId));
        setApiNotice("The chat service ended the stream without returning a response.");
      }
      setConversations((existing) => existing.map((item) => item.id === activeConversationId
        ? { ...item, messages: conversationMessages.concat(received ? [{ ...assistantMessage, content: assistantContent }] : []) }
        : item));
    } catch (error) {
      const mcpUncertain = mcpCallStarted && !mcpCallCompleted
        ? " El servidor remoto podría haber procesado la acción; verifica su estado antes de volver a ejecutarla."
        : "";
      if (error instanceof Error && error.name === "AbortError") {
        if (mcpUncertain) setApiNotice(`Se detuvo la solicitud.${mcpUncertain}`);
        return;
      }
      setMessages((current) => current.filter((message) => message.id !== assistantId || Boolean(message.content)));
      setApiState("unavailable");
      setApiNotice(error instanceof Error
        ? `Couldn’t get a response: ${error.message}.${mcpUncertain}`
        : `Couldn’t connect to the chat service. No response was generated.${mcpUncertain}`);
    } finally {
      setBusy(false);
      abortRef.current = null;
      requestIdRef.current = null;
    }
  }, [conversationId, mcpArgumentsJson, mcpServers, mcpToolsByServer, messages, mode, model, processSseData, selectedMcpTool, selectedSkillId, toolSelection]);

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    const content = prompt.trim();
    if (!content && !pendingAttachment) return;
    const skillId = selectedSkillId;
    const chosenSkill = skills.find((skill) => skill.id === skillId);
    const selectedTool = chosenSkill?.category === "photo" ? "image" : toolSelection;
    const selectedMcp = selectedTool === "image" ? null : selectedMcpTool;
    if (!model && selectedTool !== "image") {
      setApiNotice("Para conversar necesitas un proveedor real de IA configurado. MCP es opcional y no sustituye al modelo.");
      return;
    }
    if (selectedMcp) {
      try {
        if (!isRecord(JSON.parse(mcpArgumentsJson))) throw new Error();
      } catch {
        setApiNotice("Los argumentos de la herramienta MCP deben ser un objeto JSON válido.");
        return;
      }
    }
    const attachment = pendingAttachment ?? undefined;
    setPrompt("");
    setPendingAttachment(null);
    setToolSelection("");
    setSelectedMcpTool(null);
    await runChat(content, attachment, undefined, selectedTool, skillId, selectedMcp, mcpArgumentsJson);
  };

  const stopChat = async () => {
    const requestId = requestIdRef.current;
    if (requestId) {
      fetch("/api/chat/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId }),
      }).catch(() => undefined);
    }
    abortRef.current?.abort();
  };

  const regenerate = () => {
    if (busy || !lastUserRef.current) return;
    const last = lastUserRef.current;
    const withoutLastTurn = messages.slice(0, -2);
    runChat(last.content, last.attachment, withoutLastTurn, last.tool, last.skillId, null, last.mcpArguments, last.toolContext);
  };

  const editMessage = (message: Message) => {
    setPrompt(message.content);
    setMessages((current) => current.slice(0, current.findIndex((item) => item.id === message.id)));
    inputRef.current?.focus();
  };

  const attachFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setApiNotice("Los archivos adjuntos no pueden superar los 8 MB.");
      event.target.value = "";
      return;
    }
    event.target.value = "";
    try {
      const extension = file.name.split(".").pop()?.toLowerCase();
      const textTypeByExtension: Record<string, string> = {
        txt: "text/plain", md: "text/markdown", markdown: "text/markdown", csv: "text/csv",
        json: "application/json", js: "application/javascript", ts: "text/plain",
        tsx: "text/plain", jsx: "text/plain", py: "text/plain", java: "text/plain",
        cpp: "text/plain", html: "text/html", css: "text/css", lua: "text/plain",
        luau: "text/plain", pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      };
      const type = file.type === "application/octet-stream" || !file.type
        ? textTypeByExtension[extension || ""] || file.type || "application/octet-stream"
        : file.type;
      let text = "";
      if (["txt", "md", "markdown", "csv", "json", "js", "ts", "tsx", "jsx", "py", "java", "cpp", "html", "css", "lua", "luau"].includes(extension || "")) {
        text = (await file.text()).slice(0, 30000);
      } else if (type === "application/pdf" || extension === "pdf") {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        const pages: string[] = [];
        for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, 50); pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const content = await page.getTextContent();
          pages.push(content.items.map((item) => "str" in item ? item.str : "").join(" "));
          if (pages.join("\n").length >= 30000) break;
        }
        text = pages.join("\n").slice(0, 30000);
        await pdf.cleanup();
      } else if (
        type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        extension === "docx"
      ) {
        const mammoth = await import("mammoth");
        const extracted = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
        text = extracted.value.slice(0, 30000);
      }

      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Tipo de archivo inválido."));
        reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
        reader.readAsDataURL(file);
      });
      setPendingAttachment({ name: file.name, type, size: file.size, data, text });
      if ((type === "application/pdf" || extension === "docx") && !text.trim()) {
        setApiNotice("No se extrajo texto del documento. Puedes adjuntarlo y preguntar por sus metadatos.");
      }
    } catch (error) {
      setApiNotice(error instanceof Error ? `No se pudo leer el documento: ${error.message}` : "No se pudo leer el documento.");
    }
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authView) return;
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const endpoint = `/api/auth/${authView === "reset" ? "reset-password" : authView === "update" ? "update-password" : authView}`;
    setAuthBusy(true);
    setAuthNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          ...(authView !== "update" ? { email } : {}),
          ...(authView !== "reset" ? { password } : {}),
        }),
      });
      const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
      if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : `Authentication service returned ${response.status}.`);
      const responseUser = payload.user && typeof payload.user === "object"
        ? payload.user as { displayName?: string; email?: string }
        : null;
      if (authView === "signup" && payload.needsEmailConfirmation === true) {
        setAuthNotice("Cuenta creada. Revisa tu correo para confirmar la dirección antes de iniciar sesión.");
      } else if (responseUser) {
        setUserEmail(responseUser.email || "");
        setUserName(responseUser.displayName || responseUser.email?.split("@")[0] || "Usuario");
        const profileResponse = await fetch("/api/auth/me", { cache: "no-store" });
        const profilePayload = await profileResponse.json() as {
          user?: {
            email?: string;
            displayName?: string;
            profile?: { isAdmin?: boolean; memoryEnabled?: boolean; memory?: string; theme?: "dark" | "light" | "system" };
          } | null;
        };
        if (profileResponse.ok && profilePayload.user) {
          setUserEmail(profilePayload.user.email || responseUser.email || "");
          setUserName(profilePayload.user.displayName || responseUser.email?.split("@")[0] || "Usuario");
          setIsAdmin(Boolean(profilePayload.user.profile?.isAdmin));
          setMemoryEnabled(Boolean(profilePayload.user.profile?.memoryEnabled));
          setMemoryText(profilePayload.user.profile?.memory || "");
          setTheme(profilePayload.user.profile?.theme || "dark");
          const conversationsResponse = await fetch("/api/conversations", { cache: "no-store" });
          const conversationsPayload = await conversationsResponse.json() as { conversations?: unknown };
          if (conversationsResponse.ok) setConversations(normalizeConversations(conversationsPayload));
          const usageResponse = await fetch("/api/usage", { cache: "no-store" });
          const usagePayload = await usageResponse.json() as UsageSummary;
          if (usageResponse.ok) setUsage(usagePayload);
          try {
            setSkills(await fetchSkillList());
          } catch (error) {
            setSkillNotice(error instanceof Error ? error.message : "No se pudieron cargar tus skills.");
          }
        }
        setAuthView(null);
        setApiState(models.length ? "connected" : "unavailable");
        setApiNotice(models.length ? "" : "No hay modelos reales configurados en el servidor.");
      } else if (authView === "reset") {
        setAuthNotice("Si existe una cuenta con ese correo, recibirás instrucciones de recuperación.");
      } else {
        setAuthNotice(typeof payload.message === "string" ? payload.message : "Contraseña actualizada.");
      }
    } catch (error) {
      setAuthNotice(error instanceof Error ? error.message : "Authentication isn’t available right now.");
    } finally {
      setAuthBusy(false);
    }
  };

  const copyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      setApiNotice("Clipboard access is unavailable in this browser.");
    }
  };

  const addMcpServer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mcpBusy) return;
    setMcpBusy("add");
    setMcpNotice("");
    try {
      const response = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mcpDraft),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo agregar el servidor MCP.");
      setMcpDraft({ name: "", serverUrl: "" });
      await loadMcpServers();
      setMcpNotice("Servidor MCP agregado. Conéctalo para consultar sus herramientas.");
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : "No se pudo agregar el servidor MCP.");
    } finally {
      setMcpBusy("");
    }
  };

  const connectMcpServer = async (server: McpServer) => {
    if (mcpBusy) return;
    setMcpBusy(server.id);
    setMcpNotice("");
    try {
      const response = await fetch(`/api/mcp/${encodeURIComponent(server.id)}/connect`, { method: "POST" });
      const payload = await response.json() as {
        authorizationUrl?: string;
        oauthRequired?: boolean;
        manualOAuthRequired?: boolean;
        connected?: boolean;
        oauth?: {
          authorizationEndpoint?: string;
          tokenEndpoint?: string;
          clientIdRequired?: boolean;
          clientAuthMethods?: string[];
          recommendedClientAuthMethod?: string | null;
          scopes?: string[];
          resource?: string;
        };
        error?: string;
      };
      if (typeof payload.authorizationUrl === "string") {
        window.location.assign(payload.authorizationUrl);
        return;
      }
      if (payload.oauthRequired || payload.manualOAuthRequired || response.status === 401) {
        setOauthServerId(server.id);
        setOauthClientAuthMethods(payload.oauth?.clientAuthMethods ?? []);
        setOauthDraft((draft) => ({
          ...draft,
          authorizationUrl: payload.oauth?.authorizationEndpoint ?? draft.authorizationUrl,
          tokenUrl: payload.oauth?.tokenEndpoint ?? draft.tokenUrl,
          clientAuthMethod: payload.oauth?.recommendedClientAuthMethod ?? draft.clientAuthMethod,
          scopes: payload.oauth?.scopes?.join(" ") ?? draft.scopes,
          resource: payload.oauth?.resource ?? draft.resource,
        }));
        setMcpNotice(payload.oauth
          ? "OAuth detectado. La autorización automática no estaba disponible; usa un cliente registrado con este proveedor."
          : "Este servidor requiere OAuth. Usa la configuración manual si no se inició la autorización automáticamente.");
        if (response.ok) return;
        if (payload.oauthRequired || payload.manualOAuthRequired) return;
      }
      if (!response.ok || !payload.connected) {
        throw new Error(payload.error || "No se pudo conectar con el servidor MCP.");
      }
      await loadMcpServers();
      setMcpNotice(`Conectado a ${server.name}.`);
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : "No se pudo conectar con el servidor MCP.");
    } finally {
      setMcpBusy("");
    }
  };

  const startMcpOAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!oauthServerId || mcpBusy) return;
    setMcpBusy(`oauth:${oauthServerId}`);
    setMcpNotice("");
    try {
      const response = await fetch(`/api/mcp/${encodeURIComponent(oauthServerId)}/oauth/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          authorizationEndpoint: oauthDraft.authorizationUrl,
          tokenEndpoint: oauthDraft.tokenUrl,
          clientId: oauthDraft.clientId,
          clientSecret: oauthDraft.clientSecret || undefined,
          clientAuthMethod: oauthDraft.clientAuthMethod,
          scopes: oauthDraft.scopes.split(/[,\s]+/).filter(Boolean),
          resource: oauthDraft.resource || undefined,
        }),
      });
      const payload = await response.json() as { authorizationUrl?: string; error?: string };
      if (!response.ok || !payload.authorizationUrl) {
        throw new Error(payload.error || "No se pudo iniciar OAuth.");
      }
      setOauthDraft({ authorizationUrl: "", tokenUrl: "", clientId: "", clientSecret: "", clientAuthMethod: "client_secret_post", scopes: "", resource: "" });
      window.location.assign(payload.authorizationUrl);
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : "No se pudo iniciar OAuth.");
      setMcpBusy("");
    }
  };

  const disconnectMcpServer = async (server: McpServer) => {
    if (mcpBusy) return;
    setMcpBusy(server.id);
    setMcpNotice("");
    try {
      const response = await fetch(`/api/mcp/${encodeURIComponent(server.id)}/connect`, { method: "DELETE" });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo desconectar el servidor MCP.");
      if (oauthServerId === server.id) {
        setOauthServerId("");
        setOauthClientAuthMethods([]);
        setOauthDraft({ authorizationUrl: "", tokenUrl: "", clientId: "", clientSecret: "", clientAuthMethod: "client_secret_post", scopes: "", resource: "" });
      }
      if (selectedMcpTool?.serverId === server.id) setSelectedMcpTool(null);
      await loadMcpServers();
      setMcpNotice(`Se desconectó ${server.name}.`);
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : "No se pudo desconectar el servidor MCP.");
    } finally {
      setMcpBusy("");
    }
  };

  const deleteMcpServer = async (server: McpServer) => {
    if (!window.confirm(`¿Eliminar el servidor MCP "${server.name}"?`)) return;
    setMcpBusy(server.id);
    setMcpNotice("");
    try {
      const response = await fetch(`/api/mcp/${encodeURIComponent(server.id)}`, { method: "DELETE" });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo eliminar el servidor MCP.");
      if (oauthServerId === server.id) {
        setOauthServerId("");
        setOauthClientAuthMethods([]);
        setOauthDraft({ authorizationUrl: "", tokenUrl: "", clientId: "", clientSecret: "", clientAuthMethod: "client_secret_post", scopes: "", resource: "" });
      }
      if (selectedMcpTool?.serverId === server.id) setSelectedMcpTool(null);
      setMcpToolsByServer((current) => {
        const next = { ...current };
        delete next[server.id];
        return next;
      });
      setMcpArguments((current) => Object.fromEntries(
        Object.entries(current).filter(([key]) => !key.startsWith(`${server.id}:`)),
      ));
      setMcpResults((current) => Object.fromEntries(
        Object.entries(current).filter(([key]) => !key.startsWith(`${server.id}:`)),
      ));
      await loadMcpServers();
      setMcpNotice(`Se eliminó ${server.name}.`);
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : "No se pudo eliminar el servidor MCP.");
    } finally {
      setMcpBusy("");
    }
  };

  const callMcpTool = async (server: McpServer, tool: McpTool) => {
    const key = `${server.id}:${tool.name}`;
    if (mcpBusy) return;
    setMcpBusy(key);
    setMcpNotice("");
    try {
      let args: unknown;
      try {
        args = JSON.parse(mcpArguments[key] ?? initialMcpArguments(tool));
      } catch {
        throw new Error("Los argumentos deben ser JSON válido.");
      }
      if (!isRecord(args)) throw new Error("Los argumentos deben ser un objeto JSON.");
      const response = await fetch(`/api/mcp/${encodeURIComponent(server.id)}/call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tool.name, arguments: args }),
      });
      const payload = await response.json() as { result?: unknown; error?: string };
      if (!response.ok) throw new Error(payload.error || `No se pudo ejecutar ${tool.name}.`);
      setMcpResults((current) => ({ ...current, [key]: formatMcpResult(payload.result ?? payload) }));
      setMcpNotice(`La herramienta ${tool.name} terminó.`);
    } catch (error) {
      setMcpNotice(error instanceof Error ? error.message : `No se pudo ejecutar ${tool.name}.`);
    } finally {
      setMcpBusy("");
    }
  };

  const saveProfile = async (changes: Record<string, unknown>) => {
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo guardar el perfil.");
      setApiNotice("Preferencias guardadas.");
    } catch (error) {
      setApiNotice(error instanceof Error ? error.message : "No se pudo guardar el perfil.");
    }
  };

  const saveSkill = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (skillSaving) return;
    setSkillSaving(true);
    setSkillNotice("");
    try {
      const response = await fetch(editingSkillId ? `/api/skills/${editingSkillId}` : "/api/skills", {
        method: editingSkillId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(skillDraft),
      });
      const payload = await response.json() as { skill?: UserSkill; error?: string };
      if (!response.ok || !payload.skill) throw new Error(payload.error || "No se pudo guardar la skill.");
      const savedSkill = payload.skill;
      setSkills((current) => [savedSkill, ...current.filter((skill) => skill.id !== savedSkill.id)]);
      setSkillDraft({ name: "", description: "", instructions: "", category: "custom" });
      setEditingSkillId(null);
      setSkillNotice("Skill guardada en tu cuenta.");
    } catch (error) {
      setSkillNotice(error instanceof Error ? error.message : "No se pudo guardar la skill.");
    } finally {
      setSkillSaving(false);
    }
  };

  const editSkill = (skill: UserSkill) => {
    setEditingSkillId(skill.id);
    setSkillDraft({
      name: skill.name,
      description: skill.description,
      instructions: skill.instructions,
      category: skill.category,
    });
    setSkillNotice("");
  };

  const deleteSkill = async (skill: UserSkill) => {
    if (!window.confirm(`¿Eliminar la skill "${skill.name}"?`)) return;
    try {
      const response = await fetch(`/api/skills/${skill.id}`, { method: "DELETE" });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo eliminar la skill.");
      setSkills((current) => current.filter((item) => item.id !== skill.id));
      if (selectedSkillId === skill.id) setSelectedSkillId("");
      if (editingSkillId === skill.id) {
        setEditingSkillId(null);
        setSkillDraft({ name: "", description: "", instructions: "", category: "custom" });
      }
      setSkillNotice("Skill eliminada.");
    } catch (error) {
      setSkillNotice(error instanceof Error ? error.message : "No se pudo eliminar la skill.");
    }
  };

  const signOut = async (global = false) => {
    try {
      const response = await fetch(`/api/auth/${global ? "logout-all" : "logout"}`, { method: "POST" });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo cerrar la sesión.");
      setUserName("");
      setUserEmail("");
      setIsAdmin(false);
      setMemoryEnabled(false);
      setMemoryText("");
      setUsage(null);
      setSkills([]);
      setSelectedSkillId("");
      setMcpServers([]);
      setMcpToolsByServer({});
      setMcpArguments({});
      setMcpResults({});
      setMcpDraft({ name: "", serverUrl: "" });
      setSelectedMcpTool(null);
      setMcpArgumentsJson("{}");
      setOauthServerId("");
      setOauthClientAuthMethods([]);
      setOauthDraft({ authorizationUrl: "", tokenUrl: "", clientId: "", clientSecret: "", clientAuthMethod: "client_secret_post", scopes: "", resource: "" });
      setMcpNotice("");
      setConversations([]);
      setConversationId(null);
      setMessages([]);
      setAdminUsers(null);
      setSettingsOpen(false);
      setAccountMenu(false);
      setApiState("unavailable");
      setApiNotice("Sesión cerrada. Inicia sesión para usar WANDEL AI.");
    } catch (error) {
      setApiNotice(error instanceof Error ? error.message : "No se pudo cerrar la sesión.");
    }
  };

  const loadAdmin = async () => {
    try {
      const response = await fetch("/api/admin", { cache: "no-store" });
      const payload = await response.json() as { users?: AdminUser[]; models?: Model[]; error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo abrir el panel de administración.");
      setAdminUsers(payload.users || []);
      setAdminModels(payload.models || []);
    } catch (error) {
      setApiNotice(error instanceof Error ? error.message : "No se pudo abrir el panel de administración.");
    }
  };

  const updateAdminUser = async (userId: string, patch: Record<string, unknown>) => {
    try {
      const response = await fetch("/api/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, ...patch }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error || "No se pudo guardar el cambio.");
      await loadAdmin();
    } catch (error) {
      setApiNotice(error instanceof Error ? error.message : "No se pudo guardar el cambio.");
    }
  };

  return (
    <div className={`app-shell${compact ? " compact-mode" : ""}`}>
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
        <div className="brand-row">
          <Link className="brand" href="/" aria-label="Wandel AI home"><span className="brand-mark"><Icon name="wand" size={19} /></span><span>Wandel<span className="brand-ai">AI</span></span></Link>
          <button className="icon-button sidebar-close" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}><Icon name="close" /></button>
        </div>
        <button className="new-chat-button" onClick={makeConversation}><Icon name="add" size={17} /><span>New chat</span><kbd>⌘ K</kbd></button>
        <label className="search-box">
          <Icon name="search" size={16} />
          <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search chats" aria-label="Search conversations" />
          <kbd>⌘ /</kbd>
        </label>
        <div className="history-heading">YOUR CHATS <span>{visibleConversations.length || ""}</span></div>
        <div className="history-list">
          {visibleConversations.map((conversation) => (
            <button key={conversation.id} className={`history-item${conversation.id === conversationId ? " active" : ""}`} onClick={() => selectConversation(conversation)}>
              <span className="history-mark"><span /></span>
              <span className="history-title">{conversation.title}</span>
              <span className="history-date">{timeLabel(conversation.updatedAt)}</span>
            </button>
          ))}
          {!visibleConversations.length && <div className="empty-history">{query ? "No chats match your search." : "Your conversations will appear here."}</div>}
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-tip"><span className="tip-icon"><Icon name="wand" size={16} /></span><div><strong>A little more room to think.</strong><span>Make space for your next big idea.</span></div><Icon name="chevron" size={14} /></div>
          <button className="account-button" onClick={() => setAccountMenu((open) => !open)}>
            <span className="avatar">{userName ? userName.slice(0, 1).toUpperCase() : "G"}</span>
            <span className="account-details"><strong>{userName || "Guest account"}</strong><small>{userName ? "Signed in" : "Sign in to sync chats"}</small></span>
            <Icon name="down" size={15} />
          </button>
          {accountMenu && <div className="account-popover"><button onClick={() => { setSettingsTab("account"); setSettingsOpen(true); setAccountMenu(false); }}><Icon name="user" size={16} /> Account settings</button><button onClick={() => { setAuthNotice(""); setAuthView("login"); setAccountMenu(false); }}><Icon name="lock" size={16} /> Sign in or create account</button></div>}
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button menu-button" aria-label="Open sidebar" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
            <span className="topbar-context">{currentConversation?.title || "New conversation"}</span>
            <span className={`connection-pill ${apiState}`}><i />{apiState === "checking" ? "Connecting" : apiState === "connected" ? "Ready" : "Offline"}</span>
          </div>
          <div className="topbar-right">
            <button className="topbar-text-button" onClick={() => { setSettingsTab("preferences"); setSettingsOpen(true); }}><Icon name="settings" size={16} /> Settings</button>
            <button className="profile-button" aria-label="Account" onClick={() => { if (userName) { setSettingsTab("account"); setSettingsOpen(true); } else { setAuthNotice(""); setAuthView("login"); } }}><span className="avatar">{userName ? userName.slice(0, 1).toUpperCase() : "G"}</span></button>
          </div>
        </header>

        <div className="work-area">
          <section className="conversation-column">
            <div className="mode-switch" role="tablist" aria-label="Conversation mode">
              <button className={mode === "normal" ? "selected" : ""} onClick={() => switchMode("normal")} role="tab" aria-selected={mode === "normal"}><span className="mode-spark">✳</span> Normal</button>
              <button className={mode === "code" ? "selected" : ""} onClick={() => switchMode("code")} role="tab" aria-selected={mode === "code"}><span className="mode-code">&lt;/&gt;</span> Code</button>
            </div>
            <div className="conversation-scroll">
              <div className="conversation-content">
                {!messages.length ? (
                  <div className="welcome">
                    <div className="welcome-orb"><span className="orb-core"><Icon name="wand" size={26} /></span><span className="orb-ring ring-one" /><span className="orb-ring ring-two" /><span className="orb-star star-a">✦</span><span className="orb-star star-b">✧</span></div>
                    <div className="eyebrow"><span /> A CLEARER WAY FORWARD</div>
                    <h1>{mode === "code" ? <>Let’s build<br /><em>something useful.</em></> : <>A fresh perspective<br />starts <em>right here.</em></>}</h1>
                    <p className="welcome-copy">{mode === "code" ? "Think through a problem, write code, and refine it together." : "Bring a question, a half-formed thought, or a plan you want to make real."}</p>
                    <div className="suggestion-grid">
                      {(mode === "code"
                        ? ["Help me debug a tricky issue", "Build a clean landing page", "Explain this code simply"]
                        : ["Help me think through a decision", "Turn these notes into a plan", "Explain something I’m curious about"]
                      ).map((suggestion, index) => (
                        <button key={suggestion} className="suggestion-card" onClick={() => { setPrompt(suggestion); inputRef.current?.focus(); }}>
                          <span className={`suggestion-icon suggestion-${index}`}>{index === 0 ? "↗" : index === 1 ? "⌘" : "✳"}</span><span>{suggestion}</span><Icon name="chevron" size={14} />
                        </button>
                      ))}
                    </div>
                    <div className="welcome-note"><Icon name="lock" size={13} /> Your conversations stay private to your workspace.</div>
                  </div>
                ) : (
                  <div className="message-list">
                    {messages.map((message, index) => (
                      <article key={message.id} className={`message-row ${message.role}`}>
                        {message.role === "assistant" ? <div className="assistant-avatar"><Icon name="wand" size={16} /></div> : <div className="user-avatar">{userName ? userName.slice(0, 1).toUpperCase() : "Y"}</div>}
                        <div className="message-body">
                          <div className="message-meta"><strong>{message.role === "assistant" ? "WANDEL AI" : userName || "Tú"}</strong><span>{message.role === "assistant" ? (models.find((item) => item.id === model)?.label || "WANDEL AI") : "Ahora"}</span></div>
                          {message.attachment && (message.attachment.type.startsWith("image/") && message.attachment.url
                            ? <a className="message-attachment image-output" href={message.attachment.url} target="_blank" rel="noreferrer"><Image src={message.attachment.url} alt={message.attachment.name} width={420} height={420} unoptimized /><span>{message.attachment.name}</span></a>
                            : <div className="message-attachment"><Icon name="file" size={15} /><span>{message.attachment.name}</span><small>{(message.attachment.size / 1024 / 1024).toFixed(1)} MB</small></div>)}
                          {message.content ? <MessageContent content={message.content} onPreview={setPreviewHtml} /> : busy && message.role === "assistant" && index === messages.length - 1 ? <div className="typing-indicator"><span /><span /><span /><small>Thinking</small></div> : null}
                          <div className="message-actions">
                            {message.role === "user" ? <button onClick={() => editMessage(message)} title="Edit message"><Icon name="edit" size={14} /> Edit</button> : <button onClick={() => copyMessage(message.content)} title="Copy response"><Icon name="copy" size={14} /> Copy</button>}
                            {message.role === "assistant" && index === messages.length - 1 && !busy && <button onClick={regenerate} title="Regenerate response"><Icon name="refresh" size={14} /> Regenerate</button>}
                          </div>
                        </div>
                      </article>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </div>

            <div className="composer-wrap">
              {apiNotice && <div className={`api-notice ${apiState === "connected" ? "notice-info" : ""}`} role="status"><span>{apiState === "unavailable" ? "Connection issue" : "Notice"}</span>{apiNotice}<button onClick={() => setApiNotice("")} aria-label="Dismiss"><Icon name="close" size={14} /></button></div>}
              {activeSkill && <div className="selected-tool selected-skill"><span>{activeSkill.name}</span><button aria-label="Remove selected skill" onClick={() => setSelectedSkillId("")}><Icon name="close" size={13} /></button><small>{activeSkill.description || `${activeSkill.category} skill`}</small></div>}
              {toolSelection && <div className="selected-tool"><span>{TOOLS.find((tool) => tool.id === toolSelection)?.label}</span><button aria-label="Remove selected tool" onClick={() => setToolSelection("")}><Icon name="close" size={13} /></button><small>Included as context in your message</small></div>}
              {selectedMcpTool && <div className="selected-tool selected-mcp"><span>MCP · {selectedMcpTool.name}</span><button aria-label="Remove selected MCP tool" onClick={() => setSelectedMcpTool(null)}><Icon name="close" size={13} /></button><small>{mcpServers.find((server) => server.id === selectedMcpTool.serverId)?.name || "Servidor remoto"} · se ejecutará al enviar el mensaje</small></div>}
              {selectedMcpTool && <label className="mcp-composer-args"><span>Argumentos JSON que se enviarán al servidor remoto. Si existe un campo prompt vacío, se rellenará con tu mensaje.</span><textarea spellCheck={false} maxLength={60000} rows={4} value={mcpArgumentsJson} onChange={(event) => setMcpArgumentsJson(event.target.value)} aria-label="MCP tool arguments" /></label>}
              {pendingAttachment && <div className="attachment-chip"><Icon name="file" size={15} /><span>{pendingAttachment.name}</span><small>{(pendingAttachment.size / 1024 / 1024).toFixed(1)} MB</small><button aria-label="Remove attachment" onClick={() => setPendingAttachment(null)}><Icon name="close" size={14} /></button></div>}
              <form className="composer" onSubmit={sendMessage}>
                <textarea ref={inputRef} value={prompt} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder={mode === "code" ? "Describe what you’re working on…" : "Ask Wandel anything…"} rows={1} aria-label="Message Wandel" />
                <div className="composer-toolbar">
                  <div className="composer-tools">
                    <button type="button" className="composer-icon" onClick={() => fileRef.current?.click()} aria-label="Attach a file" title="Attach a file"><Icon name="attach" size={17} /></button>
                    <input ref={fileRef} type="file" className="visually-hidden" onChange={attachFile} />
                    <button type="button" className={`tools-trigger${drawer ? " tool-active" : ""}`} onClick={() => setDrawer((open) => !open)}><Icon name="add" size={15} /> Tools <Icon name="down" size={13} /></button>
                    {skills.length > 0 && <div className="skill-select-wrap"><select aria-label="Select a skill" value={selectedSkillId} onChange={(event) => {
                      const id = event.target.value;
                      const skill = skills.find((item) => item.id === id);
                      setSelectedSkillId(id);
                      if (skill?.category === "app") switchMode("code");
                      if (skill?.category === "photo") setToolSelection("image");
                    }}><option value="">Skills</option>{skills.map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}</select><Icon name="down" size={13} /></div>}
                    <div className="model-select-wrap">
                      <select aria-label="Select model" value={model} onChange={(event) => setModel(event.target.value)}>
                        {models.length
                          ? models.map((item) => <option key={item.id} value={item.id}>{item.provider} · {item.label}</option>)
                          : <option value="">Configura un modelo</option>}
                      </select><Icon name="down" size={13} />
                    </div>
                  </div>
                  {busy
                    ? <button type="button" className="stop-button" onClick={stopChat}><Icon name="stop" size={14} /> Stop</button>
                    : <button type="submit" className="send-button" disabled={!prompt.trim() && !pendingAttachment} aria-label="Send message"><Icon name="send" size={16} /></button>}
                </div>
              </form>
              <div className="composer-caption"><span>Wandel can make mistakes. Check important information.</span><span><kbd>↵</kbd> send <span className="caption-divider">·</span> <kbd>⇧ ↵</kbd> new line</span></div>
            </div>
          </section>

          {drawer && <><button className="drawer-scrim" aria-label="Close tools" onClick={() => setDrawer(false)} /><aside className="tool-drawer">
            <div className="drawer-title"><div><span className="drawer-eyebrow">Wandel toolkit</span><h2>What can we help with?</h2></div><button className="icon-button" onClick={() => setDrawer(false)} aria-label="Close tools"><Icon name="close" /></button></div>
            <p className="drawer-copy">Pick a tool to give your next message a little more direction.</p>
            <div className="tool-list">{TOOLS.map((tool) => <button key={tool.id} className={`tool-card${toolSelection === tool.id ? " selected" : ""}`} onClick={() => { setToolSelection(toolSelection === tool.id ? "" : tool.id); setDrawer(false); inputRef.current?.focus(); }}><span className={`tool-icon tool-${tool.id}`}><Icon name={tool.icon} size={18} /></span><span className="tool-card-copy"><strong>{tool.label}</strong><small>{tool.detail}</small></span>{toolSelection === tool.id ? <Icon name="check" size={17} /> : <Icon name="chevron" size={15} />}</button>)}</div>
            <div className="drawer-foot"><Icon name="lock" size={14} /> Tools are available when connected to your workspace.</div>
          </aside></>}
        </div>
      </main>

      {settingsOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
        <section className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
          <div className="modal-heading"><div><div className="modal-kicker">YOUR WORKSPACE</div><h2 id="settings-title">Settings</h2></div><button className="icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><Icon name="close" /></button></div>
          <div className="settings-tabs"><button className={settingsTab === "preferences" ? "active" : ""} onClick={() => setSettingsTab("preferences")}>Preferences</button><button className={settingsTab === "skills" ? "active" : ""} disabled={!userName} onClick={() => setSettingsTab("skills")}>Skills</button><button className={settingsTab === "mcp" ? "active" : ""} disabled={!userName} onClick={() => setSettingsTab("mcp")}>MCP</button><button className={settingsTab === "account" ? "active" : ""} onClick={() => setSettingsTab("account")}>Account</button></div>
          {settingsTab === "preferences" ? <div className="settings-content">
            <div className="setting-row"><div><strong>Compact conversation</strong><small>Use a little less space between messages.</small></div><button className={`toggle${compact ? " on" : ""}`} aria-label="Toggle compact conversation" aria-pressed={compact} onClick={() => setCompact((value) => !value)}><span /></button></div>
            <div className="setting-row"><div><strong>Modo predeterminado</strong><small>Elige cómo comienzan las conversaciones.</small></div><select value={mode} onChange={(event) => switchMode(event.target.value as Mode)}><option value="normal">Normal</option><option value="code">Code</option></select></div>
            <div className="setting-row"><div><strong>Modelo predeterminado</strong><small>Elige un modelo configurado en el servidor.</small></div><select value={model} onChange={(event) => setModel(event.target.value)}>{models.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></div>
            <div className="setting-row"><div><strong>Appearance</strong><small>Choose a theme or follow your device.</small></div><select value={theme} onChange={(event) => {
              const nextTheme = event.target.value as "dark" | "light" | "system";
              setTheme(nextTheme);
              if (userName) void saveProfile({ theme: nextTheme });
            }}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
            <div className="setting-row"><div><strong>Conversation memory</strong><small>Allow WANDEL to use these notes in future chats.</small></div><button className={`toggle${memoryEnabled ? " on" : ""}`} aria-label="Toggle conversation memory" aria-pressed={memoryEnabled} disabled={!userName} onClick={() => {
              const nextEnabled = !memoryEnabled;
              setMemoryEnabled(nextEnabled);
              void saveProfile({ memoryEnabled: nextEnabled });
            }}><span /></button></div>
            <label className="memory-field"><span>Memory notes</span><textarea value={memoryText} maxLength={4000} disabled={!userName || !memoryEnabled} placeholder="Add preferences or context WANDEL should remember…" onChange={(event) => setMemoryText(event.target.value)} onBlur={() => { if (userName && memoryEnabled) void saveProfile({ memory: memoryText }); }} /><small>{memoryText.length}/4000 characters · Saved to your account</small></label>
            {usage && <div className="usage-card"><div><strong>Daily token usage</strong><span>{usage.totalTokens.toLocaleString()} / {usage.dailyLimit.toLocaleString()}</span></div><progress value={Math.min(usage.totalTokens, usage.dailyLimit)} max={usage.dailyLimit} aria-label="Daily token usage" /></div>}
          </div> : settingsTab === "skills" ? <div className="skills-content">
            <p className="skills-intro">Create reusable instructions for apps, photos, Roblox, video tools, or your own workflows. Connect MCP servers in Settings → MCP, then choose a tool to use in chat or run directly.</p>
            <div className="skill-templates">
              <button type="button" onClick={() => { setEditingSkillId(null); setSkillDraft({ name: "App builder", description: "Build complete, runnable projects in Code mode.", category: "app", instructions: "Actúa como ingeniero de software y crea aplicaciones ejecutables. Explica brevemente la arquitectura y entrega cada archivo en un bloque de código separado cuyo encabezado incluya la ruta, por ejemplo: ```tsx path=src/App.tsx. Incluye los archivos necesarios para ejecutar el proyecto, instrucciones de instalación y advertencias sobre configuraciones o secretos que el usuario deba aportar. No afirmes que ejecutaste el código si no se ejecutó." }); }}>App builder</button>
              <button type="button" onClick={() => { setEditingSkillId(null); setSkillDraft({ name: "Roblox Studio", description: "Create Luau scripts and use remote Roblox MCP tools.", category: "app", instructions: "Actúa como desarrollador experto en Roblox Studio y Luau. Entrega scripts completos, indica si van en Script, LocalScript o ModuleScript y especifica dónde colocarlos. Explica permisos y posibles efectos antes de ejecutar código. Solo puedes ejecutar acciones remotas si el usuario selecciona una herramienta MCP y envía el mensaje con ella; no afirmes que cambiaste una experiencia ni que ejecutaste nada sin un resultado real de la herramienta." }); }}>Roblox Studio</button>
              <button type="button" onClick={() => { setEditingSkillId(null); setSkillDraft({ name: "Photo creator", description: "Create an image from a detailed visual brief.", category: "photo", instructions: "Convierte la solicitud del usuario en una descripción visual concreta y útil para el generador de imágenes. Conserva los detalles de composición, estilo, iluminación y formato que sean relevantes; pregunta solo si falta un dato esencial." }); }}>Photo creator</button>
              <button type="button" onClick={() => { setEditingSkillId(null); setSkillDraft({ name: "Video creator", description: "Generate video through a user-selected MCP video tool.", category: "video", instructions: "Ayuda a diseñar el vídeo y prepara los argumentos adecuados para una herramienta MCP de vídeo conectada. El usuario debe seleccionar esa herramienta en Settings > MCP y enviarte el mensaje con ella para ejecutar la acción. Si recibes un resultado MCP, úsalo para explicar el estado o compartir el enlace de salida. Nunca afirmes que generaste, renderizaste o guardaste un vídeo si el resultado real no lo confirma. Si no hay una herramienta seleccionada, ofrece el prompt, guion o storyboard como alternativa." }); }}>Video creator (MCP)</button>
            </div>
            <form className="skill-form" onSubmit={saveSkill}>
              <label>Skill name<input value={skillDraft.name} maxLength={60} required onChange={(event) => setSkillDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="For example: Roblox Studio builder" /></label>
              <label>Purpose<input value={skillDraft.description} maxLength={200} onChange={(event) => setSkillDraft((draft) => ({ ...draft, description: event.target.value }))} placeholder="What should this skill help you do?" /></label>
              <label>Type<select value={skillDraft.category} onChange={(event) => setSkillDraft((draft) => ({ ...draft, category: event.target.value as SkillCategory }))}><option value="custom">Custom assistant</option><option value="app">Build an app (Code mode)</option><option value="photo">Create a photo (image tool)</option><option value="video">Video workflow (use MCP settings)</option></select></label>
              <label>Instructions<textarea value={skillDraft.instructions} maxLength={6000} required onChange={(event) => setSkillDraft((draft) => ({ ...draft, instructions: event.target.value }))} placeholder="Describe the skill's role, workflow, output format, and constraints." /></label>
              {skillNotice && <div className="skill-notice" role="status">{skillNotice}</div>}
              <div className="skill-form-actions">{editingSkillId && <button type="button" className="text-button" onClick={() => { setEditingSkillId(null); setSkillDraft({ name: "", description: "", instructions: "", category: "custom" }); }}>Cancel edit</button>}<button className="primary-button" disabled={skillSaving}>{skillSaving ? "Saving…" : editingSkillId ? "Save changes" : "Add skill"}</button></div>
            </form>
            <div className="user-skill-list">{skills.length ? skills.map((skill) => <article className="user-skill-card" key={skill.id}><div><strong>{skill.name}</strong><small>{skill.description || `${skill.category} skill`}</small></div><button onClick={() => { setSelectedSkillId(skill.id); setSettingsOpen(false); if (skill.category === "app") switchMode("code"); if (skill.category === "photo") setToolSelection("image"); }}>Use</button><button onClick={() => editSkill(skill)}>Edit</button><button className="delete-skill" onClick={() => void deleteSkill(skill)}>Delete</button></article>) : <p className="empty-skills">No skills yet. Add one above to save your workflow.</p>}</div>
          </div> : settingsTab === "mcp" ? <div className="mcp-content">
            <p className="skills-intro"><strong>MCP es opcional:</strong> no necesitas conectar ningún servidor para abrir el chat o hablar con la IA. Úsalo solo para herramientas externas de vídeo, Roblox u otros servicios. Las herramientas solo se ejecutan cuando pulsas su botón o envías un mensaje con la herramienta seleccionada; verifica los argumentos antes de enviarlos. Solo se admiten servidores remotos por HTTPS, no stdio local.</p>
            <form className="mcp-add-form" onSubmit={addMcpServer}>
              <label>Nombre<input value={mcpDraft.name} maxLength={80} required onChange={(event) => setMcpDraft((draft) => ({ ...draft, name: event.target.value }))} placeholder="Roblox Studio MCP" /></label>
              <label>URL HTTPS del servidor<input value={mcpDraft.serverUrl} type="url" maxLength={2048} required onChange={(event) => setMcpDraft((draft) => ({ ...draft, serverUrl: event.target.value }))} placeholder="https://mcp.example.com/mcp" /></label>
              <button className="primary-button" disabled={Boolean(mcpBusy)}>{mcpBusy === "add" ? "Agregando…" : "Agregar servidor"}</button>
            </form>
            {mcpNotice && <div className="mcp-notice" role="status">{mcpNotice}</div>}
            {mcpServersLoading ? <p className="empty-skills">Cargando servidores…</p> : mcpServers.length ? <div className="mcp-server-list">
              {mcpServers.map((server) => <article className="mcp-server-card" key={server.id}>
                <header><div><strong>{server.name}</strong><small>{server.server_url}</small></div><span className={server.connected ? "mcp-status connected" : "mcp-status"}>{server.connected ? "Conectado" : "Desconectado"}</span></header>
                <div className="mcp-server-actions">
                  {server.connected
                    ? <button type="button" onClick={() => void disconnectMcpServer(server)} disabled={Boolean(mcpBusy)}>Desconectar</button>
                    : <button type="button" onClick={() => void connectMcpServer(server)} disabled={Boolean(mcpBusy)}>{mcpBusy === server.id ? "Conectando…" : "Conectar"}</button>}
                  <button type="button" className="delete-skill" onClick={() => void deleteMcpServer(server)} disabled={Boolean(mcpBusy)}>Eliminar</button>
                  {server.connected && <button type="button" onClick={() => void loadMcpServers().catch((error) => setMcpNotice(error instanceof Error ? error.message : "No se pudieron actualizar las herramientas."))} disabled={Boolean(mcpBusy)}>Actualizar herramientas</button>}
                </div>
                {oauthServerId === server.id && <form className="mcp-oauth-form" onSubmit={startMcpOAuth}>
                  <strong>Configuración OAuth manual</strong>
                  <p>Úsala si el servidor no pudo iniciar OAuth automáticamente. El proveedor debe permitir esta URL de retorno: configura WANDEL_MCP_OAUTH_REDIRECT_URI en el servidor con la URL HTTPS pública terminada en /api/mcp/oauth/callback.</p>
                  <label>Authorization URL<input type="url" required value={oauthDraft.authorizationUrl} onChange={(event) => setOauthDraft((draft) => ({ ...draft, authorizationUrl: event.target.value }))} /></label>
                  <label>Token URL<input type="url" required value={oauthDraft.tokenUrl} onChange={(event) => setOauthDraft((draft) => ({ ...draft, tokenUrl: event.target.value }))} /></label>
                  <label>Client ID<input required value={oauthDraft.clientId} onChange={(event) => setOauthDraft((draft) => ({ ...draft, clientId: event.target.value }))} /></label>
                  <label>Método de autenticación del cliente<select value={oauthDraft.clientAuthMethod} onChange={(event) => setOauthDraft((draft) => ({ ...draft, clientAuthMethod: event.target.value }))}>{(oauthClientAuthMethods.length ? oauthClientAuthMethods : Object.keys(MCP_CLIENT_AUTH_LABELS)).filter((method) => method in MCP_CLIENT_AUTH_LABELS).map((method) => <option key={method} value={method}>{MCP_CLIENT_AUTH_LABELS[method]}</option>)}</select></label>
                  <label>Client secret (si aplica)<input type="password" autoComplete="new-password" required={oauthDraft.clientAuthMethod !== "none"} value={oauthDraft.clientSecret} onChange={(event) => setOauthDraft((draft) => ({ ...draft, clientSecret: event.target.value }))} /></label>
                  <label>Scopes separados por espacios o comas<input value={oauthDraft.scopes} onChange={(event) => setOauthDraft((draft) => ({ ...draft, scopes: event.target.value }))} placeholder="mcp read write" /></label>
                  <label>Resource URL (si el proveedor la requiere)<input type="url" value={oauthDraft.resource} onChange={(event) => setOauthDraft((draft) => ({ ...draft, resource: event.target.value }))} /></label>
                  <div className="skill-form-actions"><button type="button" className="text-button" onClick={() => { setOauthServerId(""); setOauthClientAuthMethods([]); setOauthDraft({ authorizationUrl: "", tokenUrl: "", clientId: "", clientSecret: "", clientAuthMethod: "client_secret_post", scopes: "", resource: "" }); }}>Cancelar</button><button className="primary-button" disabled={Boolean(mcpBusy)}>{mcpBusy.startsWith("oauth:") ? "Abriendo autorización…" : "Autorizar con OAuth"}</button></div>
                </form>}
                {server.connected && <div className="mcp-tool-list">
                  {(mcpToolsByServer[server.id] || []).length ? (mcpToolsByServer[server.id] || []).map((tool) => {
                    const key = `${server.id}:${tool.name}`;
                    return <details className="mcp-tool-card" key={key}>
                      <summary><strong>{tool.name}</strong><span>{tool.description || "Herramienta MCP"}</span></summary>
                      {tool.inputSchema !== undefined && tool.inputSchema !== null && <details className="mcp-schema"><summary>Ver esquema de entrada</summary><pre>{JSON.stringify(tool.inputSchema, null, 2) ?? "null"}</pre></details>}
                      <label>Argumentos JSON<textarea spellCheck={false} rows={5} value={mcpArguments[key] ?? initialMcpArguments(tool)} onChange={(event) => setMcpArguments((current) => ({ ...current, [key]: event.target.value }))} /></label>
                      <button type="button" className="mcp-use-button" onClick={() => {
                        setSelectedMcpTool({ serverId: server.id, name: tool.name, description: tool.description });
                        setMcpArgumentsJson(mcpArguments[key] ?? initialMcpArguments(tool));
                        setSettingsOpen(false);
                        setApiNotice("Al enviar el mensaje se ejecutará esta herramienta remota una vez. Revisa sus argumentos antes de continuar.");
                      }}>Usar en chat</button>
                      <button type="button" className="primary-button" disabled={Boolean(mcpBusy)} onClick={() => void callMcpTool(server, tool)}>{mcpBusy === key ? "Ejecutando…" : "Ejecutar herramienta"}</button>
                      {mcpResults[key] && <pre className="mcp-result">{mcpResults[key]}</pre>}
                    </details>;
                  }) : <p className="empty-skills">Este servidor no publicó herramientas.</p>}
                </div>}
              </article>)}
            </div> : <p className="empty-skills">Aún no hay servidores MCP. Agrega una URL HTTPS para empezar.</p>}
          </div> : <div className="account-settings-content"><div className="account-large-avatar">{userName ? userName.slice(0, 1).toUpperCase() : "G"}</div><div><strong>{userName || "Guest account"}</strong><p>{userEmail || (userName ? "Your account is connected." : "Sign in to sync your conversations across devices.")}</p></div>{userName ? <><button className="primary-outline" onClick={() => void signOut()}>Sign out</button><button className="text-button" onClick={() => void signOut(true)}>Sign out of all devices</button></> : <button className="primary-outline" onClick={() => { setSettingsOpen(false); setAuthNotice(""); setAuthView("login"); }}>Sign in or create an account</button>}{isAdmin && <button className="admin-button" onClick={() => void loadAdmin()}>Open admin panel</button>}</div>}
          <div className="modal-footer"><span><Icon name="lock" size={13} /> Account preferences save automatically.</span><button className="primary-button" onClick={() => setSettingsOpen(false)}>Done</button></div>
        </section>
      </div>}

      {adminUsers && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdminUsers(null); }}>
        <section className="modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-title">
          <div className="modal-heading"><div><div className="modal-kicker">WORKSPACE MANAGEMENT</div><h2 id="admin-title">Admin dashboard</h2></div><button className="icon-button" onClick={() => setAdminUsers(null)} aria-label="Close admin dashboard"><Icon name="close" /></button></div>
          <div className="admin-stats"><strong>{adminUsers.length}</strong><span>registered users shown · {adminModels.length} configured models</span></div>
          <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>User</th><th>Daily token limit</th><th>Account status</th></tr></thead><tbody>{adminUsers.map((account) => {
            const suspended = account.isSuspended;
            return <tr key={account.id}><td><strong>{account.profile?.display_name || account.email || account.id.slice(0, 8)}</strong><small>{account.email}</small></td><td><input aria-label={`Daily token limit for ${account.email || account.id}`} type="number" min={1000} max={10000000} defaultValue={account.profile?.daily_token_limit || 100000} onBlur={(event) => {
            const limit = Number(event.currentTarget.value);
            if (limit !== account.profile?.daily_token_limit && Number.isInteger(limit)) void updateAdminUser(account.id, { dailyTokenLimit: limit });
          }} /></td><td><button className={`status-button${suspended ? " suspended" : ""}`} onClick={() => void updateAdminUser(account.id, { suspended: !suspended })}>{suspended ? "Suspended · restore" : "Active · suspend"}</button></td></tr>;
          })}</tbody></table></div>
          <div className="modal-footer"><span>API keys remain server-side and are never displayed here.</span><button className="primary-button" onClick={() => setAdminUsers(null)}>Done</button></div>
        </section>
      </div>}

      {authView && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthView(null); }}>
        <section className="modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <div className="auth-brand"><span className="brand-mark"><Icon name="wand" size={19} /></span><span>Wandel<span className="brand-ai">AI</span></span></div>
          <button className="icon-button auth-close" onClick={() => setAuthView(null)} aria-label="Close"><Icon name="close" /></button>
          <div className="auth-orb"><Icon name="user" size={21} /></div>
          <div className="modal-kicker">{authView === "reset" || authView === "update" ? "RECUPERACIÓN DE CUENTA" : "BIENVENIDO A WANDEL"}</div>
          <h2 id="auth-title">{authView === "login" ? "Qué bueno tenerte de vuelta." : authView === "signup" ? "Crea tu cuenta WANDEL." : authView === "update" ? "Elige una nueva contraseña." : "Recupera tu acceso."}</h2>
          <p className="auth-description">{authView === "reset" ? "Te enviaremos instrucciones de recuperación si la cuenta existe." : authView === "update" ? "Usa una contraseña de al menos 12 caracteres." : authView === "signup" ? "Regístrate para sincronizar tus conversaciones." : "Inicia sesión para continuar tus conversaciones."}</p>
          <form onSubmit={submitAuth} className="auth-form">
            {authView !== "update" && <label>Correo electrónico<input name="email" type="email" autoComplete="email" placeholder="tu@correo.com" required /></label>}
            {authView !== "reset" && <label>Contraseña<input name="password" type="password" autoComplete={authView === "login" ? "current-password" : "new-password"} placeholder={authView === "signup" || authView === "update" ? "Mínimo 12 caracteres" : "Tu contraseña"} minLength={authView === "login" ? undefined : 12} required /></label>}
            {authNotice && <div className={`auth-notice${authNotice.includes("successfully") || authNotice.includes("instructions") ? " success" : ""}`} role="status">{authNotice}</div>}
            <button className="primary-button auth-submit" disabled={authBusy}>{authBusy ? "Procesando…" : authView === "reset" ? "Enviar enlace" : authView === "update" ? "Actualizar contraseña" : authView === "signup" ? "Crear cuenta" : "Iniciar sesión"} <Icon name="chevron" size={15} /></button>
          </form>
          <div className="auth-switch">
            {authView === "login" && <><button onClick={() => { setAuthView("reset"); setAuthNotice(""); }}>¿Olvidaste tu contraseña?</button><span>¿Nuevo en WANDEL? <button onClick={() => { setAuthView("signup"); setAuthNotice(""); }}>Crear una cuenta</button></span></>}
            {authView === "signup" && <span>¿Ya tienes cuenta? <button onClick={() => { setAuthView("login"); setAuthNotice(""); }}>Inicia sesión</button></span>}
            {(authView === "reset" || authView === "update") && <span>¿Recordaste tu contraseña? <button onClick={() => { setAuthView("login"); setAuthNotice(""); }}>Volver al acceso</button></span>}
          </div>
          <p className="auth-foot"><Icon name="lock" size={12} /> Authentication is handled securely by your workspace.</p>
        </section>
      </div>}

      {previewHtml !== null && <div className="modal-backdrop preview-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewHtml(null); }}>
        <section className="preview-modal" role="dialog" aria-modal="true" aria-labelledby="preview-title">
          <header><div><span className="preview-label">HTML PREVIEW</span><h2 id="preview-title">Live preview</h2></div><div className="preview-header-actions"><button className="icon-button" title="Download HTML" onClick={() => downloadText("preview.html", previewHtml, "text/html")}><Icon name="download" /></button><button className="icon-button" aria-label="Close preview" onClick={() => setPreviewHtml(null)}><Icon name="close" /></button></div></header>
          <iframe title="HTML output preview" sandbox="allow-scripts" srcDoc={previewHtml} />
        </section>
      </div>}
    </div>
  );
}
