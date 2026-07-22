# Creative generation

1. Validate the authenticated user's workspace role, confirmed brand and daily limit.
2. Create a persisted project and idempotent generation job.
3. Generate and validate a structured creative brief with Zod.
4. Generate a supporting image without essential text or logos.
5. Render essential text, colour and optional logo deterministically with Sharp.
6. Upload source and final assets privately.
7. Create an immutable creative version and usage event, then mark the project ready.

Mock mode replaces only the paid strategy and image calls. It still exercises all validation, rendering, storage and versioning stages.

The Remotion foundation is separate from static rendering. `remotion/BrandMotionComposition.tsx` accepts validated brand props and produces an eight-second vertical composition at 1080×1920 and 30fps. Use `npm run remotion:studio` for development. Production MP4 jobs should later implement `MotionCreativeRenderer` using a dedicated render worker or Remotion Lambda rather than a Next.js request.
