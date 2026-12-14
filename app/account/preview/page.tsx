import { notFound } from "next/navigation";
import { AccountBillingPreview } from "@/components/AccountBillingPreview";

export default function AccountPreviewPage() {
  // Keep synthetic offers and simulated purchases out of production builds,
  // including local Docker images (which run with NODE_ENV=production).
  if (process.env.NODE_ENV !== "development") notFound();
  return <AccountBillingPreview />;
}
