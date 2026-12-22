"use client";

import type { ReactNode } from "react";
import { LogoPositionSelect } from "@/components/ndf-logo-position";
import { defaultLogoPosition, type LogoPosition } from "@/lib/ndf-logo";
import { useEdit } from "./edit-context";

export function LogoEditor() {
  const { draft, update } = useEdit();
  return <LogoPositionSelect value={draft.ndfLogo ?? defaultLogoPosition} onChange={ndfLogo => update({ ndfLogo })} />;
}

export function LogoSlot({ slot, children }: { slot: LogoPosition; children: ReactNode }) {
  const { draft } = useEdit();
  return (draft.ndfLogo ?? defaultLogoPosition) === slot ? children : null;
}
