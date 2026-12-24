"use client";

import { signOutFromWyatt } from "@wyatt/auth-adapter-better-auth/client";
import { Button } from "@wyatt/ui";

export function SwitchAccountButton() {
  async function switchAccount(): Promise<void> {
    await signOutFromWyatt();
    window.location.assign("/login");
  }

  return <Button onClick={switchAccount}>Switch account</Button>;
}
