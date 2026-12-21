import * as ns from '../namespaces.js'

function listArgPtrs (expression, property) {
  const objectPtr = expression.out([property])

  if (objectPtr.length !== 1) {
    throw new Error(`list parameter function ${property.value} requires exactly one value`)
  }

  if (ns.rdf.nil.equals(objectPtr.term)) {
    return []
  }

  if (objectPtr.isList()) {
    return [...objectPtr.list()]
  }

  return [objectPtr]
}

function compileListArgs (funcContext, property) {
  return listArgPtrs(funcContext.expression, property).map(ptr => funcContext.functionRegistry.compile(ptr))
}

async function evaluateListArg (argFunc, context) {
  try {
    const terms = (await argFunc(context)).terms

    if (terms.length === 0) {
      return { unbound: true }
    }

    if (terms.length > 1) {
      return { error: new Error('argument of list parameter function produced more than one node') }
    }

    return { term: terms[0] }
  } catch (error) {
    return { error }
  }
}

async function evaluateListArgs (argFuncs, context) {
  const values = await Promise.all(argFuncs.map(argFunc => evaluateListArg(argFunc, context)))

  for (const value of values) {
    if (value.error) {
      throw value.error
    }
  }

  if (values.some(value => value.unbound)) {
    return null
  }

  return values.map(value => value.term)
}

export {
  compileListArgs,
  evaluateListArg,
  evaluateListArgs,
  listArgPtrs
}
