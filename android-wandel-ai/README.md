# WANDEL AI for Android

This Android WebView shell loads a deployed WANDEL AI instance. On first launch, enter the app's HTTPS origin; the URL is saved in private app preferences and can be changed with the **Servidor** button. The MCP server URL is configured separately inside WANDEL AI.

The APK does not contain the Next.js backend. Deploy `wandel-ai` to an HTTPS host and configure its Supabase and model environment before users connect.

## Build and publish

Run the **Build WANDEL AI APK** workflow from GitHub Actions. It builds a release APK and publishes it under a new `wandel-ai-android-vX.Y.Z` release tag. The current build uses Android's debug signing key and is intended for installation/testing, not as a stable production signing identity.
