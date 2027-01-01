# WANDEL AI for Android

This Android WebView shell loads a deployed WANDEL AI instance. On first launch, enter the public HTTPS URL of the deployed WANDEL AI app (for example, `https://your-app.vercel.app`); do not enter a Supabase or MCP URL. The URL is saved in private app preferences and can be changed with the **URL WANDEL** button. MCP is optional and is configured separately inside WANDEL AI.

The APK does not contain the Next.js backend. Deploy `wandel-ai` to an HTTPS host, configure Supabase and at least one real AI model provider on the server, then connect the APK to that public app URL. Users do not need an MCP server to chat.

## Build and publish

Run the **Build WANDEL AI APK** workflow from GitHub Actions. It builds a release APK and publishes it under a `wandel-ai-android-vX.Y.Z` release tag. The current build uses Android's debug signing key and is intended for installation/testing, not as a stable production signing identity.
