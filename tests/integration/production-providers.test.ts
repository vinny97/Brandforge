import {describe,expect,it} from "vitest";
import sharp from "sharp";
import {MockCreativeImageProvider,MockCreativeIntelligenceProvider} from "../../lib/brandforge/mock-provider.js";
import {SharpStaticCreativeRenderer} from "../../lib/brandforge/static-renderer.js";
import {runDeterministicQa} from "../../lib/brandforge/qa.js";

const intelligence=new MockCreativeIntelligenceProvider();
const image=new MockCreativeImageProvider();
const brandContext=JSON.stringify({name:"Example",confirmedFacts:[]});

describe("deterministic mock providers",()=>{
  it("exercises brand synthesis with structured evidence IDs",async()=>{
    const sourceId="11111111-1111-4111-8111-111111111111";
    const result=await intelligence.generateBrandProfile({sources:[{id:sourceId,title:"Home",content:"An independent coffee business."}]});
    expect(result.provider).toBe("mock");
    expect(result.data.audiences[0].sourceIds).toContain(sourceId);
    expect(result.requestId).toMatch(/^mock_/);
  });
  it("creates varied ideas, campaigns, carousels, Reels, copy, and QA",async()=>{
    const ideas=await intelligence.generateContentIdeas({brandContext,count:6});
    expect(new Set(ideas.data.ideas.map(idea=>idea.suggestedFormat)).size).toBeGreaterThan(2);
    const campaign=await intelligence.generateCampaignStrategy({brandContext,brief:"Launch the confirmed product",platforms:["instagram","linkedin"],size:7});
    expect(campaign.data.items).toHaveLength(7);
    const brief=(await intelligence.generateCreativeBrief({brandContext,brief:"Explain the product",creativeType:"carousel",platforms:["instagram"]})).data;
    const carousel=await intelligence.generateCarouselPlan({brandContext,brief,slides:6});
    const reel=await intelligence.generateReelPlan({brandContext,brief:{...brief,creativeType:"short_reel"}});
    const copy=await intelligence.generatePlatformCopy({brandContext,brief,platforms:["instagram","linkedin"]});
    const qa=await intelligence.evaluateCreative({brandContext,brief,copy:copy.data,deterministicIssues:[]});
    expect(carousel.data.slides).toHaveLength(6);
    expect(reel.data.scenes.length).toBeGreaterThanOrEqual(2);
    expect(copy.data.variants[0].caption).not.toBe(copy.data.variants[1].caption);
    expect(qa.data.passed).toBe(true);
  });
  it("renders a real decodable image without paid APIs",async()=>{
    const first=await image.generateImage({prompt:"Warm product scene",width:1080,height:1350,quality:"standard"});
    const second=await image.generateImage({prompt:"Warm product scene",width:1080,height:1350,quality:"standard"});
    expect(Buffer.from(first.data.bytes).equals(Buffer.from(second.data.bytes))).toBe(true);
    const metadata=await sharp(first.data.bytes).metadata();
    expect(metadata).toMatchObject({width:1080,height:1350,format:"png"});
  });
  it("composes exact copy over imagery and passes deterministic render QA",async()=>{
    const supporting=await image.generateImage({prompt:"Warm product scene",width:1080,height:1350,quality:"draft"});
    const renderer=new SharpStaticCreativeRenderer();
    const rendered=await renderer.renderImagePost({format:"instagram_portrait",template:"editorial_split",headline:"Made for your morning",body:"Speciality coffee, served simply.",callToAction:"Visit today",background:supporting.data.bytes,brand:{name:"Harbour & Hearth",primaryColour:"#F4A261",accentColour:"#FF7043",backgroundColour:"#1F2421",foregroundColour:"#FFFFFF"}});
    const brief=(await intelligence.generateCreativeBrief({brandContext,brief:"Morning product post",creativeType:"image_post",platforms:["instagram"]})).data;
    const qa=await runDeterministicQa({bytes:rendered.bytes,expected:{width:1080,height:1350,mimeType:"image/png"},brief:{...brief,callToAction:"Visit today"},renderedText:{headline:"Made for your morning",body:"Speciality coffee, served simply.",callToAction:"Visit today"},prohibitedPhrases:["guaranteed cure"],approvedClaims:[],textOverflow:rendered.textMetrics.overflow});
    expect(qa.passed).toBe(true);
    expect(rendered.bytes.byteLength).toBeGreaterThan(10_000);
  });
});
