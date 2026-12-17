const allowed = new Set((process.env.ALLOWED_COUNTRIES ?? "NO,SJ").split(",").map(code => code.trim().toUpperCase()));

export function changesAllowed(request: Request) {
  const country = request.headers.get("x-vercel-ip-country");
  return !country || allowed.has(country.toUpperCase());
}
