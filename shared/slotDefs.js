// Single source of truth for slot definitions — imported by both the
// frontend (src/App.jsx) and the serverless functions (netlify/functions/*)
// so client and server never disagree on what a slot should cost.

const RAW_SLOTS = [
  // --- topbar ---
  { id: "top.brand", section: "topbar", content: "NOT A SITE", price: 0.32 },
  { id: "top.docs", section: "topbar", content: "DOCS", price: 0.175 },
  { id: "top.x", section: "topbar", content: "X", price: 0.1 },
  // --- announcement bar ---
  { id: "ann.left", section: "announce", content: "BUY THIS BADGE", price: 0.395 },
  { id: "ann.mid", section: "announce", content: "You can buy this announcement bar", price: 0.655 },
  { id: "ann.right", section: "announce", content: "BUY THIS LINK", price: 0.38 },
  // --- nav ---
  { id: "nav.wordmark", section: "nav", content: "Buy this wordmark", price: 0.6 },
  { id: "nav.link1", section: "nav", content: "Buy this nav link", price: 0.555 },
  { id: "nav.link2", section: "nav", content: "Take this one too", price: 0.555 },
  { id: "nav.link3", section: "nav", content: "And this one", price: 0.44 },
  { id: "nav.link4", section: "nav", content: "And this one", price: 0.44 },
  { id: "nav.btn1", section: "nav", content: "Take this button", price: 0.49 },
  // --- hero: h1 is big text, but the image PLACEHOLDER is a much bigger box ---
  { id: "hero.h1", section: "hero", content: "Everything on this page is tradable", price: 2.525, big: true },
  { id: "hero.sub", section: "hero", content: "And this subtitle. And the button below it, and the nav above it, and dozens of other things on this page.", price: 1.595 },
  { id: "hero.cta", section: "hero", content: "Buy this button", price: 0.455 },
  { id: "hero.cta2", section: "hero", content: "Take this one", price: 0.46 },
  { id: "hero.owner", section: "hero", content: "OWNED BY NOBODY. YET.", price: 0.5 },
  { id: "hero.image", section: "hero", content: "THIS IMAGE IS FOR SALE TOO", price: 5, isBox: true },
  // --- logo strip: the whole swatch box is the slot now, not just its label ---
  { id: "logo.1", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  { id: "logo.2", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  { id: "logo.3", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  { id: "logo.4", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  { id: "logo.5", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  { id: "logo.6", section: "logos", content: "LOGO", price: 1.135, isBox: true },
  // --- feature cards ---
  { id: "feat1.h", section: "features", content: "Buy this headline", price: 0.7 },
  { id: "feat1.p", section: "features", content: "This whole card - icon, headline, and this paragraph - is three separate slots. Buy one, buy all three.", price: 1.445 },
  { id: "feat2.h", section: "features", content: "Take this headline", price: 0.72 },
  { id: "feat2.p", section: "features", content: "Someone owns this paragraph right now. Take it from them and they'll be paid 10% of what you pay - the rest funds treasury, dev, and marketing.", price: 1.725 },
  { id: "feat3.h", section: "features", content: "And this one", price: 0.555 },
  { id: "feat3.p", section: "features", content: "Unclaimed slots drift back toward the floor price over time. Grab it while it's cheap.", price: 1.325 },
  // --- buyable section 1: image placeholder is now a real (large) slot ---
  { id: "buy1.eyebrow", section: "buyable1", content: "BUYABLE SECTION", price: 0.41 },
  { id: "buy1.h", section: "buyable1", content: "This whole section is owned in pieces", price: 1.615 },
  { id: "buy1.p", section: "buyable1", content: "Eyebrow, headline, this paragraph, three bullets, a button, and the image beside it - nine slots, one section.", price: 1.61 },
  { id: "buy1.b1", section: "buyable1", content: "This bullet point is its own slot", price: 0.79 },
  { id: "buy1.b2", section: "buyable1", content: "So is this one", price: 0.48 },
  { id: "buy1.b3", section: "buyable1", content: "And this one too", price: 0.52 },
  { id: "buy1.btn", section: "buyable1", content: "Buy this button", price: 0.5 },
  { id: "buy1.image", section: "buyable1", content: "THIS IMAGE IS FOR SALE TOO", price: 4.425, isBox: true },
  // --- buyable section 2 ---
  { id: "buy2.eyebrow", section: "buyable2", content: "ALSO BUYABLE", price: 0.36 },
  { id: "buy2.h", section: "buyable2", content: "Nobody owns this headline yet", price: 1.425 },
  { id: "buy2.p", section: "buyable2", content: "Every word in this section can be taken at 2x the last price. The current owner keeps 10% of that, the rest funds treasury, dev, and marketing.", price: 1.855 },
  { id: "buy2.b1", section: "buyable2", content: "This bullet is for sale", price: 0.635 },
  { id: "buy2.b2", section: "buyable2", content: "So is this one", price: 0.48 },
  { id: "buy2.b3", section: "buyable2", content: "And this last one", price: 0.535 },
  { id: "buy2.btn", section: "buyable2", content: "Take this button", price: 0.52 },
  { id: "buy2.image", section: "buyable2", content: "THIS IMAGE IS FOR SALE TOO", price: 4.425, isBox: true },
  // --- stats ---
  { id: "stat.count", section: "stats", content: "80", price: 0.57, isStat: true, statLabel: "BUYABLE ELEMENTS" },
  { id: "stat.taken", section: "stats", content: "0", price: 0.38, isStat: true, statLabel: "TAKEN SO FAR (FOR NOW)" },
  { id: "stat.flips", section: "stats", content: "∞", price: 0.38, isStat: true, statLabel: "TIMES A SLOT CAN FLIP" },
  { id: "stat.live", section: "stats", content: "24/7", price: 0.84, isStat: true, statLabel: "THIS PAGE KEEPS CHANGING" },
  // --- quotes ---
  { id: "q1.h", section: "quotes", content: "This whole card - quote, avatar, name, and title - is four separate slots. Buy the quote and put your own words in mine.", price: 1.565 },
  { id: "q1.n", section: "quotes", content: "BUY THIS NAME", price: 0.38 },
  { id: "q2.h", section: "quotes", content: "Nobody wrote this quote - it's just sitting here waiting for an owner. Take it and say something true, or something ridiculous.", price: 1.605 },
  { id: "q2.n", section: "quotes", content: "TAKE THIS NAME", price: 0.395 },
  { id: "q3.h", section: "quotes", content: "Every quote on this page can be taken at 2x the last price. The person you take it from keeps 10% of what you pay.", price: 1.52 },
  { id: "q3.n", section: "quotes", content: "BUY THIS NAME TOO", price: 0.445 },
  { id: "q4.h", section: "quotes", content: "This is not a real testimonial. Nothing on this page is real until someone buys it and makes it real.", price: 1.44 },
  { id: "q4.n", section: "quotes", content: "LAST NAME FOR SALE", price: 0.46 },
  // --- pricing tiers ---
  { id: "tier1.name", section: "tiers", content: "Buy this tier name", price: 0.505 },
  { id: "tier1.h", section: "tiers", content: "Buy this too", price: 0.95, big: true },
  { id: "tier1.btn", section: "tiers", content: "Buy this button", price: 0.455 },
  { id: "tier2.name", section: "tiers", content: "Take this tier name", price: 0.52 },
  { id: "tier2.h", section: "tiers", content: "Take this too", price: 0.995, big: true },
  { id: "tier2.btn", section: "tiers", content: "Take this button", price: 0.47 },
  { id: "tier3.name", section: "tiers", content: "Buy this tier name too", price: 0.565 },
  { id: "tier3.h", section: "tiers", content: "Buy this text", price: 0.995, big: true },
  { id: "tier3.btn", section: "tiers", content: "Buy this last button", price: 0.535 },
  // --- faq: long paragraphs cost more than short ones, regardless of section ---
  { id: "faq.1", section: "faq", content: "Every visible element here - headline, buttons, images, footer links, all of it - is a separately owned on-chain slot. Anyone can buy an unclaimed one, or take someone else's at 2x the last price.", price: 2.04, faqTitle: "Wait, what is this page?" },
  { id: "faq.2", section: "faq", content: "The buyer pays 2x the last price. Of that: 50% goes to treasury, 30% to the dev, 10% to marketing, and 10% back to you as the previous owner.", price: 1.7, faqTitle: "What happens if someone takes my slot?" },
  { id: "faq.3", section: "faq", content: "No - unclaimed or stale slots slowly decay back toward a lower floor price over time.", price: 1.3, faqTitle: "Do unclaimed slots just sit there forever?" },
  { id: "faq.4", section: "faq", content: "Yes, instantly. Buy a slot and you can change its text right away - short of basic content moderation.", price: 1.425, faqTitle: "Can I edit what I own?" },
  { id: "faq.5", section: "faq", content: "No. This is a deliberately generic-looking SaaS landing page where the actual product is the market - every element you see is for sale, right now, to you.", price: 1.77, faqTitle: "Is this a real product?" },
  { id: "faq.6", section: "faq", content: "Shortest answer on the page - small block of text, so it sits near the floor price.", price: 1.3, faqTitle: "Why would I buy a footer link?" },
  // --- closing CTA ---
  { id: "close.h", section: "close", content: "Ready to buy something?", price: 1.605, big: true },
  { id: "close.p", section: "close", content: "This headline, this line, and the button below are three more slots waiting for an owner.", price: 1.45 },
  { id: "close.btn", section: "close", content: "BUY THIS BUTTON", price: 0.47 },
  // --- footer ---
  { id: "foot.tag", section: "footer", content: "(c) THIS PAGE. EVERY WORD IS A SLOT.", price: 0.67 },
  { id: "foot.link1", section: "footer", content: "EVEN THIS TAGLINE IS FOR SALE", price: 0.61 },
  { id: "foot.link2", section: "footer", content: "BUY THIS LINK", price: 0.38 },
  { id: "foot.link3", section: "footer", content: "TAKE THIS ONE", price: 0.38 },
];

export { RAW_SLOTS };
