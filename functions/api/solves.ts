interface Env {
  GITHUB_TOKEN?: string;
  GITHUB_GIST_ID?: string;
  GOOGLE_SHEETS_WEBHOOK_URL?: string;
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
      configured: {
        githubGist: false,
        googleSheets: Boolean(context.env.GOOGLE_SHEETS_WEBHOOK_URL),
      },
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
      return Response.json({ ok: false, records: [], message: `GitHub API error: ${res.status}` }, { status: 502 });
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

  const destinations: string[] = [];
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

  // 1. Optional GitHub Gist Backend Storage
  if (context.env.GITHUB_TOKEN && context.env.GITHUB_GIST_ID) {
    try {
      const ghHeaders = {
        Authorization: `Bearer ${context.env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'rubik-3d-tutor-cloudflare',
        'Content-Type': 'application/json',
      };
      const getRes = await fetch(
        `https://api.github.com/gists/${context.env.GITHUB_GIST_ID}`,
        { headers: ghHeaders }
      );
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
      const patchRes = await fetch(
        `https://api.github.com/gists/${context.env.GITHUB_GIST_ID}`,
        {
          method: 'PATCH',
          headers: ghHeaders,
          body: JSON.stringify({
            files: {
              'solves.json': { content: JSON.stringify(updated, null, 2) },
            },
          }),
        }
      );
      if (patchRes.ok) destinations.push('GitHub Gist');
    } catch {
      // Continue to optional Google Sheets sync
    }
  }

  // 2. Optional Google Sheets Webhook Database
  if (context.env.GOOGLE_SHEETS_WEBHOOK_URL) {
    try {
      const sheetRes = await fetch(context.env.GOOGLE_SHEETS_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (sheetRes.ok) destinations.push('Google Sheets');
    } catch {
      // Non-fatal if sheet webhook fails
    }
  }

  if (destinations.length === 0) {
    return Response.json(
      {
        ok: false,
        message:
          'ยังไม่ได้ตั้งค่า Secret ปลายทาง (ตั้ง GITHUB_TOKEN+GITHUB_GIST_ID หรือ GOOGLE_SHEETS_WEBHOOK_URL บน Cloudflare Pages)',
      },
      { status: 501 }
    );
  }

  return Response.json({
    ok: true,
    destination: destinations.join(' + '),
    entry,
  });
};
