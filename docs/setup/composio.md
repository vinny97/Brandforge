# Composio setup

BrandForge uses a Composio-managed Instagram OAuth configuration. The created configuration is named `BrandForge Instagram OAuth` and its ID is shown in `.env.example`.

1. Obtain the selected Composio project's server API key.
2. Set `COMPOSIO_API_KEY` and `COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID` on the server.
3. Apply the social-connections migration.
4. Sign in as a workspace Owner or Admin and open Settings.
5. Connect an Instagram Business or Creator account managed through Meta.

The OAuth callback URL is constructed from the incoming request origin. Ensure the deployed application uses its canonical HTTPS host.
