const SPOTIFY_TRACK_REGEX =
  /open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([A-Za-z0-9]+)/i;

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const id = (url.searchParams.get("id") || "").trim();

  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    return Response.json({ error: "Ugyldigt kort-ID" }, { status: 400 });
  }

  let currentUrl = `https://shabam.dk/link/${encodeURIComponent(id)}`;

  try {
    for (let hop = 0; hop < 3; hop++) {
      const res = await fetch(currentUrl, {
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0" },
      });

      const location = res.headers.get("location");
      if (location) {
        const nextUrl = new URL(location, currentUrl).toString();
        const match = nextUrl.match(SPOTIFY_TRACK_REGEX);
        if (match) {
          return Response.json(
            { trackId: match[1] },
            { headers: { "Cache-Control": "public, max-age=86400" } }
          );
        }

        const parsed = new URL(nextUrl);
        const isShabamHost =
          parsed.hostname === "shabam.dk" || parsed.hostname.endsWith(".shabam.dk");
        if (parsed.protocol !== "https:" || !isShabamHost) {
          break;
        }
        currentUrl = nextUrl;
        continue;
      }

      // Fallback hvis redirect sker via HTML (meta-refresh eller JS)
      const html = await res.text();
      const match = html.match(SPOTIFY_TRACK_REGEX);
      if (match) {
        return Response.json(
          { trackId: match[1] },
          { headers: { "Cache-Control": "public, max-age=86400" } }
        );
      }
      break;
    }

    return Response.json({ error: "Intet Spotify-track fundet" }, { status: 404 });
  } catch {
    return Response.json({ error: "Opslag mod shabam.dk fejlede" }, { status: 502 });
  }
}
