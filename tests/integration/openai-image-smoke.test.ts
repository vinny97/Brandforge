import {describe,expect,it} from "vitest";
import {OpenAICreativeImageProvider} from "../../lib/brandforge/openai-provider.js";

const enabled=process.env.RUN_OPENAI_IMAGE_SMOKE==="true"&&Boolean(process.env.OPENAI_API_KEY);
describe.skipIf(!enabled)("opt-in real OpenAI image smoke",()=>{
  it("generates a decodable gpt-image result through the provider interface",async()=>{
    const provider=new OpenAICreativeImageProvider();
    const result=await provider.generateImage({prompt:"A simple studio-lit orange ceramic cup on a dark neutral surface, no text, no logo, generous negative space.",width:1024,height:1024,quality:"draft",idempotencyKey:"brandforge-opt-in-smoke"});
    expect(result.provider).toBe("openai");
    expect(result.model).toBe(process.env.OPENAI_IMAGE_MODEL||"gpt-image-2");
    expect(result.data.bytes.byteLength).toBeGreaterThan(10_000);
  },180_000);
});
