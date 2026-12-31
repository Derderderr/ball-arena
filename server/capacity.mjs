// These are independent per-process admission and computation budgets.
export function capacity(env=process.env) {
  function setting(name,fallback,min=1) {
    const value=env[name]??String(fallback)
    if(!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value)<min)
      throw RangeError('Invalid '+name)
    return Number(value)
  }
  return {
    rooms:setting('ARENA_ROOMS',10),
    waiting:setting('ARENA_WAITING',32,0),
    workers:setting('ARENA_WORKERS',2)
  }
}
