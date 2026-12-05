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

async function some (items, func) {
  for (const item of items) {
    if (await func(item)) {
      return true
    }
  }

  return false
}

export {
  filter,
  map,
  some
}
