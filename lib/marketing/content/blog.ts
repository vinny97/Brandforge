export type BlogSection = { heading: string; paragraphs: string[] };

export type BlogPost = {
  slug: string;
  category: string;
  title: string;
  summary: string;
  publishedAt: string;
  dateLabel: string;
  readTime: string;
  sections: BlogSection[];
};

export const blogPosts: BlogPost[] = [
  {
    slug: "how-to-turn-a-website-into-better-social-content",
    category: "Content strategy",
    title: "Your website already contains better post ideas than you think",
    summary:
      "The useful details worth turning into content before you reach for another generic post prompt.",
    publishedAt: "2026-12-04",
    dateLabel: "4 December 2026",
    readTime: "5 min read",
    sections: [
      {
        heading: "Your site is a map, not a caption bank",
        paragraphs: [
          "Most small-business websites are written to help someone make a decision: what the business does, who it helps, why it is credible, and what a customer should do next. That is a far stronger starting point than a blank social media calendar.",
          "The mistake is treating a website as a pile of sentences to reuse. The useful work is in spotting the stories behind those sentences: the priority service, the common customer worry, the proof point, the local connection, or the thing the business does with more care than anyone else nearby.",
        ],
      },
      {
        heading: "Find the pieces with a job to do",
        paragraphs: [
          "Start with the page that matters most commercially. It might be a signature service, an offer, a best-selling product or a page that explains the kind of problem your customers arrive with. Then ask one simple question: what would a customer need to see or understand before they take the next step?",
          "That answer becomes a post idea. A salon colour-correction page can become a reassuring expertise post. A restaurant’s seasonal menu can become a timely reason to book. A tradesperson’s process page can become proof that the work will be done properly.",
        ],
      },
      {
        heading: "Use real detail, then make it social",
        paragraphs: [
          "The most convincing posts are specific. They use real services, real photos, real language and a genuine reason to care now. You do not need to say everything in one caption. One useful fact or one strong visual can carry a post much further than a list of vague promises.",
          "This is the thinking behind a good content system: understand the business first, then decide what each post is for. The creative becomes easier once it has a real job.",
        ],
      },
    ],
  },
  {
    slug: "why-approval-is-part-of-the-creative-process",
    category: "Creative process",
    title:
      "Approval is not the boring bit. It is where your brand becomes yours.",
    summary:
      "Why a deliberate review step leads to better social content than publishing every draft the moment it is made.",
    publishedAt: "2026-12-03",
    dateLabel: "3 December 2026",
    readTime: "4 min read",
    sections: [
      {
        heading: "Fast is useful. Unchecked is not.",
        paragraphs: [
          "AI can get a first version onto the page quickly. That is valuable. But the moment that turns it from a generic draft into something worth attaching to your business is the review.",
          "A good review asks practical questions. Is this actually true? Does the image feel like us? Is the call to action right for where the customer is? Would we be happy if this was the first thing someone saw?",
        ],
      },
      {
        heading: "Look at the whole post together",
        paragraphs: [
          "Do not review the image, caption and timing in isolation. They affect one another. A strong photograph can support a quieter caption. A direct offer might need more space around it. A piece of proof can work better on a day when the rest of the feed is not saying the same thing.",
          "That is why a calendar is useful even for a small business. It shows the pattern before it becomes public.",
        ],
      },
      {
        heading: "Build confidence through small choices",
        paragraphs: [
          "You do not need to redesign every draft. Changing a headline, swapping a photo, softening the tone or choosing another call to action can be enough. Over time, those small choices create a recognisable way of showing up.",
        ],
      },
    ],
  },
  {
    slug: "a-realistic-weekly-content-rhythm-for-small-teams",
    category: "Consistency",
    title: "A weekly content rhythm that does not take over your business",
    summary:
      "Three different jobs for three posts, and a simple way to stop your feed feeling repetitive.",
    publishedAt: "2026-12-02",
    dateLabel: "2 December 2026",
    readTime: "6 min read",
    sections: [
      {
        heading: "Give each post a different job",
        paragraphs: [
          "A useful week of content does not need seven new ideas. It needs variety with a purpose. One post can make it easier to buy. Another can demonstrate expertise or proof. A third can make the business feel more familiar and human.",
          "When every post is trying to do everything, nothing lands. Assigning a job is the simplest way to keep the plan clear.",
        ],
      },
      {
        heading: "A simple three-post week",
        paragraphs: [
          "Try a booking-driving service spotlight early in the week, a proof or education post in the middle, and a behind-the-scenes, local or timely moment later on. The exact days matter less than the balance.",
          "This rhythm works because it gives customers more than one reason to pay attention. You are not simply repeating ‘book now’; you are showing why a booking is worthwhile.",
        ],
      },
      {
        heading: "Make the plan easy to sustain",
        paragraphs: [
          "Choose a pace you can maintain. Two thoughtful posts every week will do more for trust than a burst of daily content followed by silence. Build from the photographs, customer questions and small moments your business already has.",
        ],
      },
    ],
  },
];

export function getBlogPost(slug: string) {
  return blogPosts.find((post) => post.slug === slug);
}
