import { issueToken } from "../../lib/accounts/passkeys";
import { operatorArguments } from "./operator";

if (operatorArguments().length) throw new Error("Usage: bun scripts/accounts/invite.ts [--remote]");
// Keep stdout private. Share this single-use code directly, never in a URL.
console.log(await issueToken("invite", {}, 48 * 3600));
