# Composio setup

BrandForge uses its own Composio developer project and a dedicated
Composio-managed Instagram OAuth configuration. Never reuse an API key or auth
configuration from Searchhand or another product: the hosted OAuth screen will
show that other product's name and the connected account will belong to the
wrong Composio project.

1. Select the Composio developer project `Brandforge`
   (`pr_GW3P1rEZe5xV`).
2. In that project, create a Composio-managed Instagram OAuth configuration
   named `BrandForge Instagram OAuth`.
3. Obtain the API key from the same `Brandforge` project.
4. Set all three values on the BrandForge server:
   `COMPOSIO_PROJECT_ID=pr_GW3P1rEZe5xV`, the Brandforge project
   `COMPOSIO_API_KEY`, and the new
   `COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID`.
5. Remove or replace any values copied from Searchhand in every deployed
   environment.
6. Apply the social-connections migration.
7. Sign in as a workspace Owner or Admin and open Settings.
8. Connect an Instagram Business or Creator account managed through Meta.

BrandForge fails closed if `COMPOSIO_PROJECT_ID` is absent or does not match the
Brandforge project. This prevents an older environment containing another
product's Composio credentials from opening the wrong OAuth flow.

The OAuth callback URL is constructed from the incoming request origin. Ensure the deployed application uses its canonical HTTPS host.
