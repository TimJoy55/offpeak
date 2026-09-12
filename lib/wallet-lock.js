export function walletLockId(userId, key) {
  return `${key}:${userId}`;
}

export async function releaseUserLock(database, lockId, expires) {
  await database.prepare("DELETE FROM sessions WHERE id=? AND expires=?").bind(lockId, expires).run();
}
