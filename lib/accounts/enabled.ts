// Production enrollment waits for the canonical passkey domain and recovery mail.
// This build flag is shared by server routes, schema setup and browser controls.
export const accountsEnabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED === "true";
