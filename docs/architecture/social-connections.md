# Social connections

Instagram OAuth uses the Composio TypeScript SDK and the hosted `connectedAccounts.link()` flow. This avoids the deprecated managed-OAuth `initiate()` endpoint and keeps Meta credentials outside BrandForge.

Each BrandForge workspace maps to the stable Composio identity `brandforge:workspace:{workspaceId}`. This means a user who belongs to more than one workspace cannot accidentally use one client's Instagram connection in another client's workspace. OAuth start requires an Owner or Admin role. A cryptographically random state is hashed before persistence and checked in the callback. After OAuth, BrandForge retrieves the connected account, confirms the toolkit is Instagram, and executes the pinned `INSTAGRAM_GET_USER_INFO` tool for the connected account before marking it active.

The `social_connections` table stores workspace ownership, Composio connection ID, status and basic account identity. It never stores OAuth access or refresh tokens.

Instagram publishing is deliberately not part of connection setup. A future publish job must request explicit user confirmation, check the content-publishing limit, create a media container once, publish it once, and verify uncertain results before retrying.
