
const workerUrl = process.env.FINDERFY_WORKER_URL;
const workerSecret = process.env.WORKER_SECRET;

if (!workerUrl || !workerSecret) {
  console.error(
    "Configuração ausente: FINDERFY_WORKER_URL ou WORKER_SECRET."
  );
  process.exit(1);
}

const CONCURRENT_WORKERS = 3;

async function triggerWorker(index) {
  try {
    const response = await fetch(workerUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${workerSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ source: "hostinger-cron" }),
      signal: AbortSignal.timeout(25 * 60 * 1000),
    });

    const result = await response.json().catch(() => null);

    console.log(
      `Worker ${index}: HTTP ${response.status}`,
      result ?? ""
    );

    if (!response.ok) {
      throw new Error(`Worker retornou HTTP ${response.status}`);
    }

    return result;
  } catch (error) {
    console.error(`Falha no worker ${index}:`, error);
    throw error;
  }
}

const results = await Promise.allSettled(
  Array.from(
    { length: CONCURRENT_WORKERS },
    (_, index) => triggerWorker(index + 1)
  )
);

const failures = results.filter(
  (result) => result.status === "rejected"
).length;

console.log(
  `Execução finalizada: ${CONCURRENT_WORKERS - failures} chamadas concluídas; ${failures} falhas.`
);

if (failures > 0) {
  process.exitCode = 1;
}
