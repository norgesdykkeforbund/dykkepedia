/**
 * Soft client identification for the public read surfaces. The HTTP
 * User-Agent and the MCP clientInfo are spoofable: they only select a
 * rate-limit tier and appear in short-lived telemetry, never in
 * authentication, and never in public data.
 *
 * A descriptive agent identifies itself as `Name/Version` with a URL or
 * contact address, e.g. `MyApp/1.0 (https://example.com; contact@example.com)`.
 * Missing and generic identification receive the stricter quota.
 */

export type IdentityClass = "descriptive" | "generic" | "missing";

export type ClientIdentity = {
  class: IdentityClass;
  /** Short label for telemetry: the product token or client name, truncated. */
  label: string;
};

/** Well-known generic agents that send no contact information of their own. */
const GENERIC = /^(curl|wget|httpie|python-requests|python-urllib|aiohttp|httpx|okhttp|postmanruntime|insomnia|axios|node-fetch|undici|go-http-client|java|libwww|faraday|restsharp|dart|mozilla|googlebot|bingbot)/i;

export function identifyUserAgent(header: string | null): ClientIdentity {
  const value = (header ?? "").trim().slice(0, 300);
  if (!value) return { class: "missing", label: "-" };
  const token = value.split(/[\s/(]/)[0]?.slice(0, 60) || "-";
  const descriptive = /^[A-Za-z0-9][A-Za-z0-9._-]*\/\S+\s*\(\S.*(https?:\/\/|@)/.test(value);
  if (descriptive && !GENERIC.test(value)) return { class: "descriptive", label: token };
  return { class: "generic", label: token };
}

export function identifyClientInfo(clientInfo: { name?: unknown; version?: unknown } | null | undefined): ClientIdentity {
  const name = typeof clientInfo?.name === "string" ? clientInfo.name.trim().slice(0, 100) : "";
  if (!name) return { class: "missing", label: "-" };
  const version = typeof clientInfo?.version === "string" ? clientInfo.version.trim().slice(0, 40) : "";
  const label = (version ? `${name}/${version}` : name).slice(0, 120);
  return { class: GENERIC.test(name) ? "generic" : "descriptive", label };
}

/* Remembered MCP clientInfo, keyed by address. Short-lived and in memory only. */

const MCP_CLIENT_TTL_MS = 10 * 60 * 1000;
const mcpClients = new Map<string, { identity: ClientIdentity; at: number }>();

/** Remember the clientInfo an MCP client sent at initialize. */
export function rememberMcpClient(address: string, clientInfo: { name?: unknown; version?: unknown } | null | undefined) {
  if (mcpClients.size > 1024) {
    const now = Date.now();
    for (const [key, entry] of mcpClients) if (now - entry.at > MCP_CLIENT_TTL_MS) mcpClients.delete(key);
  }
  mcpClients.set(address, { identity: identifyClientInfo(clientInfo), at: Date.now() });
}

/** The remembered MCP identity for an address, or null when missing or expired. */
export function recallMcpClient(address: string): ClientIdentity | null {
  const entry = mcpClients.get(address);
  if (!entry) return null;
  if (Date.now() - entry.at > MCP_CLIENT_TTL_MS) {
    mcpClients.delete(address);
    return null;
  }
  return entry.identity;
}

/** Test hook: clear remembered MCP clients. */
export function resetMcpClients() {
  mcpClients.clear();
}
