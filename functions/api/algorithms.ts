import bundledCatalog from '../../data/algorithms.json';

interface Env {
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;
  GITHUB_TOKEN?: string;
}

export const onRequestGet = async (context: { env: Env }) => {
  const repo = context.env.GITHUB_REPO || 'HumanWhoGameDev/rubik-3d-tutor';
  const branch = context.env.GITHUB_BRANCH || 'main';
  const rawUrl = `https://raw.githubusercontent.com/${repo}/${branch}/data/algorithms.json`;

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'rubik-3d-tutor-cloudflare-edge',
      Accept: 'application/json',
    };
    if (context.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${context.env.GITHUB_TOKEN}`;
    }

    const res = await fetch(rawUrl, { headers });
    if (res.ok) {
      const catalog = await res.json();
      return new Response(
        JSON.stringify({
          source: 'github',
          repo,
          branch,
          catalog,
        }),
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=60, s-maxage=300',
          },
        }
      );
    }
  } catch {
    // Fall back cleanly to bundled JSON
  }

  return new Response(
    JSON.stringify({
      source: 'bundled',
      repo,
      branch,
      catalog: bundledCatalog,
    }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
      },
    }
  );
};
