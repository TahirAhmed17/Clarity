/**
 * Discover → Products: a small, curated, BROWSE-ONLY starter shelf (verified 2026-12-01).
 * Every entry was checked against the brand's own product page/listing; each image was opened and
 * confirmed to show that exact product. No prices, ratings, availability, discounts or health claims.
 * Descriptions only restate what the brand's page or pack label says.
 */

export type ProductCategory = "Protein" | "Creatine" | "Healthy snacks" | "Plant-based nutrition";

export interface DiscoverProduct {
  id: string;
  name: string;
  brand: string;
  category: ProductCategory;
  description: string;
  /** Label facts as printed on the pack or product page (verified). */
  label: string[];
  url: string;
  image: string;
  imageAlt: string;
  /** Where the URL and image were verified. */
  source: string;
}

export const PRODUCT_CATEGORIES: ProductCategory[] = ["Protein", "Creatine", "Healthy snacks", "Plant-based nutrition"];

export const PRODUCTS: DiscoverProduct[] = [
  {
    id: "superyou-fermented-yeast-protein",
    name: "Choco Hazelnut Fermented Yeast Protein - 1Kg Jar",
    brand: "SuperYou",
    category: "Protein",
    description: "A chocolate-hazelnut protein powder based on bio-fermented yeast protein, in a 1 kg jar.",
    label: ["24 g protein per serving (as printed)", "28 servings per jar (product page)"],
    url: "https://superyou.in/products/chocolate-hazelnut-fermented-yeast-protein-1kg-jar",
    image: "https://superyou.in/cdn/shop/files/1kg_Hazelnut_Jar_FOP_Trustified.jpg?v=1796103143&width=600",
    imageAlt: "SuperYou Pro Choco Hazelnut Fermented Yeast Protein jar",
    source: "superyou.in product page",
  },
  {
    id: "superyou-creatine-orange",
    name: "Creatine Monohydrate 112g Jar - Orange Kick",
    brand: "SuperYou",
    category: "Creatine",
    description: "Micronised creatine monohydrate in a 112 g jar, orange flavoured.",
    label: ["3 g creatine per serving (as printed)", "Lists +1 bn CFU probiotics (as printed)"],
    url: "https://superyou.in/products/creatine-monohydrate-orange",
    image: "https://superyou.in/cdn/shop/files/Creatine_Orange_FOP_D2C_2.jpg?v=1794836337&width=600",
    imageAlt: "SuperYou Pro micronised creatine monohydrate jar, Orange Kick",
    source: "superyou.in product page",
  },
  {
    id: "muscleblaze-creamp",
    name: "Creatine Monohydrate CreAMP (Unflavoured, 100 g)",
    brand: "MuscleBlaze",
    category: "Creatine",
    description: "Micronised creatine monohydrate powder, unflavoured, in a 100 g tub.",
    label: ["3 g creatine monohydrate per serving (as printed)"],
    url: "https://www.muscleblaze.com/sv/muscleblaze-creatine-monohydrate-creamp/SP-33852",
    image: "https://img8.hkrtcdn.com/35711/prd_3571057-MuscleBlaze-Creatine-Monohydrate-CreAMP-0.22-lb-Unflavoured_o.jpg",
    imageAlt: "MuscleBlaze CreAMP micronised creatine monohydrate tub, unflavoured, 100 g",
    source: "muscleblaze.com product page (og:image)",
  },
  {
    id: "wholetruth-light-cocoa-protein",
    name: "Light Cocoa 24 g Protein Powder - Pack of 1 KG",
    brand: "The Whole Truth",
    category: "Protein",
    description: "A light cocoa whey protein powder (whey isolate and concentrate) in a 1 kg pack.",
    label: ["24 g protein per scoop (as printed)", "Whey isolate + concentrate (as printed)"],
    url: "https://thewholetruthfoods.com/products/light-cocoa-24g-whey-protein-isolate-concentrate",
    image: "https://media.thewholetruthfoods.com/public/backend-assets/01KP3N8FANFSDVD1STRA89XEFW.jpeg?w=600",
    imageAlt: "The Whole Truth whey protein pack, light cocoa, 1 kg",
    source: "thewholetruthfoods.com product page (og:image)",
  },
  {
    id: "wholetruth-cranberry-raisin-bars",
    name: "Cranberry Raisin Protein Bars - Box of 8",
    brand: "The Whole Truth",
    category: "Healthy snacks",
    description: "Protein bars made with freeze-dried cranberries, black raisins, dates, cashews, almonds, cocoa butter and whey (as printed on the wrapper).",
    label: ["12 g protein per bar (as printed)", "Box of 8 bars"],
    url: "https://thewholetruthfoods.com/products/cranberry-raisin-protein-bars-box-of-8",
    image: "https://media.thewholetruthfoods.com/public/backend-assets/01M34PKBW2BRGQ49N1HVH9CPM7.png?w=600",
    imageAlt: "The Whole Truth cranberry raisin protein bar wrapper",
    source: "thewholetruthfoods.com product listing",
  },
  {
    id: "wellbeing-plant-protein",
    name: "Plant Protein 22g | 907g | 3B CFU Probiotics | Belgian Dark Chocolate",
    brand: "Wellbeing Nutrition",
    category: "Plant-based nutrition",
    description: "A plant protein powder in Belgian dark chocolate flavour, 907 g pack.",
    label: ["22 g plant protein per serving (as printed)", "0 g added sugar (as printed)", "28 servings (as printed)"],
    url: "https://wellbeingnutrition.com/products/vegan-protein-belgian-dark-chocolate-probiotics",
    image: "https://cdn.shopify.com/s/files/1/0240/2942/9840/files/Vegan_Protein_22g_907g3B_CFU_Probiotics_Belgian_Dark_Chocolate_e8dc1c24-3beb-4187-8e7d-030726a418c4.jpg?v=1752051815&width=600",
    imageAlt: "Wellbeing Nutrition Superfood Plant Protein pack, Belgian dark chocolate",
    source: "wellbeingnutrition.com store listing",
  },
];

/** Ayurveda & Herbal Products: EDUCATIONAL shelf. Not a recommendation, not a treatment. */
export interface HerbalEntry {
  id: string;
  name: string;
  otherNames: string;
  traditionalUse: string;
  evidence: string;
  safety: string[];
  sources: { label: string; url: string }[];
  doctorQuestion: string;
}

export const HERBAL: HerbalEntry[] = [
  {
    id: "ashwagandha",
    name: "Ashwagandha",
    otherNames: "Withania somnifera, Indian ginseng",
    traditionalUse: "An evergreen shrub used for thousands of years in traditional Ayurvedic medicine. Supplements are often promoted for stress, sleep and athletic performance.",
    evidence:
      "NCCIH notes that many trials were small and used different preparations. Some preparations may help insomnia and stress; evidence on anxiety is unclear; there isn't enough evidence for athletic performance, cognition or diabetes.",
    safety: [
      "May be safe short term (up to about 3 months); long-term safety isn't known.",
      "Rare cases of liver injury have been linked to ashwagandha supplements.",
      "Avoid in pregnancy and while breastfeeding; not recommended before surgery or with autoimmune or thyroid disorders.",
      "Can interact with some medicines, including diabetes, blood pressure, thyroid, sedative, anticonvulsant and immunosuppressant drugs.",
    ],
    sources: [{ label: "NCCIH: Ashwagandha (updated March 2023)", url: "https://www.nccih.nih.gov/health/ashwagandha" }],
    doctorQuestion: "Is ashwagandha safe for me alongside my current medicines and health conditions?",
  },
  {
    id: "shilajit",
    name: "Shilajit",
    otherNames: "Mumie, moomiyo",
    traditionalUse: "A mineral-rich resin used in traditional medicine for many years, for a wide range of conditions.",
    evidence: "A 2014 review notes relatively few well-controlled human studies and calls for more research using standardised products.",
    safety: [
      "Quality varies between products. Clarity doesn't verify the purity or testing of any product.",
      "Contamination is a known concern for Ayurvedic products: a 2008 JAMA study found lead, mercury or arsenic in about 1 in 5 Ayurvedic medicines bought online (not shilajit-specific).",
      "Herbs and supplements can interact with medicines. Ask a clinician before combining them.",
    ],
    sources: [
      { label: "Stohs SJ. Safety and efficacy of shilajit. Phytother Res 2014", url: "https://pubmed.ncbi.nlm.nih.gov/23733436/" },
      { label: "Saper RB et al. Lead, mercury, and arsenic in Ayurvedic medicines sold via the Internet. JAMA 2008", url: "https://pubmed.ncbi.nlm.nih.gov/18728265/" },
    ],
    doctorQuestion: "Is shilajit safe for me, and could it interact with my medicines?",
  },
];
