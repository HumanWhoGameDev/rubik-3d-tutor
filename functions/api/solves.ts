interface Env {
  GITHUB_TOKEN?: string;
  GITHUB_GIST_ID?: string;
}

interface SolvePayload {
  timeMs: number;
  rawTimeMs?: number;
  penalty?: 'none' | '+2' | 'dnf';
  scramble: string;
  bestMs?: string;
  ao5?: string;
  totalSolves?: number;
}

export const onRequestGet = async (context: { env: Env }) => {
  const { GITHUB_TOKEN, GITHUB_GIST_ID } = context.env;
  if (!GITHUB_TOKEN || !GITHUB_GIST_ID) {
    return Response.json({
      ok: false,
      configured: false,
      records: [],
      message: 'ยังไม่ได้ตั้งค่า GITHUB_TOKEN / GITHUB_GIST_ID บน Cloudflare Secrets',
    });
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${GITHUB_GIST_ID}`, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'rubik-3d-tutor-cloudflare',
      },
    });
    if (!res.ok) {
      return Response.json(
        { ok: false, records: [], message: `GitHub API error: ${res.status}` },
        { status: 502 }
      );
    }
    const gist = (await res.json()) as { files?: Record<string, { content?: string }> };
    const rawContent = gist.files?.['solves.json']?.content ?? '[]';
    const records = JSON.parse(rawContent);
    return Response.json({ ok: true, records });
  } catch (err) {
    return Response.json(
      { ok: false, records: [], message: err instanceof Error ? err.message : 'Unexpected error' },
      { status: 500 }
    );
  }
};

export const onRequestPost = async (context: { request: Request; env: Env }) => {
  let payload: SolvePayload;
  try {
    payload = (await context.request.json()) as SolvePayload;
  } catch {
    return Response.json({ ok: false, message: 'Invalid JSON body' }, { status: 400 });
  }

  if (!payload || typeof payload.scramble !== 'string') {
    return Response.json({ ok: false, message: 'Missing scramble or timeMs' }, { status: 400 });
  }

  const { GITHUB_TOKEN, GITHUB_GIST_ID } = context.env;
  if (!GITHUB_TOKEN || !GITHUB_GIST_ID) {
    return Response.json(
      {
        ok: false,
        message: 'ยังไม่ได้ตั้งค่า GITHUB_TOKEN และ GITHUB_GIST_ID บน Cloudflare Pages Secrets',
      },
      { status: 501 }
    );
  }

  const entry = {
    timestamp: new Date().toISOString(),
    timeMs: payload.timeMs,
    rawTimeMs: payload.rawTimeMs ?? payload.timeMs,
    penalty: payload.penalty ?? 'none',
    scramble: payload.scramble,
    bestMs: payload.bestMs ?? '',
    ao5: payload.ao5 ?? '',
    totalSolves: payload.totalSolves ?? 1,
  };

  try {
    const ghHeaders = {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'rubik-3d-tutor-cloudflare',
      'Content-Type': 'application/json',
    };
    const getRes = await fetch(`https://api.github.com/gists/${GITHUB_GIST_ID}`, {
      headers: ghHeaders,
    });
    let existing: unknown[] = [];
    if (getRes.ok) {
      const gist = (await getRes.json()) as { files?: Record<string, { content?: string }> };
      try {
        existing = JSON.parse(gist.files?.['solves.json']?.content ?? '[]') as unknown[];
      } catch {
        existing = [];
      }
    }
    const updated = [entry, ...existing].slice(0, 200);
    const patchRes = await fetch(`https://api.github.com/gists/${GITHUB_GIST_ID}`, {
      method: 'PATCH',
      headers: ghHeaders,
      body: JSON.stringify({
        files: {
          'solves.json': { content: JSON.stringify(updated, null, 2) },
        },
      }),
    });

    if (!patchRes.ok) {
      return Response.json(
        { ok: false, message: `GitHub API error: ${patchRes.status}` },
        { status: 502 }
      );
    }

    return Response.json({
      ok: true,
      destination: 'GitHub Gist',
      entry,
    });
  } catch (err) {
    return Response.json(
      { ok: false, message: err instanceof Error ? err.message : 'GitHub sync failed' },
      { status: 500 }
    );
  }
};
