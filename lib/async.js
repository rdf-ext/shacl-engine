async function every (items, func, all = false) {
  let result = true

  for (const item of items) {
    if (!await func(item)) {
      result = false

      if (!all) {
        break
      }
    }
  }

  return result
}

async function exactlyOne (items, func, all = false) {
  let count = 0

  for (const item of items) {
    if (await func(item)) {
      count++

      if (count > 1 && !all) {
        break
      }
    }
  }

  return count === 1
}

async function filter (items, func) {
  const result = []

  for (const item of items) {
    if (await func(item)) {
      result.push(item)
    }
  }

  return result
}

async function map (items, func) {
  const result = []

  for (const item of items) {
    result.push(await func(item))
  }

  return result
}

async function some (items, func, all = false) {
  let result = false

  for (const item of items) {
    if (await func(item)) {
      result = true

      if (!all) {
        break
      }
    }
  }

  return result
}

export {
  every,
  exactlyOne,
  filter,
  map,
  some
}
