# WANDEL AI

WANDEL AI is a separate Next.js application for Spanish-first conversations and code assistance. It uses Supabase Auth/Postgres for accounts and private conversation history. Model calls are made only from server routes; provider secrets are never sent to browser code.

## Local setup

Requirements: Node.js 20.9+ and a Supabase project.

1. Create a Supabase project and apply the migrations in numeric order in the Supabase SQL Editor: `20270101000000_wandel_ai_schema.sql`, `20270101000002_mcp_servers.sql`, then `20270101000003_user_skills.sql`. They create the account/chat schema, private MCP server storage, and user-owned skills.
2. Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from Supabase Project Settings → API.
   - `SUPABASE_SERVICE_ROLE_KEY` on the server only. Never prefix this key with `NEXT_PUBLIC_`.
   - At least one model API key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, or `GOOGLE_AI_API_KEY`).
3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`, register, and confirm the email if Supabase email confirmation is enabled.
5. To enable administration, add the account's Supabase Auth user UUID to `WANDEL_ADMIN_USER_IDS`, then restart the server.

To enable remote MCP connections, set `WANDEL_MCP_ENCRYPTION_KEY` to a unique 32-byte key (for example, generate one with `openssl rand -base64 32`). Keep the same key across deployments and never expose it to the browser. OAuth metadata and dynamic client registration are discovered automatically when the server supports them; otherwise, configure a pre-registered OAuth client in the UI. Set `WANDEL_MCP_OAUTH_REDIRECT_URI` to the public HTTPS app URL ending in `/api/mcp/oauth/callback`, then register that exact callback URL with the OAuth provider. Remote servers must use HTTPS; local stdio MCP servers are not supported. Users connect their own servers and explicitly run tools from Settings → MCP or send a chat message with a selected tool after reviewing its JSON arguments.

Configure `WANDEL_AI_MODELS` with JSON model entries, for example:

```json
[
  {"provider":"openai","model":"gpt-4o-mini","label":"GPT-4o mini"},
  {"provider":"anthropic","model":"claude-3-5-sonnet-latest","label":"Claude Sonnet"},
  {"provider":"google","model":"gemini-2.0-flash","label":"Gemini Flash"}
]
```

Only models whose server-side provider key is configured appear in the client. A custom OpenAI-compatible API can use `CUSTOM_AI_API_KEY`, `CUSTOM_AI_BASE_URL`, and `CUSTOM_AI_MODEL`. Web search uses `TAVILY_API_KEY`; image generation uses `OPENAI_API_KEY`.

## Security and deployment

- API routes require a Supabase-authenticated user. The admin API additionally checks the server-side user ID allowlist.
- User-owned records are protected by Postgres RLS. Profile update grants deliberately exclude admin flags and token limits; the server admin API uses the service role for privileged changes.
- Chat requests enforce per-user daily token budgets and store usage events. Model credentials and service-role keys are read only by server code.
- Private files are stored in the `wandel-files` bucket beneath a user-specific path; signed read URLs expire after ten minutes.
- Set `NEXT_PUBLIC_APP_URL` to the production origin and add the auth callback and password-reset URLs to Supabase Auth's allowed redirect URLs.
- Run behind HTTPS and configure provider spending limits, Supabase backups, monitoring, and deployment-level rate limiting before serving public traffic.

Available server tools include real-provider streaming chat (OpenAI, Anthropic, Google and OpenAI-compatible APIs), Tavily web search, OpenAI image generation, CSV summaries, a non-`eval` arithmetic calculator, and owner-managed remote MCP tools. Models, storage, and authentication require valid environment configuration; WANDEL AI does not return canned AI responses.

Signed-in users can choose light, dark, or system appearance, manage opt-in conversation memory, and view daily token usage in Settings. Administrators listed in `WANDEL_ADMIN_USER_IDS` can manage user token limits and account suspensions from the account panel; provider keys are never exposed there.

The optional Android wrapper is in `../android-wandel-ai/`. It is a WebView client, so deploy WANDEL AI over HTTPS before using the APK. The `build-wandel-ai-apk.yml` GitHub Actions workflow is manually dispatched to build and publish an APK release.
