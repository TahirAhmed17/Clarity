import { redirect } from "next/navigation";

/** Risk and research now lives on the Preventive page (one place, no repeated sections). Kept so old links still work. */
export default function RiskPage() {
  redirect("/app/preventive#risk-tools-heading");
}
