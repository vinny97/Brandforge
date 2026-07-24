import type { Metadata } from "next";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Practical social content advice for busy independent businesses.",
};

const articles = [
  {
    category: "Content strategy",
    title: "What to post when your business feels too ordinary",
    summary:
      "The everyday details customers care about, and how to turn them into useful social posts without forcing a trend.",
    readTime: "5 minute read",
  },
  {
    category: "Brand voice",
    title: "How to make AI captions sound like your business",
    summary:
      "A practical guide to giving AI the context, constraints and examples it needs to write in a voice customers recognise.",
    readTime: "7 minute read",
  },
  {
    category: "Consistency",
    title: "A realistic weekly content rhythm for a small team",
    summary:
      "How to stay visible on Instagram and TikTok without turning content into another full-time role.",
    readTime: "6 minute read",
  },
  {
    category: "Creative",
    title: "Why quieter social posts often feel more premium",
    summary:
      "What visual restraint communicates, why generic AI posts feel crowded, and how to build a more confident feed.",
    readTime: "4 minute read",
  },
  {
    category: "Instagram",
    title: "The difference between likes, saves and clicks",
    summary:
      "A simple way to read post performance and decide what kind of content your business should make next.",
    readTime: "5 minute read",
  },
  {
    category: "TikTok",
    title: "Seven simple TikTok formats for local businesses",
    summary:
      "Repeatable video ideas that do not require dancing, expensive equipment or a full-time creator.",
    readTime: "8 minute read",
  },
] as const;

export default function BlogPage() {
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">THE BRANDFORGE BLOG</p>
          <h1>Better content without the content team.</h1>
          <p>
            Practical ideas for independent businesses that want to look
            consistent, sound human and spend less time planning social media.
          </p>
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell bf-blog-grid">
          {articles.map((article) => (
            <article className="bf-blog-card" key={article.title}>
              <span>{article.category}</span>
              <h2>{article.title}</h2>
              <p>{article.summary}</p>
              <small>{article.readTime}</small>
            </article>
          ))}
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}
