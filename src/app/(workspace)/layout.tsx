import type { ReactNode } from "react";
import { WorkspaceProvider } from "@/components/app/workspace-provider";
import { ComposerProvider } from "@/components/forms/composer";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <WorkspaceProvider><ComposerProvider>{children}</ComposerProvider></WorkspaceProvider>;
}
