const allowed = new Set((process.env.ALLOWED_COUNTRIES ?? "NO,SJ").split(",").map(code => code.trim().toUpperCase()));

export function changesAllowed(request: Request) {
  if (process.env.DYKKEPEDIA_STANDALONE === "true") {
    // The front proxy must replace this field with its own geolocation.
    // With no lookup, the standalone release still permits public reads.
    const country = request.headers.get("x-dykkepedia-country");
    return !!country && /^[a-z]{2}$/i.test(country) && allowed.has(country.toUpperCase());
  }
  const country = request.headers.get("x-vercel-ip-country");
  return !country || allowed.has(country.toUpperCase());
}
