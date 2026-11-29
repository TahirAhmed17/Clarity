import { redirect } from "next/navigation";

/** The digital twin now lives on the Body page (one map, not two). Kept so old links still work. */
export default function TwinPage() {
  redirect("/app/body");
}
