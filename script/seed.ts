import "dotenv/config";
import pg from "pg";

/**
 * 첫 게시물 넣기. **손으로만 실행한다.**
 *
 * 원래 `server/routes.ts` 의 `registerRoutes()` 안에 있었다. 거기 두면
 * **콜드 스타트마다 `getPosts()` 로 게시물 전체를 읽는다.** 글이 들어 있으면
 * 아무 일도 하지 않으면서 연결 하나와 쿼리 하나를 쓴다. 서버리스는 인스턴스가
 * 자주 새로 뜨므로 그 비용이 계속 든다. 2026-12-01 에 이리로 옮겼다.
 *
 * 게다가 모든 요청이 `api/index.ts` 의 `await ready` 로 이 쿼리를 기다렸다.
 * DB 가 느리거나 연결이 모자라면 **첫 요청이 그만큼 늦어졌다.**
 *
 * 실행:  npm run seed
 *        npm run seed -- --dry-run   (넣을 것만 확인)
 *
 * **이미 글이 있으면 아무것도 하지 않는다.** 빈 테이블일 때만 넣는 조건은
 * 옮기기 전과 같다. 그래서 여러 번 돌려도 안전하다.
 *
 * 드리즐 대신 pg 로 직접 SQL 을 쓴다. `script/cleanup.ts` 와 같은 이유다 —
 * 넣는 내용을 한눈에 검토할 수 있어야 하고, 움직이는 부품이 적은 편이 낫다.
 */

const dryRun = process.argv.includes("--dry-run");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL 이 없다. .env 를 확인할 것.");
  process.exit(1);
}

/**
 * 운영 DB 에 붙는다. 한 번에 하나면 충분하고, 사이트가 쓸 연결을 남긴다.
 * 끝나면 `finally` 에서 닫는다 — 흘리면 사이트가 먼저 막힌다.
 */
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });

/** 옮기기 전 `registerRoutes()` 에 있던 것과 **글자 그대로 같다.** */
const SEED_POSTS = [
  {
    title: "미사강변고등학교 과학중점고 선정 안내",
    content: "우리 학교가 과학중점고등학교로 선정되었습니다.",
    category: "home",
  },
  {
    title: "물리/화학/생명과학/지구과학 실험실 소개",
    content: "최신식 기자재를 갖춘 4개의 전용 과학 실험실과 리소스룸을 운영하고 있습니다.",
    category: "lab_intro",
  },
  {
    title: "2024학년도 과학중점반 탐구 프로젝트",
    content: "학생들이 주도적으로 연구 주제를 선정하고 1년간 탐구하는 장기 프로젝트 활동입니다.",
    category: "science_class",
  },
] as const;

async function main() {
  const label = dryRun ? "[미리보기]" : "[넣기]";

  // 세는 것으로 충분하다. 옮기기 전에는 전체를 읽어 길이를 봤는데,
  // 판정에 필요한 것은 "하나라도 있는가" 뿐이다.
  const { rows } = await pool.query<{ n: number }>(
    `select count(*)::int as n from posts`
  );
  const existing = rows[0].n;

  if (existing > 0) {
    console.log(`${label} 이미 게시물이 ${existing}개 있다. 아무것도 하지 않는다.`);
    return;
  }

  if (dryRun) {
    console.log(`${label} 비어 있다. 아래 ${SEED_POSTS.length}개를 넣게 된다.`);
    for (const p of SEED_POSTS) console.log(`  · [${p.category}] ${p.title}`);
    return;
  }

  for (const p of SEED_POSTS) {
    await pool.query(
      `insert into posts (title, content, category) values ($1, $2, $3)`,
      [p.title, p.content, p.category]
    );
    console.log(`${label} [${p.category}] ${p.title}`);
  }
  console.log(`${label} ${SEED_POSTS.length}개를 넣었다.`);
}

main()
  .catch((err) => {
    console.error("시드 실패:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
