let accessToken = "";
let tokenExpiresAt = 0;

async function getSpotifyToken() {
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  const credentials = Buffer.from(
    `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
  ).toString("base64");

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });

  if (!response.ok) {
    throw new Error("Spotify authentication failed");
  }

  const data = await response.json();

  accessToken = data.access_token;
  tokenExpiresAt = Date.now() + (data.expires_in - 60) * 1000;

  return accessToken;
}

module.exports = async function (context, req) {
  const name = String(req.query.name || "").trim();

  if (!name || name.length > 200) {
    context.res = {
      status: 400,
      jsonBody: { error: "A valid artist name is required" }
    };
    return;
  }

  try {
    const token = await getSpotifyToken();
    const params = new URLSearchParams({
      q: name,
      type: "artist",
      limit: "5"
    });

    const response = await fetch(
      `https://api.spotify.com/v1/search?${params}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!response.ok) {
      throw new Error(`Spotify search failed: ${response.status}`);
    }

    const data = await response.json();
    const normalize = value => value.normalize("NFKC").toLowerCase().trim();

    // Avoid displaying an unrelated artist when names do not match.
    const artist = data.artists.items.find(
      item => normalize(item.name) === normalize(name)
    );

    context.res = {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600"
      },
      body: {
        image: artist?.images?.[0]?.url || null,
        spotifyUrl: artist?.external_urls?.spotify || null
      }
    };
  } catch (error) {
    context.log.error(error);
    context.res = {
      status: 502,
      body: { error: "Artist image temporarily unavailable" }
    };
  }
};