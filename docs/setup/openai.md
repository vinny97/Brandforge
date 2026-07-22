# OpenAI setup

Set `OPENAI_API_KEY`, `OPENAI_TEXT_MODEL` and `OPENAI_IMAGE_MODEL` on the server. Keep model choices centralised in environment configuration.

Use `AI_MOCK_MODE=true` for tests and normal local UI work. Set it to `false` only when intentionally testing paid generation. All model output is parsed as structured data and validated before persistence.
