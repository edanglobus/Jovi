/** Runs `work` on each item, a few at once. Answers the items that failed. */
export async function forEach(items, work, atOnce = 4) {
  const failed = [];
  const queue = [...items];
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      await work(item).catch(() => failed.push(item));
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return failed;
}
