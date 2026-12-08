// 몇세권 주간 데이터 갱신 트리거(Cloudflare Workers Cron).
// GitHub Actions의 schedule 이벤트가 이 레포에서 생성되지 않아(2026-12-08 03:00·12:41·18:19 모두 누락)
// Cloudflare 쪽 정기 실행이 GitHub workflow_dispatch로 "Refresh store data"(data.yml)를 시작한다.
// 비밀값: GH_TOKEN(Actions workflow 실행 권한). wrangler secret put GH_TOKEN 으로 넣는다.
const REPO = "dokdo2013/segwon";
const WORKFLOW = "data.yml";

async function dispatch(env, why) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "segwon-refresh-cron",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  const at = new Date().toISOString();
  const rec = { at, why, status: r.status };
  if (env.STATE) await env.STATE.put("last", JSON.stringify(rec));
  console.log("dispatch", JSON.stringify(rec));
  if (r.status !== 204) throw new Error(`GitHub dispatch ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return rec;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(dispatch(env, `cron ${event.cron}`));
  },
  // 공개 상태 확인용(비밀값 없음): 마지막 트리거 시각과 결과
  async fetch(_req, env) {
    const last = env.STATE ? await env.STATE.get("last") : null;
    return new Response(JSON.stringify({ worker: "segwon-refresh-cron", repo: REPO, workflow: WORKFLOW, last: last ? JSON.parse(last) : null }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  },
};
