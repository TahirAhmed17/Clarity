/**
 * Organ-age research outcome (M7.2). Clarity does NOT produce organ ages.
 * An organ age can't be made by comparing an organ's biomarkers with a reference range.
 * The candidate published model needs a proteomics assay, not routine blood tests.
 * See docs/organ-age-research.md.
 */

export const ORGAN_AGE_STATUS = {
  version: "organ-age-research-0.1",
  available: false as const,
  candidate: {
    citation: "Oh HS-H, Rutledge J, et al. Organ aging signatures in the plasma proteome track health and disease. Nature 2023;624:164-172.",
    doi: "10.1038/s41586-023-06802-1",
    licence: "CC BY 4.0",
    requires: "About 4,979 plasma proteins measured with a proteomics assay (4,778 used after quality control)",
    organs: ["adipose tissue", "artery", "brain", "heart", "immune tissue", "intestine", "kidney", "liver", "lung", "muscle", "pancreas"],
  },
  reason:
    "The only candidate model found estimates organ ages from thousands of plasma proteins measured by a research proteomics assay. Routine blood tests (the results Clarity reads) aren't inputs to it, and the paper notes that routine clinical chemistry markers have low organ specificity. So Clarity keeps Organ Intelligence without any organ-age number.",
};
