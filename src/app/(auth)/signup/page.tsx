import type { Metadata } from "next";
import { SignupForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };
export default function Page() {
  return <SignupForm />;
}
